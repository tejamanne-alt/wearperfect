#!/usr/bin/env python3
"""WearPerfect humanoid preparation pipeline.

Takes a raw Meshy export and produces the storage folder for one template:
scale and orientation fix, cleanup, decimation, a canonical 19-bone rig with automatic
weights, calibrated shape keys with the standard names, LODs, thumbnail, JSON and a report.

  blender -b -P prepare_humanoid.py -- --input raw.glb --code HUM_M_02 \
      --presentation male --height 175 --out dist [--measurements measurements.json]

Also runs as plain Python with the `bpy` package installed.

Still needs a person: retopology (decimation is not retopology), weight-paint review,
A-pose and anatomy review, textures. Read report.json before publishing.
"""
import argparse
import json
import math
import sys
import tempfile
from pathlib import Path

import bpy
import bmesh
import numpy as np
from mathutils import Vector, geometry, kdtree
from mathutils.bvhtree import BVHTree

LODS = [("model", 60000), ("model_lod1", 30000), ("model_lod2", 14000)]


def args_from_cli():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:]
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--input", required=True, help="Meshy export: .glb, .gltf, .fbx or .obj")
    p.add_argument("--code", required=True, help="e.g. HUM_M_01")
    p.add_argument("--presentation", required=True, choices=["male", "female"])
    p.add_argument("--height", required=True, type=float, help="real height in cm")
    p.add_argument("--measurements", help="measurements.json with default and supported values")
    p.add_argument("--inseam", type=float, help="cm; override if the thighs touch")
    p.add_argument("--version", default="v1")
    p.add_argument("--out", default="dist")
    p.add_argument("--no-thumbnail", action="store_true")
    return p.parse_args(argv)


# ---------------------------------------------------------------- import and cleanup
def load(path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    suffix = Path(path).suffix.lower()
    if suffix in (".glb", ".gltf"):
        bpy.ops.import_scene.gltf(filepath=str(path))
    elif suffix == ".fbx":
        bpy.ops.import_scene.fbx(filepath=str(path))
    elif suffix == ".obj":
        bpy.ops.wm.obj_import(filepath=str(path))
    else:
        raise SystemExit(f"Unsupported input type: {suffix}")
    # glTF import adds icosphere bone shapes; skip anything only used as one
    shapes = {pb.custom_shape for o in bpy.data.objects if o.type == "ARMATURE" for pb in o.pose.bones if pb.custom_shape}
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH" and o not in shapes]
    if not meshes:
        raise SystemExit("No mesh in the input file.")
    for o in meshes:
        if o.data.shape_keys:
            o.shape_key_clear()
        world = o.matrix_world.copy()
        o.parent = None
        o.data.transform(world)
        o.matrix_world.identity()
        o.modifiers.clear()
        o.vertex_groups.clear()
    for o in list(bpy.data.objects):
        if o not in meshes:
            bpy.data.objects.remove(o)
    select(meshes)
    if len(meshes) > 1:
        bpy.ops.object.join()
    obj = bpy.context.view_layer.objects.active
    obj.name = "body"
    return obj


def select(objs, active=None):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = active or objs[0]


def coords(mesh):
    a = np.empty(len(mesh.vertices) * 3, dtype=np.float32)
    mesh.vertices.foreach_get("co", a)
    return a.reshape(-1, 3).astype(np.float64)


def triangles(mesh):
    mesh.calc_loop_triangles()
    return np.array([t.vertices for t in mesh.loop_triangles], dtype=np.int64)


def normalise(obj, height_cm, report):
    co = coords(obj.data)
    low, high = co.min(axis=0), co.max(axis=0)
    scale = height_cm / 100.0 / (high[2] - low[2])
    centre = (low + high) / 2
    co = (co - [centre[0], centre[1], low[2]]) * scale
    H = height_cm / 100.0
    # Toes point forward. Blender's front is -Y.
    feet, shin = co[co[:, 2] < 0.03 * H], co[(co[:, 2] > 0.06 * H) & (co[:, 2] < 0.12 * H)]
    turned = bool(len(feet) and len(shin) and feet[:, 1].mean() > shin[:, 1].mean())
    if turned:
        co[:, 0] *= -1
        co[:, 1] *= -1
    obj.data.vertices.foreach_set("co", co.astype(np.float32).ravel())
    obj.data.update()
    report["scale_applied"] = round(float(scale), 5)
    report["turned_to_face_front"] = turned


def cleanup(obj, report):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    before = len(bm.verts)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0005)
    loose = [v for v in bm.verts if not v.link_faces]
    bmesh.ops.delete(bm, geom=loose, context="VERTS")
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    report["merged_or_removed_vertices"] = before - len(bm.verts)
    report["non_manifold_edges"] = sum(1 for e in bm.edges if not e.is_manifold)
    bm.to_mesh(obj.data)
    bm.free()


