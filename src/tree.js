/* Winter Wish: the original seeded scene and interaction lifecycle,
   adapted to a real Three.js particle renderer with bloom postprocessing. */
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { createParticleFallback, CARD_ANCHORS, TREE_DECORATIONS, BAUBLE_COLORS,
  ornamentMotion, traceFivePointStar, BASE_GIFTS, CANDY_CANES, candyCanePoints,
  createButterflySamples, butterflyPoint, createDancerSamples, dancerPoint } from './particle-fallback.js';

const TAU = Math.PI * 2;
const PALETTES = {
  aurora: ['#28c8bc', '#56e5d3', '#65d9f3', '#b3fff0', '#218caa'],
  gold: ['#eac06a', '#ffe6a7', '#bca269', '#fff2c7', '#cb984b'],
  rose: ['#e99cbf', '#ffc9d6', '#c792d8', '#ffe6e8', '#ac729e'],
  ice: ['#9ad9f7', '#eefaff', '#89b4ff', '#d0efff', '#bad5ee'],
  violet: ['#b48fff', '#e3c9ff', '#86bfff', '#ffdcf4', '#796ce5'],
  ruby: ['#e65076', '#ffb18e', '#db7796', '#ffe0cf', '#ad3b68'],
  rainbow: ['#6cf5cf', '#ffbd77', '#f39fc8', '#9bbaff', '#d9b2ff']
};

// Preserve the original scene's deterministic generator and seed lineage.
function random(seed) {
  return () => {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let value = Math.imul(seed ^ seed >>> 15, 1 | seed);
    value = value + Math.imul(value ^ value >>> 7, 61 | value) ^ value;
    return ((value ^ value >>> 14) >>> 0) / 4294967296;
  };
}

const POINT_VERTEX = `
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aPhase;
  attribute float aAlpha;
  attribute vec3 aScatter;
  uniform float uTime;
  uniform float uDpr;
  uniform float uFall;
  uniform float uTwinkle;
  uniform float uPulse;
  uniform float uDepth;
  uniform float uDistance;
  uniform float uScatter;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec3 p = mix(position, aScatter, uScatter);
    if (uFall > 0.5) {
      p.y = mod(position.y - uTime * (0.07 + aPhase * 0.017) + 3.8, 7.6) - 3.8;
      p.x += sin(uTime * 0.16 + aPhase) * 0.07;
    }
    vec4 view = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * view;
    gl_PointSize = clamp(aSize * uDpr * 6.2 / max(1.0, -view.z), 1.0, 17.0);
    float twinkle = 1.0 - uTwinkle * 0.14 + sin(uTime * 0.85 + aPhase) * uTwinkle * 0.14;
    float depth = mix(1.0, 0.32 + smoothstep(-1.4, 1.4, view.z + uDistance) * 0.68, uDepth);
    vColor = aColor * (1.0 + uPulse * 0.12);
    vAlpha = aAlpha * twinkle * depth;
  }
`;

const POINT_FRAGMENT = `
  varying vec3 vColor;
  varying float vAlpha;
  uniform float uCrystal;
  float segmentDistance(vec2 p, vec2 a, vec2 b) {
    vec2 ap = p-a, ab=b-a;
    return length(ap-ab*clamp(dot(ap,ab)/dot(ab,ab),0.0,1.0));
  }
  void main() {
    vec2 q=(gl_PointCoord-vec2(0.5))*2.0;
    float r=length(q);
    if(r>1.0) discard;
    float core=exp(-r*r*19.0), halo=exp(-r*r*4.5)*0.14;
    if(uCrystal>0.5) {
      float d=1.0;
      for(int i=0;i<6;i++) {
        float a=float(i)*1.04719755;
        vec2 p=mat2(cos(a),-sin(a),sin(a),cos(a))*q;
        d=min(d,segmentDistance(p,vec2(0.0),vec2(0.0,0.86)));
        d=min(d,segmentDistance(p,vec2(0.0,0.45),vec2(0.18,0.63)));
        d=min(d,segmentDistance(p,vec2(0.0,0.45),vec2(-0.18,0.63)));
      }
      core=1.0-smoothstep(0.025,0.105,d); halo*=0.45;
    }
    gl_FragColor=vec4(vColor,(core+halo)*vAlpha);
  }
`;

function attributes(positions, colors, sizes, phases, alphas) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  const scatter = positions.map((value, i) => {
    const n = Math.floor(i / 3), a = n * 2.399963;
    const radius = 1.6 + (n * .754877666 % 1) * 2.1;
    return i % 3 === 0 ? Math.cos(a) * radius : i % 3 === 1 ? ((n * .569840291 % 1) - .5) * 4.7 : Math.sin(a) * radius * .74;
  });
  geometry.setAttribute('aScatter', new THREE.Float32BufferAttribute(scatter, 3));
  geometry.setAttribute('aColor', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('aSize', new THREE.Float32BufferAttribute(sizes, 1));
  geometry.setAttribute('aPhase', new THREE.Float32BufferAttribute(phases, 1));
  geometry.setAttribute('aAlpha', new THREE.Float32BufferAttribute(alphas, 1));
  geometry.computeBoundingSphere();
  return geometry;
}

function pointMaterial({twinkle = 1, fall = 0, depth = 0} = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {uTime: {value: 0}, uDpr: {value: 1}, uFall: {value: fall},
      uTwinkle: {value: twinkle}, uPulse: {value: 0}, uDepth: {value: depth}, uDistance: {value: 6.2},
      uScatter: {value: 0}, uCrystal: {value: fall}},
    vertexShader: POINT_VERTEX, fragmentShader: POINT_FRAGMENT,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    depthTest: true, toneMapped: false
  });
}

