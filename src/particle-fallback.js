/* A compatible projected-particle renderer for devices without WebGL2.
   Coordinates and seeded point attributes are supplied by the primary scene. */

const TAU = Math.PI * 2;

// Shared by the GPU and compatibility renderers so the hanging cards occupy
// the same points on the particle tree. These are UI anchors, not new foliage.
export const CARD_ANCHORS = Object.freeze([
  ['personal', .33, 2.80], ['peace', .50, .25], ['magic', .68, 2.45], ['winter', .83, .45],
  ['photo-0', .24, .35], ['photo-1', .41, 3.85], ['photo-2', .55, 1.60],
  ['photo-3', .66, 5.45], ['photo-4', .78, 3.55], ['photo-5', .88, 1.12]
].map(([id, tier, angle]) => {
  const radius = 1.30 * Math.pow(tier, .87) * .88;
  return Object.freeze({id, x: Math.cos(angle) * radius,
    y: 1.77 - tier * 3.34, z: Math.sin(angle) * radius});
}));

export const BAUBLE_COLORS = Object.freeze({
  red: Object.freeze({base: '#d7354c', highlight: '#ffe5dc', shadow: '#570c20'}),
  emerald: Object.freeze({base: '#27aa79', highlight: '#c8ffe4', shadow: '#063e30'}),
  pearl: Object.freeze({base: '#edf3ec', highlight: '#ffffff', shadow: '#768f91'})
});

// A deterministic set of branch decorations, shared by both renderers.
const decorationPoint = (tier, angle) => {
  const radius = 1.30 * Math.pow(tier, .87) * .94;
  return {x: Math.cos(angle) * radius, y: 1.77 - tier * 3.34, z: Math.sin(angle) * radius};
};
export const TREE_DECORATIONS = Object.freeze([
  ...Array.from({length: 18}, (_, i) => {
    const row = Math.floor(i / 3), column = i % 3;
    const tier = .20 + row * .132 + (column - 1) * .026;
    const radius = .068 + (i % 4) * .007;
    return Object.freeze({id: `bauble-${i + 1}`, type: 'bauble', color: ['red', 'emerald', 'pearl'][(row + column) % 3],
      ...decorationPoint(tier, row * .71 + column * TAU / 3 + .18), radius,
      string: radius * 1.85 + .04, phase: i * 1.73});
  }),
  ...[[.26, 1.55], [.42, 3.5], [.56, .72], [.72, 4.8], [.91, 2.5]].map(([tier, angle], i) =>
    Object.freeze({id: `star-${i + 1}`, type: 'star', color: 'gold', ...decorationPoint(tier, angle),
      radius: .10 + i % 3 * .012, string: .19, phase: i * 1.91 + .8}))
]);

export const BASE_GIFTS = Object.freeze([
  {x: -.78, y: -1.64, z: .31, width: .38, height: .29, depth: .28, color: '#be2946', ribbon: '#f5d395'},
  {x: -.38, y: -1.70, z: .74, width: .30, height: .21, depth: .25, color: '#ebcd87', ribbon: '#b52643'},
  {x: .17, y: -1.66, z: .80, width: .32, height: .28, depth: .30, color: '#167b5e', ribbon: '#f4d28c'},
  {x: .60, y: -1.58, z: .42, width: .36, height: .40, depth: .31, color: '#b92b48', ribbon: '#f3dfaa'},
  {x: .91, y: -1.70, z: -.08, width: .27, height: .21, depth: .26, color: '#d8bf76', ribbon: '#376d5a'}
]);
export const CANDY_CANES = Object.freeze([
  {x: -.93, y: -1.19, z: .35, scale: .62, lean: -.20},
  {x: .91, y: -.99, z: -.20, scale: .54, lean: .24}
]);
export function candyCanePoints() {
  const points = [];
  for (let i = 0; i <= 20; i++) points.push({x: .13, y: -.50 + i / 20 * .73, z: 0});
  for (let i = 1; i <= 22; i++) {
    const a = i / 22 * Math.PI;
    points.push({x: Math.cos(a) * .13, y: .23 + Math.sin(a) * .13, z: 0});
  }
  for (let i = 1; i <= 5; i++) points.push({x: -.13, y: .23 - i / 5 * .11, z: 0});
  return points;
}

