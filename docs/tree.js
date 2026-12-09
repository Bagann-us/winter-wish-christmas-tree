/* Winter Wish — a small, dependency-free, procedural Christmas scene. */
(() => {
  'use strict';

  const TAU = Math.PI * 2;
  const PALETTES = {
    gold: {
      needles: ['#0c302e', '#11473c', '#1a5d45', '#2b7652', '#5c9464'],
      lights: ['#ffcf79', '#ffe9bb', '#fff4d9', '#efad53'],
      ornaments: ['#b74045', '#d1a05d', '#d8c7a0', '#87353b'],
      string: '#e4bd70', glow: '#f1c479', snow: '#e8f5ff'
    },
    aurora: {
      needles: ['#0a2935', '#10474b', '#19656a', '#358c86', '#66b3a7'],
      lights: ['#8de9e0', '#b9d5ff', '#dbbfff', '#edffff'],
      ornaments: ['#71bbc0', '#b4c8e8', '#a98ac5', '#d3e1e6'],
      string: '#a2e4e6', glow: '#a6e9e0', snow: '#e0eeff'
    },
    rose: {
      needles: ['#172a32', '#2a454b', '#365e5a', '#57776a', '#8c9b7d'],
      lights: ['#ffb2c7', '#ffe3d2', '#ffd2dd', '#f6bd91'],
      ornaments: ['#ca7a92', '#e6b6c2', '#bf8d71', '#a15474'],
      string: '#e6b8bd', glow: '#ffbdcd', snow: '#fff0f6'
    }
  };

  function random(seed) {
    return () => {
      seed |= 0;
      seed = seed + 0x6D2B79F5 | 0;
      let v = Math.imul(seed ^ seed >>> 15, 1 | seed);
      v = v + Math.imul(v ^ v >>> 7, 61 | v) ^ v;
      return ((v ^ v >>> 14) >>> 0) / 4294967296;
    };
  }

  function rgba(hex, alpha) {
    return `rgba(${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)},${alpha})`;
  }

  function glowSprite(color) {
    const sprite = document.createElement('canvas');
    sprite.width = sprite.height = 64;
    const c = sprite.getContext('2d');
    const gradient = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradient.addColorStop(0, '#fff8ea');
    gradient.addColorStop(.05, rgba(color, 1));
    gradient.addColorStop(.13, rgba(color, .6));
    gradient.addColorStop(.32, rgba(color, .16));
    gradient.addColorStop(1, rgba(color, 0));
    c.fillStyle = gradient;
    c.fillRect(0, 0, 64, 64);
    return sprite;
  }

  function ornamentSprite(color) {
    const sprite = document.createElement('canvas');
    sprite.width = sprite.height = 64;
    const c = sprite.getContext('2d');
    const fill = c.createRadialGradient(23, 21, 1, 32, 34, 23);
    fill.addColorStop(0, '#fff2d4');
    fill.addColorStop(.15, color);
    fill.addColorStop(.7, color);
    fill.addColorStop(1, '#1b1520');
    c.fillStyle = '#bca274';
    c.fillRect(29, 8, 6, 6);
    c.strokeStyle = '#bca274';
    c.lineWidth = 1.5;
    c.beginPath();
    c.arc(32, 8, 3, Math.PI, 0);
    c.stroke();
    c.fillStyle = fill;
    c.beginPath();
    c.arc(32, 34, 22, 0, TAU);
    c.fill();
    c.fillStyle = 'rgba(255,255,255,.55)';
    c.beginPath();
    c.ellipse(24, 23, 3.8, 2.2, -.8, 0, TAU);
    c.fill();
    c.strokeStyle = 'rgba(255,239,210,.18)';
    c.lineWidth = 1;
    c.beginPath();
    c.arc(32, 34, 19.5, .3, 2.7);
    c.stroke();
    return sprite;
  }

  function createGeometry() {
    const rng = random(251225);
    const needles = [], twigs = [], lights = [], ornaments = [], dust = [];
    const branchCount = 18;
    for (let tier = 0; tier < 16; tier++) {
      const t = .035 + tier * .06;
      const radius = .445 * Math.pow(t, .95);
      for (let branch = 0; branch < branchCount; branch++) {
        const a = TAU * branch / branchCount + tier * 1.37 + (rng() - .5) * .12;
        const length = radius * (.82 + rng() * .2);
        const dx = Math.cos(a), dz = Math.sin(a);
        const y = t + (rng() - .5) * .016;
        const tip = [dx * length, y + .055, dz * length];
        const root = [dx * .008, y - .018, dz * .008];
        twigs.push({a: root, b: tip});
        for (let j = 1; j <= 15; j++) {
          const u = j / 15;
          const x = dx * length * u;
          const z = dz * length * u;
          const branchY = y - .014 + .068 * u * u;
          const needleLength = (.013 + t * .022) * (1 - .35 * u);
          for (let side = -1; side <= 1; side += 2) {
            const spread = side * needleLength * (.7 + rng() * .7);
            needles.push({
              a: [x, branchY, z],
              b: [x + dx * needleLength * .4 - dz * spread,
                branchY - needleLength * (.55 + rng() * .8),
                z + dz * needleLength * .4 + dx * spread],
              shade: rng()
            });
          }
          if (j % 3 === 0) dust.push({x, y: branchY, z, size: .3 + rng() * .65});
        }
        if ((branch + tier) % 3 === 0) {
          const u = .65 + rng() * .36;
          lights.push({
            x: dx * length * u, y: y + .054 * u, z: dz * length * u,
            phase: rng() * TAU, speed: .5 + rng(), size: .65 + rng() * .5,
            color: Math.floor(rng() * 4)
          });
        }
      }
    }
    // A few irregular lights and baubles keep the tree feeling hand decorated.
    for (let i = 0; i < 125; i++) {
      const t = .13 + rng() * .82, a = rng() * TAU;
      const r = .43 * Math.pow(t, .95) * (.75 + rng() * .23);
      lights.push({x: Math.cos(a) * r, y: t + .018, z: Math.sin(a) * r,
        phase: rng() * TAU, speed: .35 + rng(), size: .55 + rng() * .6, color: i % 4});
    }
    for (let i = 0; i < 47; i++) {
      const t = .23 + rng() * .70, a = i * 2.39996;
      const r = .43 * Math.pow(t, .95) * (.84 + rng() * .12);
      ornaments.push({x: Math.cos(a) * r, y: t + .025, z: Math.sin(a) * r,
        size: .0085 + rng() * .0045 + t * .002, color: i % 4});
    }
    const garland = [];
    for (let i = 0; i < 360; i++) {
      const t = .11 + i / 359 * .84;
      const a = t * TAU * 5.25 + .6;
      const r = .455 * Math.pow(t, .95);
      garland.push({x: Math.cos(a) * r, y: t + .025, z: Math.sin(a) * r});
    }
    return {needles, twigs, lights, ornaments, dust, garland};
  }

  window.createChristmasScene = (canvas, options = {}) => {
    const ctx = canvas.getContext('2d', {alpha: true});
    if (!ctx) throw new Error('Canvas rendering is unavailable in this browser.');
    const geometry = createGeometry();
    const rng = random(12062026);
    const snowflakes = Array.from({length: 86}, () => ({
      x: rng(), y: rng(), r: .5 + rng() * 1.4,
      depth: .15 + rng() * .85, phase: rng() * TAU
    }));
    const stars = Array.from({length: 36}, () => ({x: rng(), y: rng() * .85,
      size: .35 + rng() * .8, phase: rng() * TAU}));
    const buckets = Array.from({length: 5}, () => new Float32Array(geometry.needles.length * 4));
    const bucketLengths = new Uint32Array(5);
    const state = {
      palette: PALETTES[options.palette] ? options.palette : 'gold',
      snow: options.snow !== false, motion: options.motion !== false,
      angle: .22, time: 0, width: 0, height: 0, dpr: 1,
      destroyed: false, frame: 0, lastTime: 0, visible: !document.hidden,
      pointer: null, burst: [], pulse: 0
    };
    let palette, glowSprites, ornamentSprites;
    let treeHeight = 0, centerX = 0, topY = 0, cosine = 1, sine = 0;
    const oldTouchAction = canvas.style.touchAction;
    canvas.style.touchAction = 'pan-y';

    function updatePalette() {
      palette = PALETTES[state.palette];
      glowSprites = palette.lights.map(glowSprite);
      ornamentSprites = palette.ornaments.map(ornamentSprite);
    }
    updatePalette();

    function project(p) {
      const x = p.x * cosine + p.z * sine;
      const z = p.z * cosine - p.x * sine;
      const perspective = 1 + z * .16;
      return {x: centerX + x * treeHeight * perspective,
        y: topY + ((p.y - .5) * perspective + .5 - z * .12) * treeHeight,
        z, scale: perspective};
    }

    function resize() {
      if (state.destroyed) return;
      const bounds = canvas.getBoundingClientRect();
      state.width = Math.max(1, bounds.width);
      state.height = Math.max(1, bounds.height);
      state.dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(state.width * state.dpr);
      canvas.height = Math.round(state.height * state.dpr);
      treeHeight = Math.min(state.height * .79, state.width * 1.2);
      centerX = state.width * .5;
      topY = (state.height - treeHeight) * .49;
      requestFrame();
    }

    function drawGround() {
      const groundY = topY + treeHeight * 1.04;
      ctx.save();
      ctx.translate(centerX, groundY);
      ctx.scale(1, .18);
      const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, treeHeight * .49);
      glow.addColorStop(0, rgba(palette.glow, .085));
      glow.addColorStop(.45, rgba(palette.glow, .035));
      glow.addColorStop(1, rgba(palette.glow, 0));
      ctx.fillStyle = glow;
      ctx.fillRect(-treeHeight * .5, -treeHeight * .5, treeHeight, treeHeight);
      ctx.strokeStyle = rgba(palette.glow, .14);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(0, 0, treeHeight * .38, treeHeight * .32, 0, 0, TAU);
      ctx.stroke();
      ctx.restore();
      const trunk = ctx.createLinearGradient(centerX - treeHeight * .015, 0, centerX + treeHeight * .015, 0);
      trunk.addColorStop(0, '#211d1a');
      trunk.addColorStop(.48, '#6c5140');
      trunk.addColorStop(1, '#2e2921');
      ctx.fillStyle = trunk;
      ctx.fillRect(centerX - treeHeight * .014, topY + treeHeight * .78, treeHeight * .028, treeHeight * .245);
    }

    function drawFoliage() {
      const segments = geometry.needles;
      bucketLengths.fill(0);
      for (let i = 0; i < segments.length; i++) {
        const segment = segments[i], a = segment.a, b = segment.b;
        const az = a[2] * cosine - a[0] * sine;
        const bz = b[2] * cosine - b[0] * sine;
        const ap = 1 + az * .16, bp = 1 + bz * .16;
        const shade = Math.max(0, Math.min(4, Math.floor((az / .45 + 1) * 1.6 + segment.shade * 1.1)));
        const bucket = buckets[shade];
        let n = bucketLengths[shade];
        bucket[n++] = centerX + (a[0] * cosine + a[2] * sine) * treeHeight * ap;
        bucket[n++] = topY + ((a[1] - .5) * ap + .5 - az * .12) * treeHeight;
        bucket[n++] = centerX + (b[0] * cosine + b[2] * sine) * treeHeight * bp;
        bucket[n++] = topY + ((b[1] - .5) * bp + .5 - bz * .12) * treeHeight;
        bucketLengths[shade] = n;
      }
      // Fine woody structure remains visible between the needles.
      ctx.beginPath();
      for (const segment of geometry.twigs) {
        const a = project({x: segment.a[0], y: segment.a[1], z: segment.a[2]});
        const b = project({x: segment.b[0], y: segment.b[1], z: segment.b[2]});
        ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
      }
      ctx.strokeStyle = '#28534a';
      ctx.globalAlpha = .6;
      ctx.lineWidth = Math.max(.65, treeHeight * .0015);
      ctx.stroke();
      ctx.globalAlpha = 1;
      for (let shade = 0; shade < 5; shade++) {
        ctx.beginPath();
        const bucket = buckets[shade];
        for (let n = 0; n < bucketLengths[shade]; n += 4) {
          ctx.moveTo(bucket[n], bucket[n + 1]);
          ctx.lineTo(bucket[n + 2], bucket[n + 3]);
        }
        ctx.strokeStyle = palette.needles[shade];
        ctx.lineWidth = Math.max(.65, treeHeight * .0016);
        ctx.globalAlpha = .54 + shade * .075;
        ctx.stroke();
      }
      ctx.globalAlpha = .42;
      ctx.fillStyle = palette.needles[4];
      for (const point of geometry.dust) {
        const p = project(point);
        if (p.z < 0) continue;
        const radius = point.size * treeHeight / 550;
        ctx.fillRect(p.x, p.y, radius, radius);
      }
      ctx.globalAlpha = 1;
    }

    function drawGarland(front) {
      const points = geometry.garland;
      ctx.beginPath();
      let last = null;
      for (let i = 0; i < points.length; i++) {
        const p = project(points[i]);
        if ((p.z >= 0) === front) {
          if (last) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y);
          last = p;
        } else last = null;
      }
      ctx.strokeStyle = rgba(palette.string, front ? .14 : .045);
      ctx.lineWidth = Math.max(2, treeHeight * .006);
      ctx.stroke();
      ctx.strokeStyle = rgba(palette.string, front ? .65 : .18);
      ctx.lineWidth = Math.max(.65, treeHeight * .0014);
      ctx.stroke();
      for (let i = 0; i < points.length; i += 3) {
        const p = project(points[i]);
        if ((p.z >= 0) !== front) continue;
        const twinkle = .77 + .23 * Math.sin(state.time * .9 + i * 1.27);
        const size = treeHeight * .034 * twinkle * (front ? 1 : .7);
        ctx.globalAlpha = front ? .78 : .22;
        ctx.drawImage(glowSprites[i % 3], p.x - size / 2, p.y - size / 2, size, size);
      }
      ctx.globalAlpha = 1;
    }

    function drawDecorations(front) {
      const ornaments = geometry.ornaments.map(o => ({o, p: project(o)}));
      ornaments.sort((a, b) => a.p.z - b.p.z);
      for (const {o, p} of ornaments) {
        if ((p.z >= 0) !== front) continue;
        const size = o.size * treeHeight * 2.7 * p.scale;
        ctx.globalAlpha = front ? .95 : .32;
        ctx.drawImage(ornamentSprites[o.color], p.x - size / 2, p.y - size / 2, size, size);
      }
      for (const light of geometry.lights) {
        const p = project(light);
        if ((p.z >= 0) !== front) continue;
        const flicker = .8 + .2 * Math.sin(state.time * light.speed + light.phase);
        const size = treeHeight * .047 * light.size * flicker;
        ctx.globalAlpha = (front ? .85 : .26) * flicker;
        ctx.drawImage(glowSprites[light.color], p.x - size / 2, p.y - size / 2, size, size);
      }
      ctx.globalAlpha = 1;
    }

    function drawStar() {
      const x = centerX, y = topY - treeHeight * .035;
      const outer = treeHeight * .0365;
      const pulse = .93 + Math.sin(state.time * 1.3) * .07 + state.pulse * .28;
      const haloSize = outer * 8.5 * pulse;
      ctx.globalAlpha = .72;
      ctx.drawImage(glowSprites[0], x - haloSize / 2, y - haloSize / 2, haloSize, haloSize);
      ctx.globalAlpha = 1;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.sin(state.time * .4) * .016);
      const fill = ctx.createLinearGradient(-outer, -outer, outer, outer);
      fill.addColorStop(0, '#fff8da');
      fill.addColorStop(.4, '#ffdf90');
      fill.addColorStop(1, '#b98239');
      ctx.fillStyle = fill;
      ctx.strokeStyle = '#fff0bd';
      ctx.lineWidth = .75;
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? outer : outer * .43;
        const a = i * Math.PI / 5 - Math.PI / 2;
        const px = Math.cos(a) * r, py = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, -outer); ctx.lineTo(0, outer * .43);
      ctx.moveTo(-outer * .94, -outer * .31); ctx.lineTo(outer * .4, outer * .13);
      ctx.strokeStyle = 'rgba(255,255,232,.4)'; ctx.lineWidth = .65; ctx.stroke();
      ctx.restore();
      ctx.strokeStyle = rgba(palette.glow, .25);
      ctx.lineWidth = .65;
      ctx.beginPath();
      ctx.moveTo(x - outer * 1.8, y); ctx.lineTo(x + outer * 1.8, y);
      ctx.moveTo(x, y - outer * 1.8); ctx.lineTo(x, y + outer * 1.8);
      ctx.stroke();
    }

    function drawAtmosphere() {
      for (const star of stars) {
        const alpha = .15 + (Math.sin(state.time * .4 + star.phase) + 1) * .1;
        ctx.fillStyle = rgba(palette.snow, alpha);
        ctx.beginPath();
        ctx.arc(star.x * state.width, star.y * state.height, star.size, 0, TAU);
        ctx.fill();
      }
    }

    function drawSnow() {
      if (!state.snow) return;
      for (const snow of snowflakes) {
        const drift = Math.sin(state.time * .16 + snow.phase) * (12 + snow.depth * 18);
        const x = ((snow.x * state.width + drift + state.width) % state.width);
        const y = (snow.y * state.height + state.time * (6 + snow.depth * 17)) % (state.height + 20) - 10;
        ctx.fillStyle = rgba(palette.snow, .11 + snow.depth * .3);
        ctx.beginPath();
        ctx.arc(x, y, snow.r * Math.min(1, state.width / 500 + .3), 0, TAU);
        ctx.fill();
      }
    }

    function drawBurst(dt) {
      if (!state.burst.length) return;
      for (let i = state.burst.length - 1; i >= 0; i--) {
        const p = state.burst[i];
        p.life -= dt;
        if (p.life <= 0) {state.burst.splice(i, 1); continue;}
        p.x += p.vx * dt; p.y += p.vy * dt;
        p.vy += 35 * dt;
        p.vx *= 1 - Math.min(dt * .36, .2);
        const alpha = Math.min(1, p.life / (p.maxLife * .6));
        const size = p.size * alpha;
        ctx.globalAlpha = alpha;
        ctx.drawImage(glowSprites[p.color], p.x - size / 2, p.y - size / 2, size, size);
        if (p.spark) {
          ctx.strokeStyle = rgba(palette.lights[p.color], alpha * .75);
          ctx.lineWidth = .8;
          ctx.beginPath();
          ctx.moveTo(p.x - size * .15, p.y); ctx.lineTo(p.x + size * .15, p.y);
          ctx.moveTo(p.x, p.y - size * .15); ctx.lineTo(p.x, p.y + size * .15);
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
    }

    function render(timestamp) {
      state.frame = 0;
      if (state.destroyed || !state.visible || !state.width || !state.height) return;
      const dt = state.lastTime ? Math.min((timestamp - state.lastTime) / 1000, .05) : 0;
      state.lastTime = timestamp;
      if (state.motion) state.time += dt;
      state.pulse = Math.max(0, state.pulse - dt * .5);
      const angle = state.angle + (state.motion ? Math.sin(state.time * .12) * .1 + state.time * .018 : 0);
      cosine = Math.cos(angle); sine = Math.sin(angle);
      ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
      ctx.clearRect(0, 0, state.width, state.height);
      drawAtmosphere();
      drawGround();
      drawGarland(false);
      drawDecorations(false);
      drawFoliage();
      drawGarland(true);
      drawDecorations(true);
      drawStar();
      drawSnow();
      drawBurst(dt);
      if (state.motion || state.burst.length || state.pulse > 0) requestFrame();
    }

    function requestFrame() {
      if (!state.frame && state.visible && !state.destroyed) state.frame = requestAnimationFrame(render);
    }

    function emitBurst(x, y, big = false) {
      if (!state.motion) {requestFrame(); return;}
      const count = big ? 84 : 26;
      const scale = treeHeight / 500;
      for (let i = 0; i < count; i++) {
        const angle = rng() * TAU;
        const speed = (big ? 45 + rng() * 130 : 20 + rng() * 60) * scale;
        const life = 1.2 + rng() * 1.8;
        state.burst.push({x, y, vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 22 * scale,
          life, maxLife: life, color: i % 4, size: (9 + rng() * 16) * scale,
          spark: i % 4 === 0});
      }
      state.burst = state.burst.slice(-160);
      state.pulse = big ? 1 : .35;
      requestFrame();
    }

    function notify(type) {
      if (typeof options.onInteract === 'function') options.onInteract({type});
    }

    function pointerDown(event) {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      state.pointer = {id: event.pointerId, startX: event.clientX, startY: event.clientY,
        lastX: event.clientX, dragged: false, vertical: false};
    }

    function pointerMove(event) {
      const p = state.pointer;
      if (!p || p.id !== event.pointerId) return;
      const dx = event.clientX - p.startX, dy = event.clientY - p.startY;
      if (!p.dragged && !p.vertical && Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) p.vertical = true;
      if (p.vertical) return;
      if (!p.dragged && Math.abs(dx) > 7 && Math.abs(dx) > Math.abs(dy)) {
        p.dragged = true;
        canvas.setPointerCapture?.(event.pointerId);
      }
      if (p.dragged) {
        state.angle += (event.clientX - p.lastX) * .008;
        requestFrame();
      }
      p.lastX = event.clientX;
    }

    function pointerUp(event) {
      const p = state.pointer;
      if (!p || p.id !== event.pointerId) return;
      if (p.dragged) notify('drag');
      else if (!p.vertical && Math.abs(event.clientX - p.startX) < 10 && Math.abs(event.clientY - p.startY) < 10) {
        const bounds = canvas.getBoundingClientRect();
        emitBurst(event.clientX - bounds.left, event.clientY - bounds.top);
        notify('tap');
      }
      if (canvas.hasPointerCapture?.(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
      state.pointer = null;
    }

    function pointerCancel() {state.pointer = null;}
    function visibilityChange() {
      state.visible = !document.hidden;
      state.lastTime = 0;
      if (state.visible) requestFrame();
      else if (state.frame) {cancelAnimationFrame(state.frame); state.frame = 0;}
    }

    canvas.addEventListener('pointerdown', pointerDown);
    canvas.addEventListener('pointermove', pointerMove);
    canvas.addEventListener('pointerup', pointerUp);
    canvas.addEventListener('pointercancel', pointerCancel);
    document.addEventListener('visibilitychange', visibilityChange);
    const resizeObserver = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    resizeObserver?.observe(canvas);
    if (!resizeObserver) window.addEventListener('resize', resize);
    resize();

    return {
      setPalette(name) {
        if (!PALETTES[name] || state.destroyed) return;
        state.palette = name; updatePalette(); requestFrame();
      },
      setSnow(value) {state.snow = Boolean(value); requestFrame();},
      setMotion(value) {
        state.motion = Boolean(value); state.lastTime = 0;
        if (!state.motion) {state.burst = []; state.pulse = 0;}
        requestFrame();
      },
      celebrate() {
        emitBurst(centerX, topY - treeHeight * .035, true);
        notify('celebrate');
      },
      resetView() {state.angle = .22; state.time = 0; requestFrame();},
      exportImage({message = '愿你所愿，皆有星光。', recipient = '给特别的你'} = {}) {
        return new Promise(resolve => {
          const card = document.createElement('canvas');
          card.width = 1200; card.height = 1600;
          const c = card.getContext('2d');
          c.font = '30px "PingFang SC", "Microsoft YaHei", sans-serif';
          const chars = Array.from(String(message)).slice(0, 160);
          const lines = [];
          let line = '';
          for (const char of chars) {
            if (char === '\n' || c.measureText(line + char).width > 940) {
              lines.push(line); line = char === '\n' ? '' : char;
            } else line += char;
          }
          lines.push(line);
          // Long wishes retain every line; extend the card instead of clipping.
          card.height = Math.max(1600, 1345 + lines.length * 45 + 70);
          const bg = c.createLinearGradient(0, 0, 1200, card.height);
          bg.addColorStop(0, '#071923'); bg.addColorStop(.55, '#0a202b'); bg.addColorStop(1, '#07151e');
          c.fillStyle = bg; c.fillRect(0, 0, 1200, card.height);
          const bloom = c.createRadialGradient(600, 760, 0, 600, 760, 680);
          bloom.addColorStop(0, rgba(palette.glow, .045)); bloom.addColorStop(1, rgba(palette.glow, 0));
          c.fillStyle = bloom; c.fillRect(0, 0, 1200, card.height);
          c.textAlign = 'center'; c.fillStyle = '#c9b58d';
          c.font = '20px Georgia, serif'; c.fillText('A LITTLE CHRISTMAS MAGIC', 600, 105);
          c.fillStyle = '#f9f0dc'; c.font = 'italic 86px Georgia, serif';
          c.fillText('Merry Christmas', 600, 212);
          const scale = Math.min(1080 / state.width, 1030 / state.height);
          const w = state.width * scale, h = state.height * scale;
          c.drawImage(canvas, (1200 - w) / 2, 245 + (1030 - h) / 2, w, h);
          c.fillStyle = '#e8d8b6';
          c.font = '28px "PingFang SC", "Microsoft YaHei", sans-serif';
          c.fillText(Array.from(String(recipient)).slice(0, 32).join(''), 600, 1288, 1000);
          c.fillStyle = '#e7e6df';
          c.font = '30px "PingFang SC", "Microsoft YaHei", sans-serif';
          lines.forEach((text, i) => c.fillText(text, 600, 1345 + i * 45, 950));
          c.fillStyle = '#87978f'; c.font = '18px Georgia, serif';
          c.fillText('WINTER WISH · 2026', 600, card.height - 60);
          card.toBlob(resolve, 'image/png');
        });
      },
      destroy() {
        if (state.destroyed) return;
        state.destroyed = true;
        if (state.frame) cancelAnimationFrame(state.frame);
        resizeObserver?.disconnect();
        if (!resizeObserver) window.removeEventListener('resize', resize);
        canvas.removeEventListener('pointerdown', pointerDown);
        canvas.removeEventListener('pointermove', pointerMove);
        canvas.removeEventListener('pointerup', pointerUp);
        canvas.removeEventListener('pointercancel', pointerCancel);
        document.removeEventListener('visibilitychange', visibilityChange);
        canvas.style.touchAction = oldTouchAction;
      }
    };
  };
})();