def compact_materials(obj, report, limit=2048):
    """Meshy ships four maps, too heavy for the 10 MB budget. Keep colour and normal, as JPEG."""
    folder = Path(tempfile.mkdtemp())
    kept = []
    for index, slot in enumerate(obj.material_slots):
        mat = slot.material
        if not mat or not mat.node_tree:
            continue
        nodes, links = mat.node_tree.nodes, mat.node_tree.links
        bsdf = next((n for n in nodes if n.type == "BSDF_PRINCIPLED"), None)
        if not bsdf:
            continue

        def source(socket):
            if not bsdf.inputs[socket].links:
                return None
            node = bsdf.inputs[socket].links[0].from_node
            if node.type == "NORMAL_MAP":
                node = node.inputs["Color"].links[0].from_node if node.inputs["Color"].links else None
            return node.image if node and node.type == "TEX_IMAGE" else None

        colour, normal, rough = source("Base Color"), source("Normal"), source("Roughness")
        roughness = 0.62
        if rough:
            roughness = float(np.array(rough.pixels[:], np.float32)[0::4].mean())
        for node in list(nodes):
            if node.type not in ("BSDF_PRINCIPLED", "OUTPUT_MATERIAL"):
                nodes.remove(node)
        bsdf.inputs["Metallic"].default_value = 0.0
        bsdf.inputs["Roughness"].default_value = min(max(roughness + 0.1, 0.45), 0.8)
        for image, socket, quality in ((colour, "Base Color", 90), (normal, "Normal", 92)):
            if not image:
                continue
            copy = image.copy()
            if max(copy.size) > limit:
                scale = limit / max(copy.size)
                copy.scale(int(copy.size[0] * scale), int(copy.size[1] * scale))
            path = folder / f"{socket.split()[-1].lower()}_{index}.jpg"
            copy.file_format = "JPEG"
            copy.save(filepath=str(path), quality=quality)
            fresh = bpy.data.images.load(str(path))
            if socket == "Normal":
                fresh.colorspace_settings.name = "Non-Color"
            fresh.pack()
            node = nodes.new("ShaderNodeTexImage")
            node.image = fresh
            if socket == "Normal":
                bend = nodes.new("ShaderNodeNormalMap")
                links.new(node.outputs["Color"], bend.inputs["Color"])
                links.new(bend.outputs["Normal"], bsdf.inputs["Normal"])
            else:
                links.new(node.outputs["Color"], bsdf.inputs[socket])
            kept.append([socket, list(fresh.size), path.stat().st_size])
    report["textures"] = kept


def decimate(obj, target, neck_z, head_share=0.3):
    """Collapse to `target` triangles, giving the head a fixed share so the face survives."""
    def apply(ratio, group=None):
        mod = obj.modifiers.new("decimate", "DECIMATE")
        mod.ratio = ratio
        if group:
            mod.vertex_group = group
        select([obj])
        bpy.ops.object.modifier_apply(modifier=mod.name)

    co, tris = coords(obj.data), triangles(obj.data)
    count = len(tris)
    if count <= target:
        return count
    head = co[:, 2] > neck_z
    head_tris = int(head[tris].all(axis=1).sum())
    keep = int(head_share * target)
    if head_tris > keep:
        for name, mask in (("head", head), ("body", ~head)):
            obj.vertex_groups.new(name=name).add([int(i) for i in np.where(mask)[0]], 1.0, "REPLACE")
        apply((count - head_tris + keep) / count, "head")
        apply(target / len(triangles(obj.data)), "body")
        obj.vertex_groups.clear()
    else:
        apply(target / count)
    return len(triangles(obj.data))


def ensure_uv(obj):
    if obj.data.uv_layers:
        return False
    select([obj])
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(island_margin=0.005)
    bpy.ops.object.mode_set(mode="OBJECT")
    return True


# ---------------------------------------------------------------- tape measure
def connected(count, a, b):
    """Label each vertex with the lowest index it can reach along the edges a-b."""
    label = np.arange(count)
    while True:
        before = label.copy()
        low = np.minimum(label[a], label[b])
        np.minimum.at(label, a, low)
        np.minimum.at(label, b, low)
        label = label[label]
        if np.array_equal(label, before):
            return label


BRIDGES = {}


