/* Personal links and small, readable cards for the existing particle tree. */
import { createHostedShareUrl } from './shared-media.js';
const PUBLIC_PAGE = 'https://bagann-us.github.io/winter-wish-christmas-tree/';
const PALETTES = new Set(['gold', 'aurora', 'rose', 'ice', 'violet', 'ruby', 'rainbow']);
const CARD_COLORS = new Set(['gold', 'aurora', 'rose']);
const TRACKS = new Set(['jingle-bells', 'mistletoe', 'last-christmas', 'custom']);
const CARD_IDS = new Set(['personal', 'peace', 'magic', 'winter']);
const DEFAULT_MESSAGE = 'May your wishes come true this Christmas';
const MAX_FRAGMENT_LENGTH = 2500;

function canonicalShareBase() {
  try {
    const value = typeof document === 'undefined' ? '' : document.querySelector('meta[name="winter-wish-share-base"]')?.content;
    const url = new URL(value || PUBLIC_PAGE);
    if (url.protocol === 'https:' && url.hostname === 'bagann-us.github.io' && !url.port &&
        !url.username && !url.password && !url.search && !url.hash &&
        /^\/winter-wish-christmas-tree\/(?:preview\/)?$/.test(url.pathname)) return url.href;
  } catch (_) { /* Only the project's built-in public destinations are allowed. */ }
  return PUBLIC_PAGE;
}

function cleanText(value, limit, singleLine = false) {
  if (typeof value !== 'string') return '';
  let text = value.replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '');
  if (singleLine) text = text.replace(/[\n\t]+/g, ' ');
  return Array.from(text.trim()).slice(0, limit).join('');
}

function validatePayload(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || value.v !== 1) return null;
  const recipient = cleanText(value.recipient, 30, true);
  const message = cleanText(value.message, 88);
  if (!recipient || !message) return null;
  const palette = PALETTES.has(value.palette) ? value.palette : 'aurora';
  return {
    v: 1, recipient, message, palette,
    track: TRACKS.has(value.track) ? value.track : 'jingle-bells',
    cardColor: CARD_COLORS.has(value.cardColor) ? value.cardColor : CARD_COLORS.has(palette) ? palette : 'aurora'
  };
}

function encodePayload(value) {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

/** Decode a bounded, versioned link before the app chooses its initial state. */
export function readSharedWish(hash = typeof location === 'undefined' ? '' : location.hash) {
  if (typeof hash !== 'string' || hash.length > MAX_FRAGMENT_LENGTH) return null;
  const fragment = hash.startsWith('#') ? hash.slice(1) : hash;
  const params = new URLSearchParams(fragment);
  if (params.getAll('wish').length !== 1) {
    // A downloaded tree carries the same bounded wish alongside its media.
    // An explicit but malformed share token never falls back to embedded data.
    const isLoadedCard = params.has('card') && typeof document !== 'undefined' && document.getElementById('winter-wish-media')?.dataset.sharedCard === 'true';
    if (params.has('wish') || (fragment && fragment !== 'top' && !isLoadedCard)) return null;
    try {
      const embedded = typeof document === 'undefined' ? null : document.getElementById('winter-wish-media');
      if (!embedded?.textContent) return null;
      return validatePayload(JSON.parse(embedded.textContent).wish);
    } catch (_) { return null; }
  }
  const token = params.get('wish');
  if (!token || !/^[A-Za-z0-9_-]+$/.test(token) || token.length % 4 === 1) return null;
  try {
    const base64 = token.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(token.length / 4) * 4, '=');
    const binary = atob(base64);
    const bytes = Uint8Array.from(binary, char => char.charCodeAt(0));
    const json = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return validatePayload(JSON.parse(json));
  } catch (_) {
    return null;
  }
}

/** Generate a portable public link; no message is sent to a service. */
export function createShareUrl(payload, baseUrl = typeof location === 'undefined' ? PUBLIC_PAGE : location.href) {
  const validated = validatePayload({ ...payload, v: 1 });
  if (!validated) throw new TypeError('A recipient and wish are required to create a personal link.');
  let url;
  try { url = new URL(baseUrl); } catch (_) { url = new URL(canonicalShareBase()); }
  const localHost = ['localhost', '127.0.0.1', '0.0.0.0', '[::1]'].includes(url.hostname);
  if (!['https:', 'http:'].includes(url.protocol) || localHost) url = new URL(canonicalShareBase());
  url.search = '';
  url.hash = `wish=${encodePayload(validated)}`;
  return url.href;
}

/**
 * getState supplies recipient/message/palette/cardColor. commitWish commits the
 * current inline draft synchronously. The app owns persistence and music.
 */
