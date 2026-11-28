# CIEL

A fashion concept: rotate each embroidered jacket, check the details and build a selection.

## Features

- **Turn each jacket** with the rotation video, using the hit maps to find the fabric.
- **Model view** of each piece.
- **Size selector** and "Add to bag" with a bag counter.
- **Previous / next** arrows to move between pieces.
- **Prices in rupees (₹).** Checkout is not implemented.

## Run it

Requires Node.js 18 or newer. No dependencies to install.

```
npm start
```

Then open http://localhost:3003. Set `PORT` to use another port.

## Project layout

| Path | What it is |
| --- | --- |
| `index.html` | The page markup. |
| `stable-v20.css` | Styles. |
| `app-v23.js`, `buffered-player-v23.js` | Page logic and video buffering. |
| `products.json`, `media-v22.json` | Product data and media list. |
| `assets/` | Rotation videos, hit maps, display and thumbnail images. |
| `server.js` | Small static server with range-request support for video. |

## Notes

- The frame-by-frame turn sequence and the full-size photos are not included. The page does not request them in normal use.
