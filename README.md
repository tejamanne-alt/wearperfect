# WearPerfect fitting room

A working prototype of the Meshy-based humanoid architecture, plus the database and asset pipeline.

## What is here
- `index.html`, `css/`, `js/`: the app. All twelve bodies, and every slider under Fine settings, are
  made from two textured Meshy-derived figures in `models/`. `js/figure.js` stretches their lengths,
  scales each girth and smooths the difference over the surface. The two "Medium" bodies
  (HUM_M_02, HUM_F_02) are the figures untouched. The calibration gains in that file were worked out
  from these two meshes and need redoing for new ones. A figure keeps its own face and hair, so only
  skin colour can be changed on it. The code-drawn mannequins appear only if a model fails to load.
  `tools/make_web_figures.py` turns a `model_lod1.glb` and its measurements into those files.
  One screen. The left panel has two tabs, pinned at the top while the list scrolls: Body (six body
  pictures, or "I know my size") and Clothes (one tile per row, each with a same-sized picture, its fit,
  a Try on / Take off button and, for clothes, one row of sizes with a green star on the best one).
  "I know my size" takes feet and inches or centimetres, with the tape on the figure showing where to
  measure. Height and weight are enough: the sizes left out are guessed, and the app says so. The guess
  is weakest for strong and curvy bodies, by about 10 cm.
  The middle panel answers "does it fit?": the views My clothes, Tight spots and Measure on the
  figure, one plain answer with what to do about it and a "best size" button on it, and below it how
  you like clothes to sit and a side-by-side comparison. Tight spots shows a plain mannequin with only
  the clothes coloured, and names only the colours in use. The ruler in Measure follows inch or cm. A
  "You're wearing" list sums up everything on the figure, with its size, fit and a remove button, and
  "Take everything off" can be undone. On a phone the figure stays at the top with a Save button and
  Turn, Bigger and Photo beside it. Bigger fills the screen with the figure, and the phone's Back
  button closes it (drag turns, two fingers zoom).
  "Add your own clothes" takes any of thirteen kinds of clothing, a kurta among them, with its own sizes: one item measured with
  a tape (lying flat or all the way round, inch or cm), or a whole size chart pasted from a shop's page,
  of the clothes or of the people they are for. Then you pick what it is made of, out of fourteen cloths
  (`js/clothes.js`). The cloth decides how much room the garment needs, how far it can stretch, whether
  spare cloth stands out (leather) or falls into folds (silk), and how it looks. Only the chest or waist
  has to be filled in. On the figure the clothes really fall (`js/drape.js`): each is cut in the size on its chart, gets
  weight, slides down until the body or what is worn under it holds it, and what is spare lies in folds. How many and how
  deep depends on the cloth: silk flows, linen creases, denim and leather stand. A hem ends where the chart says, and trousers
  that are too long gather on the shoes. What is left out is guessed for the picture, shown grey in Tight spots, and never
  judged. Jackets and coats go over everything else.
  Shop charts come in many shapes, so the app reads both units in one cell (20.5" (52.0 cm)), parts of an inch,
  sizes across the top or down the side, and charts that mix flat and round places. A sleeve measured from the back of
  the neck is made shorter by half the shoulders, or left out. When two sizes share the same letters, both names are
  shown ("XL 12", "XL 14"), so no size is lost. It says what it did, and asks when only the person can know: when the
  numbers look like a person and not like clothes, when a sleeve could be a short one measured from the neck or a longer
  one measured from the shoulder, or when a size is smaller than the one before. The clothes stay in the browser
  (`wearperfect.own`), and a saved look carries its own copy.
  A product link can fill that form in. The app's own small server function (`api/shop.js`) reads the one page, as the
  plainly named `ProductLinkReader`, and gives back the name, brand, price, cloth, colour, details, sizes, size tables
  and photos (`js/product.js` turns the words into a kind, a cloth and a colour). Every answer is marked "From the shop",
  "From the link" or "A guess", and can be corrected before the garment is added. It first reads the shop's robots.txt
  and keeps to it: when a shop does not let apps read its pages, the app says so and does not try another way. Then the
  person adds the photos or screenshots, and pastes the words and the size table; the same steps follow. Without a
  size table nothing is put on: the form says so at once, and asks for the table (pasted or typed; the line of one's own
  size is enough). Clothes kept from before this rule stay in the list, and can be worn once their table is added.
  A photo puts the real cloth, colour and print on the figure (`js/photo.js`). The app guesses which photo is the front
  and which the back, and where the garment is in it; five dots can be dragged to correct that, and a short text under the photo says what each dot is for. From a photo of trousers
  only the cloth is taken. A check, a stripe or a print that repeats is read from the whole garment as one clean piece, in its
  true size, and laid on everything, collar and cuffs too; so no arm, button or fold of the photo comes along. A collar, cuffs and bands of another plain colour keep that colour. Bare arms in the photo mean
  short sleeves, and a photo from head to toe says how long the clothes are; both are only guesses for what nobody gave a
  number for, and "Sleeves: Long or Short" can be changed in the form. On a computer the figure wears
  the new clothes while the form is open, marked "Not saved yet"; on a phone a small picture shows them. Photos kept by an earlier version are cut again on the next visit. Photos are cut in the browser and kept there (`wearperfect`, a small IndexedDB); photos from
  the phone are never sent anywhere.
  Cap, sunglasses, shoes and watch (`js/extras.js`) are for looks only: their size is not checked.
  Skin, hair and fine measurement sliders are folded away in the Body tab; the library, GLB checker and
  downloads are behind "For shop staff" in the footer. "My looks" keeps saved outfits, each pictured
  on its own body. As an ordinary web page the app also keeps the last body, sizes and clothes in the
  browser (`wearperfect.visit`), so opening the page again carries on where it was. On a device that
  several people share, the next person sees the last one's sizes: picking another body changes the
  figure, but the numbers stay in the "I know my size" boxes until they are typed over.
  Light theme by default; the header button switches to dark and the choice is remembered in the
  browser (`data-skin` on the root; colours are tokens at the top of `css/app.css`).
  The look is a plain application shell: a grey surround, one white panel split by hairlines,
  near-black main actions, soft tinted fit badges and the Inter typeface (`fonts/`). The components
  are hand-written CSS; no UI kit is included.
- `supabase/`: `001_avatars_schema.sql` (tables, access rules, storage buckets), then
  `002_seed_templates.sql` (the 12 templates as drafts).
- `blender/prepare_humanoid.py`: raw Meshy export to rigged, calibrated, LOD GLB files.
- `tools/export_dev_glb.js`: development stand-in GLBs in the storage layout.
- `assets/humanoids/`: the two prepared figures that `models/` is built from.
- `CLAUDE.md`: how the code fits together and the rules to keep when changing it.
- `tests/`: logic checks and database access-rule checks.

## Commands
    npm install
    npm start                  # http://localhost:8080, with the page reader
    npm test                   # logic checks
    npm run test:ui            # browser walk-through; needs `pip install -r requirements.txt` and Chrome or Chromium
    node tools/calibrate_figures.js
    node tools/export_dev_glb.js dist
    blender -b -P blender/prepare_humanoid.py -- --input raw.glb --code HUM_M_02 \
        --presentation male --height 175 --out dist

Database checks, on a throwaway plain Postgres only, never on a Supabase project:
    cd tests && psql -v ON_ERROR_STOP=1 -q -f supabase_stubs.sql -f ../supabase/001_avatars_schema.sql \
        -f ../supabase/002_seed_templates.sql -f supabase_test.sql

## Tested so far
- The browser walk-through passes in headless Chrome, at widths from 360 to 1440 px (the Measure view also at 320), with a stand-in
  for the artifact database and downloads, and as an ordinary web page without them. It has not been tried by real first-time users.
- Product links: on 1 January 2027 the page reader was tried from a private test copy on Vercel. It read products of
  Snitch, Fabindia, Everlane and Allbirds: name, price, photos and sizes each time, and a size table at Fabindia and for
  one Everlane dress. Myntra's robots.txt refuses it, and so did Gant (India) from the developer's computer: for those the
  photos and words have to be added by hand. The same day it went online, and a Fabindia kurta was added on the real site
  in headless Chrome, from the link to the figure.
- Photos were tried on 49 product photos of ten garments from those four shops, never stored here. In the 34 looked at one
  by one the clothes were found each time, once with the neck too high. All six photos from behind were told from the
  fronts; two close-ups were taken for a back, so the app uses a back only when it also shows the whole garment well. A
  cropped photo with crossed arms once won over the whole front; a shape far too short for its kind now counts for little. A
  green shirt with a white print, a plain strip of buttons and white trousers was added by the owner and came out wrong: a giant
  print on long sleeves. It is now found whole, and the other 49 photos were compared before and after: none got worse. The
  tests draw their own photos, with people from very light to very dark skin.
- Clothes that fall: every garment of the app was tried on every body type it is made for. Hems end within 1.1 cm of the size
  chart, no cloth is added, and nothing goes through the skin except a little where thighs touch. Silk, viscose, cotton, linen,
  polyester, denim and leather each fold in their own way, softest to stiffest. How natural it looks was judged by eye, on
  pictures from three sides, not against photos of real people in the same clothes.
- Database checks pass on Postgres 16 with stand-ins for Supabase auth and storage. Not run on Supabase.
- The Blender script was run (bpy 5.3) on a textured male and female Meshy export and on the
  development mannequins. On the Meshy pair the files pass the in-app checker apart from the
  compression warning. Its report still asks a person to check the inseam landmark (touching thighs)
  and self-intersections with every size at its limit at once. The male mannequin's neck does not
  calibrate.

## Not done
- Retopology and weight-paint review. Separate sculpted models for each body type.
- The figures and their clothes have not been tried on a real iPhone. That the figure comes back after the phone took the
  graphics memory away was checked in Chrome only, by taking it away on purpose.
- Clothes fall on a figure that stands still: nothing moves when it turns, and cloth is only kept from running through
  itself where it hangs round the body. Clothes too small to close are shown as they were cut, standing open.
- Real size charts for the clothes that come with the app. The ones in `js/fit.js` are generic samples,
  and the app says so. Replace them with a shop's chart of the clothes themselves (measured flat, not body
  sizes). Until then a chart can be pasted under "Add your own clothes".
- A photo changes the cloth, not the cut: there are no hoods, lapels, pleats or trims, and one neckline for each kind.
  Collars and cuffs are one plain colour, or made of the same cloth. Without a pattern that repeats, sleeves show a piece of the cloth, mirrored, so a large print does not run on
  from the front. Without a photo of the back, a
  piece of the front's cloth is repeated there, without a print that is only on the front. The sides, which no photo shows, are filled in. An arm that reaches in
  front of the clothes is filled with cloth; hands held before the middle, hair or a bag can still show, and a person who stands turned away hides part of a print. On trousers the pockets
  and seams are drawn, not taken from the photo. Colours are only as true as the shop's light.
- Jeans are drawn with straight legs until their leg opening is known. The stretch and softness of each cloth are typical
  values, not measured on real fabric.
- In the app: other languages (the words are English only), LOD switching, mesh and texture compression, device detection.
- Garment morph targets. Drive them from size and stretch, never from the body's morph weights,
  or garments would grow to fit, which breaks the "never auto-enlarge" requirement.
- The morph name list in the spec has nothing for forearm, wrist, underbust, back width, ankle,
  posture or shoulder slope.
