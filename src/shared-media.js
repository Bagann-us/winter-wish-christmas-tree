/* Shared cards are encrypted in the sender's browser. The key stays in the URL fragment. */
export const SHARED_CARDS_API = 'https://winter-wish-shared-cards.belindayou1121.chatgpt.site/v1/cards';
export const SHARED_AUDIO_LIMIT = 12 * 1024 * 1024;
export const SHARED_BODY_LIMIT = 20 * 1024 * 1024;
const MAX_PHOTO_BYTES = 180 * 1024;
const TRACK_IDS = new Set(['jingle-bells', 'mistletoe', 'last-christmas', 'custom']);
const PALETTES = new Set(['gold', 'aurora', 'rose', 'ice', 'violet', 'ruby', 'rainbow']);
const COLORS = new Set(['gold', 'aurora', 'rose']);
const TOKEN = /^[A-Za-z0-9_-]{43}$/;

function text(value, limit, singleLine = false) {
  if (typeof value !== 'string') return '';
  let result = value.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '');
  if (singleLine) result = result.replace(/[\n\t]+/g, ' ');
  return Array.from(result.trim()).slice(0, limit).join('');
}

function binarySize(encoded) {
  return Math.floor(encoded.length * 3 / 4) - (encoded.endsWith('==') ? 2 : encoded.endsWith('=') ? 1 : 0);
}

export function validateSharedMedia(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || value.v !== 1) throw new Error('This card has an unsupported format.');
  const source = value.wish;
  if (!source || source.v !== 1 || typeof source !== 'object' || Array.isArray(source)) throw new Error('This card is missing its wish.');
  const recipient = text(source.recipient, 30, true);
  const message = text(source.message, 88);
  if (!recipient || !message || !PALETTES.has(source.palette) || !TRACK_IDS.has(source.track) || !COLORS.has(source.cardColor)) throw new Error('This card contains an incomplete wish.');
  const wish = { v: 1, recipient, message, palette: source.palette, track: source.track, cardColor: source.cardColor };
  if (!Array.isArray(value.photos) || value.photos.length > 6 || !Array.isArray(value.audio) || value.audio.length > 1) throw new Error('This card contains too many memories.');
  const photos = value.photos.map((photo, index) => {
    if (!photo || typeof photo.dataURL !== 'string' || photo.dataURL.length > MAX_PHOTO_BYTES * 1.4) throw new Error('A photo in this card is too large.');
    const match = /^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/.exec(photo.dataURL);
    if (!match || match[1].length % 4 !== 0 || binarySize(match[1]) > MAX_PHOTO_BYTES) throw new Error('A photo in this card could not be read.');
    return { id: `photo-${index}`, name: text(photo.name, 100, true) || 'A Christmas memory', dataURL: photo.dataURL };
  });
  const audio = value.audio.map(entry => {
    if (!entry || entry.id !== wish.track || !TRACK_IDS.has(entry.id) || typeof entry.dataURL !== 'string' || entry.dataURL.length > SHARED_AUDIO_LIMIT * 4 / 3 + 150) throw new Error('Choose an audio file up to 12 MB to include it in a link.');
    const match = /^data:(audio\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/]+={0,2})$/i.exec(entry.dataURL);
    if (!match || match[2].length % 4 !== 0 || binarySize(match[2]) > SHARED_AUDIO_LIMIT) throw new Error('The selected audio could not be included. Choose an audio file up to 12 MB.');
    return { id: entry.id, name: text(entry.name, 100, true) || 'Christmas music', type: match[1].toLowerCase(), dataURL: entry.dataURL, includedRecording: entry.includedRecording === true }; 
  });
  return { v: 1, wish, photos, audio };
}

