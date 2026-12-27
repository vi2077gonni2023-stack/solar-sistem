if (!window.createSurface) {
  throw new Error('texture.js не загружен');
}

const canvas = document.getElementById('universe');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.ReinhardToneMapping;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 5000);
camera.position.set(0, 150, 300);

const controls = new THREE.OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.05;
controls.minDistance = 60;
controls.maxDistance = 1200;
controls.enablePan = false;

scene.add(new THREE.AmbientLight(0x404040, 1.2));
scene.add(new THREE.PointLight(0xfff2dd, 2.6, 0, 1));

window.createNebula();
scene.add(window.stars);

// Реальные данные для панели: радиус (км), расстояние (млн км), период (земные дни)
const facts = {
  sun:     [696340, 0, null],
  mercury: [2440, 57.9, 88],
  venus:   [6052, 108.2, 225],
  earth:   [6371, 149.6, 365],
  mars:    [3390, 227.9, 687],
  jupiter: [69911, 778.5, 4333],
  saturn:  [58232, 1434, 10759],
  uranus:  [25362, 2871, 30687],
  neptune: [24622, 4495, 60190]
};

// Элементы орбит (J2000): эксцентриситет, наклон, восходящий узел, долгота перигелия, средняя долгота, период (дни)
const orbits = {
  mercury: [0.2056, 7.00, 48.33, 77.46, 252.25, 87.969],
  venus:   [0.0068, 3.39, 76.68, 131.60, 181.98, 224.701],
  earth:   [0.0167, 0, 0, 102.94, 100.46, 365.256],
  mars:    [0.0934, 1.85, 49.56, 336.06, 355.45, 686.98],
  jupiter: [0.0484, 1.30, 100.47, 14.73, 34.40, 4332.59],
  saturn:  [0.0539, 2.49, 113.66, 92.60, 49.95, 10759.22],
  uranus:  [0.0473, 0.77, 74.02, 170.95, 313.24, 30688.5],
  neptune: [0.0086, 1.77, 131.78, 44.96, 304.88, 60182]
};

const DAYS_PER_SECOND = 365.256 / 60; // скорость времени: год Земли за 60 секунд
const startDays = (Date.now() - Date.UTC(2000, 0, 1, 12)) / 86400000;
const rad = THREE.MathUtils.degToRad;
const zAxis = new THREE.Vector3(0, 0, 1);
const xAxis = new THREE.Vector3(1, 0, 0);

// Точка орбиты по эксцентрической аномалии E
function orbitPoint(id, a, E, target) {
  const [e, incl, node, peri] = orbits[id];
  target.set(a * (Math.cos(E) - e), a * Math.sqrt(1 - e * e) * Math.sin(E), 0)
    .applyAxisAngle(zAxis, rad(peri - node))
    .applyAxisAngle(xAxis, rad(incl))
    .applyAxisAngle(zAxis, rad(node));
  // эклиптика -> сцена (вращение против часовой стрелки, если смотреть сверху)
  return target.set(target.x, target.z, -target.y);
}

// Уравнение Кеплера M = E - e·sin(E), метод Ньютона
function eccentricAnomaly(id, days) {
  const [e, , , peri, L, period] = orbits[id];
  const M = (rad(L - peri) + (days / period) * Math.PI * 2) % (Math.PI * 2);
  let E = M;
  for (let i = 0; i < 4; i++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  return E;
}

const atmospheres = {
  venus: '#ffd58a',
  earth: '#4da6ff',
  mars: '#d9775a',
  uranus: '#9fe8f0',
  neptune: '#5b8eff'
};

const definitions = window.definitions;
const planetMeshes = [];
const planetDataMap = {};
const sunMaterial = window.createSunMaterial();
let corona, clouds, moon;

definitions.forEach((data, index) => {
  const geometry = new THREE.SphereGeometry(data.radius, 48, 48);
  let material = sunMaterial;

  if (data.id !== 'sun') {
    const map = window.createSurface(data.id);
    window.textures[data.id] = map;
    material = new THREE.MeshStandardMaterial({ map, roughness: 0.85, metalness: 0 });
    if (data.id === 'mercury' || data.id === 'mars') {
      material.bumpMap = map;
      material.bumpScale = 0.08;
    }
  }

  const planet = new THREE.Mesh(geometry, material);
  planet.rotation.order = 'ZXY'; // вращение вокруг собственной наклонённой оси

  if (data.id === 'sun') {
    corona = window.createCorona(data.radius);
    scene.add(corona);
  }
  if (data.id === 'earth') {
    clouds = new THREE.Mesh(
      new THREE.SphereGeometry(data.radius * 1.02, 48, 48),
      new THREE.MeshStandardMaterial({ map: window.createClouds(), transparent: true, depthWrite: false })
    );
    planet.add(clouds);
    planet.rotation.z = 0.41;

    const map = window.createSurface('moon');
    moon = new THREE.Mesh(
      new THREE.SphereGeometry(data.radius * 0.27, 32, 32),
      new THREE.MeshStandardMaterial({ map, bumpMap: map, bumpScale: 0.05, roughness: 1, metalness: 0 })
    );
    scene.add(moon);
  }
  if (data.id === 'jupiter') planet.add(window.createRing(10, 12, data.color, 0.2));
  if (data.id === 'saturn') {
    planet.add(window.createRing(8.5, 16, data.color));
    planet.rotation.x = 0.45;
  }
  if (data.id === 'uranus') planet.rotation.z = 1.71;
  if (atmospheres[data.id]) {
    planet.add(window.createAtmosphere(atmospheres[data.id], data.radius));
  }

  planet.userData = { ...data, index };
  scene.add(planet);
  planetMeshes.push(planet);
  planetDataMap[data.id] = planet;

  if (data.distance > 0) {
    const points = Array.from({ length: 256 }, (_, i) =>
      orbitPoint(data.id, data.distance, (i / 256) * Math.PI * 2, new THREE.Vector3()));
    scene.add(new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints(points),
      new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.18, depthWrite: false })
    ));
  }
});

