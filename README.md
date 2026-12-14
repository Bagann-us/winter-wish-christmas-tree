# Winter Wish — A Christmas Memory Tree

[Open the video-inspired preview](https://bagann-us.github.io/winter-wish-christmas-tree/preview/)

[Open the existing homepage](https://bagann-us.github.io/winter-wish-christmas-tree/)

The new experience is published separately under `/preview/` for review. The existing homepage is preserved. Editable sources currently build the preview edition. A licensed Jingle Bells instrumental is included; personal photos and the two commercial original recordings are not bundled in the public repository.

## The particle scene

A real Three.js point cloud forms the tree, with layered, luminous boughs, golden spirals, a five-point star, red/green/pearl ornaments, illustrated cards, candy canes, and ribbon-wrapped gifts. A procedural butterfly leaves a trail of sparks; small particle dancers turn near the base; six-arm snow crystals drift through the night.

Drag to rotate. **Scatter into Stars** opens the point cloud; **Gather the Tree** restores it. Snow and animation can be paused independently. The page honors reduced-motion preferences. The preview uses mouse and touch controls; camera-based hand tracking is not implemented.

Seven palettes are available: **Golden Night**, **Aurora Forest**, **Rose Galaxy**, **Winter Frost**, **Violet Starlight**, **Ruby Christmas**, and **Northern Lights**. The original three remain available.

## Photos and wish cards

Choose **Add Photos** to hang up to six JPG, PNG, or WebP images in gold frames. Tap a frame to enlarge it; use Previous/Next Photo to browse. Individual photos or all photos can be removed. Images are resized into bounded JPEGs and saved in the current browser when storage is available. Original files are not modified. Sharing uploads only an encrypted copy of the resized photos and selected local audio.

The four illustrated and personal wish cards remain. **Write a Wish** edits the recipient, message, and card color. **Light a Wish** applies the inline wish and illuminates the tree.

## Music without video

The preview uses native audio playback and contains no YouTube player or streaming music service. The included MP3 is served by the project's own card service.

- **Jingle Bells — Kevin MacLeod · Instrumental** is a full, included MP3 recording with CC BY 4.0 attribution.
- **Mistletoe — Justin Bieber** and **Last Christmas — Wham!** are original-recording slots awaiting audio files. They do not silently play a different song.
- **Your MP3** is an independent fourth option with **Upload MP3**. The named song slots also accept user-supplied files. **Replace Audio** and **Remove Audio** manage the selected slot.
- Native controls provide play, pause, seeking, volume, and looping. Opening a page does not start sound; pressing Music or Open Your Card requests playback.
- Added audio is saved in IndexedDB when available. A local upload is labeled with its filename and does not certify its song or artist.

For recordings supplied for a later hosted release, place them in `src/audio/` and configure `UPLOADED_AUDIO` in `src/audio-library.js`. The mapping currently contains only the licensed Jingle Bells instrumental at the project's exact audio endpoint. For relative audio paths, the build copies configured files beside the selected output. The included MP3 is stored with the card service instead of in the GitHub Pages repository. Download Tree embeds the selected recording for offline playback.

## Three ways to share

| Action | What it includes |
| --- | --- |
| **Share Wish** | A personal link containing the wish, colors, photos, and selected song. Selected local audio up to 12 MB is included. |
| **Save Card** | A static PNG of the particle tree and greeting. It does not include interactive frames or music. |
| **Download Tree** | A standalone HTML keepsake containing the current wish, added photos, and locally added audio. |

For cards containing photos or local audio, Share Wish encrypts the media package in the browser with AES-GCM, saves the encrypted copy to the card service, and puts the decryption key in the link fragment. The service does not receive the key. Anyone with the complete link can open the card, so send it only to the intended recipient. There is no public card list. The API is hosted at `https://winter-wish-shared-cards.belindayou1121.chatgpt.site`; the visible tree and its links remain on GitHub Pages.

Old `#wish=` links still work but contain no photos. They cannot recover photos that were never sent: open the original browser, keep the photos on the tree, and use **Share Wish** again to create a new link. A share failure leaves copying disabled rather than producing a link that silently drops the media. For larger audio files, **Download Tree** remains available.

A received or downloaded tree keeps its embedded photos and audio separate from the browser's normal tree. Create a new share link or download it again to preserve edits to that copy. Links created from a downloaded preview use the public `/preview/` URL. All page text is English.

## Rendering and validation

WebGL 2 browsers use Three.js shaders and `UnrealBloomPass`. When WebGL 2 is unavailable, the same deterministic geometry is projected into Canvas 2D with sprite glow. The compatibility mode supports themes, rotation, ornaments, butterfly, snow, scatter/gather, and PNG export. It reports the actual renderer in DOM data attributes.

This preview was checked in a browser with WebGL disabled, including photo upload/navigation/removal/persistence, native audio playback/removal/persistence, seven palettes, wishes, sharing, PNG export, embedded-media HTML export, and a phone-width layout. No application console errors were observed. GPU Bloom was not directly validated in that browser.

## Build and publish

Dependencies are pinned: Three.js 0.180.0 and esbuild 0.25.12. The core HTML bundles its scripts, styles, SVG art, favicon, and Three.js; no third-party CDN is required. Hosted MP3 playback and media sharing contact the project's own card service.

```sh
npm ci
npm run build:preview
```

This writes `docs/preview/index.html`, preserving the existing `docs/index.html`. After review, `npm run build` writes the same new experience to the homepage with its corresponding sharing URL.

GitHub Pages publishes `main` from `/docs`. `.nojekyll` keeps it static. Three.js is MIT licensed; its notice is retained in the HTML and `THIRD_PARTY_NOTICES.txt`. Jingle Bells by Kevin MacLeod is licensed under CC BY 4.0, with its source and license linked in the music controls and attribution recorded in `THIRD_PARTY_NOTICES.txt`.