function encodeToken(bytes) {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function decodeToken(value) {
  if (!TOKEN.test(value || '')) throw new Error('This card link is incomplete. Please ask the sender to copy the full link again.');
  const bytes = Uint8Array.from(atob(value.replace(/-/g, '+').replace(/_/g, '/') + '='), char => char.charCodeAt(0));
  if (bytes.length !== 32 || encodeToken(bytes) !== value) throw new Error('This card link is incomplete. Please ask the sender to copy the full link again.');
  return bytes;
}

function availableCrypto() {
  if (!globalThis.crypto?.subtle) throw new Error('Please open this page in an up-to-date browser using its secure website link.');
  return globalThis.crypto;
}

export async function encryptSharedMedia(media) {
  const safe = validateSharedMedia(media);
  const plaintext = new TextEncoder().encode(JSON.stringify(safe));
  if (plaintext.length + 28 > SHARED_BODY_LIMIT) throw new Error('This card is too large for a link. Choose a smaller audio file, or use Download Tree.');
  const crypto = availableCrypto();
  const keyBytes = crypto.getRandomValues(new Uint8Array(32));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await crypto.subtle.importKey('raw', keyBytes, 'AES-GCM', false, ['encrypt']);
  const ciphertext = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plaintext));
  const envelope = new Uint8Array(iv.length + ciphertext.length);
  envelope.set(iv); envelope.set(ciphertext, iv.length);
  return { envelope, key: encodeToken(keyBytes), media: safe };
}

export async function decryptSharedMedia(envelope, token) {
  const bytes = envelope instanceof Uint8Array ? envelope : new Uint8Array(envelope);
  if (bytes.length < 29 || bytes.length > SHARED_BODY_LIMIT) throw new Error('This card could not be opened. Its file is incomplete or too large.');
  const crypto = availableCrypto();
  const key = await crypto.subtle.importKey('raw', decodeToken(token), 'AES-GCM', false, ['decrypt']);
  let plaintext;
  try { plaintext = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.subarray(0, 12) }, key, bytes.subarray(12)); }
  catch (_) { throw new Error('This card link could not unlock the photos. Please ask the sender to copy the full link again.'); }
  try { return validateSharedMedia(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(plaintext))); }
  catch (error) { throw new Error(error?.message || 'This card could not be read.'); }
}

function asDataURL(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Your audio could not be read. Please add it again.'));
    reader.onload = () => resolve(String(reader.result));
    reader.readAsDataURL(blob);
  });
}

async function boundedResponse(response) {
  const declared = Number(response.headers.get('content-length'));
  if (declared > SHARED_BODY_LIMIT) throw new Error('This shared card is too large.');
  if (!response.body?.getReader) {
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.length > SHARED_BODY_LIMIT) throw new Error('This shared card is too large.');
    return bytes;
  }
  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > SHARED_BODY_LIMIT) { await reader.cancel(); throw new Error('This shared card is too large.'); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  return bytes;
}

async function timedRequest(url, options, read) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 60000);
  try {
    const response = await fetch(url, { ...options, signal: controller.signal, credentials: 'omit', mode: 'cors', cache: 'no-store', referrerPolicy: 'no-referrer' });
    return await read(response);
  } catch (error) {
    if (error?.name === 'AbortError') throw new Error('The connection took too long. Please try again.');
    if (error instanceof TypeError) throw new Error('The shared card service could not be reached. Check your connection and try again.');
    throw error;
  } finally { clearTimeout(timer); }
}

export async function createHostedShareUrl({ wish, photos, audioEntry, baseUrl }) {
  const audio = [];
  if (audioEntry) {
    if (!(audioEntry.file instanceof Blob) || !audioEntry.file.size) throw new Error('The selected audio could not be read. Please add it again.');
    if (audioEntry.file.size > SHARED_AUDIO_LIMIT) throw new Error('Your selected audio is over 12 MB. Choose a smaller MP3 to send a link, or use Download Tree to include this file.');
    const type = /^audio\/[a-z0-9.+-]+$/i.test(audioEntry.type || audioEntry.file.type) ? (audioEntry.type || audioEntry.file.type) : 'audio/mpeg';
    const blob = audioEntry.file.type === type ? audioEntry.file : new Blob([audioEntry.file], { type });
    audio.push({ id: audioEntry.id, name: audioEntry.name, type, dataURL: await asDataURL(blob), includedRecording: audioEntry.includedRecording === true });
  }
  const encrypted = await encryptSharedMedia({ v: 1, wish, photos: photos || [], audio });
  const result = await timedRequest(SHARED_CARDS_API, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: encrypted.envelope }, async response => {
    if (!response.ok) {
      if (response.status === 413) throw new Error('This card is too large for a link. Choose a smaller audio file, or use Download Tree.');
      if (response.status === 429) throw new Error('Too many cards were created recently. Please try again a little later.');
      throw new Error('Your card could not be saved. Please try Share Wish again.');
    }
    if (Number(response.headers.get('content-length')) > 4096) throw new Error('The card service returned an unexpected response.');
    const body = await response.text();
    if (body.length > 4096) throw new Error('The card service returned an unexpected response.');
    return JSON.parse(body);
  });
  if (!TOKEN.test(result?.id || '')) throw new Error('The card service returned an incomplete link. Please try again.');
  const link = new URL(baseUrl);
  link.search = '';
  link.hash = `card=${result.id}&key=${encrypted.key}`;
  return { url: link.href, photoCount: encrypted.media.photos.length, hasAudio: Boolean(audio.length) };
}