// The same procedural wing points and orbit are rendered by WebGL and Canvas.
export function createButterflySamples(compact = false) {
  let seed = 852512;
  const rng = () => {seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296;};
  const samples = [], count = compact ? 62 : 105;
  for (const side of [-1, 1]) for (let wing = 0; wing < 2; wing++) {
    for (let i = 0; i < count; i++) {
      const a = rng() * TAU, edge = i % 4 === 0, r = edge ? 1 : Math.sqrt(rng());
      const x = (wing ? .17 : .23) + Math.cos(a) * (wing ? .18 : .25) * r;
      const y = (wing ? -.17 : .17) + Math.sin(a) * (wing ? .19 : .30) * r;
      samples.push({x: x * side, y, side, size: edge ? 2.8 : 2.0, phase: rng() * TAU,
        color: edge ? '#f9efd8' : ['#9affdf', '#e4c3ff', '#ffe1a0', '#a3d6ff'][i % 4]});
    }
  }
  for (let i = 0; i < 20; i++) samples.push({x: 0, y: -.20 + i / 19 * .42,
    side: 0, size: 2.7, phase: i * .4, color: '#fff4cc'});
  for (let side of [-1, 1]) for (let i = 1; i < 13; i++) samples.push({x: side * i * .007,
    y: .21 + i * .012, side: 0, size: 1.9, phase: i, color: '#fff0cb'});
  return samples;
}
export function butterflyPoint(sample, time) {
  const orbit = time * .24 + .65;
  const flap = .24 + .76 * (.5 + Math.sin(time * 5.1) * .5);
  const x = sample.x * flap, z = Math.abs(sample.x) * (1 - flap) * .76;
  const yaw = -.35 + Math.sin(orbit) * .60;
  return {x: Math.cos(orbit) * 1.67 + x * Math.cos(yaw) + z * Math.sin(yaw),
    y: .12 + Math.sin(orbit * 1.45) * .76 + sample.y + Math.sin(time * 1.4) * .06,
    z: Math.sin(orbit) * .73 + z * Math.cos(yaw) - x * Math.sin(yaw)};
}

export function createDancerSamples(compact = false) {
  const points = [], density = compact ? 12 : 18;
  const line = (a, b, width = .012) => {
    for (let i = 0; i < density; i++) {
      const t = i / (density - 1), jitter = Math.sin(i * 8.1) * width;
      points.push({x: a[0] + (b[0] - a[0]) * t + jitter,
        y: a[1] + (b[1] - a[1]) * t, z: Math.cos(i * 5.4) * width, size: 2.1});
    }
  };
  for (const [x, y] of [[-.13, .33], [.14, .35]]) {
    for (let i = 0; i < density * 3; i++) {
      const a = i * 2.399963, elevation = -1 + 2 * i / (density * 3 - 1);
      const ring = Math.sqrt(1 - elevation * elevation);
      points.push({x: x + Math.cos(a) * ring * .055, y: y + elevation * .064,
        z: Math.sin(a) * ring * .055, size: 2.0});
    }
  }
  // A flowing skirt and two linked, gently turning figures.
  for (let row = 0; row < 12; row++) for (let i = 0; i < density + 5; i++) {
    const t = row / 11, a = i / (density + 5) * TAU, radius = .045 + t * .14;
    points.push({x: -.13 + Math.cos(a) * radius, y: .08 - t * .35 + Math.sin(a * 3) * t * .02,
      z: Math.sin(a) * radius, size: 1.8});
  }
  line([-.13, .27], [-.13, .08], .026); line([.14, .28], [.14, -.02], .037);
  line([-.15, -.27], [-.19, -.40]); line([-.08, -.27], [-.03, -.39]);
  line([.11, -.02], [.03, -.39]); line([.18, -.02], [.26, -.38]);
  line([-.15, .23], [-.31, .16]); line([-.31, .16], [-.10, .07]);
  line([-.10, .23], [.18, .21]); line([.10, .23], [-.13, .15]);
  line([.18, .24], [.30, .10]); line([.30, .10], [.02, .10]);
  return points;
}
export function dancerPoint(sample, time) {
  const turn = time * .48, cos = Math.cos(turn), sin = Math.sin(turn);
  return {x: -1.16 + (sample.x * cos + sample.z * sin) * .79,
    y: -1.36 + sample.y * .79 + Math.sin(time * 1.44) * .015,
    z: .48 + (sample.z * cos - sample.x * sin) * .79};
}

