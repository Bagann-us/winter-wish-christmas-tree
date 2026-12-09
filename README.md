# Winter Wish · 电子圣诞树

A glowing, interactive Christmas tree with snow, gentle bell music, and personalized greeting cards. Built with plain HTML, CSS, and Canvas 2D; no dependencies or build step are required.

## Features

- Three light palettes: gold, aurora, and rose.
- Falling snow, gentle rotation, horizontal dragging, and tap sparkles.
- Editable recipient and greeting, remembered on the visitor’s device.
- Optional locally synthesized bell music, started only by a click.
- Downloadable PNG greeting cards that preserve multiline wishes.
- Responsive layout, keyboard-accessible controls, and reduced-motion support.

## Project files

The complete application is in `docs/`:

| File | Purpose |
| --- | --- |
| `index.html` | Page structure and controls |
| `style.css` | Responsive styles and visual design |
| `tree.js` | Canvas scene, tree interaction, and card rendering |
| `app.js` | Settings, wish editing, music, and downloads |
| `favicon.svg` | Site icon |
| `.nojekyll` | Serves the files directly on GitHub Pages |

All visuals and music are generated locally. The app loads no external assets and contains no analytics. Preferences and greetings are stored in the browser’s local storage.

## Run locally

From the repository directory, start a static server:

```bash
python3 -m http.server 8000 --directory docs
```

Open `http://localhost:8000` in a browser. Click the music control to enable sound.

## GitHub Pages

This repository is prepared for branch-based publication from the `docs/` folder on `main`. In the repository’s **Settings → Pages**, choose **Deploy from a branch**, select **main** and **/docs**, then save. GitHub publishes the static files directly; no workflow or package installation is needed.

Keep asset references relative so the page works at a repository-specific GitHub Pages path. Edit the files in `docs/` and push changes to `main` to update the site.