def bridges(co, tris, reach=0.025):
    """Extra edges between loose parts that touch, so a body built from separate pieces still hangs together."""
    key = (len(co), len(tris), int(tris.sum()))
    if key not in BRIDGES:
        label = connected(len(co), tris.ravel(), tris[:, [1, 2, 0]].ravel())
        ids, sizes = np.unique(label, return_counts=True)
        pairs = []
        if len(ids) > 1:
            tree = kdtree.KDTree(len(co))
            for i, p in enumerate(co):
                tree.insert(p, i)
            tree.balance()
            for i in np.where(label != ids[np.argmax(sizes)])[0]:
                pairs += [(i, j) for _, j, _ in tree.find_range(co[i], reach) if label[j] != label[i]]
        BRIDGES[key] = np.array(pairs, int).reshape(-1, 2)
    return BRIDGES[key]


def pieces(co, tris, keep):
    """Label the connected pieces of what is left when only the kept vertices remain."""
    t = tris[keep[tris].all(axis=1)]
    extra = bridges(co, tris)
    extra = extra[keep[extra].all(axis=1)]
    label = connected(len(co), np.concatenate([t.ravel(), extra[:, 0]]),
                      np.concatenate([t[:, [1, 2, 0]].ravel(), extra[:, 1]]))
    label[~keep] = -1
    return label


def arm_mask(co, tris, lm):
    """Vertices that belong to either arm: whatever hangs free below the armpit, plus the shoulder cap."""
    cut = lm["armpit"] - 0.012  # a margin: a lighter mesh can touch a little lower than the full one
    label = pieces(co, tris, co[:, 2] < cut)
    hands = [label[np.argmax(co[:, 0])], label[np.argmin(co[:, 0])]]
    cap = (co[:, 2] >= cut) & (co[:, 2] < lm["neck_base"]) & (np.abs(co[:, 0]) > lm["armpit_x"])
    return np.isin(label, [h for h in hands if h >= 0]) | cap


def find_arms(body, H, lm):
    """Armpit height, then shoulder, elbow and wrist taken from the left arm itself."""
    co, tris = body.co, body.tris
    foot, left, right = np.argmin(co[:, 2]), np.argmax(co[:, 0]), np.argmin(co[:, 0])

    def hanging(z):
        label = pieces(co, tris, co[:, 2] < z)
        return label if label[left] >= 0 and label[right] >= 0 and label[foot] not in (label[left], label[right]) else None

    low, high = lm["crotch"] + 0.3 * lm["T"], lm["neck_base"]
    if hanging(low) is None:
        raise SystemExit("Arms are fused to the body at waist height. Re-pose the model with the arms clear.")
    for _ in range(12):
        mid = (low + high) / 2
        low, high = (mid, high) if hanging(mid) is not None else (low, mid)
    label = hanging(low)
    trunk = co[(label == label[foot]) & (co[:, 2] > low - 0.02)]
    lm["armpit"], lm["armpit_x"] = float(low), float((trunk[:, 0].max() - trunk[:, 0].min()) / 2)

    arm = co[label == label[left]]
    middle = arm.mean(axis=0)
    axis = np.linalg.svd(arm - middle, full_matrices=False)[2][0]
    axis = -axis if axis[2] > 0 else axis
    along = (arm - middle) @ axis
    start, tip = along.min(), along.max()

    def section(t, normal=axis):
        return body.at(middle + axis * t, normal)

    at = lambda f: start + (tip - start) * f
    wrist_t = min((section(at(f))["girth"], at(f)) for f in np.arange(0.62, 0.88, 0.01))[1]
    wrist = section(wrist_t)["centre"]
    upper, lower = section(at(0.08))["centre"], section(at(0.3))["centre"]
    down = lower - upper
    down /= np.linalg.norm(down)
    shoulder = upper - down * ((lm["neck_base"] - 0.06 * H - upper[2]) / -down[2])
    elbow = section(((shoulder + wrist) / 2 - middle) @ axis)["centre"]
    hand = wrist - elbow
    lm["arm_len"] = float(np.linalg.norm(elbow - shoulder) + np.linalg.norm(hand))
    lm["arm_path"] = [shoulder, elbow, wrist, wrist + hand / np.linalg.norm(hand) * 0.22 * lm["arm_len"]]


def limb_direction(lm, f):
    """Unit vector along the left arm at fraction f of the way from shoulder to wrist."""
    a, b = arm_point(lm, max(f - 0.05, 0)), arm_point(lm, f + 0.05)
    return (b - a) / np.linalg.norm(b - a)


