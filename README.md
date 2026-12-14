# Winter Wish — Aurora Particle Christmas Tree

[Open the live page](https://bagann-us.github.io/winter-wish-christmas-tree/)

A cinematic Christmas tree formed from thousands of luminous particles, with a golden spiral, falling snow, and a quiet night sky. Red, emerald-green, and pearl-white baubles, golden five-point stars, and illustrated paper cards hang among the particles. The default palette is **Aurora Forest**; **Golden Night** and **Rose Galaxy** are available below the tree.

## Interaction

- Drag the tree to rotate it, or let it turn slowly on its own.
- Write a wish in the field and choose **Light a Wish** to illuminate the tree.
- Use **Write a Wish** to personalize the recipient, message, and card color.
- Click any of the four cards hanging on the tree: your personal wish, **A Christmas Postcard**, **Home for the Holidays**, or **A Winter Wonderland**. The illustrated cards open a larger view of their picture and greeting.
- Switch between **Golden Night**, **Aurora Forest**, and **Rose Galaxy**, and choose a song from the music selector.
- Snow, motion, and music have independent controls. The page honors the system's reduced-motion preference.
- The page remembers choices made in this browser. Opening a shared wish applies the link's choices without immediately overwriting saved preferences.

## Share a wish or save a card

Choose **Share Wish**, then **Copy Link** and paste the link into a message to your friend. The link carries the recipient, wish, tree palette, card color, and selected song. A draft in the wish field is applied before creating the link.

Your friend opens the link and chooses **Open Your Card** to reveal the greeting and request the selected music. **Open without music** opens it silently. Sound starts in response to a click; a browser or the video provider may still require pressing Play in the visible player.

The greeting is encoded in the URL fragment, with no personal-message database. **Anyone with the link can read the wish.** A normal link to the homepage does not contain a personalized greeting.

**Save Card** downloads a static PNG of the tree and wish. It is suitable for sending as an image, but does not contain animation, clickable cards, or music. Send the personal link for the interactive experience.

## Music

The three song choices are:

- **Jingle Bells** — a locally synthesized bell instrumental that works offline.
- **Mistletoe** — the official Justin Bieber video, loaded on demand in a visible YouTube player.
- **Last Christmas** — the official Wham! video, loaded on demand in a visible YouTube player.

Official videos require an internet connection and remain subject to YouTube playback and availability. No original audio recordings have been uploaded or bundled in this release.

For recordings supplied later, place the files in `src/audio/` and configure their track entries in the `UPLOADED_AUDIO` mapping in `src/audio-library.js`, using relative paths such as `./audio/mistletoe.mp3`. The mapping starts empty. The build copies configured files into `docs/audio/`; configured tracks use native audio controls. These audio files are separate from the HTML and must accompany it for offline playback.

## Rendering

On browsers with WebGL 2, the tree is a genuine Three.js point cloud rendered on the GPU. It uses shader-driven point sprites, perspective depth, and `UnrealBloomPass` postprocessing. It does not use a tree texture, a solid tree model, or external image assets.

When WebGL 2 is unavailable, the same seeded particle geometry is projected into Canvas 2D, with sprite glow instead of GPU Bloom. The controls and PNG export remain available. This compatibility mode reports its actual renderer in the canvas data attributes.

## Single-file deployment

`docs/index.html` contains all styles, application code, Three.js, Bloom postprocessing, and a data-URI favicon. The core tree, themes, wishes, PNG export, and synthesized **Jingle Bells** work as a standalone HTML file in a modern browser, without a CDN or external assets. WebGL 2 enables the full GPU Bloom effect. Optional official videos require the network; any configured audio uploads are deployed as separate files.

Editable sources live in `src/`. To rebuild the deployed file:

```sh
npm ci
npm run build
```

Build dependencies are pinned in `package-lock.json` and are required only for editing and rebuilding.

GitHub Pages publishes **main → /docs**. `.nojekyll` keeps the deployment static.

## Third-party license

Three.js is distributed under the MIT license. Its license notice is preserved inside the generated HTML and in `THIRD_PARTY_NOTICES.txt`.
