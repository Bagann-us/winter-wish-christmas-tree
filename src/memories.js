/* Photo memories for personal links and self-contained HTML keepsakes. */
import { readSharedWish } from './wish-sharing.js';
const MAX_PHOTOS = 6;
const MAX_SOURCE_BYTES = 20 * 1024 * 1024;
const MAX_PHOTO_BYTES = 180 * 1024;
const MAX_AUDIO_EXPORT_BYTES = 90 * 1024 * 1024;
const STORAGE_KEY = 'winter-wish-photo-memories-v1';
const SAFE_PHOTO = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/;

function cleanName(value, fallback = 'A Christmas memory') {
  return Array.from(String(value || fallback).replace(/[\u0000-\u001f\u007f]/g, '').trim()).slice(0, 100).join('') || fallback;
}

function validatePhotos(value) {
  if (!Array.isArray(value)) return [];
  return value.slice(0, MAX_PHOTOS).filter(item => item && typeof item === 'object' &&
    typeof item.dataURL === 'string' && item.dataURL.length <= MAX_PHOTO_BYTES * 1.4 && SAFE_PHOTO.test(item.dataURL))
    .map((item, index) => ({ id: `photo-${index}`, name: cleanName(item.name), dataURL: item.dataURL }));
}

function asDataURL(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('A media file could not be read. Please try adding it again.'));
    reader.onload = () => resolve(String(reader.result));
    reader.readAsDataURL(blob);
  });
}

async function decodePhoto(file) {
  if (!file || !file.size || file.size > MAX_SOURCE_BYTES) throw new Error('Choose a photo smaller than 20 MB.');
  const allowedType = ['image/jpeg', 'image/png', 'image/webp'].includes(file.type);
  if (!allowedType && (file.type || !/\.(jpe?g|png|webp)$/i.test(file.name || ''))) throw new Error('Choose a JPG, PNG, or WebP photo.');
  let source;
  let objectURL;
  try {
    if (typeof createImageBitmap === 'function') source = await createImageBitmap(file);
    else {
      objectURL = URL.createObjectURL(file);
      source = await new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error('This photo could not be opened. Choose another JPG, PNG, or WebP file.'));
        image.src = objectURL;
      });
    }
    const sourceWidth = source.width || source.naturalWidth;
    const sourceHeight = source.height || source.naturalHeight;
    if (!sourceWidth || !sourceHeight) throw new Error('This photo has no visible image.');
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    if (!context) throw new Error('This browser cannot prepare photo cards.');
    let maxEdge = 1400;
    let quality = .88;
    let blob;
    for (let attempt = 0; attempt < 9; attempt++) {
      const scale = Math.min(1, maxEdge / Math.max(sourceWidth, sourceHeight));
      canvas.width = Math.max(1, Math.round(sourceWidth * scale));
      canvas.height = Math.max(1, Math.round(sourceHeight * scale));
      context.fillStyle = '#f6efdf';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(source, 0, 0, canvas.width, canvas.height);
      blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', quality));
      if (!blob) throw new Error('This photo could not be prepared. Please choose another file.');
      if (blob.size <= MAX_PHOTO_BYTES) break;
      quality = Math.max(.52, quality - .09);
      if (attempt > 2) maxEdge = Math.round(maxEdge * .8);
    }
    if (!blob || blob.size > MAX_PHOTO_BYTES) throw new Error('This photo is too detailed to save here. Please try a smaller image.');
    return {
      name: cleanName((file.name || '').replace(/\.[^.]+$/, ''), 'A Christmas memory'),
      dataURL: await asDataURL(blob)
    };
  } catch (error) {
    throw new Error(error?.message || 'This photo could not be opened. Please choose another file.');
  } finally {
    source?.close?.();
    if (objectURL) URL.revokeObjectURL(objectURL);
  }
}