class Body:
    """Slices the mesh and measures the convex hull of a cross-section, as a tape would."""

    def __init__(self, co, tris):
        self.co, self.tris = co, tris

    def left_half(self):
        """Left side only, so touching thighs are still measured one at a time."""
        return Body(self.co, self.tris[(self.co[self.tris][:, :, 0] > 0).all(axis=1)])

    def off_arms(self, lm):
        """Drop both arms, so an arm resting against the ribs is not measured as chest."""
        arm = arm_mask(self.co, self.tris, lm)
        return Body(self.co, self.tris[~arm[self.tris].any(axis=1)])

    def torso(self, z):
        """Tape around everything left at height z. Use on a body with the arms removed."""
        found = self.loops((0, 0, z), (0, 0, 1), together=True)
        return found[0] if found else None

    def loops(self, point, normal, together=False):
        point, normal = np.asarray(point, float), np.asarray(normal, float)
        normal = normal / np.linalg.norm(normal)
        d = (self.co - point) @ normal
        d[np.abs(d) < 1e-9] = 1e-9
        s = d[self.tris] > 0
        cut = self.tris[s.any(axis=1) & ~s.all(axis=1)]
        points, parent = {}, {}

        def find(a):
            while parent[a] != a:
                parent[a] = parent[parent[a]]
                a = parent[a]
            return a

        for tri in cut:
            keys = []
            for i, j in ((0, 1), (1, 2), (2, 0)):
                a, b = int(tri[i]), int(tri[j])
                if (d[a] > 0) != (d[b] > 0):
                    key = (min(a, b), max(a, b))
                    if key not in points:
                        t = d[a] / (d[a] - d[b])
                        points[key] = self.co[a] + (self.co[b] - self.co[a]) * t
                        parent[key] = key
                    keys.append(key)
            if len(keys) == 2:
                parent[find(keys[0])] = find(keys[1])
        groups = {}
        for key in points:
            groups.setdefault(0 if together else find(key), []).append(points[key])
        u = np.cross(normal, [0, 1, 0] if abs(normal[1]) < 0.9 else [1, 0, 0])
        u /= np.linalg.norm(u)
        v = np.cross(normal, u)
        out = []
        for g in groups.values():
            if len(g) < 6:
                continue
            g = np.array(g)
            flat = [(float((p - point) @ u), float((p - point) @ v)) for p in g]
            hull = geometry.convex_hull_2d(flat)
            girth = sum(math.dist(flat[hull[i]], flat[hull[i - 1]]) for i in range(len(hull)))
            out.append({"girth": girth * 100, "centre": (g.max(axis=0) + g.min(axis=0)) / 2,
                        "min": g.min(axis=0), "max": g.max(axis=0)})
        return out

    def at(self, point, normal=(0, 0, 1)):
        """The loop nearest to point, or None."""
        found = self.loops(point, normal)
        return min(found, key=lambda l: np.linalg.norm(l["centre"] - point)) if found else None


def landmarks(body, H, inseam_cm, presentation, expected_cm=None, report=None):
    lm = {}
    if inseam_cm:
        crotch = inseam_cm / 100.0
    else:
        crotch = 0.455 * H
        for z in np.arange(0.36 * H, 0.55 * H, 0.004):
            if any(l["min"][0] < -0.01 and l["max"][0] > 0.01 for l in body.loops((0, 0, z), (0, 0, 1))):
                crotch = float(z)
                break
        if expected_cm and abs(crotch * 100 - expected_cm) > 3:
            # Touching thighs make the crotch read low. Trust the template and say so.
            report["inseam_detection"] = f"read {crotch * 100:.1f} cm, used template {expected_cm} cm; check it or pass --inseam"
            crotch = expected_cm / 100.0
    necks = [(l["girth"], z) for z in np.arange(0.83 * H, 0.89 * H, 0.005) if (l := body.at((0, 0, z)))]
    neck_girth, neck_z = min(necks)
    neck_base = neck_z - 0.03 * H
    T = neck_base - crotch
    lm.update(crotch=crotch, neck_z=float(neck_z), neck_base=float(neck_base), T=float(T))

    find_arms(body, H, lm)
    trunk = body.off_arms(lm)

    def search(lo, hi, pick):
        found = []
        for z in np.arange(crotch + lo * T, crotch + hi * T, 0.006):
            l = trunk.torso(z)
            if l:
                found.append((l["girth"], float(z)))
        return pick(found)[1] if found else crotch + (lo + hi) / 2 * T

    lm["hip"] = search(0.06, 0.24, max)
    lm["waist"] = search(0.30, 0.52, min)
    lm["underbust"] = crotch + 0.54 * T
    lm["chest"] = search(0.60, 0.70, max)
    if presentation == "female":
        lm["bust"], lm["chest"] = lm["chest"], crotch + 0.76 * T

    leg = max((l for l in body.loops((0, 0, crotch * 0.6), (0, 0, 1)) if l["centre"][0] > 0),
              key=lambda l: l["girth"])
    lm["leg_x"], lm["leg_y"] = float(leg["centre"][0]), float(leg["centre"][1])
    lm["thigh"] = crotch - 0.03

    def limb(lo, hi, pick):
        half = body.left_half()
        found = [(l["girth"], float(z)) for z in np.arange(lo, hi, 0.006)
                 if (l := half.at((lm["leg_x"], lm["leg_y"], z)))]
        return pick(found)[1]

    lm["calf"] = limb(0.36 * crotch, 0.52 * crotch, max)
    lm["ankle"] = limb(0.045 * H, 0.09 * H, min)

    return lm


