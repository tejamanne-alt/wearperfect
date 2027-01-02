# WearPerfect: notes for Claude Code

A virtual fitting room: pick or set a body, try clothes on a 3D figure, see whether they fit.
Plain HTML, CSS and JavaScript with no build step, and three.js r128 from jsDelivr. See
`README.md` for the features and what has been tested.

## Run and check
    npm install                 # three 0.128, used by the browser tests
    npm start                   # http://localhost:8080, with /api/shop (tools/serve.js)
    npm test                    # logic checks
    pip install -r requirements.txt && python3 -m playwright install chromium
    npm run test:ui             # browser walk-through; screenshots go to /tmp/wearperfect-shots
    python3 tests/ui.py web 390 # only some parts; parts can run at the same time

Set `CHROME` to use a particular browser and `THREE_DIR` to use another copy of three.
Database checks need a throwaway local Postgres; the command is in `README.md`.

After a visual change, look at the screenshots at phone and desktop widths, in both themes.
The automated checks do not judge how the figure looks.

## Where things are
| Path | What it holds |
|---|---|
| `js/body.js` | Body types (`ROWS`), measurement ranges, proportion rules, code-drawn mannequins |
| `js/figure.js` | Reshapes the two real figures to any body type or slider value |
| `js/fit.js` | Garment size charts, fit verdicts, and how spare cloth hangs |
| `js/clothes.js` | Cloths, kinds of clothing, and clothes people add: checking, guessing, reading a pasted chart |
| `js/product.js` | A shop's words to clothes: finds the link, kind, cloth, colour, name, price |
| `js/photo.js` | A photo to cloth: guesses the dots, cuts the garment out, keeps photos in the browser |
| `api/shop.js`, `api/_lib/` | The server function that reads one product page or photo; the only server code |
| `js/tailor.js` | Cuts the clothes for the real figures: shape, collars, cuffs, bands, buttons |
| `js/drape.js` | Lets the cut clothes fall: weight, folds, what holds them. Plain numbers, no three.js |
| `js/fabric.js` | Draws the cloth: weave, creases, seams, pockets |
| `js/scene.js` | three.js stage, garments on the figure, measuring tape |
| `js/app.js` | Screen, state and saved looks |
| `js/extras.js`, `js/glbcheck.js` | Accessories; GLB asset checker |
| `models/` | What the app loads: mesh, colour, normal and skin mask for each figure |
| `assets/humanoids/` | Inputs for `models/`: the prepared male and female "Medium" GLBs and their measurements |
| `tools/`, `blender/`, `supabase/` | Asset pipeline, seed generator, database schema |

## How the figures work
There are only two meshes. Every body type and every Fine settings slider is made from them in
`js/figure.js`: lengths are stretched in bands, girths scaled per height and per limb, and the
displacement is smoothed. Medium (`HUM_M_02`, `HUM_F_02`) at default values is the untouched mesh.
`CALIBRATION` in that file corrects each girth for the pull of its neighbours.

## How the clothes work
On the real figures a garment is the figure's own skin, moved out to the size on the chart, smoothed,
and cut along drawn lines (`js/tailor.js`). Below the chest or the thigh it is a hanging tube. Skin
well inside the clothes is not drawn (`WP.tucked`), so it cannot show through. If a garment is too
small, the front stands open by the centimetres that are missing. The code-drawn mannequins still use
the simple shapes in `js/fit.js`.

`kind` says how a garment is cut, `cloth` how it behaves; both are data in `js/clothes.js`. Room needed is the
kind's room, less for stretch, more for thick cloth (`WP.roomFor`). Spare cloth is shared between the outline
and the folds by softness (`WP.hang`), and `useUp` then makes the folds just deep enough, so the cloth drawn
always equals the chart. Worn order is bottom, top or dress, then `outer`: each layer gets the outline of the
one inside it, and `WP.underneath` leaves out what is covered.

Then the clothes fall (`js/drape.js`, called by `drop` in `js/fit.js`). `cutTop`, `cutSkirt` and `cutJeans` also return
`cloth`: the whole garment as one joined sheet (`oneCloth`, tidied by `tidy` and `mend`), with what holds it (`hold`) and how
long its threads are (`length`). `WP.fall` gives every point weight, and `WP.carry` moves the drawn pieces along with the
sheet. The sheet must stay whole: a flipped or torn triangle there shows as a tear. Lengths come from the chart and may not
stretch: `rope` ties each point to where the cloth is held, and half the way over a chest or belly is taken off below
(`hangs`), so hems end where the chart says. Nothing may ever make cloth longer to fit. `inOrder` keeps folds from
running through each other, `span` lets a skirt hang from leg to leg, `floor` rests a trouser leg on the shoe.
The type of cloth steers it: `soft` and `thick` the folds, `slip` how well it holds on, `crease` how worn it looks (also in
`js/fabric.js`). `over` is what is worn underneath. Clothes that stand open (`cloth: null`) and the small pictures
(`fall: false`) do not fall. Results are kept (`lain`), so the same clothes on the same body cost nothing the second time.
The same input must always give the same folds: no random numbers.