export function ornamentMotion(decoration, time, clock, hitAt = -100) {
  const age = clock - hitAt;
  const pulse = age >= 0 && age < 2.4 ? Math.exp(-age * 2.5) : 0;
  return {swing: Math.sin(time * 1.12 + decoration.phase) * .035 + Math.sin(age * 12) * pulse * .40, pulse};
}

export function traceFivePointStar(context, x, y, radius, rotation = -Math.PI / 2) {
  context.beginPath();
  for (let i = 0; i < 10; i++) {
    const angle = rotation + i * Math.PI / 5, r = radius * (i % 2 ? .45 : 1);
    const px = x + Math.cos(angle) * r, py = y + Math.sin(angle) * r;
    if (i) context.lineTo(px, py); else context.moveTo(px, py);
  }
  context.closePath();
}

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
  const butterflySamples = createButterflySamples(canvas.getBoundingClientRect().width < 620);
  const butterflySprites = new Map([...new Set(butterflySamples.map(sample => sample.color))].map(color => [color, glowSprite(color)]));
  const dancerSamples = createDancerSamples(canvas.getBoundingClientRect().width < 620), dancerSprite = glowSprite('#cfbef4');
  const particleCount = ['tree', 'floor', 'gold', 'stars', 'snow'].reduce((sum, key) => sum + data[key].positions.length / 3, 0) + butterflySamples.length + 48 + dancerSamples.length;
  const state = {palette: data.palettes[options.palette] ? options.palette : 'aurora',
    motion: options.motion === undefined ? !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches : Boolean(options.motion),
    snow: options.snow !== false, time: 0, clock: 0, angle: .22, width: 0, height: 0, dpr: 1,
    frame: 0, lastTime: 0, lastPaint: 0, lastReflection: -1, destroyed: false, visible: !document.hidden,
    pointer: null, bursts: [], pulse: 0, celebrationCount: 0, lastCardUpdate: -Infinity,
    ornamentTapCount: 0, lastOrnament: null, scattered: false, scatterProgress: 0};
  const ornamentHits = new Map();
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
      const spread = 1 + state.scatterProgress * 1.25;
      const p = project(anchor.x * spread, anchor.y * (1 - state.scatterProgress * .1), anchor.z * spread, true);
      return {id: anchor.id, x: p.x, y: p.y,
        depth: Math.min(1, Math.max(0, .5 + p.z / 2.6)),
        scale: Math.min(1.22, Math.max(.8, distance / p.depth)),
        visible: p.depth > .8 && p.x >= 16 && p.x <= state.width - 16 &&
          p.y >= 16 && p.y <= state.height - 16};
    });
  }

  function getOrnamentAnchors() {
    if (state.destroyed || !state.width || !state.height) return [];
    const angle = state.angle + state.time * .065;
    cosine = Math.cos(angle); sine = Math.sin(angle);
    return TREE_DECORATIONS.map(decoration => {
      const motion = ornamentMotion(decoration, state.time, state.clock, ornamentHits.get(decoration.id));
      const p = project(decoration.x + Math.sin(motion.swing) * decoration.string,
        decoration.y + decoration.string * (1 - Math.cos(motion.swing)), decoration.z, true);
      const attachment = project(decoration.x, decoration.y + decoration.string, decoration.z, true);
      return {...motion, id: decoration.id, type: decoration.type, color: decoration.color,
        x: p.x, y: p.y, z: p.z, radius: decoration.radius * p.scale * (1 + motion.pulse * .12),
        attachment, depth: Math.min(1, Math.max(0, .5 + p.z / 2.6)),
        visible: p.depth > .8 && p.x >= -20 && p.x <= state.width + 20 && p.y >= -20 && p.y <= state.height + 20};
    });
  }

  function hitOrnament(x, y) {
    const hit = getOrnamentAnchors().filter(p => p.visible && Math.hypot(p.x - x, p.y - y) <= Math.max(12, p.radius + 4))
      .sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y) || b.depth - a.depth)[0];
    if (hit) {
      if (state.motion) ornamentHits.set(hit.id, state.clock);
      state.ornamentTapCount++; state.lastOrnament = hit.id;
    }
    return hit;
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
      if ((type === 'tree' || type === 'gold') && state.scatterProgress > 0 && points.scatter) {
        x += (points.scatter[i * 3] - x) * state.scatterProgress;
        y += (points.scatter[i * 3 + 1] - y) * state.scatterProgress;
        z += (points.scatter[i * 3 + 2] - z) * state.scatterProgress;
      }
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
        sprite = sprites[points.colorIndices[i]]; alpha *= (.7 + front * .3) * points.energy[i] * .86;
      } else if (type === 'floor') {
        sprite = sprites[points.colorIndices[i]]; alpha *= points.energy[i] * .7;
      } else if (type === 'gold') {sprite = goldSprite; alpha *= front; size *= 1.12;}
      else if (type === 'stars') alpha *= .6;
      else alpha *= .7;
      c.globalAlpha = Math.min(.95, alpha);
      if (type === 'snow' && points.sizes[i] > 5) {
        drawSnowCrystal(p.x, p.y, size * .42, points.phases[i] + state.time * .11);
        continue;
      }
      c.drawImage(sprite, p.x - size / 2, p.y - size / 2, size, size);
    }
    c.globalAlpha = 1;
  }

  function drawRibbons() {
    c.globalAlpha = 1 - state.scatterProgress;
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
    c.globalAlpha = 1;
  }

  function drawGoldStar(x, y, radius, rotation = 0) {
    const fill = c.createLinearGradient(x - radius, y - radius, x + radius, y + radius);
    fill.addColorStop(0, '#fff4cf'); fill.addColorStop(.38, '#ffdf8e'); fill.addColorStop(1, '#b97d2d');
    traceFivePointStar(c, x, y, radius, -Math.PI / 2 + rotation);
    c.fillStyle = fill; c.fill(); c.strokeStyle = 'rgba(255,236,172,.88)'; c.lineWidth = .7; c.stroke();
  }

  function drawStar() {
    const p = project(0, 1.91, 0, true), pulse = .97 + Math.sin(state.time * 1.15) * .025 + state.pulse * .13;
    const size = p.scale * .76 * pulse;
    c.globalAlpha = .78 * (1 - state.scatterProgress * .85); c.drawImage(goldSprite, p.x - size / 2, p.y - size / 2, size, size);
    c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1 - state.scatterProgress * .85;
    drawGoldStar(p.x, p.y, p.scale * .20 * pulse);
    c.globalCompositeOperation = 'lighter'; c.globalAlpha = 1;
  }

  function drawDecorations(back) {
    const targets = getOrnamentAnchors().filter(p => p.visible && (p.z < 0) === back).sort((a, b) => a.z - b.z);
    for (const p of targets) {
      const r = p.radius, alpha = .38 + p.depth * .62;
      c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = alpha * (.26 + p.pulse * .45);
      const glowSize = r * (p.type === 'star' ? 5.2 : 3.8);
      c.drawImage(p.type === 'star' ? goldSprite : whiteSprite, p.x - glowSize / 2, p.y - glowSize / 2, glowSize, glowSize);
      c.globalCompositeOperation = 'source-over'; c.globalAlpha = alpha;
      c.strokeStyle = 'rgba(227,193,120,.7)'; c.lineWidth = .65;
      c.beginPath(); c.moveTo(p.attachment.x, p.attachment.y); c.lineTo(p.x, p.y - r * 1.15); c.stroke();
      c.translate(p.x, p.y); c.rotate(p.swing * cosine);
      if (p.type === 'star') {
        drawGoldStar(0, 0, r, Math.sin(state.time * .7 + p.depth) * .07);
      } else {
        const colors = BAUBLE_COLORS[p.color];
        const sphere = c.createRadialGradient(-r * .34, -r * .4, r * .03, -r * .12, -r * .12, r * 1.22);
        sphere.addColorStop(0, colors.highlight); sphere.addColorStop(.22, colors.base);
        sphere.addColorStop(.64, colors.base); sphere.addColorStop(1, colors.shadow);
        c.fillStyle = sphere; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill();
        c.strokeStyle = rgba(colors.highlight, .45); c.lineWidth = .55; c.stroke();
        c.fillStyle = '#d4ad60'; c.fillRect(-r * .33, -r * 1.19, r * .66, r * .24);
        c.strokeStyle = '#edd298'; c.lineWidth = .7;
        c.beginPath(); c.arc(0, -r * 1.32, r * .15, Math.PI * .12, Math.PI * .88, true); c.stroke();
        c.fillStyle = rgba(colors.highlight, .7); c.beginPath(); c.ellipse(-r * .28, -r * .36, r * .19, r * .11, -.55, 0, TAU); c.fill();
      }
      c.restore();
    }
    c.globalCompositeOperation = 'lighter'; c.globalAlpha = 1;
  }

  function drawSnowCrystal(x, y, radius, rotation) {
    c.save(); c.translate(x, y); c.rotate(rotation); c.strokeStyle = '#ccebf3'; c.lineWidth = .7;
    c.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3, cos = Math.cos(a), sin = Math.sin(a);
      c.moveTo(0, 0); c.lineTo(cos * radius, sin * radius);
      for (const side of [-1, 1]) {
        const bx = cos * radius * .52, by = sin * radius * .52;
        c.moveTo(bx, by); c.lineTo(bx + Math.cos(a + side * .65) * radius * .31,
          by + Math.sin(a + side * .65) * radius * .31);
      }
    }
    c.stroke(); c.restore();
  }

  function drawBaseDecorations() {
    const face = (points, color, alpha = 1) => {
      c.beginPath(); points.forEach((p, i) => i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y));
      c.closePath(); c.fillStyle = color; c.globalAlpha = alpha; c.fill();
    };
    c.save(); c.globalCompositeOperation = 'source-over';
    const gifts = BASE_GIFTS.map(gift => ({...gift, projected: project(gift.x, gift.y, gift.z, true)})).sort((a, b) => a.projected.z - b.projected.z);
    for (const gift of gifts) {
      const w = gift.width / 2, h = gift.height / 2, d = gift.depth / 2;
      const corners = [];
      for (let y of [-h, h]) for (let z of [-d, d]) for (let x of [-w, w]) corners.push(project(gift.x + x, gift.y + y, gift.z + z, true));
      const alpha = .65 + Math.max(0, gift.projected.z) * .25;
      face([corners[0], corners[1], corners[5], corners[4]], gift.color, alpha * .85);
      face([corners[2], corners[3], corners[7], corners[6]], gift.color, alpha);
      face([corners[0], corners[2], corners[6], corners[4]], gift.color, alpha * .72);
      face([corners[1], corners[3], corners[7], corners[5]], gift.color, alpha * .8);
      face([corners[4], corners[5], corners[7], corners[6]], gift.color, alpha);
      const line = (a, b, width) => {c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.lineWidth = width; c.stroke();};
      c.globalAlpha = alpha; c.strokeStyle = gift.ribbon;
      const r = gift.projected.scale * .048;
      for (const z of [-d, d]) line(project(gift.x, gift.y - h, gift.z + z, true), project(gift.x, gift.y + h, gift.z + z, true), r);
      line(project(gift.x, gift.y + h, gift.z - d, true), project(gift.x, gift.y + h, gift.z + d, true), r);
      line(project(gift.x - w, gift.y + h, gift.z, true), project(gift.x + w, gift.y + h, gift.z, true), r);
      const top = project(gift.x, gift.y + h + .015, gift.z, true);
      c.lineWidth = .9; c.beginPath(); c.ellipse(top.x - 3.3, top.y - 1.5, 3.6, 2.3, -.3, 0, TAU);
      c.ellipse(top.x + 3.3, top.y - 1.5, 3.6, 2.3, .3, 0, TAU); c.stroke();
    }
    const path = candyCanePoints();
    for (const cane of CANDY_CANES) {
      const points = path.map(point => {
        const x = point.x * cane.scale, y = point.y * cane.scale;
        return project(cane.x + x * Math.cos(cane.lean) - y * Math.sin(cane.lean),
          cane.y + y * Math.cos(cane.lean) + x * Math.sin(cane.lean), cane.z, true);
      });
      c.lineCap = 'round'; c.lineWidth = Math.max(2.3, points[0].scale * cane.scale * .068);
      c.globalAlpha = .88;
      for (let i = 1; i < points.length; i++) {
        c.strokeStyle = Math.floor(i / 3) % 2 ? '#df3754' : '#fff0d7';
        c.beginPath(); c.moveTo(points[i - 1].x, points[i - 1].y); c.lineTo(points[i].x, points[i].y); c.stroke();
      }
    }
    c.restore(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = 1;
  }

  function drawButterfly() {
    for (let i = 47; i >= 0; i--) {
      const p3 = butterflyPoint({x: 0, y: 0}, state.time - i * .045);
      const p = project(p3.x + Math.sin(i * 2.4) * .045, p3.y + Math.cos(i * 1.9) * .045, p3.z);
      const size = (3 + i % 3) * 6.2 / p.depth;
      c.globalAlpha = .20 * (1 - i / 48); c.drawImage(sprites[2], p.x - size / 2, p.y - size / 2, size, size);
    }
    for (const sample of butterflySamples) {
      const p3 = butterflyPoint(sample, state.time), p = project(p3.x, p3.y, p3.z);
      const size = sample.size * 6.2 / p.depth * 1.65;
      c.globalAlpha = .64 + Math.sin(sample.phase + state.time) * .14;
      c.drawImage(butterflySprites.get(sample.color), p.x - size / 2, p.y - size / 2, size, size);
    }
    c.globalAlpha = 1;
  }

  function drawDancers() {
    for (const sample of dancerSamples) {
      const p3 = dancerPoint(sample, state.time), p = project(p3.x, p3.y, p3.z);
      const size = sample.size * 6.2 / p.depth * 1.7;
      c.globalAlpha = .45;
      c.drawImage(dancerSprite, p.x - size / 2, p.y - size / 2, size, size);
    }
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
    drawPoints(data.stars, 'stars'); drawPoints(data.floor, 'floor'); drawDecorations(true); drawPoints(data.tree, 'tree');
    drawRibbons(); drawPoints(data.gold, 'gold'); drawDecorations(false); drawStar();
    drawBaseDecorations(); drawButterfly(); drawDancers();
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
    canvas.dataset.baubleCount = '18'; canvas.dataset.hangingStarCount = '5'; canvas.dataset.cardAnchorCount = String(CARD_ANCHORS.length);
    canvas.dataset.topper = 'five-point-star'; canvas.dataset.ornamentTapCount = String(state.ornamentTapCount);
    canvas.dataset.lastOrnament = state.lastOrnament || '';
    canvas.dataset.scattered = String(state.scattered); canvas.dataset.scatterProgress = state.scatterProgress.toFixed(3);
    canvas.dataset.butterfly = 'procedural-particle-wings'; canvas.dataset.snowShape = 'six-arm-crystal';
    canvas.dataset.dancers = 'particle-waltz'; canvas.dataset.giftCount = String(BASE_GIFTS.length); canvas.dataset.candyCaneCount = String(CANDY_CANES.length);
  }

  function render(timestamp) {
    state.frame = 0;
    if (state.destroyed || !state.visible || !state.width) return;
    if (state.motion && state.lastPaint && timestamp - state.lastPaint < 30) {requestFrame(); return;}
    const dt = state.lastTime ? Math.min((timestamp - state.lastTime) / 1000, .07) : 0;
    state.lastTime = timestamp; state.lastPaint = timestamp; state.clock += dt;
    if (state.motion) state.time += dt;
    state.scatterProgress += ((state.scattered ? 1 : 0) - state.scatterProgress) * Math.min(1, dt * 3.2);
    if (Math.abs(state.scatterProgress - (state.scattered ? 1 : 0)) < .001) state.scatterProgress = state.scattered ? 1 : 0;
    state.pulse = Math.max(0, state.pulse - dt * .65); paint(dt);
    notifyCardAnchors(!state.motion);
    if (state.clock - state.lastReflection >= .5 || !state.motion) reflectState();
    if (state.motion || state.bursts.length || state.pulse > 0 || Math.abs(state.scatterProgress - (state.scattered ? 1 : 0)) > .001) requestFrame();
  }

  function requestFrame() {if (!state.frame && state.visible && !state.destroyed) state.frame = requestAnimationFrame(render);}
  function notify(type, detail = {}) {
    const event = {type, ...detail};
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
      const rect = canvas.getBoundingClientRect(), x = event.clientX - rect.left, y = event.clientY - rect.top;
      const hit = hitOrnament(x, y);
      emitBurst(x, y, false); notify('tap', hit ? {ornamentId: hit.id, ornamentType: hit.type, color: hit.color} : {});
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
    setScattered(value) {
      state.scattered = Boolean(value); if (!state.motion) state.scatterProgress = state.scattered ? 1 : 0;
      reflectState(); notifyCardAnchors(true); requestFrame(); notify('scatter', {scattered: state.scattered});
    },
    setSnow(value) {state.snow = Boolean(value); reflectState(); requestFrame();},
    setMotion(value) {
      state.motion = Boolean(value); state.lastTime = 0; state.lastPaint = 0;
      if (!state.motion) {state.scatterProgress = state.scattered ? 1 : 0; state.bursts = []; state.pulse = 0; ornamentHits.clear();}
      reflectState(); notifyCardAnchors(true); requestFrame();
    },
    celebrate() {const p = project(0, 1.91, 0); emitBurst(p.x, p.y, true); notify('celebrate');},
    resetView() {state.angle = .22; state.time = 0; state.scattered = false; state.scatterProgress = 0; reflectState(); notifyCardAnchors(true); requestFrame();},
    getCardAnchors, getOrnamentAnchors,
    getState() {return {renderer: 'canvas-2d-fallback', engine: 'canvas2d', primaryRenderer: 'webgl2',
      palette: state.palette, particleCount, treeParticleCount: treeCount, bloom: 'sprite-glow-fallback',
      motion: state.motion, snow: state.snow, sceneTime: state.time, angle: state.angle + state.time * .065,
      scattered: state.scattered, scatterProgress: state.scatterProgress, butterfly: true, dancers: true, giftCount: BASE_GIFTS.length, candyCaneCount: CANDY_CANES.length,
      ornamentCount: TREE_DECORATIONS.length, baubleCount: 18, hangingStarCount: 5, cardAnchorCount: CARD_ANCHORS.length, topper: 'five-point-star',
      ornamentTapCount: state.ornamentTapCount, lastOrnament: state.lastOrnament,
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
