(() => {
  'use strict';

  const STORAGE_KEY = 'winter-wish.preferences.v1';
  const DEFAULTS = Object.freeze({
    palette: 'gold',
    snow: true,
    recipient: '特别的你',
    message: '愿你平安喜乐，\n心中所愿，都有回响。'
  });
  const PALETTE_NAMES = {
    gold: '鎏金暖夜',
    aurora: '极光森林',
    rose: '玫瑰星河'
  };
  const PALETTE_COLORS = {
    gold: ['#e7c382', '#9dbfa4', '#ffdf9d'],
    aurora: ['#9bded3', '#a6b7f1', '#b3eee0'],
    rose: ['#efb2c9', '#cbb7ea', '#ffd2dd']
  };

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
    const state = {
      palette: Object.hasOwn(PALETTE_NAMES, stored.palette) ? stored.palette : DEFAULTS.palette,
      snow: typeof stored.snow === 'boolean' ? stored.snow : DEFAULTS.snow,
      motion: typeof stored.motion === 'boolean' ? stored.motion : !motionQuery?.matches,
      recipient: cleanText(stored.recipient, DEFAULTS.recipient, 30),
      message: cleanText(stored.message, DEFAULTS.message, 100)
    };
    let scene;
    let soundOn = false;
    let toastTimeout;
    let motionChosen = typeof stored.motion === 'boolean';
    let musicGeneration = 0;
    let audio = null;
    let exporting = false;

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
      setToggle('snow-toggle', state.snow, state.snow ? '关闭飘雪' : '开启飘雪');
      setToggle('motion-toggle', state.motion, state.motion ? '暂停动画' : '开启动画');
      setToggle('sound-toggle', soundOn, soundOn ? '关闭轻柔铃声' : '播放轻柔铃声');
      document.querySelectorAll('[data-palette]').forEach((button) => {
        if (!(button instanceof HTMLButtonElement)) return;
        const active = button.dataset.palette === state.palette;
        button.setAttribute('aria-pressed', String(active));
        button.classList.toggle('is-active', active);
      });
      if ($('palette-name')) $('palette-name').textContent = PALETTE_NAMES[state.palette];
      if ($('recipient-display')) $('recipient-display').textContent = state.recipient;
      if ($('wish-message')) $('wish-message').textContent = state.message;
    }

    renderState();
    try {
      if (typeof window.createChristmasScene !== 'function') throw new Error('The tree renderer is not available.');
      scene = window.createChristmasScene(canvas, {
        palette: state.palette,
        snow: state.snow,
        motion: state.motion
      });
    } catch (error) {
      console.error('Christmas tree could not start:', error);
      toast('圣诞树暂时无法显示，请刷新页面重试。');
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
      toast(state.motion ? '让星光慢慢流动。' : '动画已暂停，静静欣赏这一刻。');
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

    // This short bell motif is synthesized locally. Audio never starts automatically.
    const melody = [
      [76, 0.8], [83, 0.4], [79, 0.8], [86, 0.8], [83, 0.4], [79, 1.2],
      [74, 0.8], [81, 0.4], [78, 0.8], [85, 0.8], [81, 0.4], [78, 1.2],
      [72, 0.8], [79, 0.4], [76, 0.8], [83, 0.8], [79, 0.4], [76, 1.2],
      [74, 0.8], [78, 0.4], [81, 0.8], [79, 0.8], [76, 0.4], [71, 1.8]
    ];

    function scheduleBell(midi, at, duration) {
      if (!audio) return;
      const frequency = 440 * Math.pow(2, (midi - 69) / 12);
      [[1, 0.16], [2.003, 0.035], [3.99, 0.009]].forEach(([ratio, volume]) => {
        const oscillator = audio.context.createOscillator();
        const gain = audio.context.createGain();
        oscillator.type = 'sine';
        oscillator.frequency.value = frequency * ratio;
        gain.gain.setValueAtTime(0.0001, at);
        gain.gain.exponentialRampToValueAtTime(volume, at + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
        oscillator.connect(gain);
        gain.connect(audio.master);
        audio.nodes.add(oscillator);
        oscillator.onended = () => {
          oscillator.disconnect();
          gain.disconnect();
          audio?.nodes.delete(oscillator);
        };
        oscillator.start(at);
        oscillator.stop(at + duration + 0.02);
      });
    }

    function scheduleMusic() {
      if (!audio || !soundOn || audio.context.state !== 'running') return;
      while (audio.nextTime < audio.context.currentTime + 0.3) {
        const [midi, duration] = melody[audio.step % melody.length];
        scheduleBell(midi, audio.nextTime, 1.8);
        if (audio.step % 6 === 0) scheduleBell(midi - 12, audio.nextTime, 2.6);
        audio.nextTime += duration;
        audio.step += 1;
      }
    }

    function stopMusic() {
      musicGeneration += 1;
      soundOn = false;
      if (audio) {
        clearInterval(audio.timer);
        audio.timer = null;
        for (const oscillator of audio.nodes) {
          try { oscillator.stop(); } catch (_) { /* Already ended. */ }
        }
        audio.nodes.clear();
        audio.context.suspend().catch(() => {});
      }
      renderState();
    }

    $('sound-toggle')?.addEventListener('click', async () => {
      if (soundOn) {
        stopMusic();
        return;
      }
      const generation = ++musicGeneration;
      try {
        if (!audio) {
          const AudioContext = window.AudioContext || window.webkitAudioContext;
          if (!AudioContext) throw new Error('Audio is not supported.');
          const context = new AudioContext();
          const master = context.createGain();
          master.gain.value = 0.32;
          master.connect(context.destination);
          audio = { context, master, nodes: new Set(), timer: null, step: 0, nextTime: 0 };
        }
        await audio.context.resume();
        if (generation !== musicGeneration || document.hidden) return;
        soundOn = true;
        audio.nextTime = audio.context.currentTime + 0.06;
        audio.step = 0;
        clearInterval(audio.timer);
        audio.timer = setInterval(scheduleMusic, 100);
        scheduleMusic();
        renderState();
        toast('轻柔铃声已开启。');
      } catch (_) {
        stopMusic();
        toast('这个浏览器暂时无法播放铃声，仍可欣赏圣诞树。');
      }
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) stopMusic();
    });
    window.addEventListener('pagehide', stopMusic);

    const dialog = $('wish-dialog');
    const recipientInput = $('recipient');
    const messageInput = $('message');
    const wishButton = $('wish-button');
    function updateCount() {
      if ($('message-count')) $('message-count').textContent = String(Array.from(messageInput?.value || '').length);
    }
    function closeDialog() {
      if (!dialog) return;
      if (typeof dialog.close === 'function') dialog.close();
      else dialog.removeAttribute('open');
      wishButton?.focus({ preventScroll: true });
    }
    wishButton?.addEventListener('click', () => {
      if (!dialog) return;
      if (recipientInput) recipientInput.value = state.recipient;
      if (messageInput) messageInput.value = state.message;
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
    $('reset-wish')?.addEventListener('click', () => {
      if (recipientInput) recipientInput.value = DEFAULTS.recipient;
      if (messageInput) messageInput.value = DEFAULTS.message;
      updateCount();
      messageInput?.focus({ preventScroll: true });
    });
    $('wish-form')?.addEventListener('submit', (event) => {
      event.preventDefault();
      state.recipient = cleanText(recipientInput?.value, DEFAULTS.recipient, 30);
      state.message = cleanText(messageInput?.value, DEFAULTS.message, 100);
      renderState();
      persist();
      closeDialog();
      scene?.celebrate();
      toast('你的祝福，已经挂在星光里。');
    });
    $('celebrate-button')?.addEventListener('click', () => {
      scene?.celebrate();
      toast('愿这一点星光，照亮你的小小心愿。');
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
        context.fillStyle = i % 4 === 0 ? accent : '#729f88';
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
        toast('贺卡已生成，请在浏览器的下载项目中查看。');
      } catch (error) {
        console.error('Greeting card export failed:', error);
        toast('暂时无法保存贺卡，可以先截屏留住这一刻。');
      } finally {
        exporting = false;
        button.disabled = false;
        button.removeAttribute('aria-busy');
      }
    });

    window.winterWish = {
      scene,
      getState: () => ({ ...state, sound: soundOn }),
      createGreetingCard
    };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();
