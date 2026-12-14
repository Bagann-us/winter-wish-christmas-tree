/**
 * Audio files supplied for this project can be registered here after upload.
 * Keys: 'jingle-bells', 'mistletoe', 'last-christmas', 'custom'.
 * Each entry is { src, title?, artist?, type?, detail?, credit? }.
 * src is a relative public asset URL or the included track's exact hosted URL.
 * type is an optional audio MIME type.
 * Jingle Bells includes Kevin MacLeod's licensed instrumental. The two original
 * recording slots and a separate personal track wait for an uploaded audio file.
 * No external media player is used.
 */
export const INCLUDED_AUDIO_URL = 'https://winter-wish-shared-cards.belindayou1121.chatgpt.site/v1/audio/jingle-bells.mp3';
export const UPLOADED_AUDIO = Object.freeze({
  'jingle-bells': Object.freeze({
    src: INCLUDED_AUDIO_URL,
    title: 'Jingle Bells',
    artist: 'Kevin MacLeod',
    type: 'audio/mpeg',
    detail: 'Instrumental',
    credit: Object.freeze({
      artist: 'Kevin MacLeod',
      source: 'https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100187',
      license: 'CC BY 4.0',
      licenseUrl: 'https://creativecommons.org/licenses/by/4.0/'
    })
  })
});

const DATABASE_NAME = 'winter-wish-audio-v1';
const STORE_NAME = 'recordings';
export const AUDIO_FILE_LIMIT = 50 * 1024 * 1024;
export const AUDIO_TRACK_IDS = Object.freeze(['jingle-bells', 'mistletoe', 'last-christmas', 'custom']);

/** Validate the file itself, not a filename that could silently fetch a URL. */
export function validateAudioFile(file, name = file?.name || '') {
  if (!(file instanceof Blob) || file.size === 0) throw new Error('Please choose an audio file.');
  if (file.size > AUDIO_FILE_LIMIT) throw new Error('Please choose an audio file smaller than 50 MB.');
  const validType = /^audio\/[a-z0-9.+-]+$/i.test(file.type || '');
  const validName = /\.(mp3|m4a|wav|ogg|oga|aac|flac|webm)$/i.test(name);
  if (!validType && !validName) throw new Error('Choose an MP3, M4A, WAV, OGG, AAC, FLAC, or audio WebM file.');
  return file;
}

function openDatabase() {
  return new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) { reject(new Error('Audio storage is unavailable.')); return; }
    let settled = false;
    let request;
    const timer = setTimeout(() => {
      settled = true;
      reject(new Error('Audio storage did not respond.'));
    }, 4000);
    try { request = indexedDB.open(DATABASE_NAME, 1); }
    catch (error) { clearTimeout(timer); reject(error); return; }
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) request.result.createObjectStore(STORE_NAME, { keyPath: 'id' });
    };
    request.onsuccess = () => {
      clearTimeout(timer);
      if (settled) { request.result.close(); return; }
      settled = true;
      resolve(request.result);
    };
    request.onerror = () => {
      clearTimeout(timer);
      if (settled) return;
      settled = true;
      reject(request.error || new Error('Audio storage could not open.'));
    };
  });
}

async function transaction(mode, operation) {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    let result;
    const task = database.transaction(STORE_NAME, mode);
    const request = operation(task.objectStore(STORE_NAME));
    request.onsuccess = () => { result = request.result; };
    task.oncomplete = () => { database.close(); resolve(result); };
    task.onabort = task.onerror = () => { database.close(); reject(task.error || new Error('Audio storage is unavailable.')); };
  });
}

export function readStoredAudio() {
  return transaction('readonly', store => store.getAll());
}

export function saveStoredAudio(id, file, name) {
  if (!AUDIO_TRACK_IDS.includes(id)) return Promise.reject(new Error('Choose a song or Your MP3.'));
  validateAudioFile(file, name);
  return transaction('readwrite', store => store.put({ id, file, name, type: file.type, savedAt: Date.now() }));
}

export function deleteStoredAudio(id) {
  return transaction('readwrite', store => store.delete(id));
}
