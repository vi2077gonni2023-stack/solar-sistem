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

scene.add(new THREE.AmbientLight(0x404040, 1.5));
scene.add(new THREE.PointLight(0xffffff, 4, 0, 1));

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

const definitions = window.definitions;
const planetMeshes = [];
const planetDataMap = {};

definitions.forEach((data, index) => {
  const geometry = new THREE.SphereGeometry(data.radius, 32, 32);
  let material;

  if (data.id === 'sun') {
    material = new THREE.MeshBasicMaterial({ color: data.color });
  } else {
    window.textures[data.id] = window.createSurface(data.color, data.id);
    material = new THREE.MeshStandardMaterial({ map: window.textures[data.id], roughness: 0.7, metalness: 0.1 });
  }

  const planet = new THREE.Mesh(geometry, material);

  if (data.id === 'sun') {
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: window.createGlowTexture(),
      blending: THREE.AdditiveBlending,
      depthWrite: false
    }));
    glow.scale.set(44, 44, 1);
    planet.add(glow);
  }
  if (data.id === 'jupiter') planet.add(window.createRing(10, 12, data.color, 0.2));
  if (data.id === 'saturn') {
    planet.add(window.createRing(8.5, 16, data.color));
    planet.rotation.x = 0.45; // наклон оси
  }
  if (['earth', 'mars', 'venus'].includes(data.id)) {
    planet.add(window.createAtmosphere(data.color, data.radius));
  }

  planet.position.set(data.distance, 0, 0);
  planet.userData = { ...data, index };
  scene.add(planet);
  planetMeshes.push(planet);
  planetDataMap[data.id] = planet;

  if (data.distance > 0) {
    const orbit = new THREE.Mesh(
      new THREE.RingGeometry(data.distance - 0.2, data.distance + 0.2, 128),
      new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, transparent: true, opacity: 0.12 })
    );
    orbit.rotation.x = Math.PI / 2;
    scene.add(orbit);
  }
});

const $ = id => document.getElementById(id);
const hoverLabel = $('hover-label');
const infoPanel = $('info-panel');
const planetPreview = $('planet-preview');
const loading = $('loading');

const raycaster = new THREE.Raycaster();
const mouse = new THREE.Vector2();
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
let time = 0;
function animate() {
  requestAnimationFrame(animate);
  time += clock.getDelta() * 30; // скорость орбит: больше число - быстрее

  planetMeshes.forEach(planet => {
    const data = planet.userData;
    if (data.id === 'sun') {
      planet.rotation.y += 0.002;
      return;
    }
    const angle = time * data.speed;
    planet.position.x = Math.cos(angle) * data.distance;
    planet.position.z = Math.sin(angle) * data.distance;
    planet.rotation.y += data.id === 'venus' ? -0.01 : 0.01;
  });

  if (selectedPlanet) controls.target.copy(planetDataMap[selectedPlanet.id].position);
  controls.update();
  renderer.render(scene, camera);
}

loading.classList.add('done');
setTimeout(() => { loading.style.display = 'none'; }, 1000);
animate();
