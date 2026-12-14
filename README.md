# Winter Wish — A Christmas Memory Tree

[Open the video-inspired preview](https://bagann-us.github.io/winter-wish-christmas-tree/preview/)

[Open the existing homepage](https://bagann-us.github.io/winter-wish-christmas-tree/)

The new experience is published separately under `/preview/` for review. The existing homepage is preserved. Editable sources currently build the preview edition; no original song recordings or personal photos are bundled.

## The particle scene

A real Three.js point cloud forms the tree, with layered, luminous boughs, golden spirals, a five-point star, red/green/pearl ornaments, illustrated cards, candy canes, and ribbon-wrapped gifts. A procedural butterfly leaves a trail of sparks; small particle dancers turn near the base; six-arm snow crystals drift through the night.

Drag to rotate. **Scatter into Stars** opens the point cloud; **Gather the Tree** restores it. Snow and animation can be paused independently. The page honors reduced-motion preferences. The preview uses mouse and touch controls; camera-based hand tracking is not implemented.

Seven palettes are available: **Golden Night**, **Aurora Forest**, **Rose Galaxy**, **Winter Frost**, **Violet Starlight**, **Ruby Christmas**, and **Northern Lights**. The original three remain available.

## Photos and wish cards

Choose **Add Photos** to hang up to six JPG, PNG, or WebP images in gold frames. Tap a frame to enlarge it; use Previous/Next Photo to browse. Individual photos or all photos can be removed. Images are resized into bounded JPEGs and saved in the current browser when storage is available. Original files are not modified or uploaded.

The four illustrated and personal wish cards remain. **Write a Wish** edits the recipient, message, and card color. **Light a Wish** applies the inline wish and illuminates the tree.

## Music without video

The preview uses native audio playback and contains no YouTube player or external music service.

- **Jingle Bells · Bell version** is a locally synthesized instrumental.
- **Mistletoe — Justin Bieber** and **Last Christmas — Wham!** are original-recording slots awaiting audio files. They do not silently play a different song.
- Select a song slot, then **Add Audio** to use an MP3 or another browser-supported audio recording. **Replace Audio** and **Remove Audio** manage that slot.
- Native controls provide play, pause, seeking, volume, and looping. Opening a page does not start sound; pressing Music or Open Your Card requests playback.
- Added audio is saved in IndexedDB when available. A local upload is labeled with its filename and does not certify its song or artist.

For recordings supplied for a later hosted release, place them in `src/audio/` and configure `UPLOADED_AUDIO` in `src/audio-library.js`. The mapping is currently empty. The build copies configured files beside the selected output; these assets must accompany the HTML.

## Three ways to share

| Action | What it includes |
| --- | --- |
| **Share Wish** | A link containing the recipient, message, colors, and song selection. Local photos and audio are not included. |
| **Save Card** | A static PNG of the particle tree and greeting. It does not include interactive frames or music. |
| **Download Tree** | A standalone HTML keepsake containing the current wish, added photos, and locally added audio. |

Photos and audio are not uploaded to a server. To send them together, send the downloaded HTML file and open it in a browser. Anyone with a personal wish link can read its greeting. Configured hosted audio assets, if supplied later, are not automatically embedded by Download Tree; local uploads are.

A downloaded tree keeps its embedded photos and audio separate from the browser's normal tree. Download it again to preserve edits to that copy. Links created from a downloaded preview use the public `/preview/` URL. All page text is English.

## Rendering and validation

WebGL 2 browsers use Three.js shaders and `UnrealBloomPass`. When WebGL 2 is unavailable, the same deterministic geometry is projected into Canvas 2D with sprite glow. The compatibility mode supports themes, rotation, ornaments, butterfly, snow, scatter/gather, and PNG export. It reports the actual renderer in DOM data attributes.

This preview was checked in a browser with WebGL disabled, including photo upload/navigation/removal/persistence, native audio playback/removal/persistence, seven palettes, wishes, sharing, PNG export, embedded-media HTML export, and a phone-width layout. No application console errors were observed. GPU Bloom was not directly validated in that browser.

## Build and publish

Dependencies are pinned: Three.js 0.180.0 and esbuild 0.25.12. The core HTML bundles its scripts, styles, SVG art, favicon, and Three.js; no CDN is required.

```sh
npm ci
npm run build:preview
```

This writes `docs/preview/index.html`, preserving the existing `docs/index.html`. After review, `npm run build` writes the same new experience to the homepage with its corresponding sharing URL.

GitHub Pages publishes `main` from `/docs`. `.nojekyll` keeps it static. Three.js is MIT licensed; its notice is retained in the HTML and `THIRD_PARTY_NOTICES.txt`.