def arm_point(lm, f, side=1):
    path = np.array(lm["arm_path"])
    p = np.array([np.interp(f, (0, 0.47, 1, 1.22), path[:, i]) for i in range(3)])
    return np.array([p[0] * side, p[1], p[2]])


def measure(body, lm, key):
    if key in ("upperArm", "forearm", "wrist"):
        f = {"upperArm": 0.28, "forearm": 0.60, "wrist": 0.99}[key]
        l = body.at(arm_point(lm, f), limb_direction(lm, f))
    elif key in ("thigh", "calf", "ankle"):
        l = body.left_half().at((lm["leg_x"], lm["leg_y"], lm[key]))
    elif key == "neck":
        l = body.at((0, 0, lm["neck_z"]))
    else:
        l = body.off_arms(lm).torso(lm[key])
    return l["girth"] if l else None


# ---------------------------------------------------------------- rig
def rig(obj, lm, H, report):
    co = lambda x, y, z: Vector((float(x), float(y), float(z)))
    crotch, T, neck = lm["crotch"], lm["T"], lm["neck_base"]
    knee = crotch * 0.6
    chain = [("Hips", None, co(0, 0, lm["hip"]), co(0, 0, lm["waist"])),
             ("Spine", "Hips", co(0, 0, lm["waist"]), co(0, 0, lm["underbust"])),
             ("Chest", "Spine", co(0, 0, lm["underbust"]), co(0, 0, neck)),
             ("Neck", "Chest", co(0, 0, neck), co(0, 0, neck + 0.05 * H)),
             ("Head", "Neck", co(0, 0, neck + 0.05 * H), co(0, 0, H))]
    for side, s in (("Left", 1), ("Right", -1)):
        a = lambda f: co(*arm_point(lm, f, s))
        hip_x = s * lm["leg_x"]
        chain += [(f"{side}Shoulder", "Chest", co(s * 0.02, 0, a(0).z), a(0)),
                  (f"{side}UpperArm", f"{side}Shoulder", a(0), a(0.47)),
                  (f"{side}Forearm", f"{side}UpperArm", a(0.47), a(1)),
                  (f"{side}Hand", f"{side}Forearm", a(1), a(1.22)),
                  (f"{side}Thigh", "Hips", co(hip_x * 0.85, 0, crotch + 0.1 * T), co(hip_x, lm["leg_y"] - 0.005, knee)),
                  (f"{side}Shin", f"{side}Thigh", co(hip_x, lm["leg_y"] - 0.005, knee), co(hip_x, lm["leg_y"], lm["ankle"])),
                  (f"{side}Foot", f"{side}Shin", co(hip_x, lm["leg_y"], lm["ankle"]), co(hip_x, lm["leg_y"] - 0.12, 0.02))]
    arm = bpy.data.armatures.new("skeleton")
    rig_obj = bpy.data.objects.new("skeleton", arm)
    bpy.context.scene.collection.objects.link(rig_obj)
    select([rig_obj])
    bpy.ops.object.mode_set(mode="EDIT")
    for name, parent, head, tail in chain:
        bone = arm.edit_bones.new(name)
        bone.head, bone.tail = head, tail
        if parent:
            bone.parent = arm.edit_bones[parent]
    bpy.ops.object.mode_set(mode="OBJECT")
    select([obj, rig_obj], active=rig_obj)
    try:
        bpy.ops.object.parent_set(type="ARMATURE_AUTO")
    except RuntimeError:
        obj.parent = rig_obj
    unweighted = [v.index for v in obj.data.vertices if not any(g.weight > 1e-4 for g in v.groups)]
    if unweighted:
        # Bone-heat fails on some meshes: give leftovers to the nearest bone and say so.
        groups = {n: obj.vertex_groups.get(n) or obj.vertex_groups.new(name=n) for n, *_ in chain}
        for i in unweighted:
            p = obj.data.vertices[i].co
            def dist(seg):
                near, t = geometry.intersect_point_line(p, seg[2], seg[3])
                near = seg[2] if t < 0 else seg[3] if t > 1 else near
                return (p - near).length
            groups[min(chain, key=dist)[0]].add([i], 1.0, "REPLACE")
    if not any(m.type == "ARMATURE" for m in obj.modifiers):
        obj.modifiers.new("skeleton", "ARMATURE").object = rig_obj
    report["vertices_weighted_by_fallback"] = len(unweighted)
    return rig_obj


