import { readSharedWish, setupWishSharing } from './wish-sharing.js';
import { UPLOADED_AUDIO, INCLUDED_AUDIO_URL, AUDIO_TRACK_IDS, validateAudioFile, readStoredAudio, saveStoredAudio, deleteStoredAudio } from './audio-library.js';

(() => {
  'use strict';

  const STORAGE_KEY = 'winter-wish-particles-en-v1';
  const WISH_LIMIT = 88;
  const DEFAULTS = Object.freeze({
    palette: 'aurora',
    snow: true,
    track: 'jingle-bells',
    cardColor: 'aurora',
    recipient: 'Someone Special',
    message: 'May your wishes come true this Christmas'
  });
  const PALETTE_NAMES = {
    gold: 'Golden Night',
    aurora: 'Aurora Forest',
    rose: 'Rose Galaxy',
    ice: 'Winter Frost',
    violet: 'Violet Starlight',
    ruby: 'Ruby Christmas',
    rainbow: 'Northern Lights'
  };
  const PALETTE_COLORS = {
    gold: ['#e7c382', '#9dbfa4', '#ffdf9d'],
    aurora: ['#9bded3', '#a6b7f1', '#b3eee0'],
    rose: ['#efb2c9', '#cbb7ea', '#ffd2dd'],
    ice: ['#d7f1ff', '#b9d9ef', '#f5fbff'],
    violet: ['#d7b1f5', '#9ebcf3', '#ebd6ff'],
    ruby: ['#ffb7bb', '#d98d9e', '#ffdad0'],
    rainbow: ['#bdedd2', '#b8b5ef', '#f7d09e']
  };
  const FALLBACK_TRACKS = {
    'jingle-bells': { name: 'Jingle Bells', source: 'synth', detail: 'Gentle bell instrumental' },
    mistletoe: { name: 'Mistletoe', source: 'pending', artist: 'Justin Bieber' },
    'last-christmas': { name: 'Last Christmas', source: 'pending', artist: 'Wham!' },
    custom: { name: 'Your MP3', source: 'pending' }
  };
  function configuredAudio(entry) {
    if (!entry || typeof entry !== 'object' || typeof entry.src !== 'string' || !entry.src.trim()) return null;
    try {
      const page = new URL(document.baseURI || location.href);
      const url = new URL(entry.src.trim(), page);
      if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password ||
          (url.origin !== page.origin && url.href !== INCLUDED_AUDIO_URL)) return null;
      const text = (value, limit) => typeof value === 'string' ? Array.from(value.trim()).slice(0, limit).join('') : '';
      const type = text(entry.type, 100);
      const credit = entry.credit && /^https:\/\//i.test(entry.credit.source || '') && /^https:\/\//i.test(entry.credit.licenseUrl || '') ? {
        artist: text(entry.credit.artist, 80), source: entry.credit.source,
        license: text(entry.credit.license, 80), licenseUrl: entry.credit.licenseUrl
      } : null;
      return {
        src: url.href,
        title: text(entry.title, 120),
        artist: text(entry.artist, 80),
        detail: text(entry.detail, 80),
        credit,
        type: /^audio\/[a-z0-9.+-]+$/i.test(type) ? type : ''
      };
    } catch (_) { return null; }
  }
  const BASE_TRACKS = Object.freeze(Object.fromEntries(Object.entries(FALLBACK_TRACKS).map(([id, fallback]) => {
    const supplied = Object.hasOwn(UPLOADED_AUDIO, id) ? configuredAudio(UPLOADED_AUDIO[id]) : null;
    return [id, supplied ? {
      ...fallback, source: 'audio', src: supplied.src, type: supplied.type,
      name: supplied.title || fallback.name, artist: supplied.artist || fallback.artist || '',
      detail: supplied.detail || '', credit: supplied.credit
    } : fallback];
  })));

  function start() {
    const $ = (id) => document.getElementById(id);
    const canvas = $('christmas-tree');
    if (!canvas) return;

    const TRACKS = { ...BASE_TRACKS };
    const localRecordings = new Map();
    const pendingAudioWrites = new Map();
    let audioSelectionGeneration = 0;
    const motionQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    let stored = {};
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) stored = parsed;
    } catch (_) { /* Preferences are optional when storage is unavailable. */ }

    const cleanText = (value, fallback, maxLength) => {
      if (typeof value !== 'string') return fallback;
      return Array.from(value.replace(/\r\n?/g, '\n').trim()).slice(0, maxLength).join('') || fallback;
    };
    const incomingWish = readSharedWish();
    const isolatedAudio = Boolean(incomingWish || $('winter-wish-media'));
    const state = {
      palette: Object.hasOwn(PALETTE_NAMES, stored.palette) ? stored.palette : DEFAULTS.palette,
      track: Object.hasOwn(TRACKS, stored.track) ? stored.track : DEFAULTS.track,
      cardColor: ['gold', 'aurora', 'rose'].includes(stored.cardColor) ? stored.cardColor : DEFAULTS.cardColor,
      snow: typeof stored.snow === 'boolean' ? stored.snow : DEFAULTS.snow,
      motion: typeof stored.motion === 'boolean' ? stored.motion : !motionQuery?.matches,
      recipient: cleanText(stored.recipient, DEFAULTS.recipient, 30),
      message: cleanText(stored.message, DEFAULTS.message, WISH_LIMIT)
    };
    if (incomingWish) {
      for (const field of ['recipient', 'message', 'palette', 'track', 'cardColor']) state[field] = incomingWish[field];
    }
    let scene;
    let sharing;
    let soundOn = false;
    let toastTimeout;
    let motionChosen = typeof stored.motion === 'boolean';
    let musicGeneration = 0;
    let musicRequested = false;
    let tapAudioEpoch = 0;
    let audio = null;
    let exporting = false;
    let celebrationCount = 0;
    let scattered = false;
    let audioPlayer = null;
    let playbackState = 'idle';

    function persist() {
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (_) { /* Keep working without storage. */ }
    }

    function toast(message) {
      const element = $('toast');
      if (!element) return;
      clearTimeout(toastTimeout);
      element.textContent = message;
      element.hidden = false;
      element.classList.add('is-visible');
      element.dataset.visible = 'true';
      toastTimeout = setTimeout(() => {
        element.classList.remove('is-visible');
        element.dataset.visible = 'false';
      }, 3500);
    }

    function setToggle(id, pressed, actionLabel) {
      const button = $(id);
      if (!button) return;
      button.setAttribute('aria-pressed', String(pressed));
      button.setAttribute('aria-label', actionLabel);
      button.title = actionLabel;
      button.dataset.active = String(pressed);
    }

    function renderState() {
      document.documentElement.dataset.palette = state.palette;
      document.body.dataset.palette = state.palette;
      document.documentElement.dataset.motion = state.motion ? 'on' : 'off';
      setToggle('snow-toggle', state.snow, state.snow ? 'Turn snow off' : 'Turn snow on');
      setToggle('motion-toggle', state.motion, state.motion ? 'Pause animation' : 'Play animation');
      if ($('scatter-button')) {
        $('scatter-button').textContent = scattered ? 'Gather the Tree' : 'Scatter into Stars';
        $('scatter-button').setAttribute('aria-pressed', String(scattered));
      }
      const musicActive = soundOn || musicRequested;
      setToggle('sound-toggle', musicActive, musicActive ? 'Pause Christmas music' : 'Play Christmas music');
      if ($('sound-toggle')) $('sound-toggle').dataset.playback = playbackState;
      setToggle('card-music-toggle', musicActive, musicActive ? 'Pause music' : 'Play music');
      if ($('card-music-toggle')) $('card-music-toggle').textContent = musicActive ? 'Pause music' : 'Play music';
      if ($('song-select')) {
        $('song-select').value = state.track;
        for (const option of $('song-select').options || []) {
          const optionTrack = TRACKS[option.value];
          if (!optionTrack) continue;
          const suffix = optionTrack.local && !optionTrack.includedRecording ? 'Your audio' : optionTrack.source === 'synth' ? 'Bell version' : optionTrack.source === 'pending' ? 'Audio needed' : optionTrack.detail || 'Audio recording';
          option.textContent = `${optionTrack.name}${optionTrack.artist ? ` — ${optionTrack.artist}` : ''} · ${suffix}`;
        }
      }
      const track = TRACKS[state.track];
      if ($('music-status')) {
        const statuses = {
          idle: track.source === 'pending' ? state.track === 'custom' ? 'Upload your own MP3, then press Music to listen.' : `Audio needed: add a recording to play ${track.name} here.` : `${track.name} selected. Press Music to listen.`,
          loading: 'Starting the music…',
          playing: track.source === 'audio' ? `Playing ${track.local ? track.fileName : track.name}${!track.local && track.artist ? ` — ${track.artist}` : ''}.` : 'Playing Jingle Bells — gentle bell instrumental.',
          paused: `${track.name} is paused. Press Music to continue.`,
          ended: `${track.name} has finished. Press Music to listen again.`,
          buffering: `Buffering ${track.name}…`,
          'audio-ready': 'Your audio is ready. Press Play in the player to start.',
          'audio-error': 'This file could not play. Try an MP3 or another audio file.',
          'needs-file': state.track === 'custom' ? 'Choose Upload MP3 to add your own song.' : `Audio needed: the original recording of ${track.name} has not been added. Choose Add Audio to use your file.`,
          unavailable: 'Audio is unavailable in this browser.'
        };
        $('music-status').textContent = statuses[playbackState] || statuses.idle;
      }
      if ($('audio-upload-button')) $('audio-upload-button').textContent = track.local ? state.track === 'custom' ? 'Replace MP3' : 'Replace Audio' : state.track === 'custom' ? 'Upload MP3' : 'Add Audio';
      if ($('remove-audio-button')) $('remove-audio-button').hidden = !track.local;
      if ($('audio-local-note')) {
        $('audio-local-note').textContent = track.local
          ? `${track.fileName} · ${track.embedded ? 'Included with this tree.' : track.saved ? 'Saved in this browser.' : 'Available on this page.'} Share Wish includes your photos and selected audio (up to 12 MB for links). Use Download Tree for larger files.`
          : track.source === 'pending' ? state.track === 'custom' ? 'Your own song gets its own place in the playlist.' : 'Add the original recording to this song slot, or choose Your MP3 for a different song.' : 'This instrumental is ready to play. Choose Your MP3 to add your own song.';
      }
      if ($('audio-credit')) {
        const credit = track.credit;
        $('audio-credit').hidden = !credit;
        $('audio-credit').replaceChildren();
        if (credit) {
          const artist = document.createElement('a');
          artist.href = credit.source;
          artist.textContent = credit.artist;
          const license = document.createElement('a');
          license.href = credit.licenseUrl;
          license.textContent = credit.license;
          for (const link of [artist, license]) {
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
            link.style.color = 'inherit';
          }
          $('audio-credit').append('Jingle Bells by ', artist, ' · ', license, '. Compressed for web playback.');
        }
      }
      document.body.dataset.audioSource = track.source;
      document.body.dataset.audioLocal = String(Boolean(track.local));
      document.querySelectorAll('[data-palette]').forEach((button) => {
        if (!(button instanceof HTMLButtonElement)) return;
        const active = button.dataset.palette === state.palette;
        button.setAttribute('aria-pressed', String(active));
        button.classList.toggle('is-active', active);
      });
      if ($('palette-name')) $('palette-name').textContent = PALETTE_NAMES[state.palette];
      if ($('recipient-display')) $('recipient-display').textContent = state.recipient;
      if ($('wish-message')) $('wish-message').textContent = state.message;
      canvas.dataset.wish = state.message;
      canvas.dataset.recipient = state.recipient;
      canvas.dataset.cardColor = state.cardColor;
      canvas.dataset.track = state.track;
      sharing?.render();
    }

    renderState();
    try {
      if (typeof window.createChristmasScene !== 'function') throw new Error('The tree renderer is not available.');
      scene = window.createChristmasScene(canvas, {
        palette: state.palette,
        snow: state.snow,
        motion: state.motion,
        onCardAnchors: (anchors) => sharing?.updateAnchors(anchors),
        onInteract: (event) => {
          if (event?.type === 'tap') return playTapChime();
          if (event?.type === 'scatter') {
            scattered = Boolean(event.scattered);
            renderState();
          }
        }
      });
    } catch (error) {
      console.error('Christmas tree could not start:', error);
      toast('The Christmas tree could not load. Please refresh and try again.');
    }

    $('snow-toggle')?.addEventListener('click', () => {
      state.snow = !state.snow;
      scene?.setSnow(state.snow);
      renderState();
      persist();
    });
    $('motion-toggle')?.addEventListener('click', () => {
      motionChosen = true;
      state.motion = !state.motion;
      scene?.setMotion(state.motion);
      renderState();
      persist();
      toast(state.motion ? 'Let the starlight dance.' : 'Animation paused. Enjoy this peaceful moment.');
    });
    $('scatter-button')?.addEventListener('click', () => {
      if (typeof scene?.setScattered !== 'function') return;
      scattered = !scattered;
      scene.setScattered(scattered);
      renderState();
    });
    motionQuery?.addEventListener?.('change', (event) => {
      if (motionChosen) return;
      state.motion = !event.matches;
      scene?.setMotion(state.motion);
      renderState();
    });
    document.querySelectorAll('button[data-palette]').forEach((button) => {
      button.addEventListener('click', () => {
        const palette = button.dataset.palette;
        if (!Object.hasOwn(PALETTE_NAMES, palette)) return;
        state.palette = palette;
        scene?.setPalette(palette);
        renderState();
        persist();
      });
    });

    // The public-domain Jingle Bells melody is synthesized locally.
    // The other song slots use supplied audio recordings, never embedded videos.
    const songs = [{
      name: 'Jingle Bells',
      bpm: 96,
      notes: [
        'E5/1 E5/1 E5/2 | E5/1 E5/1 E5/2',
        'E5/1 G5/1 C5/1.5 D5/.5 | E5/4',
        'F5/1 F5/1 F5/1.5 F5/.5 | F5/1 E5/1 E5/1 E5/.5 E5/.5',
        'E5/1 D5/1 D5/1 E5/1 | D5/2 G5/2',
        'E5/1 E5/1 E5/2 | E5/1 E5/1 E5/2',
        'E5/1 G5/1 C5/1.5 D5/.5 | E5/4',
        'F5/1 F5/1 F5/1.5 F5/.5 | F5/1 E5/1 E5/1 E5/.5 E5/.5',
        'G5/1 G5/1 F5/1 D5/1 | C5/4 R/3'
      ].join(' | ')
    }];
    const pitchClasses = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
    function noteNumber(name) {
      if (name === 'R') return null;
      const match = /^([A-G])([#b]?)([0-8])$/.exec(name);
      if (!match) throw new Error('Invalid melody note.');
      const accidental = match[2] === '#' ? 1 : match[2] === 'b' ? -1 : 0;
      return (Number(match[3]) + 1) * 12 + pitchClasses[match[1]] + accidental;
    }
    const medley = songs.flatMap((song, songIndex) => {
      let phraseStart = true;
      return song.notes.split(/\s+/).flatMap((token) => {
        if (token === '|') { phraseStart = true; return []; }
        const [note, beats] = token.split('/');
        const duration = Number(beats) * 60 / song.bpm;
        if (!(duration > 0)) throw new Error('Invalid melody duration.');
        const entry = { midi: noteNumber(note), duration, songIndex, phraseStart };
        phraseStart = false;
        return [entry];
      });
    });

    function idleAudioLater() {
      if (!audio) return;
      clearTimeout(audio.idleTimer);
      audio.idleTimer = setTimeout(() => {
        if (!musicRequested && !soundOn && audio && audio.nodes.size === 0) {
          audio.context.suspend().catch(() => {});
        }
      }, 200);
    }

    function ensureAudio() {
      try {
        if (!audio || audio.context.state === 'closed') {
          const AudioContext = window.AudioContext || window.webkitAudioContext;
          if (!AudioContext) return Promise.reject(new Error('Audio is not supported.'));
          const context = new AudioContext();
          const master = context.createGain();
          master.gain.value = 0.28;
          master.connect(context.destination);
          audio = {
            context, master, nodes: new Set(), timer: null, idleTimer: null,
            cursor: 0, currentSong: 0, nextTime: 0, scheduledEvents: [], lastChimeAt: -Infinity
          };
        }
        clearTimeout(audio.idleTimer);
        // resume() is invoked synchronously inside a click/tap handler.
        return audio.context.resume();
      } catch (error) { return Promise.reject(error); }
    }

    function stopVoice(voice) {
      try { voice.oscillator.stop(); } catch (_) { /* Already stopped. */ }
      voice.oscillator.disconnect();
      voice.gain.disconnect();
      audio?.nodes.delete(voice);
    }

    function scheduleBell(midi, at, duration, kind = 'music', strength = 1) {
      if (!audio || !Number.isFinite(midi)) return;
      const frequency = 440 * Math.pow(2, (midi - 69) / 12);
      const partials = [[1, 0.14], [2.002, 0.022], [3.99, 0.005]];
      partials.forEach(([ratio, volume]) => {
        const oscillator = audio.context.createOscillator();
        const gain = audio.context.createGain();
        oscillator.type = 'sine';
        oscillator.frequency.value = frequency * ratio;
        gain.gain.setValueAtTime(0.0001, at);
        gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume * strength), at + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
        oscillator.connect(gain);
        gain.connect(audio.master);
        const voice = { oscillator, gain, kind, at };
        audio.nodes.add(voice);
        oscillator.onended = () => {
          oscillator.disconnect();
          gain.disconnect();
          audio?.nodes.delete(voice);
          if (!musicRequested && audio?.nodes.size === 0) idleAudioLater();
        };
        oscillator.start(at);
        oscillator.stop(at + duration + 0.02);
      });

    }

    function scheduleMusic() {
      if (!audio || !soundOn || !musicRequested || document.hidden || audio.context.state !== 'running') return;
      const now = audio.context.currentTime;
      audio.scheduledEvents = audio.scheduledEvents.filter((entry) => entry.at > now - 0.1);
      // Avoid a burst of catch-up notes after an operating-system interruption.
      if (audio.nextTime < now - 0.4) audio.nextTime = now + 0.06;
      while (audio.nextTime < now + 0.22) {
        const eventIndex = audio.cursor;
        const event = medley[eventIndex];
        audio.currentSong = event.songIndex;
        audio.scheduledEvents.push({ eventIndex, at: audio.nextTime });
        if (event.midi !== null) {
          const length = Math.max(0.65, Math.min(2.4, event.duration * 1.3));
          scheduleBell(event.midi, audio.nextTime, length, 'music', 0.85);
          if (event.phraseStart) scheduleBell(event.midi - 12, audio.nextTime, 2.5, 'music', 0.20);
        }
        audio.nextTime += event.duration;
        audio.cursor = (eventIndex + 1) % medley.length;
      }
    }

    function playTapChime() {
      if (document.hidden) return Promise.resolve();
      const epoch = tapAudioEpoch;
      return ensureAudio().then(() => {
        if (epoch !== tapAudioEpoch || document.hidden || !audio) {
          if (audio && document.hidden) audio.context.suspend().catch(() => {});
          return;
        }
        const now = audio.context.currentTime;
        if (now - audio.lastChimeAt < 0.12) return;
        audio.lastChimeAt = now;
        const taps = [...audio.nodes].filter((voice) => voice.kind === 'tap');
        while (taps.length > 24) stopVoice(taps.shift());
        const pitch = { gold: 79, aurora: 81, rose: 83, ice: 86, violet: 83, ruby: 79, rainbow: 84 }[state.palette];
        scheduleBell(pitch, now + 0.008, 1.15, 'tap', 0.55);
        scheduleBell(pitch + 7, now + 0.075, 0.9, 'tap', 0.18);
        // A point tap never changes the Music toggle or starts its scheduler.
      }).catch(() => { /* Particle effects still work when audio is unavailable. */ });
    }

    function closeMediaPlayer() {
      if (audioPlayer) {
        const player = audioPlayer;
        audioPlayer = null;
        player.pause();
        player.removeAttribute('src');
        player.replaceChildren();
        player.load();
        player.remove();
      }
      if ($('music-player-panel')) $('music-player-panel').hidden = true;
    }

    function stopMusic(stopAllAudio = false) {
      musicGeneration += 1;
      musicRequested = false;
      soundOn = false;
      playbackState = 'idle';
      closeMediaPlayer();
      $('sound-toggle')?.removeAttribute('aria-busy');
      if (audio) {
        clearInterval(audio.timer);
        audio.timer = null;
        const pending = audio.scheduledEvents.find((event) => event.at > audio.context.currentTime + 0.005);
        if (pending) audio.cursor = pending.eventIndex;
        audio.scheduledEvents = [];
        for (const voice of [...audio.nodes]) {
          if (stopAllAudio || voice.kind === 'music') stopVoice(voice);
        }
        if (stopAllAudio) {
          clearTimeout(audio.idleTimer);
          audio.context.suspend().catch(() => {});
        } else idleAudioLater();
      }
      renderState();
    }

    function presentPlayer(track) {
      const panel = $('music-player-panel');
      const container = $('music-player-container');
      if (!panel || !container) return null;
      panel.dataset.playerType = 'audio';
      container.dataset.playerType = 'audio';
      panel.setAttribute('aria-label', 'Background music player');
      const heading = panel.querySelector('.player-heading span');
      if (heading) heading.textContent = track.local ? track.fileName : `${track.name}${track.artist ? ` — ${track.artist}` : ''}`;
      const help = panel.querySelector('.player-help');
      if (help) help.textContent = 'Play, pause, seek, or adjust the volume here. The music stays on this page.';
      return { panel, container };
    }

    async function requestAudioPlayback(player, generation, notify = true) {
      if (audioPlayer !== player || generation !== musicGeneration || document.hidden) return { status: 'cancelled', track: state.track };
      musicRequested = true;
      soundOn = false;
      playbackState = 'loading';
      $('sound-toggle')?.setAttribute('aria-busy', 'true');
      renderState();
      try {
        // Call play before awaiting so a click's browser activation is retained.
        await player.play();
        if (audioPlayer !== player || generation !== musicGeneration || document.hidden) return { status: 'cancelled', track: state.track };
        if (notify && playbackState === 'playing') toast(`${TRACKS[state.track].name} is playing.`);
        return { status: playbackState, track: state.track };
      } catch (error) {
        if (audioPlayer !== player || generation !== musicGeneration) return { status: 'cancelled', track: state.track };
        soundOn = false;
        musicRequested = false;
        if (error?.name === 'NotAllowedError') {
          playbackState = 'audio-ready';
          if (notify) toast('Press Play in the audio player to start your song.');
        } else if (error?.name === 'AbortError' && player.paused && !player.error && playbackState !== 'audio-error') playbackState = 'paused';
        else {
          playbackState = 'audio-error';
          if (notify) toast('This file could not play. Try an MP3 or another audio file.');
        }
        renderState();
        return { status: playbackState, track: state.track };
      } finally {
        if (audioPlayer === player && generation === musicGeneration) $('sound-toggle')?.removeAttribute('aria-busy');
      }
    }

    function openAudioPlayer(track, generation, notify) {
      const elements = presentPlayer(track);
      if (!elements) {
        musicRequested = false;
        playbackState = 'unavailable';
        renderState();
        return Promise.resolve({ status: 'unavailable', track: state.track });
      }
      const player = document.createElement('audio');
      player.controls = true;
      player.preload = 'metadata';
      player.loop = true;
      player.volume = 0.55;
      player.setAttribute('aria-label', `${track.name} audio player`);
      const source = document.createElement('source');
      source.src = track.src;
      if (track.type) source.type = track.type;
      player.appendChild(source);
      const isCurrent = () => audioPlayer === player && generation === musicGeneration;
      const failed = () => {
        if (!isCurrent()) return;
        soundOn = false;
        musicRequested = false;
        playbackState = 'audio-error';
        $('sound-toggle')?.removeAttribute('aria-busy');
        renderState();
      };
      player.addEventListener('play', () => {
        if (!isCurrent()) return;
        if (document.hidden) { stopMusic(true); return; }
        musicRequested = true;
        soundOn = false;
        playbackState = 'loading';
        renderState();
      });
      player.addEventListener('playing', () => {
        if (!isCurrent()) return;
        if (document.hidden) { stopMusic(true); return; }
        musicRequested = true;
        soundOn = true;
        playbackState = 'playing';
        $('sound-toggle')?.removeAttribute('aria-busy');
        renderState();
      });
      player.addEventListener('pause', () => {
        if (!isCurrent()) return;
        musicRequested = false;
        soundOn = false;
        playbackState = player.error || playbackState === 'audio-error' ? 'audio-error' : player.ended ? 'ended' : 'paused';
        $('sound-toggle')?.removeAttribute('aria-busy');
        renderState();
      });
      player.addEventListener('ended', () => {
        if (!isCurrent()) return;
        musicRequested = false;
        soundOn = false;
        playbackState = 'ended';
        renderState();
      });
      for (const event of ['waiting', 'stalled']) player.addEventListener(event, () => {
        if (!isCurrent() || player.paused || player.ended) return;
        soundOn = false;
        playbackState = 'buffering';
        renderState();
      });
      player.addEventListener('error', failed);
      source.addEventListener('error', failed);
      audioPlayer = player;
      elements.container.replaceChildren(player);
      elements.panel.hidden = false;
      return requestAudioPlayback(player, generation, notify);
    }

    async function playMusic({ notify = true } = {}) {
      if (document.hidden) return { status: 'hidden', track: state.track };
      stopMusic();
      const generation = ++musicGeneration;
      const track = TRACKS[state.track];
      musicRequested = true;
      if (track.source === 'audio') return openAudioPlayer(track, generation, notify);
      if (track.source === 'pending') {
        musicRequested = false;
        playbackState = 'needs-file';
        renderState();
        if (notify) toast('Add your audio file to play this song on the page.');
        return { status: 'needs-file', track: state.track };
      }
      playbackState = 'loading';
      $('sound-toggle')?.setAttribute('aria-busy', 'true');
      renderState();
      try {
        await ensureAudio();
        if (generation !== musicGeneration || document.hidden || !musicRequested) return { status: 'cancelled', track: state.track };
        soundOn = true;
        playbackState = 'playing';
        audio.nextTime = audio.context.currentTime + 0.06;
        audio.scheduledEvents = [];
        clearInterval(audio.timer);
        audio.timer = setInterval(scheduleMusic, 75);
        scheduleMusic();
        renderState();
        if (notify) toast('Jingle Bells is playing as a gentle bell instrumental.');
        return { status: 'playing', track: state.track };
      } catch (_) {
        if (generation !== musicGeneration) return { status: 'cancelled', track: state.track };
        stopMusic();
        playbackState = 'unavailable';
        renderState();
        toast('Audio is unavailable in this browser. You can still enjoy the tree.');
        return { status: 'unavailable', track: state.track };
      } finally {
        if (generation === musicGeneration) $('sound-toggle')?.removeAttribute('aria-busy');
      }
    }

    function selectTrack(id, { play = false, persist: save = true } = {}) {
      if (!Object.hasOwn(TRACKS, id)) return Promise.resolve({ status: 'invalid' });
      const changed = state.track !== id;
      stopMusic();
      state.track = id;
      if (changed && audio) {
        audio.cursor = 0;
        audio.currentSong = 0;
      }
      if (save) persist();
      renderState();
      return play ? playMusic({ notify: false }) : Promise.resolve({ status: 'selected', track: id });
    }
    function getTrackId() { return state.track; }

    function toggleMusic() {
      if (audioPlayer) {
        if (soundOn || musicRequested) audioPlayer.pause();
        else requestAudioPlayback(audioPlayer, musicGeneration);
        return;
      }
      if (soundOn || musicRequested) stopMusic();
      else playMusic();
    }
    $('sound-toggle')?.addEventListener('click', toggleMusic);
    $('card-music-toggle')?.addEventListener('click', toggleMusic);
    $('song-select')?.addEventListener('change', (event) => {
      const wasActive = soundOn || musicRequested;
      selectTrack(event.target.value, { play: wasActive });
    });
    $('close-music-player')?.addEventListener('click', () => stopMusic());
    // A native audio element keeps its playback position when the card moves it.
    document.addEventListener('winterwish:player-moved', renderState);

    function describeTrack(id = state.track) {
      const track = TRACKS[id];
      if (!track) return null;
      return {
        id, name: track.name, artist: track.artist || '', source: track.source,
        localOnly: Boolean(track.local), available: track.source !== 'pending',
        publicAvailable: !track.local && track.source !== 'pending',
        saved: Boolean(track.saved), fileName: track.fileName || ''
      };
    }
    function announceAudioChange(id) {
      document.dispatchEvent(new CustomEvent('winterwish:audio-changed', { detail: describeTrack(id) }));
    }
    function queueAudioWrite(id, operation) {
      const previous = pendingAudioWrites.get(id) || Promise.resolve();
      const pending = previous.catch(() => {}).then(operation);
      pendingAudioWrites.set(id, pending);
      pending.finally(() => {
        if (pendingAudioWrites.get(id) === pending) pendingAudioWrites.delete(id);
      }).catch(() => {});
      return pending;
    }
    function registerLocalFile(file, id, { name = file?.name || 'My Christmas music', saved = false, embedded = false, includedRecording = false } = {}) {
      if (!Object.hasOwn(TRACKS, id)) throw new Error('Choose a song or Your MP3.');
      validateAudioFile(file, name);
      const prior = localRecordings.get(id);
      if (id === state.track) stopMusic();
      const fileName = Array.from(String(name).trim()).slice(0, 120).join('') || 'My Christmas music';
      const extension = fileName.split('.').pop()?.toLowerCase();
      const knownTypes = { mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav', ogg: 'audio/ogg', oga: 'audio/ogg', aac: 'audio/aac', flac: 'audio/flac', webm: 'audio/webm' };
      const type = /^audio\/[a-z0-9.+-]+$/i.test(file.type) ? file.type : knownTypes[extension] || 'audio/mpeg';
      const playable = file.type === type ? file : new Blob([file], { type });
      const url = URL.createObjectURL(playable);
      // Portable copies use only bundled metadata for their credit, never links
      // or artist names supplied by the card payload itself.
      const included = embedded && includedRecording && Object.hasOwn(UPLOADED_AUDIO, id) ? UPLOADED_AUDIO[id] : null;
      const entry = { id, file: playable, name: fileName, type, url, embedded, includedRecording: Boolean(included) };
      localRecordings.set(id, entry);
      TRACKS[id] = {
        ...FALLBACK_TRACKS[id],
        ...(included ? { name: included.title || FALLBACK_TRACKS[id].name, artist: included.artist || '', detail: included.detail || '', credit: included.credit } : {}),
        source: 'audio', local: true, src: url, type, fileName, saved, embedded, includedRecording: Boolean(included)
      };
      if (prior) URL.revokeObjectURL(prior.url);
      renderState();
      announceAudioChange(id);
      return entry;
    }
    async function loadAudioFile(file, id = state.track, { play = true, persist: save = true, name = file?.name || 'My Christmas music' } = {}) {
      const entry = registerLocalFile(file, id, { name, embedded: isolatedAudio });
      if (state.track !== id) { stopMusic(); state.track = id; }
      persist();
      renderState();
      // Request playback before awaiting storage so a file pick's activation is retained.
      const playback = play ? playMusic({ notify: false }) : Promise.resolve({ status: 'audio-ready', track: id });
      let saved = false;
      if (save && !isolatedAudio) {
        try { await queueAudioWrite(id, () => saveStoredAudio(id, file, entry.name)); saved = true; }
        catch (_) { /* The file still plays for this visit if storage is restricted. */ }
      }
      if (localRecordings.get(id) === entry) {
        TRACKS[id].saved = saved;
        renderState();
        announceAudioChange(id);
        toast(saved ? 'Audio added and saved in this browser.' : 'Audio added for this visit.');
      }
      return { ...await playback, saved, localOnly: true };
    }
    async function removeLocalAudio(id = state.track) {
      const previous = localRecordings.get(id);
      if (!previous) return false;
      if (id === state.track) stopMusic();
      localRecordings.delete(id);
      TRACKS[id] = BASE_TRACKS[id];
      URL.revokeObjectURL(previous.url);
      renderState();
      announceAudioChange(id);
      if (previous.embedded) toast('Audio removed. Create a new share link or download this tree to keep the change.');
      else {
        let storedRemoved = true;
        try { await queueAudioWrite(id, () => deleteStoredAudio(id)); } catch (_) { storedRemoved = false; }
        toast(storedRemoved
          ? id === 'jingle-bells' ? 'Audio removed. The included Jingle Bells instrumental is ready again.' : 'Audio removed. You can add another recording.'
          : 'Audio removed for this visit. This browser could not update its saved files.');
      }
      return true;
    }
    $('remove-audio-button')?.addEventListener('click', () => {
      const id = state.track;
      audioSelectionGeneration += 1;
      removeLocalAudio(id).catch(() => toast('The audio file could not be removed. Please try again.'));
    });
    $('audio-upload-button')?.addEventListener('click', () => {
      const input = $('audio-file-input');
      if (!input) return;
      input.dataset.track = state.track;
      input.click();
    });
    $('audio-file-input')?.addEventListener('change', event => {
      const file = event.target.files?.[0];
      const id = event.target.dataset.track || state.track;
      event.target.value = '';
      if (!file) return;
      audioSelectionGeneration += 1;
      loadAudioFile(file, id).catch(error => toast(error?.message || 'The audio file could not be added.'));
    });
    function getLocalAudioEntries() {
      return Array.from(localRecordings.values(), ({ id, file, name, type, includedRecording }) => ({ id, file, name, type, includedRecording }));
    }
    async function getExportAudioEntries(id = state.track) {
      await window.winterWishMusic.ready;
      const entries = getLocalAudioEntries();
      const track = TRACKS[id];
      if (entries.some(entry => entry.id === id) || !track || track.source !== 'audio' || !Object.hasOwn(UPLOADED_AUDIO, id)) return entries;
      // Only the selected included recording needs a portable copy. Fetch it
      // from this deployment or the owned audio endpoint, without private cache writes.
      const limit = 4_200_000;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 20000);
      try {
        const url = new URL(track.src);
        if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password ||
            (url.origin !== location.origin && url.href !== INCLUDED_AUDIO_URL)) throw new Error('The included music is not available from this page.');
        const response = await fetch(url.href, { signal: controller.signal, credentials: 'omit', mode: 'cors', referrerPolicy: 'no-referrer' });
        if (!response.ok || !response.body) throw new Error('The included music could not be packed. Please try again while online.');
        if (Number(response.headers.get('content-length')) > limit) throw new Error('The included music is too large to pack.');
        const reader = response.body.getReader();
        const chunks = [];
        let total = 0;
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          total += value.byteLength;
          if (total > limit) throw new Error('The included music is too large to pack.');
          chunks.push(value);
        }
        const type = track.type || 'audio/mpeg';
        const file = new Blob(chunks, { type });
        const name = `${track.name}${track.artist ? ` — ${track.artist}` : ''}.mp3`;
        validateAudioFile(file, name);
        entries.push({ id, file, name, type, includedRecording: true });
        return entries;
      } catch (error) {
        if (error?.name === 'AbortError' || error instanceof TypeError) throw new Error('The included music could not be packed. Please try again while online.');
        throw error;
      } finally {
        clearTimeout(timeout);
        controller.abort();
      }
    }
    window.winterWishMusic = {
      loadFile: loadAudioFile, removeFile: removeLocalAudio,
      selectTrack, play: playMusic, stop: stopMusic, getTrackId,
      getTrackStatus: describeTrack,
      getLocalAudioEntries, getExportAudioEntries
    };
    // A downloaded tree can carry its recordings as data, without a server.
    // Merely opening that file never starts playback.
    const embeddedMedia = $('winter-wish-media');
    try {
      const media = JSON.parse(embeddedMedia?.textContent || '{}');
      for (const entry of Array.isArray(media.audio) ? media.audio.slice(0, AUDIO_TRACK_IDS.length) : []) {
        if (!entry || !Object.hasOwn(TRACKS, entry.id) || typeof entry.dataURL !== 'string' || entry.dataURL.length > 70 * 1024 * 1024) continue;
        const encoded = /^data:(audio\/[a-z0-9.+-]+);base64,([a-z0-9+/]*={0,2})$/i.exec(entry.dataURL);
        if (!encoded) continue;
        const decoded = atob(encoded[2]);
        const bytes = new Uint8Array(decoded.length);
        for (let index = 0; index < decoded.length; index += 1) bytes[index] = decoded.charCodeAt(index);
        const file = new Blob([bytes], { type: encoded[1] });
        try { registerLocalFile(file, entry.id, { name: entry.name || `${TRACKS[entry.id].name}.mp3`, embedded: true, includedRecording: entry.includedRecording === true }); }
        catch (_) { /* A damaged optional recording cannot prevent the tree opening. */ }
      }
    } catch (_) { /* An absent or malformed portable package has no media. */ }
    const restoreGeneration = audioSelectionGeneration;
    // A received/downloaded tree is self-contained, including an empty playlist.
    // Never mix the recipient's previously cached files into the sender's tree.
    const audioReady = !isolatedAudio ? readStoredAudio().then(entries => {
      for (const entry of entries || []) {
        if (restoreGeneration !== audioSelectionGeneration || localRecordings.has(entry?.id) || !Object.hasOwn(TRACKS, entry?.id)) continue;
        // A slow storage read must not interrupt music the visitor just started.
        if (entry.id === state.track && (soundOn || musicRequested)) continue;
        try { registerLocalFile(entry.file, entry.id, { name: entry.name, saved: true }); }
        catch (_) { /* Ignore an obsolete or damaged cached recording. */ }
      }
    }).catch(() => { /* A private browser may not allow local recording storage. */ }) : Promise.resolve();
    window.winterWishMusic.ready = audioReady;
    function pauseForHiddenPage() {
      tapAudioEpoch += 1;
      stopMusic(true);
    }
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) pauseForHiddenPage();
    });
    window.addEventListener('pagehide', pauseForHiddenPage);

    const dialog = $('wish-dialog');
    const recipientInput = $('recipient');
    const messageInput = $('message');
    const quickWishInput = $('quick-wish');
    const wishButton = $('wish-button');
    if (messageInput) messageInput.maxLength = WISH_LIMIT;
    if (quickWishInput) quickWishInput.maxLength = WISH_LIMIT;
    function updateCount() {
      if ($('message-count')) $('message-count').textContent = String(Array.from(messageInput?.value || '').length);
    }
    function updateQuickCount() {
      if ($('quick-wish-count')) $('quick-wish-count').textContent = `${Array.from(quickWishInput?.value || '').length} / ${WISH_LIMIT}`;
      if (quickWishInput) quickWishInput.dataset.dirty = String(quickWishInput.value !== state.message);
    }
    function syncWishInputs(message = state.message, recipient = state.recipient) {
      if (quickWishInput) quickWishInput.value = message;
      if (messageInput) messageInput.value = message;
      if (recipientInput) recipientInput.value = recipient;
      updateCount();
      updateQuickCount();
    }
    function celebrateWish() {
      celebrationCount += 1;
      canvas.dataset.celebrations = String(celebrationCount);
      if ($('celebrate-button')) $('celebrate-button').dataset.celebrations = String(celebrationCount);
      if (typeof scene?.setWish === 'function') scene.setWish({ message: state.message, recipient: state.recipient });
      scene?.celebrate();
    }
    function commitCurrentWish() {
      const draft = quickWishInput?.value.trim();
      if (draft) state.message = cleanText(draft, state.message, WISH_LIMIT);
      syncWishInputs();
      renderState();
      persist();
    }
    document.addEventListener('winterwish:before-export', commitCurrentWish);
    // Draft fields are synchronized only at startup or an explicit wish action.
    // Theme, snow, music, and animation toggles leave unsent drafts untouched.
    syncWishInputs();
    function closeDialog() {
      if (!dialog) return;
      if (typeof dialog.close === 'function') dialog.close();
      else dialog.removeAttribute('open');
      wishButton?.focus({ preventScroll: true });
    }
    wishButton?.addEventListener('click', () => {
      if (!dialog) return;
      if (recipientInput) recipientInput.value = state.recipient;
      if (messageInput) messageInput.value = quickWishInput ? quickWishInput.value : state.message;
      updateCount();
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
      recipientInput?.focus({ preventScroll: true });
    });
    $('close-dialog')?.addEventListener('click', closeDialog);
    dialog?.addEventListener('close', () => wishButton?.focus({ preventScroll: true }));
    dialog?.addEventListener('click', (event) => {
      if (event.target !== dialog) return;
      const bounds = dialog.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) closeDialog();
    });
    messageInput?.addEventListener('input', updateCount);
    quickWishInput?.addEventListener('input', updateQuickCount);
    $('reset-wish')?.addEventListener('click', () => {
      syncWishInputs(DEFAULTS.message, DEFAULTS.recipient);
      messageInput?.focus({ preventScroll: true });
    });
    $('wish-form')?.addEventListener('submit', (event) => {
      event.preventDefault();
      state.recipient = cleanText(recipientInput?.value, DEFAULTS.recipient, 30);
      state.message = cleanText(messageInput?.value, DEFAULTS.message, WISH_LIMIT);
      syncWishInputs();
      renderState();
      persist();
      closeDialog();
      celebrateWish();
      toast('Your wish is glowing among the stars.');
    });
    $('celebrate-button')?.addEventListener('click', () => {
      const draft = quickWishInput?.value.trim();
      if (draft) state.message = cleanText(draft, state.message, WISH_LIMIT);
      syncWishInputs();
      renderState();
      persist();
      celebrateWish();
      toast(draft ? 'Your wish is shining. May good things find you.' : 'May a little starlight bring your wish to life.');
    });

    function wrapLines(context, text, maxWidth) {
      const lines = [];
      for (const paragraph of text.split('\n')) {
        let line = '';
        for (const character of Array.from(paragraph)) {
          const next = line + character;
          if (line && context.measureText(next).width > maxWidth) {
            lines.push(line);
            line = character;
          } else line = next;
        }
        lines.push(line);
      }
      return lines;
    }

    function drawFallbackTree(context, accent, x, top, width, height) {
      context.save();
      const glow = context.createRadialGradient(x, top + height * 0.6, 0, x, top + height * 0.6, width * 0.8);
      glow.addColorStop(0, accent + '18');
      glow.addColorStop(1, accent + '00');
      context.fillStyle = glow;
      context.fillRect(x - width, top, width * 2, height * 1.2);
      let seed = 235;
      const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
      for (let i = 0; i < 1700; i++) {
        const y = random();
        const angle = random() * Math.PI * 2;
        const radius = y * width * 0.5 * Math.sqrt(random());
        context.globalAlpha = 0.2 + random() * 0.7;
        context.fillStyle = i % 4 === 0 ? accent : PALETTE_COLORS[state.palette][1];
        context.beginPath();
        context.arc(x + Math.cos(angle) * radius, top + y * height, 0.8 + random() * 1.7, 0, Math.PI * 2);
        context.fill();
      }
      context.globalAlpha = 1;
      context.fillStyle = accent;
      context.shadowColor = accent;
      context.shadowBlur = 28;
      context.beginPath();
      for (let i = 0; i < 10; i++) {
        const angle = -Math.PI * 0.5 + i * Math.PI / 5;
        const r = i % 2 === 0 ? 26 : 10;
        const px = x + Math.cos(angle) * r;
        const py = top - 16 + Math.sin(angle) * r;
        if (i === 0) context.moveTo(px, py); else context.lineTo(px, py);
      }
      context.closePath();
      context.fill();
      context.restore();
    }

    function createGreetingCard() {
      const card = document.createElement('canvas');
      card.width = 1080;
      card.height = 1350;
      let context = card.getContext('2d');
      if (!context) throw new Error('Canvas is unavailable.');
      context.font = '30px system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
      const lines = wrapLines(context, state.message, 840);
      // Preserve the whole wish even when the sender uses many explicit line breaks.
      card.height = Math.max(1350, 1070 + lines.length * 43 + 100);
      context = card.getContext('2d');
      const accent = PALETTE_COLORS[state.palette][0];
      const background = context.createLinearGradient(0, 0, 1080, card.height);
      background.addColorStop(0, '#091624');
      background.addColorStop(0.55, '#07131f');
      background.addColorStop(1, '#0a1b25');
      context.fillStyle = background;
      context.fillRect(0, 0, card.width, card.height);

      const halo = context.createRadialGradient(540, 630, 20, 540, 630, 500);
      halo.addColorStop(0, accent + '12');
      halo.addColorStop(1, accent + '00');
      context.fillStyle = halo;
      context.fillRect(0, 0, card.width, card.height);
      let seed = 1225;
      const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
      for (let i = 0; i < 150; i++) {
        context.fillStyle = `rgba(228, 237, 242, ${0.06 + random() * 0.25})`;
        context.beginPath();
        context.arc(40 + random() * 1000, 40 + random() * (card.height - 80), 0.4 + random() * 1.1, 0, Math.PI * 2);
        context.fill();
      }
      context.strokeStyle = accent + '38';
      context.lineWidth = 1;
      context.strokeRect(34.5, 34.5, card.width - 69, card.height - 69);
      context.textAlign = 'center';
      context.fillStyle = accent;
      context.font = '18px system-ui, -apple-system, sans-serif';
      context.fillText('W I N T E R   W I S H', 540, 92);
      context.font = 'italic 76px Georgia, "Times New Roman", serif';
      context.fillStyle = '#f6ead5';
      context.fillText('Merry Christmas', 540, 182);
      context.font = '22px system-ui, -apple-system, "PingFang SC", sans-serif';
      context.fillStyle = '#b9c5cc';
      context.fillText(`TO  ·  ${state.recipient}`, 540, 236, 870);

      if (canvas.width > 0 && canvas.height > 0 && scene) {
        const scale = Math.min(900 / canvas.width, 800 / canvas.height);
        const width = canvas.width * scale;
        const height = canvas.height * scale;
        context.drawImage(canvas, (1080 - width) / 2, 250 + (800 - height) / 2, width, height);
      } else drawFallbackTree(context, accent, 540, 340, 620, 615);

      context.fillStyle = accent + '88';
      context.fillRect(495, 1030, 90, 1);
      context.fillStyle = '#e6e4dd';
      context.font = '30px system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
      lines.forEach((line, index) => context.fillText(line, 540, 1091 + index * 43));
      context.fillStyle = '#8d9fa7';
      context.font = '17px system-ui, -apple-system, sans-serif';
      context.fillText('A LITTLE CHRISTMAS MAGIC, JUST FOR YOU', 540, card.height - 66);
      return card;
    }

    $('download-button')?.addEventListener('click', async () => {
      if (exporting) return;
      exporting = true;
      const button = $('download-button');
      button.disabled = true;
      button.setAttribute('aria-busy', 'true');
      button.dataset.exportState = 'preparing';
      try {
        let blob = null;
        if (typeof scene?.exportImage === 'function') {
          try { blob = await scene.exportImage({ message: state.message, recipient: state.recipient }); }
          catch (_) { /* Use the composition fallback if the renderer cannot export. */ }
        }
        if (!(blob instanceof Blob)) {
          const card = createGreetingCard();
          blob = await new Promise((resolve, reject) => {
            card.toBlob((value) => value ? resolve(value) : reject(new Error('The card could not be exported.')), 'image/png');
          });
        }
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = 'winter-wish.png';
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 30000);
        button.dataset.exportState = 'ready';
        toast('Your card is ready. Check your browser downloads.');
      } catch (error) {
        button.dataset.exportState = 'error';
        console.error('Greeting card export failed:', error);
        toast('The card could not be saved. You can take a screenshot instead.');
      } finally {
        exporting = false;
        button.disabled = false;
        button.removeAttribute('aria-busy');
      }
    });

    sharing = setupWishSharing({
      getState: () => ({ ...state }),
      commitWish: commitCurrentWish,
      getTrackId,
      selectTrack,
      playMusic,
      celebrate: () => scene?.celebrate(),
      toast,
      scene,
      initialSharedWish: incomingWish,
      onCardColorChange: (color) => {
        if (!['gold', 'aurora', 'rose'].includes(color)) return;
        state.cardColor = color;
        canvas.dataset.cardColor = color;
        persist();
      }
    });
    if (typeof scene?.getCardAnchors === 'function') sharing.updateAnchors(scene.getCardAnchors());

    window.winterWish = {
      scene,
      sharing,
      selectTrack,
      playMusic,
      stopMusic,
      getTrackId,
      commitWish: commitCurrentWish,
      getState: () => ({ ...state, sound: soundOn, celebrations: celebrationCount }),
      getAudioState: () => ({
        musicOn: soundOn,
        musicRequested,
        playbackState,
        playerOpen: Boolean(audioPlayer),
        playerType: audioPlayer ? 'audio' : null,
        audioPaused: audioPlayer ? audioPlayer.paused : null,
        audioPosition: audioPlayer ? audioPlayer.currentTime : null,
        currentTrack: TRACKS[state.track].name,
        trackId: state.track,
        nextEvent: audio?.cursor ?? 0,
        voices: audio?.nodes.size ?? 0,
        schedulerRunning: Boolean(audio?.timer),
        tracks: Object.entries(TRACKS).map(([id, track]) => ({
          id, name: track.name, source: track.source, localOnly: Boolean(track.local), available: track.source !== 'pending',
          notes: track.source === 'synth' ? medley.filter((event) => event.midi !== null).length : null
        }))
      }),
      createGreetingCard
    };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();
