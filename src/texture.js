// ---------- Шум ----------
function hash(x, y, z) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const mix = (a, b, t) => a + (b - a) * t;
function noise(x, y, z) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  let fx = x - ix, fy = y - iy, fz = z - iz;
  fx *= fx * (3 - 2 * fx);
  fy *= fy * (3 - 2 * fy);
  fz *= fz * (3 - 2 * fz);
  return mix(
    mix(mix(hash(ix, iy, iz), hash(ix + 1, iy, iz), fx), mix(hash(ix, iy + 1, iz), hash(ix + 1, iy + 1, iz), fx), fy),
    mix(mix(hash(ix, iy, iz + 1), hash(ix + 1, iy, iz + 1), fx), mix(hash(ix, iy + 1, iz + 1), hash(ix + 1, iy + 1, iz + 1), fx), fy),
    fz
  );
}
function fbm(x, y, z, octaves = 5) {
  let sum = 0, amp = 0.5, total = 0;
  for (let i = 0; i < octaves; i++) {
    sum += noise(x, y, z) * amp;
    total += amp;
    x = x * 2.03 + 11.7;
    y = y * 2.03 + 5.3;
    z = z * 2.03 + 7.9;
    amp *= 0.5;
  }
  return sum / total;
}
const clamp01 = v => Math.min(1, Math.max(0, v));
const smooth = (a, b, v) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const blend = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
function ramp(colors, t) {
  const p = clamp01(t) * (colors.length - 1);
  const i = Math.min(Math.floor(p), colors.length - 2);
  return blend(colors[i], colors[i + 1], p - i);
}

// Рисуем по точкам сферы: нет швов и искажений у полюсов
function paint(shader, width = 512, height = 256) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(width, height);
  let offset = 0;

  for (let j = 0; j < height; j++) {
    const lat = (0.5 - (j + 0.5) / height) * Math.PI;
    for (let i = 0; i < width; i++) {
      const lon = (i / width) * Math.PI * 2;
      const c = shader(Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon));
      image.data[offset++] = c[0];
      image.data[offset++] = c[1];
      image.data[offset++] = c[2];
      image.data[offset++] = c.length > 3 ? c[3] : 255;
    }
  }
  ctx.putImageData(image, 0, 0);

  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = 8;
  return texture;
}

// Кратеры: тёмное дно и светлый вал
function createCraters(count, maxSize) {
  const list = [];
  for (let i = 0; i < count; i++) {
    const y = Math.random() * 2 - 1;
    const a = Math.random() * Math.PI * 2;
    const s = Math.sqrt(1 - y * y);
    list.push([s * Math.cos(a), y, s * Math.sin(a), 0.02 + Math.pow(Math.random(), 3) * maxSize]);
  }
  return (x, y, z) => {
    let shade = 0;
    for (const [cx, cy, cz, r] of list) {
      const dx = x - cx, dy = y - cy, dz = z - cz;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > r * r * 1.7) continue;
      const d = Math.sqrt(d2) / r;
      shade += d < 0.85 ? -28 * (1 - d * 0.5) : 40 * Math.max(0, 1 - Math.abs(d - 1) * 4);
    }
    return shade;
  };
}

function rocky(colors, craterCount, craterSize, scale) {
  const craters = createCraters(craterCount, craterSize);
  return paint((x, y, z) => {
    const n = fbm(x * scale, y * scale, z * scale, 6);
    const s = craters(x, y, z);
    return ramp(colors, (n - 0.3) * 2.5).map(v => v + s);
  });
}

function banded(colors, turbulence, spot) {
  return paint((x, y, z) => {
    const warp = fbm(x * 3, y * 10, z * 3) - 0.5;
    const band = y + warp * turbulence;
    let color = ramp(colors, 0.5 - band * 0.5);
    const detail = (fbm(x * 2, band * 24, z * 2, 4) - 0.5) * turbulence * 500;
    color = color.map(v => v + detail);

    if (spot) {
      const dLon = Math.atan2(z, x) - spot.lon;
      const d = Math.hypot(Math.atan2(Math.sin(dLon), Math.cos(dLon)) / spot.w, (y - spot.lat) / spot.h) + warp * 0.8;
      color = blend(color, spot.color, 1 - smooth(0.6, 1.1, d));
    }
    return color;
  });
}

