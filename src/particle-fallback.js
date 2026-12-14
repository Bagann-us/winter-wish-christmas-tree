/* A compatible projected-particle renderer for devices without WebGL2.
   Coordinates and seeded point attributes are supplied by the primary scene. */

const TAU = Math.PI * 2;

// Shared by the GPU and compatibility renderers so the hanging cards occupy
// the same points on the particle tree. These are UI anchors, not new foliage.
export const CARD_ANCHORS = Object.freeze([
  ['personal', .35, 2.75], ['peace', .58, .20], ['magic', .79, 2.55]
].map(([id, tier, angle]) => {
  const radius = 1.30 * Math.pow(tier, .87) * .88;
  return Object.freeze({id, x: Math.cos(angle) * radius,
    y: 1.77 - tier * 3.34, z: Math.sin(angle) * radius});
}));

function rgba(hex, alpha) {
  return `rgba(${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)},${alpha})`;
}

function glowSprite(color) {
  const image = document.createElement('canvas'); image.width = image.height = 40;
  const c = image.getContext('2d');
  const glow = c.createRadialGradient(20, 20, 0, 20, 20, 20);
  glow.addColorStop(0, '#f1fff8'); glow.addColorStop(.09, color);
  glow.addColorStop(.22, rgba(color, .46)); glow.addColorStop(.50, rgba(color, .09)); glow.addColorStop(1, rgba(color, 0));
  c.fillStyle = glow; c.fillRect(0, 0, 40, 40); return image;
}