export function setupWishSharing(options = {}) {
  const doc = options.document || document;
  const $ = id => doc.getElementById(id);
  const shared = options.initialSharedWish || readSharedWish();
  const cardButtons = Array.from(doc.querySelectorAll('#hanging-cards button[data-card]'));
  const colorButtons = Array.from(doc.querySelectorAll('.card-color-picker button[data-card-color]'));
  const cardDialog = $('card-dialog');
  const cardArt = $('card-art');
  const illustrations = Array.from(doc.querySelectorAll('#card-art [data-card-art]'));
  const shareDialog = $('share-dialog');
  const welcomeDialog = $('welcome-dialog');
  const listeners = [];
  const previousFocus = new WeakMap();
  const skipFocusRestore = new WeakSet();
  let destroyed = false;
  let activeCard = 'personal';
  let localColor = 'aurora';
  let copying = false;
  let shareGeneration = 0;
  let preparedShare = null;

  function state() { return options.getState?.() || {}; }
  const initial = state();
  localColor = CARD_COLORS.has(initial.cardColor) ? initial.cardColor
    : CARD_COLORS.has(shared?.cardColor) ? shared.cardColor
      : CARD_COLORS.has(initial.palette) ? initial.palette : 'aurora';

  function listen(element, event, callback) {
    if (!element) return;
    element.addEventListener(event, callback);
    listeners.push([element, event, callback]);
  }

  function toast(text) { if (!destroyed) options.toast?.(text); }

  function openDialog(dialog) {
    if (!dialog || destroyed || dialog.open) return;
    previousFocus.set(dialog, doc.activeElement);
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
  }

  function closeDialog(dialog, restoreFocus = true) {
    if (!dialog) return;
    if (!restoreFocus) skipFocusRestore.add(dialog);
    if (typeof dialog.close === 'function') dialog.close();
    else {
      dialog.removeAttribute('open');
      if (dialog === cardDialog) movePlayer('page');
      restoreDialogFocus(dialog);
    }
  }

  function restoreDialogFocus(dialog) {
    if (skipFocusRestore.has(dialog)) { skipFocusRestore.delete(dialog); return; }
    if (doc.querySelector('dialog[open]')) return;
    const target = previousFocus.get(dialog);
    if (target?.isConnected && !target.closest?.('dialog:not([open])')) target.focus?.({ preventScroll: true });
  }

  function movePlayer(location) {
    const panel = $('music-player-panel');
    const destination = $(location === 'card' ? 'card-music-slot' : 'music-player-home');
    if (!panel || !destination || panel.parentElement === destination) return;
    destination.appendChild(panel);
    doc.dispatchEvent(new CustomEvent('winterwish:player-moved', { detail: { location } }));
  }

  for (const dialog of [cardDialog, shareDialog, welcomeDialog]) {
    listen(dialog, 'click', event => {
      if (event.target !== dialog) return;
      const bounds = dialog.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right ||
          event.clientY < bounds.top || event.clientY > bounds.bottom) closeDialog(dialog);
    });
    listen(dialog, 'close', () => {
      if (dialog === cardDialog) movePlayer('page');
      restoreDialogFocus(dialog);
    });
  }

  function getCardColor() {
    const current = state().cardColor;
    return CARD_COLORS.has(current) ? current : localColor;
  }

  function cardContent(id) {
    const current = state();
    if (id === 'peace') return {
      title: 'A Christmas Postcard', recipient: 'Someone Special', color: 'gold', art: 'peace',
      message: 'Sending a little Christmas cheer, a warm hug, and wishes for a joyful holiday season.'
    };
    if (id === 'magic') return {
      title: 'Home for the Holidays', recipient: 'Someone Special', color: 'rose', art: 'magic',
      message: 'May your home be warm, your heart be light, and your holidays filled with love.'
    };
    if (id === 'winter') return {
      title: 'A Winter Wonderland', recipient: 'Someone Special', color: 'pearl', art: 'winter',
      message: 'May quiet winter days bring you peace, wonder, and a little Christmas magic.'
    };
    return {
      title: 'A Wish, Just for You',
      recipient: cleanText(current.recipient, 30, true) || 'Someone Special',
      message: cleanText(current.message, 88) || DEFAULT_MESSAGE,
      color: getCardColor()
    };
  }

  function renderCardContent() {
    const content = cardContent(activeCard);
    if ($('card-title')) $('card-title').textContent = content.title;
    if ($('card-recipient')) $('card-recipient').textContent = `TO — ${content.recipient}`;
    if ($('card-message')) $('card-message').textContent = content.message;
    const art = content.art || '';
    if (cardArt) {
      cardArt.hidden = !art;
      cardArt.dataset.cardArt = art;
    }
    for (const illustration of illustrations) {
      const visible = illustration.dataset.cardArt === art;
      if (visible) illustration.removeAttribute('hidden');
      else illustration.setAttribute('hidden', '');
      illustration.setAttribute('aria-hidden', String(!visible));
    }
    if (cardDialog) {
      cardDialog.dataset.cardColor = content.color;
      cardDialog.dataset.cardId = activeCard;
      cardDialog.dataset.cardArt = art;
    }
  }

  function render() {
    if (destroyed) return;
    const currentColor = getCardColor();
    for (const button of cardButtons) {
      const id = button.dataset.card;
      const content = cardContent(id);
      button.dataset.cardColor = content.color;
      const label = id === 'personal' ? `Open the wish for ${content.recipient}` : `Open the ${content.title} card`;
      button.setAttribute('aria-label', label);
      button.title = label;
    }
    for (const button of colorButtons) {
      const selected = button.dataset.cardColor === currentColor;
      button.setAttribute('aria-pressed', String(selected));
      button.classList.toggle('is-active', selected);
    }
    if (cardDialog?.open) renderCardContent();
  }

  function openCard(id = 'personal') {
    if (destroyed || !CARD_IDS.has(id)) return;
    activeCard = id;
    renderCardContent();
    movePlayer('card');
    openDialog(cardDialog);
    if ($('hanging-cards')) $('hanging-cards').dataset.lastOpened = id;
  }

  function updateAnchors(anchors) {
    if (destroyed) return;
    const positionedButtons = Array.from(doc.querySelectorAll('#hanging-cards button[data-card], #hanging-cards button[data-card-id]'));
    const positioned = new Set();
    for (const anchor of Array.isArray(anchors) ? anchors : []) {
      if (!anchor || typeof anchor !== 'object') continue;
      const button = positionedButtons.find(item => (item.dataset.card || item.dataset.cardId) === anchor.id);
      if (!button || !Number.isFinite(anchor.x) || !Number.isFinite(anchor.y)) continue;
      const depth = Math.max(0, Math.min(1, Number(anchor.depth) || 0));
      const scale = Math.max(.8, Math.min(1.22, Number(anchor.scale) || 1));
      button.hidden = anchor.visible === false;
      button.style.left = `${anchor.x.toFixed(2)}px`;
      button.style.top = `${anchor.y.toFixed(2)}px`;
      button.style.transform = `translate(-50%, -50%) scale(${scale.toFixed(3)})`;
      button.style.opacity = (.65 + depth * .35).toFixed(3);
      button.style.zIndex = String(2 + Math.round(depth * 10));
      button.dataset.depth = depth.toFixed(3);
      positioned.add(button);
    }
    for (const button of positionedButtons) {
      if (!positioned.has(button)) button.hidden = true;
    }
    if ($('hanging-cards')) $('hanging-cards').dataset.ready = String(positioned.size === positionedButtons.length && positioned.size > 0);
  }

  function createLink() {
    const current = state();
    return createShareUrl({
      recipient: cleanText(current.recipient, 30, true) || 'Someone Special',
      message: cleanText(current.message, 88) || DEFAULT_MESSAGE,
      palette: current.palette,
      track: options.getTrackId?.() || current.track || 'jingle-bells',
      cardColor: getCardColor()
    }, options.baseUrl || (typeof location === 'undefined' ? PUBLIC_PAGE : location.href));
  }

  async function openShare() {
    if (destroyed) return;
    const generation = ++shareGeneration;
    options.commitWish?.();
    render();
    const copyButton = $('copy-share-link');
    const input = $('share-link');
    if (input) input.value = '';
    if (copyButton) { copyButton.disabled = true; copyButton.setAttribute('aria-busy', 'true'); }
    if ($('share-status')) $('share-status').textContent = 'Preparing your personal link…';
    if (shareDialog) shareDialog.dataset.copyState = 'preparing';
    openDialog(shareDialog);
    try {
      await window.winterWishMusic?.ready;
      if (destroyed || generation !== shareGeneration) return;
      if (window.winterWishMemories?.isBusy?.()) throw new Error('Your photos are still being prepared. Please try Share Wish again in a moment.');
      const plainLink = createLink();
      const wish = readSharedWish(new URL(plainLink).hash);
      const photos = window.winterWishMemories?.getPhotos?.() || [];
      const audioEntry = (window.winterWishMusic?.getLocalAudioEntries?.() || []).find(entry => entry.id === wish.track);
      let link = plainLink;
      let sharedMedia = null;
      if (photos.length || audioEntry) {
        if ($('share-status')) $('share-status').textContent = 'Saving your wish, photos, and selected music…';
        const signature = JSON.stringify({ wish, photos });
        if (preparedShare?.signature === signature && preparedShare.file === audioEntry?.file) {
          sharedMedia = preparedShare.result;
        } else {
          sharedMedia = await createHostedShareUrl({ wish, photos, audioEntry, baseUrl: plainLink });
          preparedShare = { signature, file: audioEntry?.file, result: sharedMedia };
        }
        link = sharedMedia.url;
      }
      if (destroyed || generation !== shareGeneration) return;
      if (input) input.value = link;
      const included = sharedMedia
        ? `Your wish${sharedMedia.photoCount ? `, ${sharedMedia.photoCount} photo ${sharedMedia.photoCount === 1 ? 'memory' : 'memories'}` : ''}${sharedMedia.hasAudio ? ', and selected audio' : ''} ${sharedMedia.photoCount || sharedMedia.hasAudio ? 'are' : 'is'} ready. `
        : '';
      if ($('share-status')) $('share-status').textContent = `${included}Copy the full link and send it to someone special. Anyone with the complete link can open this card.`;
      if (shareDialog) shareDialog.dataset.copyState = 'ready';
    } catch (error) {
      if (destroyed || generation !== shareGeneration) return;
      if (input) input.value = '';
      if ($('share-status')) $('share-status').textContent = error?.message || 'Your card could not be saved. Please try Share Wish again.';
      if (shareDialog) shareDialog.dataset.copyState = 'error';
    } finally {
      if (!destroyed && generation === shareGeneration && copyButton) {
        copyButton.disabled = !input?.value;
        copyButton.removeAttribute('aria-busy');
      }
    }
  }

  async function copyLink() {
    const input = $('share-link');
    if (!input?.value || copying || destroyed) return;
    copying = true;
    const button = $('copy-share-link');
    if (button) { button.disabled = true; button.setAttribute('aria-busy', 'true'); }
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(input.value);
      if (destroyed) return;
      if ($('share-status')) $('share-status').textContent = 'Link copied. Paste it into a message to your friend.';
      if (shareDialog) shareDialog.dataset.copyState = 'copied';
      toast('Your personal wish link has been copied.');
    } catch (_) {
      if (destroyed) return;
      input.focus(); input.select?.();
      input.setSelectionRange?.(0, input.value.length);
      if ($('share-status')) $('share-status').textContent = 'Select and copy the link, then paste it into a message to your friend.';
      if (shareDialog) shareDialog.dataset.copyState = 'manual';
    } finally {
      copying = false;
      if (button) { button.disabled = false; button.removeAttribute('aria-busy'); }
    }
  }

  function openSharedCard(withMusic) {
    closeDialog(welcomeDialog, false);
    openCard('personal');
    options.celebrate?.();
    if (!withMusic) return;
    // This call stays in the click gesture. The player decides whether sound
    // can start and exposes its own controls if the browser requires another tap.
    try {
      const playing = options.playMusic?.();
      if (playing && typeof playing.catch === 'function') playing.catch(() => toast('Tap Play in the music player to start your song.'));
    } catch (_) { toast('Tap Play in the music player to start your song.'); }
  }

  for (const button of cardButtons) listen(button, 'click', event => {
    event.stopPropagation();
    openCard(button.dataset.card);
  });
  for (const button of colorButtons) listen(button, 'click', () => {
    const color = button.dataset.cardColor;
    if (!CARD_COLORS.has(color)) return;
    localColor = color;
    options.onCardColorChange?.(color);
    render();
  });
  listen($('share-button'), 'click', openShare);
  listen($('copy-share-link'), 'click', copyLink);
  listen($('close-share'), 'click', () => closeDialog(shareDialog));
  listen($('close-card'), 'click', () => closeDialog(cardDialog));
  listen($('open-shared-card'), 'click', () => openSharedCard(true));
  listen($('open-shared-silent'), 'click', () => openSharedCard(false));
  listen(doc, 'winterwish:photos-changed', () => {
    if (typeof options.scene?.getCardAnchors === 'function') updateAnchors(options.scene.getCardAnchors());
  });

  render();
  if (typeof options.scene?.getCardAnchors === 'function') updateAnchors(options.scene.getCardAnchors());
  if (shared) {
    if ($('welcome-recipient')) $('welcome-recipient').textContent = shared.recipient;
    if (welcomeDialog) welcomeDialog.dataset.sharedWish = 'true';
    openDialog(welcomeDialog);
  }

  return {
    render, updateAnchors, openCard, getCardColor, createLink,
    destroy() {
      if (destroyed) return;
      destroyed = true;
      shareGeneration++;
      listeners.forEach(([element, event, handler]) => element.removeEventListener(event, handler));
      movePlayer('page');
      for (const dialog of [cardDialog, shareDialog, welcomeDialog]) {
        if (dialog?.open) closeDialog(dialog, false);
      }
    }
  };
}
