# Winter Wish — Aurora Particle Christmas Tree

[Open the live page](https://bagann-us.github.io/winter-wish-christmas-tree/)

A cinematic Christmas tree formed from thousands of luminous particles, with a golden spiral, falling snow, and a quiet night sky. The default palette is **Aurora Forest**; **Golden Night** and **Rose Galaxy** are available below the tree.

## Interaction

- Drag the tree to rotate it, or let it turn slowly on its own.
- Write a wish in the field and choose **Light a Wish** to illuminate the tree.
- Use **Write a Wish** to personalize the recipient and message.
- Choose **Save Card** to download a PNG with the current tree and wish.
- Snow, motion, and locally synthesized music have independent toggles. Music starts only after a click.
- The page remembers your theme and wish in this browser. It honors the system's reduced-motion preference.

## Rendering

On browsers with WebGL 2, the tree is a genuine Three.js point cloud rendered on the GPU. It uses shader-driven point sprites, perspective depth, and `UnrealBloomPass` postprocessing. It does not use a tree texture, a solid tree model, or external image assets.

When WebGL 2 is unavailable, the same seeded particle geometry is projected into Canvas 2D, with sprite glow instead of GPU Bloom. The controls and PNG export remain available. This compatibility mode reports its actual renderer in the canvas data attributes.

The original Winter Wish page, three themes, and wish workflow are retained as the starting point. Its earlier Canvas rendering was adapted to a Three.js particle engine. The abandoned traditional-tree revision is not used in this release.

## Single-file deployment

`docs/index.html` contains all styles, application code, Three.js, Bloom postprocessing, and a data-URI favicon. It makes no runtime requests to a CDN, font service, image host, or audio service. It can be saved and opened as a standalone HTML file in a modern browser. WebGL 2 enables the full GPU Bloom effect.

Editable sources live in `src/`. To rebuild the deployed file:

```sh
npm ci
npm run build
```

Build dependencies are pinned in `package-lock.json`. They are required only for editing and rebuilding; visitors need only `docs/index.html`.

GitHub Pages publishes **main → /docs**. `.nojekyll` keeps the deployment static.

## Third-party license

Three.js is distributed under the MIT license. Its license notice is preserved inside the generated HTML and in `THIRD_PARTY_NOTICES.txt`.