A garment someone adds is a plain record (`g.own`) that goes through `WP.cleanSpec` every time it is read, because
it may come from storage or a shared look. Its `guessed` measurements are drawn but never judged. List its sizes with
`WP.sizesOf`, never with `Object.keys`, which puts size 00 after 16.

A pasted chart goes through two steps. `WP.readChart` finds the numbers as written and never changes them; when a heading
appears twice, the plainest name wins. `sizeNames` joins a second line of names when the first holds the same name twice;
what still cannot be told apart is in `lost`, and the form says so. `WP.fromChart` turns them into cm and all the way round, one place at a time
against its neighbours, and returns what it changed (`other`, `sleeve`) and what the person must answer (`person`,
`short`, `falls`). `asIs` skips all that for a chart opened again with "Change", because those numbers were settled before.
The unit is worked out (`readUnits`) on a paste, not while someone types. The paste shortcut of a phone keyboard sends no paste
event, only typing, so `typed` takes two lines or two numbers that arrive at once (`putIn`) for a paste. Undo does not count.
A sweater's ribbed bottom edge opens up much further than its cloth (`give`).

## How a product link works
`GET /api/shop?page=` gives the facts of one page, `?photo=` one picture; errors are `{problem: code}`, and `js/app.js` has
a plain sentence for each. It is public, so keep its limits (`api/_lib/web.js`): https on the usual port only, every
redirect checked again, the address looked up once and refused if it is private, size, time and number of calls
capped. It reads robots.txt first and obeys it. NEVER work around a shop that refuses: no browser's name, no proxy, no
copy from elsewhere. Its public name is `ProductLinkReader`; do not put the owner's or the app's name in it.

`WP.mixOf` reads only what shows on the outside: lining, trims, pockets and filling are left out. Among several size tables the
clothes' own wins over one of people (`takeCharts`). When another link is read, `dropPhotos` takes the last shop's photos off the figure.
`WP.readProduct` says only what it found (`said`), and the form marks each answer with where it came from. Text from a
shop is untrusted: it goes in with `textContent`. A garment record carries `shop`, `unsized`, `short` and `photo`, an id in
IndexedDB. Nothing is worn without its size chart (`needsChart`, `noChart`): something from a shop has only the chart to fill in, something at
home can also be measured. `unsized` is left on clothes kept from before that rule, and is used for the small picture that checks the dots; such
garments use the sizes `~0` to `~13`, which are only for drawing: never show or judge them.

`repeatOf` in `js/photo.js` looks for a check, stripe or print that repeats: it finds the step in each direction, follows it over
the cloth, straightens it, and averages all repeats to one clean `tile` (`size` and `at` in cm). When it is sure, there is no
`side` at all and the tile covers everything, collar and cuffs too. When in doubt it must say no: a wrong repeat is worse than none.

`WP.guessDots` finds the garment, `WP.cutPhoto` flattens it. `side` is laid on the front or back of the garment, `tile` on
everything else; legs use only `tile`. It must never take a face or an arm for clothes, for any skin: `skin` and the tests in
`tests/product.test.js` cover very light to very dark. `joined` closes the thin lines and button strips that part a garment,
`hemOf` ends it where the mix of colours changes for good, and `wallOf` (shared by both) knows the wall. `printedOf` tells a brown
print from skin of the same colours: a print is rough over a wide area (`ROUGH`), skin is smooth. What the dots are for is written
under the photo (`#dotHelp` in `js/app.js`); keep it in step with the dots. What a photo says about the
cut comes from `WP.cutFrom`: `short` and `seen` (cm, in size M) in the record, always weaker than a number, the shop's words or the
person's choice. Raise `WP.PHOTO_RULES` when the cutting changes: photos kept earlier are then cut again on the next visit, and
dots on a far too small piece are guessed again unless the person moved them. Real people's photos never go into this repository; tests draw their own.