const $ = id => document.getElementById(id);
const hoverLabel = $('hover-label');
const infoPanel = $('info-panel');
const planetPreview = $('planet-preview');
const loading = $('loading');

const raycaster = new THREE.Raycaster();
const mouse = new THREE.Vector2();
const previousPosition = new THREE.Vector3();
let selectedPlanet = null;
let pointerStart = null;

function pickPlanet(event) {
  mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
  mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;
  raycaster.setFromCamera(mouse, camera);
  const hit = raycaster.intersectObjects(planetMeshes)[0];
  return hit ? hit.object.userData : null;
}

function onPointerMove(event) {
  const data = pickPlanet(event);
  canvas.style.cursor = data ? 'pointer' : 'default';
  hoverLabel.classList.toggle('visible', !!data);
  if (data) {
    hoverLabel.textContent = data.name;
    hoverLabel.style.left = `${event.clientX}px`;
    hoverLabel.style.top = `${event.clientY}px`;
  }
}

function showPlanetInfo(data) {
  const [radius, distance, period] = facts[data.id];
  const format = n => n.toLocaleString('ru-RU');

  $('object-index').textContent = `0${data.index + 1}`;
  $('object-name').textContent = data.name;
  $('object-type').textContent = data.type;

  const texture = window.textures[data.id];
  planetPreview.style.backgroundImage = texture ? `url(${texture.image.toDataURL()})` : '';
  planetPreview.className = 'planet-preview' + (data.id === 'sun' ? ' sun' : '');

  $('object-stats').innerHTML = `
    <dt>Радиус</dt><dd>${format(radius)} км</dd>
    <dt>Температура</dt><dd>${data.temperature}</dd>
    ${period ? `
    <dt>Расстояние от Солнца</dt><dd>${format(distance)} млн км</dd>
    <dt>Период орбиты</dt><dd>${format(period)} земных дней</dd>` : ''}
  `;

  $('object-description').textContent = data.description;
  $('object-fact').textContent = data.fact;

  infoPanel.removeAttribute('inert');
  infoPanel.setAttribute('aria-hidden', 'false');
  infoPanel.classList.add('open');
}

function closeInfoPanel() {
  infoPanel.classList.remove('open');
  infoPanel.setAttribute('aria-hidden', 'true');
  infoPanel.setAttribute('inert', '');
  selectedPlanet = null;
  controls.minDistance = 60;
  controls.target.set(0, 0, 0);
}

canvas.addEventListener('pointermove', onPointerMove);
canvas.addEventListener('pointerdown', e => {
  pointerStart = { x: e.clientX, y: e.clientY };
});
canvas.addEventListener('pointerup', e => {
  // вращение камеры не считается кликом
  if (!pointerStart || Math.hypot(e.clientX - pointerStart.x, e.clientY - pointerStart.y) > 5) return;
  const data = pickPlanet(e);
  if (data) {
    selectedPlanet = data;
    controls.minDistance = data.radius * 5; // можно приблизиться и рассмотреть
    showPlanetInfo(data);
  }
});
$('close-panel').addEventListener('click', closeInfoPanel);
window.addEventListener('keydown', e => {
  if (e.key === 'Escape') closeInfoPanel();
});
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

const clock = new THREE.Clock();
let elapsed = 0;
function animate() {
  requestAnimationFrame(animate);
  const delta = Math.min(clock.getDelta(), 0.1);
  elapsed += delta;
  const days = startDays + elapsed * DAYS_PER_SECOND;

  sunMaterial.uniforms.time.value = elapsed;
  corona.material.uniforms.time.value = elapsed;

  planetMeshes.forEach(planet => {
    const data = planet.userData;
    if (data.distance > 0) {
      orbitPoint(data.id, data.distance, eccentricAnomaly(data.id, days), planet.position);
    }
    planet.rotation.y += delta * (data.id === 'sun' ? 0.1 : data.id === 'venus' ? -0.15 : 0.4);
  });
  clouds.rotation.y += delta * 0.08;

  // Луна: период 27,3 дня, всегда повёрнута к Земле одной стороной
  const earth = planetDataMap.earth.position;
  const moonAngle = (days / 27.32) * Math.PI * 2;
  moon.position.set(
    earth.x + Math.cos(moonAngle) * 7,
    earth.y + Math.sin(moonAngle) * 0.6,
    earth.z - Math.sin(moonAngle) * 7
  );
  moon.rotation.y = moonAngle;

  if (selectedPlanet) {
    // камера летит вместе с планетой
    previousPosition.copy(controls.target);
    controls.target.copy(planetDataMap[selectedPlanet.id].position);
    camera.position.add(previousPosition.sub(controls.target).negate());
  }
  controls.update();
  corona.quaternion.copy(camera.quaternion);
  renderer.render(scene, camera);
}

loading.classList.add('done');
setTimeout(() => { loading.style.display = 'none'; }, 1000);
animate();
