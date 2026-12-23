# How Slope Finder works

Developer notes on how the app turns elevation tiles into the colored slope map. This file is for the repository only. It is not published to the website. For the public explanation, see `dist/method.html`.

## Overview

Slope Finder is a static site. There is no server-side code. The browser downloads elevation tiles, decodes them into heights, scores every point against the slider settings and paints the result onto canvas tiles that Leaflet places on the map.

```
prepare.py ──► dist/z-x-y.png (elevation tiles)
                     │  fetched by the browser
                     ▼
           app.js grid layer: decode PNG ► Float32 heights (cached)
                     │
                     ▼
           model.js assess(): slope, aspect, relief ► score
                     │
                     ▼
           app.js paint(): hillshade, contours, FAA mask, colors ► canvas tile
```

## 1. Elevation tiles

`dist/` holds 418 PNG files named `zoom-x-y.png` at zoom levels 10, 11 and 12. They are data, not pictures.

- **Source.** USGS 3DEP 1 arc-second DEM (about 31 m north–south, 26 m east–west at 33° N). `prepare.py` resamples it with bilinear interpolation into Web Mercator tiles.
- **Encoding.** Each pixel stores one height in two color channels: `value = red × 256 + green`. Heights in meters are `(value − 1000) / 2`, a half-meter precision. A value of 0 means no data.
- **Blue channel.** Meters from the cell to the nearest building: 0 = a building touches the cell, 255 = 255 m or more. Written by `buildings.py` from Overture Maps buildings. The app keeps it as `h.bld` (a `Uint8Array` attached to the height array) for the building buffer.
- **Buffer.** Each file is **344 × 344 pixels**: the 256 × 256 map tile plus a **44-pixel border** of neighboring terrain on every side. Slope needs each pixel's neighbors, and relief looks up to 3,600 ft upwind. At zoom 12 (about 32 m per pixel) the border is about 1.4 km, so every calculation stays inside one file and tile edges show no seams.
- **Grid spacing in use.** About 128 m at zoom 10, 64 m at zoom 11 and 32 m at zoom 12.

## 2. Loading and caching

The slope overlay is a custom `L.GridLayer` in `app.js` with `minNativeZoom: 10` and `maxNativeZoom: 12`. For each visible tile, `createTile`:

1. Downloads `z-x-y.png` unless its heights are already cached. The request times out after 15 seconds.
2. Draws the image on a hidden 344 × 344 canvas, reads the pixel data back and decodes it into a `Float32Array` of 118,336 heights.
3. Stores the array in an in-memory cache keyed by file name, keeping about the 100 most recent tiles.

Above zoom 12 Leaflet scales the zoom 12 canvases, so zooming in adds no new detail.

## 3. Per-tile distances

Web Mercator stretches distances away from the equator. For each tile the app computes the ground size of one pixel at the tile's center row:

```
d = 40075016.69 / 256 / 2^z / cosh(π × (1 − 2 × (y + 0.5) / 2^z))   // meters per pixel
```

`options()` in `model.js` then converts the slider values into pixel units:

- **Windward distance** feet → meters → `length` in pixels, walked in `steps = ceil(length)` one-pixel steps.
- **Wind from** degrees → a unit step `dx = sin(wind)`, `dy = −cos(wind)` pointing toward where the wind comes from (pixel rows increase southward).

## 4. Scoring a point: `assess()` in model.js

For pixel index `i` in the 344-wide array:

- **Gradients.** Central differences: `e = (h[i+1] − h[i−1]) / 2d` (east–west) and `n = (h[i−344] − h[i+344]) / 2d` (north–south).
- **Slope** `= atan(√(e² + n²))` in degrees.
- **Aspect**, the downhill direction, `= atan2(−e, −n)` in compass degrees.
- **Relief.** Walk `steps` points upwind along `(dx, dy)`. At each point, sample the terrain with bilinear interpolation between the four surrounding pixels and keep the largest `h[i] − sample`. Convert to feet.
- **Factors**, each from 0 to 1:
  - Direction: 1 within the aspect tolerance of the wind direction, falling linearly to 0 at 45° beyond it.
  - Slope: 1 at or above the minimum slope, falling linearly to 0 at 15° below it. The maximum is fixed at 90° (`w.high = 90` in `app.js`), so steep ground is never penalized.
  - Relief: `min(1, relief / minimumRelief)`.
- **Score** = direction × slope × relief. Flat ground (slope 0) scores 0. Points with missing data return nothing and stay transparent.

`assess()` returns elevation, slope, aspect, relief, score and the two gradients.

## 5. Painting a tile: `paint()` in app.js

For each of the 256 × 256 visible pixels (offset by the 44-pixel border):