def dominant_bones(obj):
    names = [g.name for g in obj.vertex_groups]
    return np.array([names[max(v.groups, key=lambda g: g.weight).group] if v.groups else "Hips"
                     for v in obj.data.vertices])


# ---------------------------------------------------------------- shape keys
def bump(dist, radius):
    return np.cos(np.clip(np.abs(dist) / radius, 0, 1) * math.pi / 2) ** 2


def smooth(move, tris, iterations=60):
    """Average each vertex's displacement with its neighbours so no shape key leaves a crease."""
    a = tris[:, [0, 1, 2]].ravel()
    b = tris[:, [1, 2, 0]].ravel()
    n = len(move)
    degree = np.maximum(np.bincount(a, minlength=n) + np.bincount(b, minlength=n), 1)[:, None]
    for _ in range(iterations):
        total = np.stack([np.bincount(a, move[b, i], n) + np.bincount(b, move[a, i], n) for i in range(3)], axis=1)
        move = 0.5 * move + 0.5 * total / degree
    return move


def deform(base, bones, body, lm, key, k):
    """Return vertex positions with girth zone `key` scaled radially by factor k."""
    out = base.copy()
    T, crotch = lm["T"], lm["crotch"]
    # Limbs are picked by where they are, not by bone weights: a hard bone boundary leaves a crease.
    if key == "upperArm":
        arms = arm_mask(base, body.tris, lm)
        for s in (1, -1):
            mask = arms & (base[:, 0] * s > 0)
            origin, d = arm_point(lm, 0, s), limb_direction(lm, 0.25) * [s, 1, 1]
            rel = base[mask] - origin
            along = rel @ d
            radial = rel - np.outer(along, d)
            w = bump(along / lm["arm_len"] - 0.3, 0.3)
            out[mask] = base[mask] + radial * ((k - 1) * w)[:, None]
        return base + smooth(out - base, body.tris, 20)
    if key in ("thigh", "calf"):
        z0 = lm[key]
        radius = (crotch - lm["calf"]) * 0.75 if key == "thigh" else (lm["calf"] - lm["ankle"])
        legs = ~arm_mask(base, body.tris, lm)
        # Fade out above the crotch and at the midline, where the two legs share one surface.
        fade = np.clip((crotch + 0.04 - base[:, 2]) / 0.08, 0, 1) * np.clip(np.abs(base[:, 0]) / 0.02, 0, 1)
        for s in (1, -1):
            mask = legs & (base[:, 0] * s > 0)
            centre = np.array([s * lm["leg_x"], lm["leg_y"]])
            w = bump(base[mask, 2] - z0, radius) * fade[mask]
            out[mask, :2] = centre + (base[mask, :2] - centre) * (1 + (k - 1) * w)[:, None]
        return base + smooth(out - base, body.tris, 20)
    z0 = lm["neck_z"] if key == "neck" else lm[key]
    radius = {"neck": 0.04, "waist": 0.22 * T, "hip": 0.22 * T, "chest": 0.18 * T, "bust": 0.17 * T}[key]
    # Move exactly what the tape touches: everything that is not arm.
    mask = np.isin(bones, ("Neck",)) if key == "neck" else ~arm_mask(base, body.tris, lm) & (base[:, 2] < lm["neck_base"])
    loop = body.at((0, 0, z0)) if key == "neck" else body.off_arms(lm).torso(z0)
    centre = loop["centre"][:2]
    w = bump(base[mask, 2] - z0, radius)
    out[mask, :2] = centre + (base[mask, :2] - centre) * (1 + (k - 1) * w)[:, None]
    return base + smooth(out - base, body.tris)


