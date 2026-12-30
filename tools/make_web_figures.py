#!/usr/bin/env python3
"""Turn a prepared humanoid GLB into what the web app loads:
   models/<name>.json       geometry, arm labels and landmarks
   models/<name>-color.jpg  skin and base clothing
   models/<name>-normal.jpg surface detail
   models/<name>-skin.jpg   where the skin is, so that its tone can be changed

   python3 -I tools/make_web_figures.py male dist/.../model_lod1.glb measurements.json models
"""
import io
import base64
import json
import struct
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

COMPONENT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
WIDTH = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}


def read_glb(path):
    b = Path(path).read_bytes()
    n = struct.unpack("<I", b[12:16])[0]
    j = json.loads(b[20:20 + n])
    return j, b[28 + n:]


def view_bytes(j, data, i):
    v = j["bufferViews"][i]
    return data[v.get("byteOffset", 0):v.get("byteOffset", 0) + v["byteLength"]]


def accessor(j, data, i):
    a = j["accessors"][i]
    kind, width, count = COMPONENT[a["componentType"]], WIDTH[a["type"]], a["count"]
    if "bufferView" in a:
        v = j["bufferViews"][a["bufferView"]]
        start = v.get("byteOffset", 0) + a.get("byteOffset", 0)
        size = kind().itemsize * width
        stride = v.get("byteStride", size)
        raw = np.frombuffer(data, np.uint8, stride * (count - 1) + size, start)
        out = np.stack([raw[i::stride] for i in range(size)], 1)[:count] if stride != size else raw.reshape(count, size)
        out = np.frombuffer(out.tobytes(), kind).reshape(count, width).copy()
    else:
        out = np.zeros((count, width), kind)
    if "sparse" in a:
        s = a["sparse"]
        idx = np.frombuffer(view_bytes(j, data, s["indices"]["bufferView"]), COMPONENT[s["indices"]["componentType"]], s["count"], s["indices"].get("byteOffset", 0))
        val = np.frombuffer(view_bytes(j, data, s["values"]["bufferView"]), kind, s["count"] * width, s["values"].get("byteOffset", 0))
        out[idx] = val.reshape(s["count"], width)
    return out


def connected(count, a, b):
    label = np.arange(count)
    while True:
        before = label.copy()
        low = np.minimum(label[a], label[b])
        np.minimum.at(label, a, low)
        np.minimum.at(label, b, low)
        label = label[label]
        if np.array_equal(label, before):
            return label


def hull(points):
    """Convex hull of 2D points, anticlockwise."""
    p = sorted(map(tuple, np.round(points, 4)))
    if len(p) < 3:
        return np.array(p)

    def half(seq):
        out = []
        for q in seq:
            while len(out) > 1 and (out[-1][0] - out[-2][0]) * (q[1] - out[-2][1]) - (out[-1][1] - out[-2][1]) * (q[0] - out[-2][0]) <= 0:
                out.pop()
            out.append(q)
        return out[:-1]

    return np.array(half(p) + half(p[::-1]))


def perimeter(h):
    return float(np.linalg.norm(h - np.roll(h, -1, axis=0), axis=1).sum()) if len(h) > 1 else 0.0


def cut(pos, tris, y):
    """Points where the triangle edges cross the height y, as x and z."""
    out = []
    for a, b in ((0, 1), (1, 2), (2, 0)):
        p, q = pos[tris[:, a]], pos[tris[:, b]]
        hit = (p[:, 1] - y) * (q[:, 1] - y) < 0
        t = ((y - p[hit, 1]) / (q[hit, 1] - p[hit, 1]))[:, None]
        out.append((p[hit] + (q[hit] - p[hit]) * t)[:, [0, 2]])
    return np.concatenate(out)


