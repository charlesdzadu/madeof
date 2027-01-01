# Made of

See it made of anything. Turn a photo, or whatever your camera sees, into a material for a 3D bag, then place the bag on your own table.

Live: https://madeof.dzadu.dev

## What it does

- **Six bags.** Canvas tote, drawstring bucket, flap backpack, weekender, quilted chain bag and half-moon bag. Materials you picked follow you from one bag to the next.
- **Four parts each.** For example the body, flap, straps and pocket of the backpack. Each takes its own material, color, print size and surface. Tap a part to change it.
- **Any photo or the live camera.** Frame a photo, or point your camera and watch the part change live.
- **Repeat finder.** The page finds where a pattern repeats and joins the edges, so most printed fabrics cover the bag without visible squares.
- **In your room.** iPhone uses Apple's AR viewer (from Safari, Chrome, Edge, Firefox or DuckDuckGo), Android uses Chrome's AR mode. On a computer, a QR code opens the same design on your phone. Uploaded photos are not included in that code.
- **Private.** Photos and video are processed in the browser and never sent anywhere.

The bags are our own models, made in Blender with simulated cloth. The built-in prints are invented.

## Known limits

Illustrative preview only: color and print size are approximate. The photo should show each repeat about 1.5 times or more. A fabric with no repeat, such as one large motif, gets a soft blend at the joints. The print breaks at the side seams.

## Run it locally

```bash
npm install
npm run dev
```

Then open http://localhost:5173 (browsers only allow the camera on localhost or HTTPS). Run `npm test` to check the repeat finder, shared designs, print stretching and material separation.

## Rebuild the bags

The finished models are in `public/models/`. For the tote, run `build()` from `blender/build.py` in Blender 5.3, then `export()` from `blender/export_web.py`.

The other five come from `blender/five_bags.py`, without opening Blender's window:

```bash
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python blender/build_five.py -- bucket backpack weekender quilted moon --export
```