export function createParticleFallback(canvas, options, data) {
  const c = canvas.getContext('2d', {alpha: false});
  if (!c) throw new Error('This browser does not provide a canvas renderer.');
  const treeCount = data.tree.positions.length / 3;
  const particleCount = ['tree', 'floor', 'gold', 'stars', 'snow'].reduce((sum, key) => sum + data[key].positions.length / 3, 0);
  const state = {palette: data.palettes[options.palette] ? options.palette : 'aurora',
    motion: options.motion === undefined ? !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches : Boolean(options.motion),
    snow: options.snow !== false, time: 0, clock: 0, angle: .22, width: 0, height: 0, dpr: 1,
    frame: 0, lastTime: 0, lastPaint: 0, lastReflection: -1, destroyed: false, visible: !document.hidden,
    pointer: null, bursts: [], pulse: 0, celebrationCount: 0, lastCardUpdate: -Infinity};
  let focal = 0, distance = 6.15, cosine = 1, sine = 0, sprites = [];
  const goldSprite = glowSprite('#ffd486'), whiteSprite = glowSprite('#cfedf0');
  const oldTouchAction = canvas.style.touchAction, oldCursor = canvas.style.cursor;
  canvas.style.touchAction = 'pan-y'; canvas.style.cursor = 'grab';
  canvas.setAttribute('role', canvas.getAttribute('role') || 'img');
  if (!canvas.hasAttribute('aria-label')) canvas.setAttribute('aria-label', 'Aurora particle Christmas tree. Drag to rotate; tap to light up the stars.');

  function updatePalette() {sprites = data.palettes[state.palette].map(glowSprite);}
  updatePalette();

  function project(x, y, z, rotate = false) {
    if (rotate) {const previousX = x; x = previousX * cosine + z * sine; z = z * cosine - previousX * sine;}
    const depth = distance - z + (y - .03) * .07;
    const scale = focal / Math.max(.8, depth);
    return {x: state.width / 2 + x * scale,
      y: state.height / 2 - (y - .03 - z * .07) * scale, z, scale, depth};
  }

  function getCardAnchors() {
    if (state.destroyed || !state.width || !state.height) return [];
    const angle = state.angle + state.time * .065;
    cosine = Math.cos(angle); sine = Math.sin(angle);
    return CARD_ANCHORS.map(anchor => {
      const p = project(anchor.x, anchor.y, anchor.z, true);
      return {id: anchor.id, x: p.x, y: p.y,
        depth: Math.min(1, Math.max(0, .5 + p.z / 2.6)),
        scale: Math.min(1.22, Math.max(.8, distance / p.depth)),
        visible: p.depth > .8 && p.x >= 16 && p.x <= state.width - 16 &&
          p.y >= 16 && p.y <= state.height - 16};
    });
  }

  function notifyCardAnchors(force = false) {
    if (typeof options.onCardAnchors !== 'function' ||
      (!force && state.clock - state.lastCardUpdate < .05)) return;
    state.lastCardUpdate = state.clock;
    // A failed auxiliary UI update must not stop the particle animation.
    try {options.onCardAnchors(getCardAnchors());} catch (_) { /* Keep rendering. */ }
  }

  function resize() {
    if (state.destroyed) return;
    const bounds = canvas.getBoundingClientRect(); state.width = Math.max(1, bounds.width); state.height = Math.max(1, bounds.height);
    state.dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(state.width * state.dpr); canvas.height = Math.round(state.height * state.dpr);
    focal = state.height / (2 * Math.tan(Math.PI / 9));
    distance = Math.max(6.15, 3.04 / (2 * Math.tan(Math.PI / 9) * state.width / state.height));
    notifyCardAnchors(true);
    requestFrame();
  }

  function drawPoints(points, type) {
    const positions = points.positions;
    const floorAngle = -state.time * .034, floorCos = Math.cos(floorAngle), floorSin = Math.sin(floorAngle);
    for (let i = 0; i < positions.length / 3; i++) {
      let x = positions[i * 3], y = positions[i * 3 + 1], z = positions[i * 3 + 2];
      if (type === 'snow') {
        y = ((y - state.time * (.07 + points.phases[i] * .017) + 3.8) % 7.6 + 7.6) % 7.6 - 3.8;
        x += Math.sin(state.time * .16 + points.phases[i]) * .07;
      }
      if (type === 'floor') {const previousX = x; x = x * floorCos + z * floorSin; z = z * floorCos - previousX * floorSin;}
      const p = project(x, y, z, type === 'tree' || type === 'gold');
      if (p.x < -12 || p.x > state.width + 12 || p.y < -12 || p.y > state.height + 12 || p.depth < .8) continue;
      const sparkle = .88 + Math.sin(state.time * .85 + points.phases[i]) * .12;
      const front = .30 + Math.min(1, Math.max(0, (p.z + 1.35) / 2.7)) * .70;
      let alpha = points.alphas[i] * sparkle;
      let size = points.sizes[i] * 6.2 / p.depth * 2.1;
      let sprite = whiteSprite;
      if (type === 'tree') {
        sprite = sprites[points.colorIndices[i]]; alpha *= (.7 + front * .3) * points.energy[i] * .76;
      } else if (type === 'floor') {
        sprite = sprites[points.colorIndices[i]]; alpha *= points.energy[i] * .7;
      } else if (type === 'gold') {sprite = goldSprite; alpha *= front; size *= 1.12;}
      else if (type === 'stars') alpha *= .6;
      else alpha *= .7;
      c.globalAlpha = Math.min(.95, alpha);
      c.drawImage(sprite, p.x - size / 2, p.y - size / 2, size, size);
    }
    c.globalAlpha = 1;
  }

  function drawRibbons() {
    data.ribbons.forEach((positions, ribbonIndex) => {
      for (let side = 0; side < 2; side++) {
        c.beginPath(); let connected = false;
        for (let i = 0; i < positions.length; i += 3) {
          const p = project(positions[i], positions[i + 1], positions[i + 2], true);
          if ((p.z >= 0) === Boolean(side)) {if (connected) c.lineTo(p.x, p.y); else c.moveTo(p.x, p.y); connected = true;}
          else connected = false;
        }
        c.strokeStyle = side ? 'rgba(255,207,111,.10)' : 'rgba(255,207,111,.035)';
        c.lineWidth = ribbonIndex ? 2 : 3.5; c.stroke();
        c.strokeStyle = side ? `rgba(255,216,141,${ribbonIndex ? .24 : .55})` : 'rgba(220,168,79,.16)';
        c.lineWidth = ribbonIndex ? .45 : .75; c.stroke();
      }
    });
  }

  function drawStar() {
    const p = project(0, 1.91, 0, true), size = p.scale * .68;
    c.globalAlpha = .92; c.drawImage(goldSprite, p.x - size / 2, p.y - size / 2, size, size);
    c.globalAlpha = .7;
    const ray = size * (.30 + state.pulse * .05);
    c.strokeStyle = 'rgba(255,236,181,.72)'; c.lineWidth = .8;
    c.beginPath(); c.moveTo(p.x - ray, p.y); c.lineTo(p.x + ray, p.y);
    c.moveTo(p.x, p.y - ray); c.lineTo(p.x, p.y + ray); c.stroke();
    c.globalAlpha = 1;
  }

  function drawBursts(dt) {
    for (let i = state.bursts.length - 1; i >= 0; i--) {
      const p = state.bursts[i]; p.life -= dt;
      if (p.life <= 0) {state.bursts.splice(i, 1); continue;}
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 25 * dt;
      c.globalAlpha = Math.min(1, p.life / .8);
      c.drawImage(goldSprite, p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    c.globalAlpha = 1;
  }

  function paint(dt = 0) {
    const angle = state.angle + state.time * .065; cosine = Math.cos(angle); sine = Math.sin(angle);
    c.setTransform(state.dpr, 0, 0, state.dpr, 0, 0); c.globalCompositeOperation = 'source-over';
    c.globalAlpha = 1; c.fillStyle = '#000'; c.fillRect(0, 0, state.width, state.height);
    c.globalCompositeOperation = 'lighter';
    drawPoints(data.stars, 'stars'); drawPoints(data.floor, 'floor'); drawPoints(data.tree, 'tree');
    drawRibbons(); drawPoints(data.gold, 'gold'); drawStar();
    if (state.snow) drawPoints(data.snow, 'snow');
    drawBursts(dt); c.globalCompositeOperation = 'source-over';
  }

  function reflectState() {
    state.lastReflection = state.clock;
    canvas.dataset.renderer = 'canvas-2d-fallback'; canvas.dataset.engine = 'canvas2d'; canvas.dataset.primaryRenderer = 'webgl2';
    canvas.dataset.palette = state.palette; canvas.dataset.particleCount = String(particleCount);
    canvas.dataset.treeParticleCount = String(treeCount); canvas.dataset.bloom = 'sprite-glow-fallback';
    canvas.dataset.motion = String(state.motion); canvas.dataset.snow = String(state.snow);
    canvas.dataset.sceneTime = state.time.toFixed(2); canvas.dataset.angle = (state.angle + state.time * .065).toFixed(4);
    canvas.dataset.celebrationCount = String(state.celebrationCount); canvas.dataset.sceneStatus = 'ready';
  }

  function render(timestamp) {
    state.frame = 0;
    if (state.destroyed || !state.visible || !state.width) return;
    if (state.motion && state.lastPaint && timestamp - state.lastPaint < 30) {requestFrame(); return;}
    const dt = state.lastTime ? Math.min((timestamp - state.lastTime) / 1000, .07) : 0;
    state.lastTime = timestamp; state.lastPaint = timestamp; state.clock += dt;
    if (state.motion) state.time += dt;
    state.pulse = Math.max(0, state.pulse - dt * .65); paint(dt);
    notifyCardAnchors(!state.motion);
    if (state.clock - state.lastReflection >= .5 || !state.motion) reflectState();
    if (state.motion || state.bursts.length || state.pulse > 0) requestFrame();
  }

  function requestFrame() {if (!state.frame && state.visible && !state.destroyed) state.frame = requestAnimationFrame(render);}
  function notify(type) {
    const event = {type};
    if (typeof options.onInteract === 'function') options.onInteract(event);
    if (typeof options.onInteraction === 'function' && options.onInteraction !== options.onInteract) options.onInteraction(event);
  }
  function emitBurst(x, y, big) {
    if (big) state.celebrationCount++;
    if (state.motion) {
      const count = big ? 70 : 24;
      for (let i = 0; i < count; i++) {
        const a = i * 2.399963, speed = (big ? 40 : 18) + (i % 13) * (big ? 7 : 3);
        state.bursts.push({x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed - 15,
          life: 1.2 + i % 9 * .13, size: 6 + i % 5 * 2});
      }
      state.bursts = state.bursts.slice(-140); state.pulse = big ? 1 : .2;
    }
    reflectState(); requestFrame();
  }
  function pointerDown(event) {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    state.pointer = {id: event.pointerId, startX: event.clientX, startY: event.clientY, lastX: event.clientX, dragged: false, vertical: false};
  }
  function pointerMove(event) {
    const p = state.pointer; if (!p || p.id !== event.pointerId) return;
    const dx = event.clientX - p.startX, dy = event.clientY - p.startY;
    if (!p.dragged && !p.vertical && Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) p.vertical = true;
    if (p.vertical) return;
    if (!p.dragged && Math.abs(dx) > 7 && Math.abs(dx) > Math.abs(dy)) {p.dragged = true; canvas.setPointerCapture?.(event.pointerId); canvas.style.cursor = 'grabbing';}
    if (p.dragged) {state.angle += (event.clientX - p.lastX) * .009; notifyCardAnchors(true); requestFrame();}
    p.lastX = event.clientX;
  }
  function pointerUp(event) {
    const p = state.pointer; if (!p || p.id !== event.pointerId) return;
    if (p.dragged) notify('drag');
    else if (!p.vertical && Math.hypot(event.clientX - p.startX, event.clientY - p.startY) < 12) {
      const rect = canvas.getBoundingClientRect(); emitBurst(event.clientX - rect.left, event.clientY - rect.top, false); notify('tap');
    }
    if (canvas.hasPointerCapture?.(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
    state.pointer = null; canvas.style.cursor = 'grab';
  }
  function pointerCancel() {state.pointer = null; canvas.style.cursor = 'grab';}
  function visibilityChange() {
    state.visible = !document.hidden; state.lastTime = 0; state.lastPaint = 0;
    if (state.visible) requestFrame(); else if (state.frame) {cancelAnimationFrame(state.frame); state.frame = 0;}
  }
  canvas.addEventListener('pointerdown', pointerDown); canvas.addEventListener('pointermove', pointerMove);
  canvas.addEventListener('pointerup', pointerUp); canvas.addEventListener('pointercancel', pointerCancel);
  document.addEventListener('visibilitychange', visibilityChange);
  const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
  observer?.observe(canvas); if (!observer) window.addEventListener('resize', resize);
  resize(); reflectState();

  return {
    setPalette(name) {if (data.palettes[name] && !state.destroyed) {state.palette = name; updatePalette(); reflectState(); requestFrame();}},
    setSnow(value) {state.snow = Boolean(value); reflectState(); requestFrame();},
    setMotion(value) {
      state.motion = Boolean(value); state.lastTime = 0; state.lastPaint = 0;
      if (!state.motion) {state.bursts = []; state.pulse = 0;}
      reflectState(); notifyCardAnchors(true); requestFrame();
    },
    celebrate() {const p = project(0, 1.91, 0); emitBurst(p.x, p.y, true); notify('celebrate');},
    resetView() {state.angle = .22; state.time = 0; reflectState(); notifyCardAnchors(true); requestFrame();},
    getCardAnchors,
    getState() {return {renderer: 'canvas-2d-fallback', engine: 'canvas2d', primaryRenderer: 'webgl2',
      palette: state.palette, particleCount, treeParticleCount: treeCount, bloom: 'sprite-glow-fallback',
      motion: state.motion, snow: state.snow, sceneTime: state.time, angle: state.angle + state.time * .065,
      celebrationCount: state.celebrationCount, width: state.width, height: state.height, dpr: state.dpr, contextLost: false};},
    exportImage({message = 'May your wishes come true this Christmas', recipient = 'Someone Special'} = {}) {
      return new Promise((resolve, reject) => {
        if (state.destroyed) {reject(new Error('The scene is not ready to export.')); return;}
        paint();
        const card = document.createElement('canvas'); card.width = 1200; card.height = 1600;
        const context = card.getContext('2d'); context.font = '30px "PingFang SC", "Microsoft YaHei", sans-serif';
        const lines = []; let line = '';
        for (const char of Array.from(String(message)).slice(0, 1000)) {
          if (char === '\n' || context.measureText(line + char).width > 940) {lines.push(line); line = char === '\n' ? '' : char;}
          else line += char;
        }
        lines.push(line); card.height = Math.max(1600, 1345 + lines.length * 45 + 70);
        const background = context.createLinearGradient(0, 0, 1200, card.height);
        background.addColorStop(0, '#041318'); background.addColorStop(.55, '#092a2c'); background.addColorStop(1, '#041319');
        context.fillStyle = background; context.fillRect(0, 0, 1200, card.height);
        context.textAlign = 'center'; context.fillStyle = '#b6bea0'; context.font = '20px Georgia, serif'; context.fillText('A LITTLE CHRISTMAS MAGIC', 600, 105);
        context.fillStyle = '#f3e8c9'; context.font = 'italic 86px Georgia, serif'; context.fillText('Merry Christmas', 600, 212);
        const cropWidth = Math.min(canvas.width, canvas.height * 1.12), sourceX = (canvas.width - cropWidth) / 2;
        const scale = Math.min(1100 / cropWidth, 1030 / canvas.height), width = cropWidth * scale, height = canvas.height * scale;
        context.globalCompositeOperation = 'screen';
        context.drawImage(canvas, sourceX, 0, cropWidth, canvas.height, (1200 - width) / 2, 230 + (1030 - height) / 2, width, height);
        context.globalCompositeOperation = 'source-over'; context.fillStyle = '#dfd3b2'; context.font = '28px "PingFang SC", "Microsoft YaHei", sans-serif';
        context.fillText(Array.from(String(recipient)).slice(0, 80).join(''), 600, 1288, 1000);
        context.fillStyle = '#e5ebe0'; context.font = '30px "PingFang SC", "Microsoft YaHei", sans-serif';
        lines.forEach((text, i) => context.fillText(text, 600, 1345 + i * 45, 950));
        context.fillStyle = '#839b8e'; context.font = '18px Georgia, serif'; context.fillText('WINTER WISH · 2026', 600, card.height - 60);
        card.toBlob(resolve, 'image/png');
      });
    },
    destroy() {
      if (state.destroyed) return; state.destroyed = true; if (state.frame) cancelAnimationFrame(state.frame);
      observer?.disconnect(); if (!observer) window.removeEventListener('resize', resize);
      canvas.removeEventListener('pointerdown', pointerDown); canvas.removeEventListener('pointermove', pointerMove);
      canvas.removeEventListener('pointerup', pointerUp); canvas.removeEventListener('pointercancel', pointerCancel);
      document.removeEventListener('visibilitychange', visibilityChange); canvas.style.touchAction = oldTouchAction; canvas.style.cursor = oldCursor;
    }
  };
}