## How the screen works
While clothes are being added, `outfitNow()` puts the draft on the figure as `own_trial`; it is never saved.
`render()` in `js/app.js` draws the panels again from `state`; `refreshers` run while a slider moves.
On a phone (700 px and under) `main` is one column: the header scrolls away, the picture and the tabs
stick to the top, and `main[data-tab]` hides what does not belong to the open tab. "Bigger" puts
`.big` on `main`, which makes `#viewer` cover the screen. `lastVisit()` checks everything it reads back
from the browser, because it may be old or damaged. `setPlain()` in `js/scene.js` turns the body into
the plain mannequin of "Tight spots".

## Rebuilding the figures
To rebuild `models/` from `assets/` (the output is identical to what is committed):

    python3 -I tools/make_web_figures.py male assets/humanoids/male/model_lod1.glb \
        assets/humanoids/male/measurements.json models

Repeat for `female`. If a mesh changes, run `node tools/calibrate_figures.js` and copy the new
gains into `CALIBRATION`. It prints gains only; the `bend` values were tuned by hand.
The raw Meshy FBX exports are not in this repository. The owner has them.

After changing body type values in `js/body.js`, regenerate the seed file:

    node tools/make_seed.js > supabase/002_seed_templates.sql

## Rules from the owner
- Work on the `main` branch: commit there, not on a separate branch.
- Easy enough for someone with little schooling. Plain words, obvious buttons, no clutter.
- Two tabs, Body and Clothes, pinned at the top of the left panel.
- "Does it fit?" lives in the middle panel, next to the figure.
- Clothes and accessories are tiles with same-sized pictures; size, fit and on/off sit in the tile.
- A clean "You're wearing" section. "Try on" and "My looks" centred in the header.
- Light theme by default with a switch to dark. A bit of colour, never gold. Crisp and clean, in
  the manner of Tailwind's Catalyst demo. Write our own components: Catalyst UI Kit is a paid
  product, and none of its code belongs in this repository.
- Never put an employer or company affiliation in code, content, commits or marketing.
- The SQL in `supabase/` has never been run on a real project. Ask before applying anything.
- This repository is public. Never commit keys, tokens or personal details.
- Garments never enlarge to fit a body. A shortfall under 1 cm reads "A bit tight".
- A size chart is a must for every product. Without one the app does not accept it.
- Clothes must hang naturally, as in real life, by the numbers on their size chart.

## State at handoff (1 January 2027)
Logic checks, the browser walk-through and the database checks pass. Every body type gets a size
in every garment and recommends itself from its own height and weight. All figures are drawn at
one scale (`FRAME_HEIGHT` in `js/scene.js`), so height differences show. Not yet tried on a real
iPhone, though that is what the owner mostly uses.

The owner also has a private copy hosted as a Claude artifact, last brought up to date on 1 January 2027 (`fe7cfac`). Changes
here do not reach it by themselves: publish `index.html`, `css`, `fonts`, `js` and `models` over it, when the owner asks. Shop links
cannot be read there, and clothes someone adds last until the page is closed unless they are in a saved look.
Outside that host, saved looks stay in the browser and the shared staff library is unavailable.
Photo works everywhere: phones open the share sheet (Save Image), computers download the picture.

When a phone takes the graphics memory back, three.js restores itself but draws nothing, so `js/scene.js` draws on
`webglcontextrestored`, and also when the page is shown again. If the memory stays away, a button reloads the page.

## Known issues
- After a slider stops, cutting the clothes again and letting them fall takes about 0.4 s for each garment (more on a slow phone). While it
  moves, the clothes already cut follow the skin (`WP.follower`), about 8 ms a step. With a jacket over a shirt
  and trousers it takes more than a second.
- When a top is so small that it stands open over trousers, a few specks of skin show under the trouser band.

## Online
https://wearperfect.vercel.app is the Vercel project `wearperfect` (team `astralumen`). It is NOT linked to
this repository yet, because Vercel's GitHub app is not installed on the owner's GitHub account. Until it is, a
push does not update the site: each deployment is a small build script that downloads one commit from
GitHub and keeps `index.html`, `css`, `js`, `fonts` and `models`. Since the product link it must also
carry the page reader: the script writes `.vercel/output` itself (`config.json` with `{"version":3,"routes":[{"handle":"filesystem"}]}`,
the site in `static/`, and `functions/api/shop.func/` with the folder `api` and a `.vc-config.json`: runtime `nodejs22.x`, handler
`api/shop.js`, launcherType `Nodejs`, maxDuration 20). Without it the site works, but says it cannot read links. Once linked, a push to `main` updates it, and
`vercel.json` and `.vercelignore` do the same job. The app itself has no build step.

## Not done
See "Not done" in `README.md`.