def analyse(pos, tris, meas):
    """Landmarks of an A-posed figure, y up, in centimetres."""
    n = len(pos)
    H = float(pos[:, 1].max())
    a, b = tris.ravel(), tris[:, [1, 2, 0]].ravel()
    foot, left, right = np.argmin(pos[:, 1]), np.argmax(pos[:, 0]), np.argmin(pos[:, 0])

    def pieces(keep):
        t = tris[keep[tris].all(axis=1)]
        label = connected(n, t.ravel(), t[:, [1, 2, 0]].ravel())
        label[~keep] = -1
        return label

    necks = [(perimeter(hull(cut(pos, tris, y))), y) for y in np.arange(0.83 * H, 0.89 * H, 0.4)]
    neck = float(min(necks)[1])
    neck_base = neck - 0.03 * H
    middle = pos[(np.abs(pos[:, 0]) < 0.6) & (pos[:, 1] > 0.3 * H)]
    crotch = float(middle[:, 1].min())
    if abs(crotch - meas["inseam"]) > 4:
        crotch = float(meas["inseam"])
    T = neck_base - crotch

    def hanging(y):
        label = pieces(pos[:, 1] < y)
        ok = label[left] >= 0 and label[right] >= 0 and label[foot] not in (label[left], label[right])
        return label if ok else None

    low, high = crotch + 0.3 * T, neck_base
    assert hanging(low) is not None, "arms are not clear of the body"
    for _ in range(12):
        mid = (low + high) / 2
        low, high = (mid, high) if hanging(mid) is not None else (low, mid)
    armpit = float(low)
    label = hanging(armpit)
    trunk = pos[(label == label[foot]) & (pos[:, 1] > armpit - 2)]
    armpit_x = float((trunk[:, 0].max() - trunk[:, 0].min()) / 2)

    below = pieces(pos[:, 1] < armpit - 1.2)
    cap = (pos[:, 1] >= armpit - 1.2) & (pos[:, 1] < neck_base) & (np.abs(pos[:, 0]) > armpit_x)
    part = np.zeros(n, np.uint8)
    paths = {}
    for side, tip, code in ((1, left, 1), (-1, right, 2)):
        hang = below == below[tip]
        mask = hang | (cap & (pos[:, 0] * side > 0))
        part[mask] = code
        arm = pos[hang]
        centre = arm.mean(axis=0)
        axis = np.linalg.svd(arm - centre, full_matrices=False)[2][0]
        axis = -axis if axis[1] > 0 else axis
        along = (arm - centre) @ axis
        start, end = along.min(), along.max()

        def section(t):
            s = arm[np.abs((arm - centre) @ axis - t) < 0.9]
            return (s.max(axis=0) + s.min(axis=0)) / 2, float(np.linalg.norm(s - s.mean(axis=0), axis=1).mean())

        at = lambda f: start + (end - start) * f
        wrist_t = min((section(at(f))[1], at(f)) for f in np.arange(0.62, 0.86, 0.01))[1]
        wrist = section(wrist_t)[0]
        # A line through the middle of the upper arm, carried up to shoulder height.
        upper = np.array([section(at(f))[0] for f in np.arange(0.16, 0.44, 0.04)])
        fit = [np.polyfit(upper[:, 1], upper[:, k], 1) for k in (0, 2)]
        y = neck_base - 0.06 * H
        shoulder = np.array([np.polyval(fit[0], y), y, upper[:3, 2].mean()])
        elbow = section(((shoulder + wrist) / 2 - centre) @ axis)[0]
        paths["left" if side > 0 else "right"] = [np.round(v, 3).tolist() for v in (shoulder, elbow, wrist)]

    # The figure is symmetrical, so the two arm paths are averaged into one.
    mirror = np.array([-1, 1, 1])
    arm_path = (np.array(paths["left"]) + np.array(paths["right"]) * mirror) / 2
    body = tris[(part[tris] == 0).all(axis=1)]

    def search(lo, hi, pick):
        found = [(perimeter(hull(cut(pos, body, y))), float(y)) for y in np.arange(crotch + lo * T, crotch + hi * T, 0.6)]
        return pick(found)[1]

    hip, waist, chest = search(0.06, 0.24, max), search(0.30, 0.52, min), search(0.60, 0.70, max)
    return part, {"H": H, "neck": neck, "neckBase": neck_base, "crotch": crotch, "armpit": armpit, "armpitX": armpit_x,
                  "hip": hip, "waist": waist, "chest": chest, "arm": np.round(arm_path, 3).tolist()}


