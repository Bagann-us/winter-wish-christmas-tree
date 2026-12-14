import { readSharedWish, setupWishSharing } from './wish-sharing.js';
import { UPLOADED_AUDIO } from './audio-library.js';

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
    rose: 'Rose Galaxy'
  };
  const PALETTE_COLORS = {
    gold: ['#e7c382', '#9dbfa4', '#ffdf9d'],
    aurora: ['#9bded3', '#a6b7f1', '#b3eee0'],
    rose: ['#efb2c9', '#cbb7ea', '#ffd2dd']
  };
  const FALLBACK_TRACKS = {
    'jingle-bells': { name: 'Jingle Bells', source: 'synth', detail: 'Gentle bell instrumental' },
    mistletoe: { name: 'Mistletoe', source: 'youtube', artist: 'Justin Bieber', videoId: 'LUjn3RpkcKY' },
    'last-christmas': { name: 'Last Christmas', source: 'youtube', artist: 'Wham!', videoId: 'E8gmARGvPlI' }
  };
  function configuredAudio(entry) {
    if (!entry || typeof entry !== 'object' || typeof entry.src !== 'string' || !entry.src.trim()) return null;
    try {
      const page = new URL(document.baseURI || location.href);
      const url = new URL(entry.src.trim(), page);
      if (!['http:', 'https:'].includes(url.protocol) || url.origin !== page.origin) return null;
      const text = (value, limit) => typeof value === 'string' ? Array.from(value.trim()).slice(0, limit).join('') : '';
      const type = text(entry.type, 100);
      return {
        src: url.href,
        title: text(entry.title, 120),
        artist: text(entry.artist, 80),
        type: /^audio\/[a-z0-9.+-]+$/i.test(type) ? type : ''
      };
    } catch (_) { return null; }
  }
  const TRACKS = Object.freeze(Object.fromEntries(Object.entries(FALLBACK_TRACKS).map(([id, fallback]) => {
    const supplied = Object.hasOwn(UPLOADED_AUDIO, id) ? configuredAudio(UPLOADED_AUDIO[id]) : null;
    return [id, supplied ? {
      ...fallback, source: 'audio', src: supplied.src, type: supplied.type,
      name: supplied.title || fallback.name, artist: supplied.artist || fallback.artist || ''
    } : fallback];
  })));

  function start() {
    const $ = (id) => document.getElementById(id);
    const canvas = $('christmas-tree');
    if (!canvas) return;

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
    const state = {
      palette: Object.hasOwn(PALETTE_NAMES, stored.palette) ? stored.palette : DEFAULTS.palette,
      track: Object.hasOwn(TRACKS, stored.track) ? stored.track : DEFAULTS.track,
      cardColor: Object.hasOwn(PALETTE_NAMES, stored.cardColor) ? stored.cardColor : DEFAULTS.cardColor,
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
    let videoFrame = null;
    let audioPlayer = null;
    let playbackState = 'idle';
    let videoLoadTimeout = null;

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
      const videoOpen = Boolean(videoFrame);
      const musicActive = soundOn || videoOpen || (Boolean(audioPlayer) && musicRequested);
      setToggle('sound-toggle', musicActive, videoOpen ? 'Close the music player' : soundOn || musicRequested ? 'Pause Christmas music' : 'Play Christmas music');
      if ($('sound-toggle')) $('sound-toggle').dataset.playback = playbackState;
      setToggle('card-music-toggle', musicActive, videoOpen ? 'Close music player' : soundOn || musicRequested ? 'Pause music' : 'Play music');
      if ($('card-music-toggle')) $('card-music-toggle').textContent = videoOpen ? 'Close music player' : soundOn || musicRequested ? 'Pause music' : 'Play music';
      if ($('song-select')) {
        $('song-select').value = state.track;
        for (const option of $('song-select').options || []) {
          const optionTrack = TRACKS[option.value];
          if (optionTrack?.source === 'audio') option.textContent = `${optionTrack.name}${optionTrack.artist ? ` — ${optionTrack.artist}` : ''} · Original recording`;
        }
      }
      const track = TRACKS[state.track];
      if ($('music-status')) {
        const statuses = {
          idle: `${track.name} selected. Press Music to listen.`,
          loading: 'Starting the music…',
          playing: track.source === 'audio' ? `Playing ${track.name}${track.artist ? ` — ${track.artist}` : ''}.` : 'Playing Jingle Bells — gentle bell instrumental.',
          paused: `${track.name} is paused. Press Play to continue.`,
          ended: `${track.name} has finished. Press Play to listen again.`,
          buffering: `Buffering ${track.name}…`,
          'audio-ready': 'The audio player is ready. Press Play to start your song.',
          'audio-error': 'This recording could not load. Try the player again or choose another song.',
          'video-open': 'Official video player open. Press Play in the player if needed.',
          'video-unavailable': 'The player could not load. Open the official video below.',
          unavailable: 'Audio is unavailable in this browser.'
        };
        $('music-status').textContent = statuses[playbackState] || statuses.idle;
      }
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
        onInteract: (event) => event?.type === 'tap' ? playTapChime() : undefined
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
    // The other two choices use visible official video players on demand.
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
        const pitch = { gold: 79, aurora: 81, rose: 83 }[state.palette];
        scheduleBell(pitch, now + 0.008, 1.15, 'tap', 0.55);
        scheduleBell(pitch + 7, now + 0.075, 0.9, 'tap', 0.18);
        // A point tap never changes the Music toggle or starts its scheduler.
      }).catch(() => { /* Particle effects still work when audio is unavailable. */ });
    }

    function closeMediaPlayer() {
      clearTimeout(videoLoadTimeout);
      videoLoadTimeout = null;
      if (videoFrame) videoFrame.remove();
      videoFrame = null;
      if (audioPlayer) {
        const player = audioPlayer;
        audioPlayer = null;
        player.pause();
        player.removeAttribute('src');
        player.replaceChildren();
        player.load();
        player.remove();
      }
      if ($('video-player-panel')) $('video-player-panel').hidden = true;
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

    function presentPlayer(track, kind) {
      const panel = $('video-player-panel');
      const container = $('video-player-container');
      if (!panel || !container) return null;
      const isAudio = kind === 'audio';
      panel.dataset.playerType = kind;
      container.dataset.playerType = kind;
      panel.setAttribute('aria-label', isAudio ? 'Music audio player' : 'Official music video player');
      const heading = panel.querySelector('.player-heading span');
      if (heading) heading.textContent = isAudio ? `${track.name}${track.artist ? ` — ${track.artist}` : ''}` : 'Official music video';
      if ($('video-player-title')) $('video-player-title').textContent = `${track.name}${track.artist ? ` — ${track.artist}` : ''}`;
      const officialLink = $('official-video-link');
      if (officialLink) {
        officialLink.hidden = !track.videoId;
        if (track.videoId) {
          officialLink.href = `https://www.youtube.com/watch?v=${track.videoId}`;
          officialLink.target = '_blank';
          officialLink.rel = 'noopener noreferrer';
          officialLink.textContent = `Open ${FALLBACK_TRACKS[state.track].name} on YouTube`;
        } else officialLink.removeAttribute('href');
      }
      const help = panel.querySelector('.player-help');
      if (help) {
        const text = document.createTextNode(isAudio ? 'Use the player to play, pause, seek, or change the volume. ' : 'Press Play in the video if it does not start. ');
        // Retain the same link node when changing player types.
        help.replaceChildren(text, ...(officialLink ? [officialLink] : []));
      }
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
          if (notify) toast('This recording could not load. Try another song or use the official video link.');
        }
        renderState();
        return { status: playbackState, track: state.track };
      } finally {
        if (audioPlayer === player && generation === musicGeneration) $('sound-toggle')?.removeAttribute('aria-busy');
      }
    }

    function openAudioPlayer(track, generation, notify) {
      const elements = presentPlayer(track, 'audio');
      if (!elements) {
        musicRequested = false;
        playbackState = 'unavailable';
        renderState();
        return Promise.resolve({ status: 'unavailable', track: state.track });
      }
      const player = document.createElement('audio');
      player.controls = true;
      player.preload = 'none';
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

    function openOfficialPlayer(track) {
      const elements = presentPlayer(track, 'video');
      if (!elements) {
        musicRequested = false;
        playbackState = 'unavailable';
        renderState();
        toast('The music player is unavailable. Please refresh and try again.');
        return { status: 'unavailable', track: state.track };
      }
      const frame = document.createElement('iframe');
      const url = new URL(`https://www.youtube-nocookie.com/embed/${track.videoId}`);
      url.searchParams.set('autoplay', '1');
      url.searchParams.set('playsinline', '1');
      url.searchParams.set('rel', '0');
      frame.title = `${track.name} by ${track.artist} — official music video`;
      frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
      frame.allowFullscreen = true;
      frame.referrerPolicy = 'strict-origin-when-cross-origin';
      frame.src = url.href;
      frame.addEventListener('load', () => {
        if (videoFrame !== frame) return;
        clearTimeout(videoLoadTimeout);
        videoLoadTimeout = null;
        // A cross-origin load does not prove audio is playing.
        playbackState = 'video-open';
        renderState();
      });
      frame.addEventListener('error', () => {
        if (videoFrame !== frame) return;
        clearTimeout(videoLoadTimeout);
        playbackState = 'video-unavailable';
        renderState();
      });
      videoFrame = frame;
      elements.container.replaceChildren(frame);
      elements.panel.hidden = false;
      playbackState = 'video-open';
      $('sound-toggle')?.removeAttribute('aria-busy');
      renderState();
      videoLoadTimeout = setTimeout(() => {
        if (videoFrame !== frame) return;
        playbackState = 'video-unavailable';
        renderState();
      }, 15000);
      return { status: 'video-open', track: state.track };
    }

    async function playMusic({ notify = true } = {}) {
      if (document.hidden) return { status: 'hidden', track: state.track };
      stopMusic();
      const generation = ++musicGeneration;
      const track = TRACKS[state.track];
      musicRequested = true;
      if (track.source === 'audio') return openAudioPlayer(track, generation, notify);
      if (track.source === 'youtube') {
        const result = openOfficialPlayer(track);
        if (notify && result.status === 'video-open') toast('The official player is open. Press Play there if needed.');
        return result;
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
      if (soundOn || musicRequested || videoFrame) stopMusic();
      else playMusic();
    }
    $('sound-toggle')?.addEventListener('click', toggleMusic);
    $('card-music-toggle')?.addEventListener('click', toggleMusic);
    $('song-select')?.addEventListener('change', (event) => {
      const wasActive = soundOn || musicRequested || Boolean(videoFrame);
      selectTrack(event.target.value, { play: wasActive });
    });
    $('close-video-player')?.addEventListener('click', () => stopMusic());
    document.addEventListener('winterwish:player-moved', () => {
      if (!videoFrame) return;
      // Moving an iframe may reload it; never report confirmed playback here.
      playbackState = 'video-open';
      renderState();
    });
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
        if (!Object.hasOwn(PALETTE_NAMES, color)) return;
        state.cardColor = color;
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
      getState: () => ({ ...state, sound: soundOn, celebrations: celebrationCount }),
      getAudioState: () => ({
        musicOn: soundOn,
        musicRequested,
        playbackState,
        playerOpen: Boolean(videoFrame || audioPlayer),
        playerType: videoFrame ? 'video' : audioPlayer ? 'audio' : null,
        audioPaused: audioPlayer ? audioPlayer.paused : null,
        audioPosition: audioPlayer ? audioPlayer.currentTime : null,
        currentTrack: TRACKS[state.track].name,
        trackId: state.track,
        nextEvent: audio?.cursor ?? 0,
        voices: audio?.nodes.size ?? 0,
        schedulerRunning: Boolean(audio?.timer),
        tracks: Object.entries(TRACKS).map(([id, track]) => ({
          id, name: track.name, source: track.source,
          notes: track.source === 'synth' ? medley.filter((event) => event.midi !== null).length : null
        }))
      }),
      createGreetingCard
    };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();