const surfaces = {
  mercury: () => rocky(['#5f5a57', '#8d8681', '#b9b1aa'].map(rgb), 220, 0.22, 3),
  moon: () => rocky(['#55565a', '#8e8e90', '#c4c3c0'].map(rgb), 160, 0.2, 2),
  mars: () => {
    const colors = ['#6e2a14', '#a8441f', '#c8653a', '#dc8b5a'].map(rgb);
    const craters = createCraters(70, 0.13);
    return paint((x, y, z) => {
      const n = fbm(x * 2.2, y * 2.2, z * 2.2, 6);
      let color = ramp(colors, (n - 0.32) * 2.8);
      // каньон у экватора
      const canyon = Math.abs(y + 0.08 + (fbm(x * 5, y * 5, z * 5, 4) - 0.5) * 0.25);
      const depth = (1 - smooth(0.008, 0.045, canyon)) * smooth(-0.3, 0.4, x);
      color = blend(color, [70, 24, 14], depth);
      const s = craters(x, y, z) * 0.6;
      color = color.map(v => v + s);
      return blend(color, [238, 232, 226], smooth(0.88, 0.93, Math.abs(y) + (n - 0.5) * 0.2));
    });
  },
  venus: () => {
    const colors = ['#a8763c', '#d4a95f', '#ecd094', '#f7e8bd'].map(rgb);
    return paint((x, y, z) => {
      const w = fbm(x * 2, y * 2, z * 2, 4) * 2.5;
      return ramp(colors, (fbm(x * 1.5 + w, y * 5 + w, z * 1.5, 5) - 0.3) * 2.4);
    });
  },
  earth: () => {
    const ocean = ['#06214a', '#0d3f7a', '#2479a8'].map(rgb);
    const green = ['#1f5a28', '#3f7a32', '#6f8a3c', '#7a5c38', '#9b8b78'].map(rgb);
    return paint((x, y, z) => {
      const w = (fbm(x * 3, y * 3, z * 3, 4) - 0.5) * 1.2;
      const h = fbm(x * 1.7 + w, y * 1.7 + w, z * 1.7 + w, 6);
      const lat = Math.abs(y);
      const ice = smooth(0.86, 0.9, lat + (h - 0.5) * 0.3);
      let color;
      if (h < 0.53) {
        color = ramp(ocean, (h - 0.3) / 0.23);
      } else {
        color = ramp(green, (h - 0.53) * 6);
        const dry = smooth(0.45, 0.6, fbm(x * 3 + 9, y * 3, z * 3, 4)) * (1 - smooth(0.12, 0.3, Math.abs(lat - 0.38)));
        color = blend(color, [194, 160, 101], dry);
      }
      return blend(color, [236, 242, 248], ice);
    });
  },
  jupiter: () => banded(
    ['#80664f', '#c9ad8b', '#efe6d0', '#a8704a', '#f2ead8', '#c28a5c', '#efe6d0', '#b07650', '#e3d3b3', '#80664f'].map(rgb),
    0.13, { lon: 1.2, lat: -0.35, w: 0.32, h: 0.13, color: [181, 72, 47] }),
  saturn: () => banded(
    ['#9c8a62', '#d6c48c', '#f4e8bb', '#d9c489', '#f1e3b0', '#e0cd92', '#f4e8bb', '#c2ad78', '#9c8a62'].map(rgb),
    0.05),
  uranus: () => banded(['#b4dfe6', '#9fd6df', '#b9e6ea', '#93cdd9', '#a9dce3'].map(rgb), 0.035),
  neptune: () => banded(
    ['#2b4aa8', '#3f6fd8', '#5b8eff', '#3a63d0', '#4f7fe8', '#2b4aa8'].map(rgb),
    0.09, { lon: 0.8, lat: -0.3, w: 0.3, h: 0.12, color: [24, 40, 110] })
};

function createSurface(id) {
  return surfaces[id]();
}

function createClouds() {
  return paint((x, y, z) => {
    const w = fbm(x * 3, y * 3, z * 3, 4) * 2;
    const n = fbm(x * 2.5 + w, y * 5 + w, z * 2.5 + w, 5);
    return [255, 255, 255, smooth(0.48, 0.72, n) * 235];
  });
}

// ---------- Шейдеры ----------
const noiseGLSL = `
  float hash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }
  float noise(vec3 x) {
    vec3 i = floor(x), f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  float fbm(vec3 p) {
    float v = 0.0, a = 0.5;
    for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; }
    return v;
  }
`;