function createTreeGeometry(count) {
  const rng = random(251225), positions = [], colors = [], sizes = [], phases = [], alphas = [];
  const colorIndices = new Uint8Array(count), energy = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const t = Math.sqrt(rng());
    const branch = Math.floor(rng() * 13);
    const angle = branch * TAU / 13 + t * .58 + (rng() - .5) * .26;
    const tierProgress = t * 9.5 % 1;
    const tier = .72 + .28 * Math.pow(tierProgress, .65);
    const silhouette = 1.34 * Math.pow(t, .87) * tier;
    const radius = silhouette * (rng() < .18 ? Math.sqrt(rng()) * .78 : .60 + rng() * .40);
    positions.push(Math.cos(angle) * radius,
      1.77 - t * 3.34 + (rng() - .5) * .024 + Math.pow(radius / Math.max(.01, silhouette), 2) * .055, Math.sin(angle) * radius);
    colors.push(0, 0, 0);
    colorIndices[i] = Math.floor(rng() * 5);
    energy[i] = .54 + rng() * .77 + (i % 19 === 0 ? .85 : 0);
    sizes.push(1.45 + rng() * 1.45 + (i % 37 === 0 ? 1.7 : 0));
    phases.push(rng() * TAU); alphas.push(.55 + rng() * .38);
  }
  return {geometry: attributes(positions, colors, sizes, phases, alphas), colorIndices, energy};
}

function applyPointPalette(data, name, multiplier = 1) {
  const choices = PALETTES[name].map(color => new THREE.Color(color));
  const target = data.geometry.getAttribute('aColor');
  for (let i = 0; i < target.count; i++) {
    const color = choices[data.colorIndices[i] % choices.length];
    const energy = data.energy[i] * multiplier;
    target.setXYZ(i, color.r * energy, color.g * energy, color.b * energy);
  }
  target.needsUpdate = true;
}

function createGoldHelix() {
  const rng = random(45525), positions = [], colors = [], sizes = [], phases = [], alphas = [];
  const linePositions = [], secondLine = [];
  const color = new THREE.Color('#ffd383');
  for (let i = 0; i < 760; i++) {
    const t = .035 + i / 759 * .925;
    const angle = t * TAU * 4.8 + .35;
    const radius = 1.30 * Math.pow(t, .87) + .042;
    const x = Math.cos(angle) * radius, y = 1.77 - t * 3.34, z = Math.sin(angle) * radius;
    linePositions.push(x, y, z);
    secondLine.push(Math.cos(angle + .018) * (radius + .012), y - .024, Math.sin(angle + .018) * (radius + .012));
    if (i % 2 === 0) {
      positions.push(x + (rng() - .5) * .012, y, z + (rng() - .5) * .012);
      const light = 1.35 + rng() * 1.0;
      colors.push(color.r * light, color.g * light, color.b * light);
      sizes.push(2.5 + rng() * 1.7 + (i % 26 === 0 ? 1.6 : 0));
      phases.push(rng() * TAU); alphas.push(.78 + rng() * .2);
    }
  }
  return {geometry: attributes(positions, colors, sizes, phases, alphas), linePositions, secondLine};
}

function helixMaterial(opacity) {
  return new THREE.ShaderMaterial({
    uniforms: {uDistance: {value: 6.2}, uOpacity: {value: opacity}},
    vertexShader: `
      uniform float uDistance;
      varying float vDepth;
      void main() {
        vec4 view = modelViewMatrix * vec4(position, 1.0);
        vDepth = 0.18 + smoothstep(-1.3, 1.3, view.z + uDistance) * 0.82;
        gl_Position = projectionMatrix * view;
      }
    `,
    fragmentShader: `
      uniform float uOpacity;
      varying float vDepth;
      void main() {gl_FragColor = vec4(vec3(1.28, 0.79, 0.28), uOpacity * vDepth);}
    `,
    blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false
  });
}

function createFloorGeometry(count) {
  const rng = random(12062026), positions = [], colors = [], sizes = [], phases = [], alphas = [];
  const colorIndices = new Uint8Array(count), energy = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const u = rng(), radius = .28 + Math.pow(u, .63) * 2.18;
    const angle = u * TAU * 4.2 + rng() * .35 + (i % 3) * TAU / 3;
    positions.push(Math.cos(angle) * radius, -1.75 + rng() * .045, Math.sin(angle) * radius);
    colors.push(0, 0, 0); colorIndices[i] = Math.floor(rng() * 5); energy[i] = .35 + rng() * .55;
    sizes.push(1.2 + rng() * 1.9); phases.push(rng() * TAU); alphas.push(.18 + rng() * .42);
  }
  return {geometry: attributes(positions, colors, sizes, phases, alphas), colorIndices, energy};
}

function createAtmosphere(count, snow) {
  const rng = random(snow ? 221226 : 121226), positions = [], colors = [], sizes = [], phases = [], alphas = [];
  for (let i = 0; i < count; i++) {
    positions.push((rng() - .5) * (snow ? 9 : 22), (rng() - .5) * 7.6,
      snow ? (rng() - .5) * 5.2 : -3.8 - rng() * 7);
    colors.push(snow ? .67 : .28, snow ? .78 : .43, snow ? .84 : .56);
    sizes.push(snow ? (i % 4 === 0 ? 7 + rng() * 5 : 1.7 + rng() * 2.7) : 1.8 + rng() * 2.4);
    phases.push(rng() * TAU); alphas.push(snow ? .30 + rng() * .37 : .22 + rng() * .37);
  }
  return attributes(positions, colors, sizes, phases, alphas);
}