export function setupMemories() {
  if (window.winterWishMemories) return window.winterWishMemories;
  const $ = id => document.getElementById(id);
  const hanging = $('hanging-cards');
  if (!hanging) return null;
  const dialog = $('photo-dialog');
  const fileInput = $('photo-file-input');
  let photos = [];
  let active = 0;
  let previousFocus = null;
  let adding = false;
  let exporting = false;
  let embedded = null;
  try { embedded = JSON.parse($('winter-wish-media')?.textContent || 'null'); } catch (_) { /* Ignore malformed packages. */ }
  const incomingWish = readSharedWish();
  // Plain wish links also describe a received tree. Keep this browser's
  // unrelated memories separate, including when this copy is edited.
  const fromPackage = Boolean((embedded && typeof embedded === 'object') || incomingWish);
  try {
    photos = validatePhotos(fromPackage ? (embedded?.photos || []) : JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]'));
  } catch (_) { /* Memories still work if browser storage is unavailable. */ }

  function status(message) {
    if ($('photo-status')) $('photo-status').textContent = fromPackage
      ? `${message} Create a new share link or download this tree to keep changes to this copy.`
      : message;
  }

  function save() {
    // A received keepsake is independent of the device's regular photo tree.
    // Editing it changes this open copy; a new share link or download keeps those edits.
    if (fromPackage) return true;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(photos));
      return true;
    } catch (_) {
      status('Your photos are ready for this visit. Download Tree to keep them; this browser could not save them.');
      return false;
    }
  }

  function updatePhotoDialog() {
    const current = photos[active];
    if (!current) { dialog?.close?.(); return; }
    if ($('photo-view')) {
      $('photo-view').src = current.dataURL;
      $('photo-view').alt = current.name;
    }
    if ($('photo-caption')) $('photo-caption').textContent = current.name;
    if ($('photo-position')) $('photo-position').textContent = `${active + 1} of ${photos.length}`;
    if ($('photo-prev')) $('photo-prev').disabled = photos.length < 2;
    if ($('photo-next')) $('photo-next').disabled = photos.length < 2;
    if (dialog) { dialog.dataset.photoId = current.id; dialog.dataset.photoIndex = String(active); }
  }

  function openPhoto(index) {
    const found = typeof index === 'string' ? photos.findIndex(photo => photo.id === index) : Number(index);
    if (!Number.isInteger(found) || found < 0 || found >= photos.length || !dialog) return false;
    active = found;
    previousFocus = document.activeElement;
    updatePhotoDialog();
    if (!dialog.open) dialog.showModal();
    $('close-photo')?.focus({ preventScroll: true });
    return true;
  }

  function render() {
    hanging.querySelectorAll('.memory-card').forEach(button => button.remove());
    const list = $('memory-list');
    list?.replaceChildren();
    photos = photos.map((photo, index) => ({ ...photo, id: `photo-${index}` }));
    photos.forEach((photo, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'hanging-card memory-card';
      button.dataset.cardId = photo.id;
      button.dataset.photoIndex = String(index);
      button.setAttribute('aria-label', `Open photo: ${photo.name}`);
      button.title = `Open photo: ${photo.name}`;
      button.hidden = true;
      const frame = document.createElement('span');
      frame.className = 'card-face memory-frame';
      const image = document.createElement('img');
      image.src = photo.dataURL;
      image.alt = '';
      image.draggable = false;
      image.decoding = 'async';
      frame.append(image);
      const caption = document.createElement('span');
      caption.className = 'hanging-card-caption';
      caption.textContent = 'Memory';
      button.append(frame, caption);
      hanging.append(button);
      if (list) {
        const item = document.createElement('div');
        item.className = 'memory-item';
        const thumbnail = document.createElement('img');
        thumbnail.src = photo.dataURL;
        thumbnail.alt = '';
        const label = document.createElement('span');
        label.textContent = photo.name;
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'memory-remove';
        remove.dataset.removePhoto = String(index);
        remove.setAttribute('aria-label', `Remove photo: ${photo.name}`);
        remove.textContent = 'Remove';
        item.append(thumbnail, label, remove);
        list.append(item);
      }
    });
    hanging.dataset.photoCount = String(photos.length);
    document.documentElement.dataset.photoCount = String(photos.length);
    if ($('clear-photos-button')) {
      $('clear-photos-button').hidden = !photos.length;
      $('clear-photos-button').disabled = !photos.length || adding;
    }
    if ($('add-photos-button')) $('add-photos-button').disabled = photos.length >= MAX_PHOTOS || adding;
    if ($('download-tree-button')) $('download-tree-button').disabled = adding || exporting;
    if ($('share-button')) $('share-button').disabled = adding;
    document.dispatchEvent(new CustomEvent('winterwish:photos-changed', { detail: { count: photos.length } }));
  }

  async function addFiles(files) {
    if (adding) return false;
    const selected = Array.from(files || []);
    const available = MAX_PHOTOS - photos.length;
    if (!available) { status('Your tree has six photo memories. Remove one to add another.'); return false; }
    if (!selected.length) return false;
    adding = true;
    $('add-photos-button')?.setAttribute('aria-busy', 'true');
    render();
    status('Preparing your photo memories…');
    const errors = [];
    let added = 0;
    for (const file of selected.slice(0, available)) {
      try {
        const photo = await decodePhoto(file);
        photos.push({ ...photo, id: `photo-${photos.length}` });
        added++;
      } catch (error) { errors.push(error.message); }
    }
    adding = false;
    $('add-photos-button')?.removeAttribute('aria-busy');
    render();
    const saved = save();
    if (saved) {
      const result = added ? `${added} ${added === 1 ? 'photo is' : 'photos are'} hanging on your tree. Tap a frame to open it.` : 'No photos were added.';
      const capped = selected.length > available ? ' Your tree holds up to six photos.' : '';
      status(`${result}${capped}${errors.length ? ` ${errors[0]}` : ''}`);
    }
    return added > 0;
  }

  function removePhoto(index) {
    const target = typeof index === 'string' ? photos.findIndex(photo => photo.id === index) : Number(index);
    if (!Number.isInteger(target) || target < 0 || target >= photos.length || adding) return false;
    photos.splice(target, 1);
    active = Math.min(active, photos.length - 1);
    render();
    const saved = save();
    if (dialog?.open) updatePhotoDialog();
    if (saved) status(photos.length ? 'Photo removed from this tree.' : 'Add your favorite photos to hang them on the tree.');
    return true;
  }

  function exportStatus(message) {
    if ($('download-status')) $('download-status').textContent = message;
  }

  async function exportTree() {
    if (exporting || adding) return false;
    exporting = true;
    const button = $('download-tree-button');
    if (button) { button.disabled = true; button.setAttribute('aria-busy', 'true'); }
    exportStatus('Packing your tree, photos, and music…');
    try {
      document.dispatchEvent(new CustomEvent('winterwish:before-export'));
      const current = window.winterWish?.getState?.() || {};
      const wish = {
        v: 1,
        recipient: current.recipient || $('recipient-display')?.textContent || 'Someone Special',
        message: current.message || $('wish-message')?.textContent || 'May your wishes come true this Christmas',
        palette: current.palette || document.documentElement.dataset.palette || 'aurora',
        cardColor: current.cardColor || 'aurora',
        track: window.winterWishMusic?.getTrackId?.() || current.track || 'jingle-bells'
      };
      await window.winterWishMusic?.ready;
      const audioEntries = window.winterWishMusic?.getExportAudioEntries
        ? await window.winterWishMusic.getExportAudioEntries()
        : window.winterWishMusic?.getLocalAudioEntries?.() || [];
      if (audioEntries.reduce((sum, entry) => sum + (entry.file?.size || 0), 0) > MAX_AUDIO_EXPORT_BYTES) {
        throw new Error('Your music files are too large for one tree file. Please add smaller audio files and try again.');
      }
      const media = { v: 1, wish, photos: photos.map(photo => ({ ...photo })), audio: [] };
      for (const entry of audioEntries) {
        if (!entry.file) continue;
        media.audio.push({ id: entry.id, dataURL: await asDataURL(entry.file), name: cleanName(entry.name, 'Christmas music'), type: entry.type || entry.file.type, includedRecording: Boolean(entry.includedRecording) });
      }
      const clone = document.documentElement.cloneNode(true);
      clone.querySelector('#winter-wish-media')?.remove();
      clone.querySelectorAll('dialog[open]').forEach(element => element.removeAttribute('open'));
      clone.querySelectorAll('.memory-card').forEach(element => element.remove());
      clone.querySelector('#memory-list')?.replaceChildren();
      clone.querySelectorAll('iframe, audio, video').forEach(element => element.remove());
      // Static previews may add a reload client; it is not part of the keepsake.
      clone.querySelectorAll('script[src]').forEach(element => element.remove());
      const player = clone.querySelector('#music-player-panel');
      const playerHome = clone.querySelector('#music-player-home');
      if (player && playerHome) { player.hidden = true; playerHome.append(player); }
      clone.querySelector('#music-player-container')?.replaceChildren();
      clone.querySelector('#photo-view')?.removeAttribute('src');
      clone.querySelectorAll('input[type=file]').forEach(element => element.removeAttribute('value'));
      clone.querySelectorAll('[aria-busy]').forEach(element => element.removeAttribute('aria-busy'));
      for (const id of ['download-tree-button', 'add-photos-button', 'audio-upload-button']) clone.querySelector(`#${id}`)?.removeAttribute('disabled');
      for (const id of ['download-status', 'photo-status', 'share-status']) {
        const element = clone.querySelector(`#${id}`);
        if (element) element.textContent = '';
      }
      const toast = clone.querySelector('#toast');
      if (toast) { toast.textContent = ''; toast.classList.remove('is-visible'); toast.dataset.visible = 'false'; toast.removeAttribute('hidden'); }
      const embeddedScript = document.createElement('script');
      embeddedScript.id = 'winter-wish-media';
      embeddedScript.type = 'application/json';
      embeddedScript.textContent = JSON.stringify(media).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
      clone.querySelector('head').append(embeddedScript);
      const html = '<!doctype html>\n' + clone.outerHTML;
      const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      const recipient = wish.recipient.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
      link.download = `winter-wish${recipient ? `-for-${recipient}` : ''}.html`;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      exportStatus('Your tree file is ready. Send the HTML file to include these photos and added audio.');
      document.documentElement.dataset.lastTreeExport = 'complete';
      return true;
    } catch (error) {
      exportStatus(error?.message || 'Your tree could not be saved. Please try again.');
      document.documentElement.dataset.lastTreeExport = 'error';
      return false;
    } finally {
      exporting = false;
      if (button) { button.disabled = false; button.removeAttribute('aria-busy'); }
    }
  }

  $('add-photos-button')?.addEventListener('click', () => fileInput?.click());
  fileInput?.addEventListener('change', async () => {
    const files = Array.from(fileInput.files || []);
    fileInput.value = '';
    await addFiles(files);
  });
  hanging.addEventListener('click', event => {
    const button = event.target.closest?.('.memory-card[data-card-id]');
    if (!button || !hanging.contains(button)) return;
    event.stopPropagation();
    openPhoto(button.dataset.cardId);
  });
  $('memory-list')?.addEventListener('click', event => {
    const button = event.target.closest?.('[data-remove-photo]');
    if (button) removePhoto(Number(button.dataset.removePhoto));
  });
  $('clear-photos-button')?.addEventListener('click', () => {
    if (adding) return;
    photos = [];
    dialog?.close?.();
    render();
    if (save()) status('Photos removed from this tree. Your original image files are unchanged.');
  });
  $('close-photo')?.addEventListener('click', () => dialog?.close());
  $('photo-prev')?.addEventListener('click', () => { if (photos.length) { active = (active + photos.length - 1) % photos.length; updatePhotoDialog(); } });
  $('photo-next')?.addEventListener('click', () => { if (photos.length) { active = (active + 1) % photos.length; updatePhotoDialog(); } });
  dialog?.addEventListener('keydown', event => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      $(event.key === 'ArrowLeft' ? 'photo-prev' : 'photo-next')?.click();
    }
  });
  dialog?.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
  });
  dialog?.addEventListener('close', () => { if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true }); });
  $('download-tree-button')?.addEventListener('click', exportTree);

  const api = Object.freeze({
    getPhotos: () => photos.map(photo => ({ ...photo })),
    addFiles, removePhoto, openPhoto, exportTree,
    getCount: () => photos.length,
    isBusy: () => adding
  });
  window.winterWishMemories = api;
  render();
  status(photos.length ? `${photos.length} photo ${photos.length === 1 ? 'memory is' : 'memories are'} hanging on your tree.` : 'Add up to six photos. Share Wish includes them in a personal link.');
  return api;
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setupMemories, { once: true });
  else setupMemories();
}