// Кипящая плазма
function createSunMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 } },
    vertexShader: `
      varying vec3 vPos, vNormal, vView;
      void main() {
        vPos = position;
        vNormal = normalize(normalMatrix * normal);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vView = -mv.xyz;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform float time;
      varying vec3 vPos, vNormal, vView;
      ${noiseGLSL}
      void main() {
        vec3 p = vPos * 0.35;
        float w = fbm(p + time * 0.15);
        float n = fbm(p * 2.0 + w * 2.0 - time * 0.1);
        vec3 color = mix(vec3(0.95, 0.25, 0.0), vec3(1.0, 0.65, 0.05), smoothstep(0.25, 0.55, n));
        color = mix(color, vec3(1.0, 0.95, 0.55), smoothstep(0.5, 0.75, n));
        float rim = 1.0 - max(dot(normalize(vNormal), normalize(vView)), 0.0);
        color += vec3(1.0, 0.45, 0.05) * pow(rim, 2.0);
        gl_FragColor = vec4(color, 1.0);
      }`
  });
}

// Корона с лучами
function createCorona(radius) {
  const material = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform float time;
      varying vec2 vUv;
      ${noiseGLSL}
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        vec2 d = p / max(r, 0.001);
        float rays = fbm(vec3(d * 5.0, r * 3.0 - time * 0.4));
        float edge = max(r - 0.28, 0.0);
        float glow = exp(-edge * 9.0) + exp(-edge * 3.5) * rays * 0.8;
        glow *= 1.0 - smoothstep(0.65, 1.0, r);
        vec3 color = mix(vec3(1.0, 0.3, 0.0), vec3(1.0, 0.8, 0.3), exp(-edge * 8.0));
        gl_FragColor = vec4(color, glow);
      }`
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(radius * 7, radius * 7), material);
}

// Атмосфера: светится по краю с дневной стороны
function createAtmosphere(colorHex, radius) {
  const material = new THREE.ShaderMaterial({
    uniforms: { color: { value: new THREE.Color(colorHex) } },
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      varying vec3 vNormal, vView, vWorldNormal, vWorldPos;
      void main() {
        vNormal = normalize(normalMatrix * normal);
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        vWorldPos = (modelMatrix * vec4(position, 1.0)).xyz;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vView = -mv.xyz;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform vec3 color;
      varying vec3 vNormal, vView, vWorldNormal, vWorldPos;
      void main() {
        float d = -dot(normalize(vNormal), normalize(vView));
        float glow = pow(clamp(d / 0.49, 0.0, 1.0), 2.0);
        float day = smoothstep(-0.4, 0.6, dot(normalize(vWorldNormal), normalize(-vWorldPos)));
        gl_FragColor = vec4(color, glow * day);
      }`
  });
  return new THREE.Mesh(new THREE.SphereGeometry(radius * 1.15, 48, 48), material);
}

// Кольца из множества тонких полос
function createRing(innerRadius, outerRadius, colorHex, opacity = 1) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const inner = 256 * innerRadius / outerRadius;
  const base = rgb(colorHex);

  ctx.lineWidth = 1.5;
  for (let r = inner; r < 255; r++) {
    const t = (r - inner) / (256 - inner);
    const gap = t > 0.6 && t < 0.66 ? 0.1 : 1; // щель Кассини
    const n = fbm(t * 40, 0, 0, 3);
    const c = base.map(v => Math.round(v * (0.6 + n * 0.8)));
    ctx.strokeStyle = `rgba(${c[0]},${c[1]},${c[2]},${clamp01(n * 1.6) * gap})`;
    ctx.beginPath();
    ctx.arc(256, 256, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(innerRadius, outerRadius, 128),
    new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(canvas),
      side: THREE.DoubleSide,
      transparent: true,
      opacity,
      depthWrite: false
    })
  );
  ring.rotation.x = Math.PI / 2;
  return ring;
}

// Звёздный фон
function createNebula() {
  const positions = [];
  const colors = [];
  const white = new THREE.Color(0xffffff);

  for (let i = 0; i < 4000; i++) {
    positions.push((Math.random() - 0.5) * 1500, (Math.random() - 0.5) * 1500, (Math.random() - 0.5) * 1500);
    const color = new THREE.Color(Math.random() > 0.5 ? 0xffaa55 : 0x55aaff).lerp(white, Math.random() * 0.7);
    colors.push(color.r, color.g, color.b);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  window.stars = new THREE.Points(geometry, new THREE.PointsMaterial({
    size: 2, vertexColors: true, transparent: true, opacity: 0.85
  }));
}

window.textures = {};
window.createSurface = createSurface;
window.createClouds = createClouds;
window.createSunMaterial = createSunMaterial;
window.createCorona = createCorona;
window.createAtmosphere = createAtmosphere;
window.createRing = createRing;
window.createNebula = createNebula;
