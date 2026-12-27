// Глобальные переменные для текстур и геометрий
window.textureCanvases = {};
window.textures = {};
window.glowTexture = null;
window.starGeometry = null;
window.starMaterial = null;
window.stars = null;

// Палитры полос газовых гигантов (сверху вниз)
const bandPalettes = {
  jupiter: ['#8a6f57', '#b89a7a', '#e8dcc0', '#a8704a', '#efe6d0', '#c28a5c', '#f2ead8', '#b07650', '#e3d3b3', '#a98d70', '#80664f'],
  saturn: ['#b9a773', '#d6c48c', '#ecdca1', '#e0cd92', '#f4e8bb', '#e6d49a', '#f1e3b0', '#d9c489', '#c2ad78'],
  uranus: ['#c3e3ea', '#d1ecf1', '#d8f0f4', '#d1ecf1', '#c3e3ea'],
  neptune: ['#4a74d9', '#5b8eff', '#6f9cff', '#5484f0', '#5b8eff', '#4a74d9']
};

// Создание процедурных текстур поверхностей
function createSurface(colorHex, id, size = 512) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const palette = bandPalettes[id];

  if (palette) {
    const gradient = ctx.createLinearGradient(0, 0, 0, size);
    palette.forEach((color, i) => gradient.addColorStop(i / (palette.length - 1), color));
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);

    // Тонкие прожилки
    for (let i = 0; i < 60; i++) {
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(90,50,20,0.08)';
      ctx.fillRect(0, Math.random() * size, size, Math.random() * 6 + 1);
    }

    // Большое Красное Пятно
    if (id === 'jupiter') {
      ctx.fillStyle = '#b5482f';
      ctx.strokeStyle = '#e8c9a8';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.ellipse(size * 0.7, size * 0.64, 45, 28, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  } else {
    ctx.fillStyle = colorHex;
    ctx.fillRect(0, 0, size, size);

    // Шум для реалистичности
    for (let i = 0; i < 1200; i++) {
      ctx.fillStyle = `rgba(0,0,0,${Math.random() * 0.25})`;
      ctx.beginPath();
      ctx.arc(Math.random() * size, Math.random() * size, Math.random() * 8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = 16;
  return texture;
}

// Создание текстуры свечения для Солнца
function createGlowTexture(size = 256) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const center = size / 2;
  const gradient = ctx.createRadialGradient(center, center, 20, center, center, size / 2);
  gradient.addColorStop(0, 'rgba(255, 200, 100, 1)');
  gradient.addColorStop(0.2, 'rgba(255, 150, 50, 0.7)');
  gradient.addColorStop(0.4, 'rgba(255, 100, 0, 0.3)');
  gradient.addColorStop(1, 'rgba(255, 50, 0, 0)');

  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);

  return new THREE.CanvasTexture(canvas);
}

// Создание звёздного фона
function createNebula() {
  const particles = 4000;
  const geometry = new THREE.BufferGeometry();
  const positions = [];
  const colors = [];

  const colorSun = new THREE.Color(0xffaa55);
  const colorCold = new THREE.Color(0x55aaff);
  const colorWhite = new THREE.Color(0xffffff);

  for (let i = 0; i < particles; i++) {
    positions.push(
      (Math.random() - 0.5) * 1500,
      (Math.random() - 0.5) * 1500,
      (Math.random() - 0.5) * 1500
    );

    const color = Math.random() > 0.5 ? colorSun.clone() : colorCold.clone();
    color.lerp(colorWhite, Math.random() * 0.5);
    colors.push(color.r, color.g, color.b);
  }

  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));

  const material = new THREE.PointsMaterial({
    size: 2.5,
    vertexColors: true,
    transparent: true,
    opacity: 0.85
  });

  window.starGeometry = geometry;
  window.starMaterial = material;
  window.stars = new THREE.Points(geometry, material);
}

// Создание атмосферы
function createAtmosphere(colorHex, radius) {
  const material = new THREE.MeshBasicMaterial({
    color: new THREE.Color(colorHex),
    transparent: true,
    opacity: 0.15,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending
  });
  return new THREE.Mesh(new THREE.SphereGeometry(radius * 1.08, 32, 32), material);
}

// Создание колец
function createRing(innerRadius, outerRadius, colorHex, opacity = 1) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  const inner = 128 * innerRadius / outerRadius;
  const gradient = ctx.createRadialGradient(128, 128, inner, 128, 128, 128);
  const color = new THREE.Color(colorHex).getStyle();
  gradient.addColorStop(0, 'rgba(0,0,0,0)');
  gradient.addColorStop(0.1, color);
  gradient.addColorStop(0.55, color);
  gradient.addColorStop(0.6, 'rgba(0,0,0,0.1)'); // щель Кассини
  gradient.addColorStop(0.68, color);
  gradient.addColorStop(1, 'rgba(0,0,0,0)');

  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 256, 256);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(innerRadius, outerRadius, 64),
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

// Глобальные функции для инициализации
window.createSurface = createSurface;
window.createGlowTexture = createGlowTexture;
window.createNebula = createNebula;
window.createAtmosphere = createAtmosphere;
window.createRing = createRing;