1. **Hillshade.** `b = 198 + 85 × (e − n) / √(1 + e² + n²)`, a gray level lit from the northwest.
2. **Contours.** If the 100 m elevation band differs from the pixel to the left or above, `b` is darkened by 22%.
3. **Water.** Points at or below sea level with zero slope are left transparent. Flat ground above sea level is colored red like any other 0% score.
4. **Building buffer.** `h.bld[i]` (blue channel, meters to the nearest building) at or below `w.buffer` sets the score to 0. The buffer slider runs 0–200 m in 5 m steps, default 20.
5. **FAA override.** When the FAA layer is on, `blockMask()` in `air.js` rasterizes every FAA security zone and 0 ft AGL facility grid cell touching the tile onto a 256 × 256 mask. Masked points get a score of 0.
6. **Visibility.** The score color is hidden (`t = 0`) for anything below 100% when **Full matches only** is checked.
7. **Color.** The score maps onto a red → yellow → green ramp.
8. **Blend.**
   - Topo maps: `pixel = shade × (1 − t) + color × t`, opaque, where `t` is the overlay opacity.
   - Satellite: the shade is skipped and the color is written with alpha `t`, so the USGS imagery layer underneath shows through.

The finished `ImageData` is written to the tile canvas and handed back to Leaflet.

## 6. Redrawing when settings change

Slider input, the wind buttons (the one nearest the slider value is highlighted; scoring uses the exact slider value), **Full matches only**, the base map selector and the FAA checkbox call `refresh()`. It closes any popup and, after a 180 ms debounce, calls `grid.redraw()`. Every visible tile repaints from cached heights, with no new downloads.

## 7. The location popup

A map click finds the zoom level clamped to 10–12, the tile and the pixel under the click, looks up that tile's cached heights and runs the same `assess()`. The popup's score, slope, aspect and relief therefore match the color under the click. If the tile is not cached, the popup shows "Terrain unavailable".

The popup then adds:

- **Government Restrictions.** Point-in-polygon tests against `cities.json`, falling back to `counties.json`. Places with a section in `rules.html` (`ruleCities`, `ruleAnchors`) show a link such as "City of Carlsbad RC Aircraft Rules"; others show the place name.
- **FAA Airspace Restrictions.** Every feature from `air.json` containing the point.
- **Ground Access.** Every PAD-US unit from `land.json` containing the point.
- **Actions.** Add Pin or Remove Pin, and Share Location, which reveals `?at=lat,lng` (6 decimals) with a Copy button. On load, `?at=` sets the view to zoom 14 (instead of the saved view), waits up to 20 s for the spot's terrain tile plus land, city, county and FAA data, opens the popup, then strips the query with `history.replaceState`. Only the location is shared, not the sender's sliders. "Google Earth" and "Google Maps" links sit next to the coordinates at the top. The Earth link is `earth.google.com/web/@lat,lng,<ground m>a,1200d,35y,<wind>h,70t,0r`, a 3D camera 1.2 km from the point, tilted 70° and facing the Wind from direction.

The map is created with `closePopupOnClick: false` and popups have no close button. `tapSpot()` closes an open popup on the next map or pin click instead of opening another, so every other click opens one.

Point-in-polygon tests use the even-odd ray casting in `inside()`, with a bounding-box check first.

- **Locate me.** The `#locate` button beside the title calls `navigator.geolocation.getCurrentPosition` (high accuracy, 15 s timeout, 30 s max age). It draws a blue `circleMarker` and an accuracy `L.circle` in `mePane` (z 610, above roads, below popups) and centers the map at zoom 13 or closer. Errors, and positions outside the map's bounds, show in `#locateMsg` under the title. Geolocation needs HTTPS, which GitHub Pages provides.

## 8. Other layers

These are vector overlays drawn by Leaflet, independent of the scoring:

| Layer | Data file | Notes |
|---|---|---|
| Major roads, local streets | `roads.json`, `streets/*.json` | Drawn on their own pane above the slope tiles; streets load per area from zoom 12 |
| Land access | `land.json` | PAD-US polygons, also used by the popup |
| City boundaries | `cities.json` | Always loaded for the popup; drawn only when checked |
| Counties | `counties.json` | Popup only |
| FAA | `air.json` | Drawn on its own pane; also feeds `blockMask()` |
| Satellite | USGS National Map tile service | Live, under the slope tiles |

## 9. State and publishing

- Settings, map view and pins are saved in `localStorage` (`slopeFinder` and `slopeFinderPins`). A small inline script in `index.html` restores the checkboxes and base map before the other scripts run.
- The Pages workflow runs `npm run build`, which copies `dist` to `_site`, minifies each script with esbuild and renames it with a content hash for cache busting. Edit the readable files in `dist`.

## Key files

| File | Role |
|---|---|
| `prepare.py` | Builds the elevation PNG tiles from USGS DEMs |
| `dist/model.js` | `assess()` and `options()`, the scoring math |
| `dist/app.js` | Sliders, grid layer, decoding, painting, popup, layers, pins, saved settings |
| `dist/air.js` | FAA layer, popup section and the zero-score mask |
| `build.mjs` | Minify and hash scripts for publishing |
| `test.js` | Checks of the scoring math |