function starTexture() {
  const image = document.createElement('canvas'); image.width = image.height = 256;
  const c = image.getContext('2d');
  const glow = c.createRadialGradient(128, 128, 0, 128, 128, 128);
  glow.addColorStop(0, 'rgba(255,240,195,.64)'); glow.addColorStop(.12, 'rgba(255,215,141,.42)');
  glow.addColorStop(.36, 'rgba(255,199,106,.16)'); glow.addColorStop(.68, 'rgba(255,183,76,.04)');
  glow.addColorStop(1, 'rgba(255,183,76,0)'); c.fillStyle = glow; c.fillRect(0, 0, 256, 256);
  const face = c.createLinearGradient(70, 45, 190, 210);
  face.addColorStop(0, '#fff5d2'); face.addColorStop(.4, '#ffde91'); face.addColorStop(1, '#c18b3e');
  traceFivePointStar(c, 128, 128, 76);
  c.fillStyle = face; c.fill(); c.strokeStyle = '#ffe7b1'; c.lineWidth = 2; c.stroke();
  const texture = new THREE.CanvasTexture(image); texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function baubleMaterial(color) {
  return new THREE.ShaderMaterial({
    uniforms: {uColor: {value: new THREE.Color(color)}, uDistance: {value: 6.2}, uHit: {value: 0}},
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vView;
      void main() {
        vec4 view = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal); vView = view.xyz;
        gl_Position = projectionMatrix * view;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uDistance;
      uniform float uHit;
      varying vec3 vNormal;
      varying vec3 vView;
      void main() {
        vec3 normal = normalize(vNormal);
        vec3 light = normalize(vec3(-0.45, 0.72, 1.0));
        vec3 view = normalize(-vView);
        float diffuse = max(0.0, dot(normal, light));
        float gleam = pow(max(0.0, dot(normal, normalize(light + view))), 52.0);
        float rim = pow(1.0 - max(0.0, dot(normal, view)), 3.0);
        float depth = 0.38 + smoothstep(-1.3, 1.3, vView.z + uDistance) * 0.62;
        vec3 color = uColor * (0.28 + diffuse * 0.88) + vec3(1.0, 0.94, 0.79) * gleam * 0.82;
        color += uColor * rim * 0.18 + vec3(0.16, 0.12, 0.05) * uHit;
        gl_FragColor = vec4(color * (0.65 + depth * 0.35), depth);
      }
    `,
    transparent: true, depthWrite: false, toneMapped: false
  });
}

function createDecorations(group, starMap) {
  const sphereGeometry = new THREE.SphereGeometry(1, 20, 14);
  const capGeometry = new THREE.CylinderGeometry(1, 1, 1, 12);
  const loopGeometry = new THREE.TorusGeometry(1, .18, 6, 16);
  const threadGeometry = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, -1, 0)]);
  const metal = new THREE.MeshBasicMaterial({color: '#dfbe79', transparent: true, opacity: .85, depthWrite: false, toneMapped: false});
  const threadMaterial = new THREE.LineBasicMaterial({color: '#cba85e', transparent: true, opacity: .48, depthWrite: false});
  return TREE_DECORATIONS.map(definition => {
    const pivot = new THREE.Group(); pivot.position.set(definition.x, definition.y + definition.string, definition.z); group.add(pivot);
    const thread = new THREE.Line(threadGeometry, threadMaterial);
    thread.scale.y = definition.string - definition.radius * 1.25; pivot.add(thread);
    const body = new THREE.Group(); body.position.y = -definition.string; pivot.add(body);
    let material;
    if (definition.type === 'bauble') {
      material = baubleMaterial(BAUBLE_COLORS[definition.color].base);
      const sphere = new THREE.Mesh(sphereGeometry, material); sphere.scale.setScalar(definition.radius); body.add(sphere);
      const cap = new THREE.Mesh(capGeometry, metal);
      cap.scale.set(definition.radius * .33, definition.radius * .24, definition.radius * .33);
      cap.position.y = definition.radius * 1.07; body.add(cap);
      const loop = new THREE.Mesh(loopGeometry, metal); loop.scale.setScalar(definition.radius * .16);
      loop.position.y = definition.radius * 1.32; body.add(loop);
    } else {
      material = new THREE.SpriteMaterial({map: starMap, color: '#ffe5ac', transparent: true,
        depthWrite: false, toneMapped: false});
      const star = new THREE.Sprite(material); star.scale.setScalar(definition.radius * 3.37); body.add(star);
    }
    return {definition, pivot, body, material, hitAt: -100};
  });
}

function createBaseDecorations(group) {
  for (const gift of BASE_GIFTS) {
    const box = new THREE.Group(); box.position.set(gift.x, gift.y, gift.z); group.add(box);
    const paper = new THREE.MeshBasicMaterial({color: gift.color, toneMapped: false});
    const ribbon = new THREE.MeshBasicMaterial({color: gift.ribbon, toneMapped: false});
    box.add(new THREE.Mesh(new THREE.BoxGeometry(gift.width, gift.height, gift.depth), paper));
    box.add(new THREE.Mesh(new THREE.BoxGeometry(.055, gift.height + .006, gift.depth + .008), ribbon));
    box.add(new THREE.Mesh(new THREE.BoxGeometry(gift.width + .008, gift.height + .008, .055), ribbon));
    for (const side of [-1, 1]) {
      const bow = new THREE.Mesh(new THREE.TorusGeometry(.045, .009, 5, 14), ribbon);
      bow.scale.set(1.25, .65, 1); bow.rotation.x = Math.PI / 2; bow.rotation.z = side * .45;
      bow.position.set(side * .045, gift.height / 2 + .022, 0); box.add(bow);
    }
  }
  const path = new THREE.CatmullRomCurve3(candyCanePoints().map(p => new THREE.Vector3(p.x, p.y, p.z)));
  const tube = new THREE.TubeGeometry(path, 72, .034, 8, false);
  const colors = [], red = new THREE.Color('#df3754'), cream = new THREE.Color('#fff0d7');
  for (let i = 0; i < tube.getAttribute('position').count; i++) {
    const ring = Math.floor(i / 9), color = Math.floor(ring / 5) % 2 ? red : cream;
    colors.push(color.r, color.g, color.b);
  }
  tube.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const material = new THREE.MeshBasicMaterial({vertexColors: true, toneMapped: false});
  for (const definition of CANDY_CANES) {
    const cane = new THREE.Mesh(tube, material); cane.position.set(definition.x, definition.y, definition.z);
    cane.scale.setScalar(definition.scale); cane.rotation.z = definition.lean; group.add(cane);
  }
}

function createButterflyGeometry(compact) {
  const samples = createButterflySamples(compact), trailCount = compact ? 42 : 64;
  const positions = [], colors = [], sizes = [], phases = [], alphas = [];
  const color = new THREE.Color();
  for (const sample of samples) {
    positions.push(0, 0, 0); color.set(sample.color);
    colors.push(color.r * 1.6, color.g * 1.6, color.b * 1.6);
    sizes.push(sample.size); phases.push(sample.phase); alphas.push(.86);
  }
  for (let i = 0; i < trailCount; i++) {
    positions.push(0, 0, 0); color.set(i % 2 ? '#d3a5f2' : '#a9f2e5');
    colors.push(color.r, color.g, color.b); sizes.push(1.8 + i % 4 * .45);
    phases.push(i * 1.3); alphas.push(.40 * (1 - i / trailCount));
  }
  return {samples, trailCount, geometry: attributes(positions, colors, sizes, phases, alphas)};
}

function createDancerGeometry(compact) {
  const samples = createDancerSamples(compact), positions = [], colors = [], sizes = [], phases = [], alphas = [];
  const color = new THREE.Color('#d2c0f7');
  for (const [i, sample] of samples.entries()) {
    positions.push(0, 0, 0); colors.push(color.r, color.g, color.b);
    sizes.push(sample.size); phases.push(i * .8); alphas.push(.62);
  }
  return {samples, geometry: attributes(positions, colors, sizes, phases, alphas)};
}

function burstGeometry(count) {
  const rng = random(241226), positions = [], velocity = [], colors = [], sizes = [], lifetimes = [];
  const color = new THREE.Color('#ffe1a2');
  for (let i = 0; i < count; i++) {
    const a = rng() * TAU, elevation = (rng() - .5) * Math.PI, speed = .25 + rng() * 1.1;
    positions.push(0, 0, 0); velocity.push(Math.cos(a) * Math.cos(elevation) * speed,
      Math.sin(elevation) * speed + .28, Math.sin(a) * Math.cos(elevation) * speed);
    colors.push(color.r * 1.5, color.g * 1.5, color.b * 1.5);
    sizes.push(2.5 + rng() * 3); lifetimes.push(1.5 + rng() * 1.4);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aVelocity', new THREE.Float32BufferAttribute(velocity, 3));
  geometry.setAttribute('aColor', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('aSize', new THREE.Float32BufferAttribute(sizes, 1));
  geometry.setAttribute('aLife', new THREE.Float32BufferAttribute(lifetimes, 1));
  return geometry;
}

export function createChristmasScene(canvas, options = {}) {
  const initialWidth = canvas.getBoundingClientRect().width || 800;
  const compact = initialWidth < 620;
  const treeCount = compact ? 7200 : 11800, floorCount = compact ? 700 : 1100;
  const state = {palette: PALETTES[options.palette] ? options.palette : 'aurora',
    snow: options.snow !== false,
    motion: options.motion === undefined ? !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches : Boolean(options.motion),
    angle: .22, time: 0, clock: 0, width: 0, height: 0, dpr: Math.min(window.devicePixelRatio || 1, 1.5),
    frame: 0, lastTime: 0, visible: !document.hidden, destroyed: false, contextLost: false,
    pointer: null, lastReflection: -1, burstStart: -100, pulse: 0, celebrationCount: 0, lastCardUpdate: -Infinity,
    ornamentTapCount: 0, lastOrnament: null, scattered: false, scatterProgress: 0};
  const context = canvas.getContext('webgl2', {alpha: false, antialias: false,
    powerPreference: 'high-performance', preserveDrawingBuffer: false});
  if (!context) {
    const snapshot = (data) => {
      const geometry = data.geometry || data;
      const result = {positions: geometry.getAttribute('position').array,
        sizes: geometry.getAttribute('aSize').array, phases: geometry.getAttribute('aPhase').array,
        alphas: geometry.getAttribute('aAlpha').array,
        scatter: geometry.getAttribute('aScatter').array,
        colorIndices: data.colorIndices, energy: data.energy};
      geometry.dispose();
      return result;
    };
    const gold = createGoldHelix();
    return createParticleFallback(canvas, options, {
      palettes: PALETTES, tree: snapshot(createTreeGeometry(treeCount)),
      floor: snapshot(createFloorGeometry(floorCount)), gold: snapshot(gold),
      ribbons: [gold.linePositions, gold.secondLine],
      stars: snapshot(createAtmosphere(compact ? 110 : 170, false)),
      snow: snapshot(createAtmosphere(compact ? 85 : 130, true))
    });
  }
  const renderer = new THREE.WebGLRenderer({canvas, context, alpha: false, antialias: false,
    powerPreference: 'high-performance', preserveDrawingBuffer: false});
  renderer.setPixelRatio(state.dpr); renderer.setClearColor(0x000000, 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.08;
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x000000);
  const camera = new THREE.PerspectiveCamera(40, 1, .1, 50);
  const cardWorld = new THREE.Vector3(), cardView = new THREE.Vector3(), cardClip = new THREE.Vector3();
  const composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(scene, camera);
  const bloomPass = new UnrealBloomPass(new THREE.Vector2(1, 1), .72, .45, .67);
  const outputPass = new OutputPass();
  composer.addPass(renderPass); composer.addPass(bloomPass); composer.addPass(outputPass);

  const group = new THREE.Group(); scene.add(group);
  const treeData = createTreeGeometry(treeCount), treeMaterial = pointMaterial({depth: .25});
  const tree = new THREE.Points(treeData.geometry, treeMaterial); tree.frustumCulled = false; group.add(tree);
  const goldData = createGoldHelix(), goldMaterial = pointMaterial({depth: 1});
  const goldPoints = new THREE.Points(goldData.geometry, goldMaterial); goldPoints.frustumCulled = false; group.add(goldPoints);
  const ribbons = [goldData.linePositions, goldData.secondLine].map((positions, i) => {
    const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    const line = new THREE.Line(geometry, helixMaterial(i ? .28 : .49)); group.add(line); return line;
  });
  const floorData = createFloorGeometry(floorCount), floorMaterial = pointMaterial({twinkle: .4});
  const floor = new THREE.Points(floorData.geometry, floorMaterial); scene.add(floor);
  const starMap = starTexture(), starMaterial = new THREE.SpriteMaterial({map: starMap,
    color: 0xffe2a1, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false});
  const star = new THREE.Sprite(starMaterial); star.position.set(0, 1.91, 0); star.scale.set(.68, .68, 1); group.add(star);
  const ornaments = createDecorations(group, starMap);
  createBaseDecorations(group);
  const butterflyData = createButterflyGeometry(compact), butterflyMaterial = pointMaterial({twinkle: .5});
  const butterfly = new THREE.Points(butterflyData.geometry, butterflyMaterial);
  butterfly.frustumCulled = false; scene.add(butterfly);
  const dancerData = createDancerGeometry(compact), dancerMaterial = pointMaterial({twinkle: .25});
  const dancers = new THREE.Points(dancerData.geometry, dancerMaterial); dancers.frustumCulled = false; scene.add(dancers);
  const starsMaterial = pointMaterial({twinkle: .7});
  const stars = new THREE.Points(createAtmosphere(compact ? 110 : 170, false), starsMaterial); scene.add(stars);
  const snowMaterial = pointMaterial({twinkle: .2, fall: 1});
  const snow = new THREE.Points(createAtmosphere(compact ? 85 : 130, true), snowMaterial); scene.add(snow); snow.visible = state.snow;
  const burstMaterial = new THREE.ShaderMaterial({
    uniforms: {uAge: {value: 100}, uDpr: {value: state.dpr}, uCrystal: {value: 0}},
    vertexShader: `
      attribute vec3 aVelocity; attribute vec3 aColor; attribute float aSize; attribute float aLife;
      uniform float uAge; uniform float uDpr; varying vec3 vColor; varying float vAlpha;
      void main() {
        vec3 p = position + aVelocity * uAge;
        p.y -= uAge * uAge * 0.18;
        vec4 view = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * view;
        gl_PointSize = clamp(aSize * uDpr * 6.2 / max(1.0, -view.z), 1.0, 16.0);
        vColor = aColor; vAlpha = pow(max(0.0, 1.0 - uAge / aLife), 1.4);
      }
    `, fragmentShader: POINT_FRAGMENT, transparent: true, blending: THREE.AdditiveBlending,
    depthWrite: false, toneMapped: false
  });
  const burst = new THREE.Points(burstGeometry(compact ? 95 : 150), burstMaterial);
  burst.frustumCulled = false; burst.visible = false; scene.add(burst);
  const pointMaterials = [treeMaterial, goldMaterial, floorMaterial, starsMaterial, snowMaterial, butterflyMaterial, dancerMaterial];
  const particleCount = treeCount + floorCount + goldData.geometry.getAttribute('position').count +
    stars.geometry.getAttribute('position').count + snow.geometry.getAttribute('position').count + butterflyData.geometry.getAttribute('position').count + dancerData.geometry.getAttribute('position').count;
  const oldTouchAction = canvas.style.touchAction, oldCursor = canvas.style.cursor;
  canvas.style.touchAction = 'pan-y'; canvas.style.cursor = 'grab';
  canvas.setAttribute('role', canvas.getAttribute('role') || 'img');
  if (!canvas.hasAttribute('aria-label')) canvas.setAttribute('aria-label', 'Aurora particle Christmas tree. Drag to rotate; tap to light up the stars.');

  function updatePalette() {
    applyPointPalette(treeData, state.palette, 1.2);
    applyPointPalette(floorData, state.palette, .85);
  }
  updatePalette();

  function getCardAnchors() {
    if (state.destroyed || state.contextLost || !state.width || !state.height) return [];
    group.rotation.y = state.angle + state.time * .065;
    group.updateMatrixWorld(true); camera.updateMatrixWorld(true);
    return CARD_ANCHORS.map(anchor => {
      const spread = 1 + state.scatterProgress * 1.25;
      cardWorld.set(anchor.x * spread, anchor.y * (1 - state.scatterProgress * .1), anchor.z * spread).applyMatrix4(group.matrixWorld);
      cardView.copy(cardWorld).applyMatrix4(camera.matrixWorldInverse);
      cardClip.copy(cardWorld).project(camera);
      const x = (cardClip.x + 1) * state.width / 2;
      const y = (1 - cardClip.y) * state.height / 2;
      return {id: anchor.id, x, y,
        depth: THREE.MathUtils.clamp(.5 + cardWorld.z / 2.6, 0, 1),
        scale: THREE.MathUtils.clamp(camera.position.z / Math.max(.8, -cardView.z), .8, 1.22),
        visible: cardView.z < -.1 && cardClip.z >= -1 && cardClip.z <= 1 &&
          x >= 16 && x <= state.width - 16 && y >= 16 && y <= state.height - 16};
    });
  }

  function notifyCardAnchors(force = false) {
    if (typeof options.onCardAnchors !== 'function' ||
      (!force && state.clock - state.lastCardUpdate < .05)) return;
    state.lastCardUpdate = state.clock;
    // A failed auxiliary UI update must not stop the particle animation.
    try {options.onCardAnchors(getCardAnchors());} catch (_) { /* Keep rendering. */ }
  }

  function getOrnamentAnchors() {
    if (state.destroyed || state.contextLost || !state.width || !state.height) return [];
    group.updateMatrixWorld(true); camera.updateMatrixWorld(true);
    const focal = state.height / (2 * Math.tan(THREE.MathUtils.degToRad(20)));
    return ornaments.map(item => {
      item.body.getWorldPosition(cardWorld); cardView.copy(cardWorld).applyMatrix4(camera.matrixWorldInverse);
      cardClip.copy(cardWorld).project(camera);
      const x = (cardClip.x + 1) * state.width / 2, y = (1 - cardClip.y) * state.height / 2;
      return {id: item.definition.id, type: item.definition.type, color: item.definition.color, x, y,
        radius: item.definition.radius * item.body.scale.x * focal / Math.max(.8, -cardView.z),
        depth: THREE.MathUtils.clamp(.5 + cardWorld.z / 2.6, 0, 1),
        visible: cardView.z < -.1 && cardClip.z >= -1 && cardClip.z <= 1 &&
          x >= -20 && x <= state.width + 20 && y >= -20 && y <= state.height + 20};
    });
  }

  function hitOrnament(x, y) {
    const hit = getOrnamentAnchors().filter(p => p.visible && Math.hypot(p.x - x, p.y - y) <= Math.max(12, p.radius + 4))
      .sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y) || b.depth - a.depth)[0];
    if (!hit) return null;
    const item = ornaments.find(ornament => ornament.definition.id === hit.id);
    if (state.motion) item.hitAt = state.clock;
    state.ornamentTapCount++; state.lastOrnament = hit.id;
    return {item, ...hit};
  }

  function reflectState() {
    state.lastReflection = state.clock;
    canvas.dataset.renderer = `three-webgl-${THREE.REVISION}`;
    canvas.dataset.engine = 'three.js'; canvas.dataset.primaryRenderer = 'webgl2';
    canvas.dataset.palette = state.palette; canvas.dataset.particleCount = String(particleCount);
    canvas.dataset.treeParticleCount = String(treeCount);
    canvas.dataset.bloom = 'UnrealBloomPass'; canvas.dataset.motion = String(state.motion);
    canvas.dataset.snow = String(state.snow); canvas.dataset.sceneTime = state.time.toFixed(2);
    canvas.dataset.angle = group.rotation.y.toFixed(4);
    canvas.dataset.celebrationCount = String(state.celebrationCount);
    canvas.dataset.sceneStatus = state.contextLost ? 'context-lost' : 'ready';
    canvas.dataset.baubleCount = '18'; canvas.dataset.hangingStarCount = '5'; canvas.dataset.cardAnchorCount = String(CARD_ANCHORS.length);
    canvas.dataset.topper = 'five-point-star'; canvas.dataset.ornamentTapCount = String(state.ornamentTapCount);
    canvas.dataset.lastOrnament = state.lastOrnament || '';
    canvas.dataset.scattered = String(state.scattered); canvas.dataset.scatterProgress = state.scatterProgress.toFixed(3);
    canvas.dataset.butterfly = 'procedural-particle-wings'; canvas.dataset.snowShape = 'six-arm-crystal';
    canvas.dataset.dancers = 'particle-waltz'; canvas.dataset.giftCount = String(BASE_GIFTS.length); canvas.dataset.candyCaneCount = String(CANDY_CANES.length);
  }

  function resize() {
    if (state.destroyed || state.contextLost) return;
    const bounds = canvas.getBoundingClientRect();
    state.width = Math.max(1, bounds.width); state.height = Math.max(1, bounds.height);
    state.dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    renderer.setPixelRatio(state.dpr); renderer.setSize(state.width, state.height, false);
    composer.setPixelRatio(state.dpr); composer.setSize(state.width, state.height);
    camera.aspect = state.width / state.height;
    const distance = Math.max(6.15, 3.04 / (2 * Math.tan(THREE.MathUtils.degToRad(20)) * camera.aspect));
    camera.position.set(0, .46, distance); camera.lookAt(0, .03, 0); camera.updateProjectionMatrix();
    pointMaterials.forEach(material => {material.uniforms.uDpr.value = state.dpr; material.uniforms.uDistance.value = distance;});
    ribbons.forEach(line => {line.material.uniforms.uDistance.value = distance;});
    burstMaterial.uniforms.uDpr.value = state.dpr;
    ornaments.forEach(item => {if (item.material.uniforms) item.material.uniforms.uDistance.value = distance;});
    notifyCardAnchors(true);
    requestFrame();
  }

  function updateObjects() {
    group.rotation.y = state.angle + state.time * .065;
    floor.rotation.y = -state.time * .034;
    treeMaterial.uniforms.uScatter.value = state.scatterProgress; goldMaterial.uniforms.uScatter.value = state.scatterProgress;
    ribbons.forEach((line, i) => {line.material.uniforms.uOpacity.value = (i ? .28 : .49) * (1 - state.scatterProgress);});
    starMaterial.opacity = 1 - state.scatterProgress * .85;
    const butterflyPositions = butterflyData.geometry.getAttribute('position');
    butterflyData.samples.forEach((sample, i) => {
      const p = butterflyPoint(sample, state.time); butterflyPositions.setXYZ(i, p.x, p.y, p.z);
    });
    for (let i = 0; i < butterflyData.trailCount; i++) {
      const lag = i * .045, p = butterflyPoint({x: 0, y: 0}, state.time - lag);
      butterflyPositions.setXYZ(butterflyData.samples.length + i, p.x + Math.sin(i * 2.4) * .045, p.y + Math.cos(i * 1.9) * .045, p.z);
    }
    butterflyPositions.needsUpdate = true;
    const dancerPositions = dancerData.geometry.getAttribute('position');
    dancerData.samples.forEach((sample, i) => {const p = dancerPoint(sample, state.time); dancerPositions.setXYZ(i, p.x, p.y, p.z);});
    dancerPositions.needsUpdate = true;
    pointMaterials.forEach(material => {material.uniforms.uTime.value = state.time; material.uniforms.uPulse.value = state.pulse;});
    star.scale.setScalar(.68 * (.97 + Math.sin(state.time * 1.15) * .025 + state.pulse * .13));
    ornaments.forEach(item => {
      const motion = ornamentMotion(item.definition, state.time, state.clock, item.hitAt);
      item.pivot.rotation.z = motion.swing; item.body.scale.setScalar(1 + motion.pulse * .12);
      if (item.material.uniforms) item.material.uniforms.uHit.value = motion.pulse;
      else {
        item.body.getWorldPosition(cardWorld);
        item.material.opacity = .38 + THREE.MathUtils.clamp(.5 + cardWorld.z / 2.6, 0, 1) * .62;
        item.material.rotation = motion.swing + Math.sin(state.time * .7 + item.definition.phase) * .07;
      }
    });
    const age = state.clock - state.burstStart;
    burst.visible = state.motion && age >= 0 && age < 3;
    burstMaterial.uniforms.uAge.value = age;
  }

  function render(timestamp) {
    state.frame = 0;
    if (state.destroyed || !state.visible || state.contextLost || !state.width) return;
    const dt = state.lastTime ? Math.min((timestamp - state.lastTime) / 1000, .05) : 0;
    state.lastTime = timestamp; state.clock += dt;
    if (state.motion) state.time += dt;
    state.scatterProgress += ((state.scattered ? 1 : 0) - state.scatterProgress) * Math.min(1, dt * 3.2);
    if (Math.abs(state.scatterProgress - (state.scattered ? 1 : 0)) < .001) state.scatterProgress = state.scattered ? 1 : 0;
    state.pulse = Math.max(0, state.pulse - dt * .65);
    updateObjects(); composer.render(dt); notifyCardAnchors(!state.motion);
    if (state.clock - state.lastReflection >= .5 || !state.motion) reflectState();
    if (state.motion || burst.visible || state.pulse > 0 || Math.abs(state.scatterProgress - (state.scattered ? 1 : 0)) > .001) requestFrame();
  }

  function requestFrame() {
    if (!state.frame && state.visible && !state.destroyed && !state.contextLost) state.frame = requestAnimationFrame(render);
  }

  function notify(type, detail = {}) {
    const event = {type, ...detail};
    if (typeof options.onInteract === 'function') options.onInteract(event);
    if (typeof options.onInteraction === 'function' && options.onInteraction !== options.onInteract) options.onInteraction(event);
  }

  function emitBurst(position, big) {
    if (big) state.celebrationCount++;
    if (state.motion) {
      burst.position.copy(position); burst.scale.setScalar(big ? 1 : .42);
      state.burstStart = state.clock; state.pulse = big ? 1 : .2;
    }
    reflectState(); requestFrame();
  }

  const raycaster = new THREE.Raycaster(), tapPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  function pointerDown(event) {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    state.pointer = {id: event.pointerId, startX: event.clientX, startY: event.clientY,
      lastX: event.clientX, dragged: false, vertical: false};
  }

  function pointerMove(event) {
    const p = state.pointer; if (!p || p.id !== event.pointerId) return;
    const dx = event.clientX - p.startX, dy = event.clientY - p.startY;
    if (!p.dragged && !p.vertical && Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) p.vertical = true;
    if (p.vertical) return;
    if (!p.dragged && Math.abs(dx) > 7 && Math.abs(dx) > Math.abs(dy)) {
      p.dragged = true; canvas.setPointerCapture?.(event.pointerId); canvas.style.cursor = 'grabbing';
    }
    if (p.dragged) {state.angle += (event.clientX - p.lastX) * .009; notifyCardAnchors(true); requestFrame();}
    p.lastX = event.clientX;
  }

  function pointerUp(event) {
    const p = state.pointer; if (!p || p.id !== event.pointerId) return;
    if (p.dragged) notify('drag');
    else if (!p.vertical && Math.hypot(event.clientX - p.startX, event.clientY - p.startY) < 12) {
      const rect = canvas.getBoundingClientRect();
      const normalized = new THREE.Vector2((event.clientX - rect.left) / rect.width * 2 - 1,
        -(event.clientY - rect.top) / rect.height * 2 + 1);
      raycaster.setFromCamera(normalized, camera);
      const position = new THREE.Vector3(); raycaster.ray.intersectPlane(tapPlane, position);
      const hit = hitOrnament(event.clientX - rect.left, event.clientY - rect.top);
      if (hit) hit.item.body.getWorldPosition(position);
      emitBurst(position, false); notify('tap', hit ? {ornamentId: hit.id, ornamentType: hit.type, color: hit.color} : {});
    }
    if (canvas.hasPointerCapture?.(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
    state.pointer = null; canvas.style.cursor = 'grab';
  }

  function pointerCancel() {state.pointer = null; canvas.style.cursor = 'grab';}
  function visibilityChange() {
    state.visible = !document.hidden; state.lastTime = 0;
    if (state.visible) requestFrame(); else if (state.frame) {cancelAnimationFrame(state.frame); state.frame = 0;}
  }
  function contextLost(event) {
    event.preventDefault(); state.contextLost = true;
    if (state.frame) {cancelAnimationFrame(state.frame); state.frame = 0;}
    reflectState(); notifyCardAnchors(true);
  }
  function contextRestored() {state.contextLost = false; state.lastTime = 0; resize(); reflectState();}

  canvas.addEventListener('pointerdown', pointerDown); canvas.addEventListener('pointermove', pointerMove);
  canvas.addEventListener('pointerup', pointerUp); canvas.addEventListener('pointercancel', pointerCancel);
  canvas.addEventListener('webglcontextlost', contextLost); canvas.addEventListener('webglcontextrestored', contextRestored);
  document.addEventListener('visibilitychange', visibilityChange);
  const resizeObserver = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
  resizeObserver?.observe(canvas); if (!resizeObserver) window.addEventListener('resize', resize);
  resize(); updateObjects(); reflectState();

  return {
    setPalette(name) {
      if (!PALETTES[name] || state.destroyed) return;
      state.palette = name; updatePalette(); reflectState(); requestFrame();
    },
    setScattered(value) {
      state.scattered = Boolean(value);
      if (!state.motion) state.scatterProgress = state.scattered ? 1 : 0;
      reflectState(); notifyCardAnchors(true); requestFrame(); notify('scatter', {scattered: state.scattered});
    },
    setSnow(value) {state.snow = Boolean(value); snow.visible = state.snow; reflectState(); requestFrame();},
    setMotion(value) {
      state.motion = Boolean(value); state.lastTime = 0;
      if (!state.motion) {state.scatterProgress = state.scattered ? 1 : 0; state.burstStart = -100; state.pulse = 0; burst.visible = false; ornaments.forEach(item => {item.hitAt = -100;});}
      reflectState(); notifyCardAnchors(true); requestFrame();
    },
    celebrate() {emitBurst(new THREE.Vector3(0, 1.91, 0), true); notify('celebrate');},
    resetView() {state.angle = .22; state.time = 0; state.scattered = false; state.scatterProgress = 0; updateObjects(); reflectState(); notifyCardAnchors(true); requestFrame();},
    getCardAnchors, getOrnamentAnchors,
    getState() {
      return {renderer: `three-webgl-${THREE.REVISION}`, palette: state.palette, particleCount, treeParticleCount: treeCount,
        bloom: 'UnrealBloomPass', motion: state.motion, snow: state.snow, sceneTime: state.time,
        scattered: state.scattered, scatterProgress: state.scatterProgress, butterfly: true, dancers: true, giftCount: BASE_GIFTS.length, candyCaneCount: CANDY_CANES.length,
        angle: group.rotation.y, celebrationCount: state.celebrationCount,
        ornamentCount: TREE_DECORATIONS.length, baubleCount: 18, hangingStarCount: 5, cardAnchorCount: CARD_ANCHORS.length,
        topper: 'five-point-star', ornamentTapCount: state.ornamentTapCount, lastOrnament: state.lastOrnament,
        width: state.width, height: state.height, dpr: state.dpr, contextLost: state.contextLost};
    },
    exportImage({message = 'May your wishes come true this Christmas', recipient = 'Someone Special'} = {}) {
      return new Promise((resolve, reject) => {
        if (state.destroyed || state.contextLost) {reject(new Error('The scene is not ready to export.')); return;}
        // Render and synchronously copy in the same task, before WebGL can clear its buffer.
        updateObjects(); composer.render(0);
        const card = document.createElement('canvas'); card.width = 1200; card.height = 1600;
        const c = card.getContext('2d'); c.font = '30px "PingFang SC", "Microsoft YaHei", sans-serif';
        const lines = []; let line = '';
        for (const char of Array.from(String(message)).slice(0, 1000)) {
          if (char === '\n' || c.measureText(line + char).width > 940) {lines.push(line); line = char === '\n' ? '' : char;}
          else line += char;
        }
        lines.push(line); card.height = Math.max(1600, 1345 + lines.length * 45 + 70);
        const background = c.createLinearGradient(0, 0, 1200, card.height);
        background.addColorStop(0, '#041318'); background.addColorStop(.55, '#092a2c'); background.addColorStop(1, '#041319');
        c.fillStyle = background; c.fillRect(0, 0, 1200, card.height);
        c.textAlign = 'center'; c.fillStyle = '#b6bea0'; c.font = '20px Georgia, serif';
        c.fillText('A LITTLE CHRISTMAS MAGIC', 600, 105);
        c.fillStyle = '#f3e8c9'; c.font = 'italic 86px Georgia, serif'; c.fillText('Merry Christmas', 600, 212);
        const cropWidth = Math.min(canvas.width, canvas.height * 1.12);
        const sourceX = (canvas.width - cropWidth) / 2;
        const scale = Math.min(1100 / cropWidth, 1030 / canvas.height);
        const width = cropWidth * scale, height = canvas.height * scale;
        c.globalCompositeOperation = 'screen';
        c.drawImage(canvas, sourceX, 0, cropWidth, canvas.height, (1200 - width) / 2, 230 + (1030 - height) / 2, width, height);
        c.globalCompositeOperation = 'source-over';
        c.fillStyle = '#dfd3b2'; c.font = '28px "PingFang SC", "Microsoft YaHei", sans-serif';
        c.fillText(Array.from(String(recipient)).slice(0, 80).join(''), 600, 1288, 1000);
        c.fillStyle = '#e5ebe0'; c.font = '30px "PingFang SC", "Microsoft YaHei", sans-serif';
        lines.forEach((text, i) => c.fillText(text, 600, 1345 + i * 45, 950));
        c.fillStyle = '#839b8e'; c.font = '18px Georgia, serif'; c.fillText('WINTER WISH · 2026', 600, card.height - 60);
        card.toBlob(resolve, 'image/png');
      });
    },
    destroy() {
      if (state.destroyed) return; state.destroyed = true;
      if (state.frame) cancelAnimationFrame(state.frame);
      resizeObserver?.disconnect(); if (!resizeObserver) window.removeEventListener('resize', resize);
      canvas.removeEventListener('pointerdown', pointerDown); canvas.removeEventListener('pointermove', pointerMove);
      canvas.removeEventListener('pointerup', pointerUp); canvas.removeEventListener('pointercancel', pointerCancel);
      canvas.removeEventListener('webglcontextlost', contextLost); canvas.removeEventListener('webglcontextrestored', contextRestored);
      document.removeEventListener('visibilitychange', visibilityChange);
      const geometries = new Set(), materials = new Set();
      scene.traverse(object => {
        if (object.geometry) geometries.add(object.geometry);
        if (object.material) (Array.isArray(object.material) ? object.material : [object.material]).forEach(material => materials.add(material));
      });
      geometries.forEach(geometry => geometry.dispose()); materials.forEach(material => material.dispose()); starMap.dispose();
      bloomPass.dispose(); outputPass.dispose(); composer.dispose(); renderer.dispose();
      canvas.style.touchAction = oldTouchAction; canvas.style.cursor = oldCursor;
    }
  };
}

window.createChristmasScene = createChristmasScene;