def add_key(obj, name, positions):
    key = obj.shape_key_add(name=name, from_mix=False)
    key.data.foreach_set("co", positions.astype(np.float32).ravel())
    key.value = 0.0


def shape_keys(obj, lm, meas, presentation, report):
    base, tris, bones = coords(obj.data), triangles(obj.data), dominant_bones(obj)
    body = Body(base, tris)
    obj.shape_key_add(name="Basis", from_mix=False)
    zones = [("chest", "chest"), ("waist", "waist"), ("hip", "hip"), ("thigh", "thigh"),
             ("upperArm", "upper_arm"), ("calf", "calf"), ("neck", "neck")]
    if presentation == "female":
        zones.insert(1, ("bust", "bust"))
    calibration, shapes = [], {}
    for key, prefix in zones:
        start = measure(body, lm, key)
        supported = meas.get("supported_measurements", {}).get(key)
        if supported:
            default, low, high = supported["def"], supported["min"], supported["max"]
        else:
            default, low, high = start, start * 0.91, start * 1.11
        for suffix, limit in (("expand", high), ("contract", low)):
            target, k = start + (limit - default), 1 + (limit - default) / start
            for _ in range(6):
                pos = deform(base, bones, body, lm, key, k)
                got = measure(Body(pos, tris), lm, key)
                if abs(got - target) < 0.15 or abs(got - start) < 0.05:
                    break
                k = 1 + (k - 1) * (target - start) / (got - start)
            name = f"{prefix}_{suffix}"
            add_key(obj, name, pos)
            shapes[name] = pos
            half = measure(Body((base + pos) / 2, tris), lm, key)
            calibration.append({"morph_target_name": name, "measurement_type": key, "unit": "cm",
                                "default_value": round(default, 1),
                                "minimum_value": round(default if suffix == "expand" else low, 1),
                                "maximum_value": round(high if suffix == "expand" else default, 1),
                                "calibration_data": {"mesh_cm_at_weight": {"0": round(start, 2), "0.5": round(half, 2), "1": round(got, 2)},
                                                     "target_cm_at_1": round(target, 2), "error_cm": round(got - target, 2)}})

    # Shoulder width: move the arms and shoulder line sideways by half the change each.
    supported = meas.get("supported_measurements", {}).get("shoulder")
    step = (supported["max"] - supported["def"]) / 200.0 if supported else 0.0175
    arms = arm_mask(base, tris, lm)
    x, z = base[:, 0], base[:, 2]
    ramp = np.clip((z - lm["chest"]) / (lm["neck_base"] - 0.06 - lm["chest"]), 0, 1)
    ramp *= np.clip((np.abs(x) - 0.06) / 0.1, 0, 1) * np.clip((lm["neck_z"] - z) / 0.05, 0, 1)
    weight = np.where(arms, 1.0, ramp)
    for name, sign in (("shoulder_widen", 1), ("shoulder_narrow", -1)):
        shift = np.zeros_like(base)
        shift[:, 0] = np.sign(x) * sign * step * weight
        pos = base + smooth(shift, tris)
        add_key(obj, name, pos)
        shapes[name] = pos

    # Abdomen: front of the torso only.
    z0 = lm["waist"] - 0.05 * lm["T"]
    middle = body.off_arms(lm).torso(z0)["centre"][1]
    front = np.clip((middle - base[:, 1]) / 0.05, 0, 1) * ~arms
    w = bump(z - z0, 0.2 * lm["T"]) * bump(x, 0.16) * front
    for name, depth in (("abdomen_expand", 0.035), ("abdomen_contract", -0.02)):
        shift = np.zeros_like(base)
        shift[:, 1] = -depth * w
        pos = base + smooth(shift, tris, 30)
        add_key(obj, name, pos)
        shapes[name] = pos

    report["calibration_worst_error_cm"] = max(abs(c["calibration_data"]["error_cm"]) for c in calibration)
    return calibration, base, shapes, tris


def crossings(positions, tris):
    """Pairs of triangles that cut through each other without sharing a corner."""
    tree = BVHTree.FromPolygons([tuple(p) for p in positions], [tuple(int(i) for i in t) for t in tris])
    return sum(1 for a, b in tree.overlap(tree) if a < b and not set(tris[a]) & set(tris[b]))