def main(name, glb, measurements, out):
    out = Path(out)
    out.mkdir(parents=True, exist_ok=True)
    j, data = read_glb(glb)
    prim = j["meshes"][0]["primitives"][0]
    pos = accessor(j, data, prim["attributes"]["POSITION"]).astype(float) * 100
    uv = accessor(j, data, prim["attributes"]["TEXCOORD_0"]).astype(float)
    idx = accessor(j, data, prim["indices"]).astype(int).ravel()
    tris = idx.reshape(-1, 3)

    # Vertices are split along texture seams. Weld them by position to treat the body as one surface.
    _, first, weld = np.unique(np.round(pos, 3), axis=0, return_index=True, return_inverse=True)
    weld = weld.ravel()
    welded, welded_tris = pos[first], weld[tris]
    meas = json.loads(Path(measurements).read_text())["default_measurements"]
    part, lm = analyse(welded, welded_tris, meas)

    assert len(pos) < 65535 and np.abs(pos).max() < 320
    assert uv.min() > -0.001 and uv.max() < 1.001
    blocks, chunks, offset = {}, [], 0

    def add(key, array):
        nonlocal offset
        raw = array.tobytes()
        blocks[key] = {"at": offset, "n": int(array.size), "type": array.dtype.name}
        raw += b"\0" * (-len(raw) % 4)
        chunks.append(raw)
        offset += len(raw)

    add("position", np.round(pos * 100).astype(np.int16))
    add("uv", np.round(np.clip(uv, 0, 1) * 65535).astype(np.uint16))
    add("index", idx.astype(np.uint16))
    add("weld", weld.astype(np.uint16))
    add("part", part[weld].astype(np.uint8))

    def image(ti):
        src = j["textures"][ti]["source"]
        return Image.open(io.BytesIO(view_bytes(j, data, j["images"][src]["bufferView"]))).convert("RGB")

    mat = j["materials"][0]
    colour = image(mat["pbrMetallicRoughness"]["baseColorTexture"]["index"])
    colour.save(out / f"{name}-color.jpg", quality=84, optimize=True)
    image(mat["normalTexture"]["index"]).resize((1024, 1024), Image.LANCZOS).save(out / f"{name}-normal.jpg", quality=88, optimize=True)

    rgb = np.asarray(colour.resize((1024, 1024), Image.LANCZOS)).astype(float)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    ramp = lambda v, lo, hi: np.clip((v - lo) / (hi - lo), 0, 1)
    # Skin is warm and not too dark; the grey base clothing has no colour and hair is near black.
    skin = ramp(r - b, 16, 34) * ramp(r - g, 6, 18) * ramp(r, 55, 100)
    base = np.median(rgb[skin > 0.95], axis=0)
    mask = Image.fromarray((skin * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.0))
    mask.resize((512, 512), Image.LANCZOS).save(out / f"{name}-skin.jpg", quality=90)

    header = {"v": len(pos), "triangles": len(tris), "blocks": blocks, "landmarks": lm,
              "skinTone": "#%02x%02x%02x" % tuple(int(round(v)) for v in base), "roughness": round(mat["pbrMetallicRoughness"].get("roughnessFactor", 0.7), 3)}
    head = json.dumps(header, separators=(",", ":")).encode()
    head += b" " * (-len(head) % 4)
    mesh = struct.pack("<I", len(head)) + head + b"".join(chunks)
    # binary sent as text: a static host then serves it to everyone, like the rest of the app
    (out / f"{name}.json").write_text(json.dumps({"mesh": base64.b64encode(mesh).decode()}))
    print(name, {k: (round(v, 1) if isinstance(v, float) else v) for k, v in lm.items() if k != "arm"}, header["skinTone"])
    print(json.dumps(lm["arm"]))
    print({p.name: p.stat().st_size for p in sorted(out.glob(f"{name}*"))})


if __name__ == "__main__":
    main(*sys.argv[1:])