export function readHostedLink(hash) {
  if (typeof hash !== 'string' || !/(?:^#?|&)card(?:=|&|$)/.test(hash)) return null;
  if (hash.length > 200) throw new Error('This card link is incomplete. Please ask for the full link.');
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  if (params.size !== 2 || params.getAll('card').length !== 1 || params.getAll('key').length !== 1 || !TOKEN.test(params.get('card') || '')) throw new Error('This card link is incomplete. Please ask for the full link.');
  decodeToken(params.get('key'));
  return { id: params.get('card'), key: params.get('key') };
}

export async function loadSharedMedia() {
  if (typeof document === 'undefined' || !/(?:^#?|&)card(?:=|&|$)/.test(location.hash)) return null;
  if (document.readyState === 'loading') await new Promise(resolve => document.addEventListener('DOMContentLoaded', resolve, { once: true }));
  const cover = document.createElement('section');
  cover.id = 'shared-card-loader';
  cover.setAttribute('aria-live', 'polite');
  cover.style.cssText = 'position:fixed;inset:0;z-index:9999;display:grid;place-content:center;gap:18px;padding:32px;text-align:center;background:radial-gradient(ellipse at top,#143c35,#071516 70%);color:#f8edcf;font:16px/1.65 Georgia,serif';
  const title = document.createElement('h1');
  title.textContent = 'A Christmas Wish for You';
  title.style.cssText = 'font-weight:400;font-size:clamp(28px,6vw,48px);margin:0';
  const message = document.createElement('p');
  message.style.cssText = 'max-width:38em;margin:0 auto';
  const retry = document.createElement('button');
  retry.type = 'button'; retry.textContent = 'Try Again'; retry.hidden = true;
  retry.style.cssText = 'justify-self:center;padding:12px 28px;border:1px solid #bba36c;border-radius:999px;background:#183c33;color:#fff2d4;font:inherit;cursor:pointer';
  const newTree = document.createElement('a');
  newTree.href = location.href.split('#')[0]; newTree.textContent = 'Open a New Tree'; newTree.hidden = true;
  newTree.style.cssText = 'color:#d5c497;font:14px/1.5 system-ui,sans-serif';
  cover.append(title, message, retry, newTree); document.body.append(cover);
  return new Promise(resolve => {
    let working = false;
    async function attempt() {
      if (working) return;
      working = true; retry.hidden = true; newTree.hidden = true;
      message.textContent = 'Opening your card and bringing its memories to life…';
      document.documentElement.dataset.sharedCardState = 'loading';
      try {
        const link = readHostedLink(location.hash);
        const bytes = await timedRequest(`${SHARED_CARDS_API}/${link.id}`, {}, async response => {
          if (response.status === 404 || response.status === 410) throw new Error('This card could not be found. Please ask the sender for a new share link.');
          if (!response.ok) throw new Error('Your card could not be opened. Please try again.');
          return boundedResponse(response);
        });
        const media = await decryptSharedMedia(bytes, link.key);
        document.getElementById('winter-wish-media')?.remove();
        const embedded = document.createElement('script');
        embedded.id = 'winter-wish-media'; embedded.type = 'application/json'; embedded.dataset.sharedCard = 'true';
        embedded.textContent = JSON.stringify(media).replace(/</g, '\\u003c');
        document.head.append(embedded);
        document.documentElement.dataset.sharedCardState = 'ready';
        document.documentElement.dataset.sharedPhotoCount = String(media.photos.length);
        cover.remove(); resolve(media);
      } catch (error) {
        message.textContent = error?.message || 'Your card could not be opened. Please try again.';
        retry.hidden = false; newTree.hidden = false;
        document.documentElement.dataset.sharedCardState = 'error';
      } finally { working = false; }
    }
    retry.addEventListener('click', attempt);
    attempt();
  });
}