def validate_combinations(base, shapes, tris, report):
    combos = {"all_expand": [n for n in shapes if n.endswith(("expand", "widen"))],
              "all_contract": [n for n in shapes if n.endswith(("contract", "narrow"))],
              "big_waist_small_hip": [n for n in ("waist_expand", "abdomen_expand", "hip_contract", "thigh_contract") if n in shapes]}
    start = crossings(base, tris)
    result = {"basis": start}
    for label, names in combos.items():
        mixed = base + sum(shapes[n] - base for n in names)
        result[label] = crossings(mixed, tris)
    report["self_intersecting_pairs"] = result
    report.setdefault("needs_review", []).extend(f"self-intersections: {k}" for k, v in result.items() if v > start + 25)


# ---------------------------------------------------------------- output
def export_glb(obj, rig_obj, path):
    select([obj, rig_obj], active=rig_obj)
    bpy.ops.export_scene.gltf(filepath=str(path), export_format="GLB", use_selection=True, export_yup=True,
                              export_morph=True, export_morph_normal=False, export_skins=True,
                              export_animations=False)


def thumbnail(obj, H, path):
    scene = bpy.context.scene
    cam_data = bpy.data.cameras.new("cam")
    cam_data.type, cam_data.ortho_scale = "ORTHO", H * 1.1
    cam = bpy.data.objects.new("cam", cam_data)
    cam.location, cam.rotation_euler = (0, -4, H / 2), (math.pi / 2, 0, 0)
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy, sun.rotation_euler = 3.0, (math.radians(50), 0, math.radians(25))
    for o in (cam, sun):
        scene.collection.objects.link(o)
    scene.world = bpy.data.worlds.new("w")
    scene.camera = cam
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 12
    scene.render.resolution_x, scene.render.resolution_y = 400, 640
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "WEBP"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)


def main():
    a = args_from_cli()
    meas = json.loads(Path(a.measurements).read_text()) if a.measurements else {}
    out = Path(a.out).resolve() / "humanoids" / a.presentation / a.code / a.version
    out.mkdir(parents=True, exist_ok=True)
    H = a.height / 100.0
    report = {"code": a.code, "input": Path(a.input).name, "lods": {}}

    obj = load(Path(a.input).resolve())
    normalise(obj, a.height, report)
    cleanup(obj, report)
    compact_materials(obj, report)
    full = Body(coords(obj.data), triangles(obj.data))
    lm = landmarks(full, H, a.inseam, a.presentation,
                   meas.get("default_measurements", {}).get("inseam"), report)
    keys = ["neck", "chest", "underbust", "waist", "hip", "thigh", "calf", "ankle", "upperArm", "forearm", "wrist"]
    if a.presentation == "female":
        keys.insert(2, "bust")
    measured = {k: round(v, 1) for k in keys if (v := measure(full, lm, k))}
    measured.update(height=a.height, inseam=round(lm["crotch"] * 100, 1))
    report["measured_cm"] = measured
    defaults = meas.get("default_measurements", {})
    report["difference_from_template_cm"] = {k: round(v - defaults[k], 1) for k, v in measured.items() if k in defaults}

    if "inseam_detection" in report:
        report.setdefault("needs_review", []).append("inseam landmark")
    source = obj.data.copy()
    for index, (name, budget) in enumerate(LODS):
        for o in list(bpy.data.objects):
            bpy.data.objects.remove(o)
        mesh = source.copy()
        obj = bpy.data.objects.new("body", mesh)
        bpy.context.scene.collection.objects.link(obj)
        count = decimate(obj, budget, lm["neck_z"])
        ensure_uv(obj)
        for polygon in obj.data.polygons:
            polygon.use_smooth = True
        rig_report = {}
        rig_obj = rig(obj, lm, H, rig_report)
        calibration, base, shapes, tris = shape_keys(obj, lm, meas, a.presentation, rig_report)
        if index == 0:
            validate_combinations(base, shapes, tris, report)
            (out / "morph-targets.json").write_text(json.dumps(calibration, indent=2))
        export_glb(obj, rig_obj, out / f"{name}.glb")
        report["lods"][name] = dict(rig_report, triangles=count, bytes=(out / f"{name}.glb").stat().st_size)
        if rig_report["calibration_worst_error_cm"] > 0.5:
            report.setdefault("needs_review", []).append(f"calibration did not converge: {name}")

    (out / "measurements.json").write_text(json.dumps(dict(meas, code=a.code, version=a.version, unit="cm",
                                                          measured_on_mesh=measured), indent=2))
    if not a.no_thumbnail:
        for o in bpy.data.objects:
            if o.type == "MESH":
                o.show_only_shape_key = False
        thumbnail(obj, H, out / "thumbnail.webp")
    (out / "report.json").write_text(json.dumps(report, indent=2))
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
