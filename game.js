import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const $ = (id) => document.getElementById(id);
const stage = $('stage');
const statusEl = $('status');
const loadingEl = $('loading');

if (!stage || !loadingEl) {
  throw new Error('Game HTML is missing #stage or #loading.');
}

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x111a29);
scene.fog = new THREE.Fog(0x111a29, 16, 42);

const camera = new THREE.PerspectiveCamera(43, innerWidth / innerHeight, 0.1, 100);
camera.position.set(0, 6.4, 13.8);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
stage.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xb9d7ff, 0x20202b, 2));
const keyLight = new THREE.DirectionalLight(0xffffff, 3.2);
keyLight.position.set(-5, 10, 7);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(1024, 1024);
scene.add(keyLight);
const redLight = new THREE.PointLight(0xff334f, 65, 20);
redLight.position.set(5, 5, -3);
scene.add(redLight);
const blueLight = new THREE.PointLight(0x168bff, 55, 20);
blueLight.position.set(-5, 5, 3);
scene.add(blueLight);

const ground = new THREE.Mesh(
  new THREE.CircleGeometry(18, 64),
  new THREE.MeshStandardMaterial({ color: 0x101723, roughness: 0.92 })
);
ground.rotation.x = -Math.PI / 2;
ground.position.y = -0.08;
ground.receiveShadow = true;
scene.add(ground);

function makeOctagon() {
  const group = new THREE.Group();
  const radius = 5.3;
  const points = [];
  for (let i = 0; i < 8; i++) {
    const a = Math.PI / 8 + i * Math.PI * 2 / 8;
    points.push(new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius));
  }
  const shape = new THREE.Shape();
  shape.moveTo(points[0].x, points[0].z);
  for (let i = 1; i < points.length; i++) shape.lineTo(points[i].x, points[i].z);
  shape.closePath();
  const mat = new THREE.MeshStandardMaterial({ color: 0x303b4a, roughness: 0.8 });
  const matFloor = new THREE.Mesh(new THREE.ShapeGeometry(shape), mat);
  matFloor.rotation.x = -Math.PI / 2;
  matFloor.position.y = 0.02;
  matFloor.receiveShadow = true;
  group.add(matFloor);

  const edgePoints = [...points, points[0]].map(p => new THREE.Vector3(p.x, 0.05, p.z));
  const edgeGeo = new THREE.BufferGeometry().setFromPoints(edgePoints);
  group.add(new THREE.Line(edgeGeo, new THREE.LineBasicMaterial({ color: 0xe7edf5 })));

  for (let y = 0.4; y <= 2.6; y += 0.55) {
    const vertices = [];
    for (let i = 0; i < 8; i++) {
      const p = points[i], q = points[(i + 1) % 8];
      vertices.push(p.x, y, p.z, q.x, y, q.z);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    group.add(new THREE.LineSegments(geo, new THREE.LineBasicMaterial({
      color: y > 2.5 ? 0xff465e : 0x8793a5,
      transparent: true,
      opacity: 0.72
    })));
  }
  const postMat = new THREE.MeshStandardMaterial({ color: 0xd6dce5, metalness: 0.35, roughness: 0.45 });
  for (const p of points) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 2.75, 8), postMat);
    post.position.set(p.x, 1.35, p.z);
    post.castShadow = true;
    group.add(post);
  }
  const center = new THREE.Mesh(new THREE.CircleGeometry(1.15, 48), new THREE.MeshBasicMaterial({ color: 0x19283b }));
  center.rotation.x = -Math.PI / 2;
  center.position.y = 0.035;
  group.add(center);
  return group;
}
scene.add(makeOctagon());

const stands = new THREE.Group();
for (let row = 0; row < 4; row++) {
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(7.1 + row * 0.75, 0.18, 6, 80),
    new THREE.MeshStandardMaterial({ color: row % 2 ? 0x263449 : 0x172337, roughness: 0.9 })
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 1.1 + row * 0.55;
  stands.add(ring);
}
scene.add(stands);
for (let i = 0; i < 16; i++) {
  const a = i * Math.PI / 8;
  const light = new THREE.SpotLight(i % 2 ? 0x4c8fff : 0xff465e, 32, 18, Math.PI / 7, 0.5, 1.4);
  light.position.set(Math.cos(a) * 9, 7, Math.sin(a) * 9);
  light.target.position.set(0, 0, 0);
  scene.add(light, light.target);
}

const loader = new GLTFLoader();
let player = null;
let opponent = null;
let playerHealth = 100;
let opponentHealth = 100;
let stamina = 100;
let seconds = 180;
let paused = false;
let slowUntil = 0;
let actionCooldown = 0;
let timerAccumulator = 0;
const keys = { forward: false, back: false, left: false, right: false };

function setStatus(message) {
  if (statusEl) statusEl.textContent = message;
}
function showMessage(message) {
  const el = $('centerMessage');
  if (!el) return;
  el.textContent = message;
  el.classList.remove('show');
  void el.offsetWidth;
  el.classList.add('show');
}
function groundShadow(x, z, color) {
  const mesh = new THREE.Mesh(
    new THREE.CircleGeometry(0.72, 32),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.23 })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, 0.045, z);
  scene.add(mesh);
}
function makeFallbackFighter(color, x, z, rotation) {
  const group = new THREE.Group();
  const outfit = new THREE.MeshStandardMaterial({ color, roughness: 0.55 });
  const skin = new THREE.MeshStandardMaterial({ color: 0xb98262, roughness: 0.8 });
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.38, 0.8, 6, 12), outfit);
  torso.position.y = 1.25;
  torso.castShadow = true;
  group.add(torso);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.25, 16, 12), skin);
  head.position.y = 2.02;
  head.castShadow = true;
  group.add(head);
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.58, 5, 10), skin);
    arm.position.set(side * 0.52, 1.42, 0.02);
    arm.rotation.z = side * 0.28;
    group.add(arm);
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.65, 5, 10), outfit);
    leg.position.set(side * 0.2, 0.48, 0);
    group.add(leg);
  }
  group.position.set(x, 0, z);
  group.rotation.y = rotation;
  group.userData.fallback = true;
  group.traverse(o => { if (o.isMesh) o.castShadow = true; });
  scene.add(group);
  groundShadow(x, z, color);
  return group;
}
function fitModel(root, targetHeight = 2.25) {
  const bounds = new THREE.Box3().setFromObject(root);
  const size = bounds.getSize(new THREE.Vector3());
  if (size.y > 0) {
    root.scale.setScalar(targetHeight / size.y);
    const scaledBounds = new THREE.Box3().setFromObject(root);
    root.position.y -= scaledBounds.min.y;
  }
  root.traverse(o => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
      if (o.material) o.material.side = THREE.DoubleSide;
    }
  });
}
function loadGLB(url) {
  return new Promise((resolve, reject) => loader.load(url, resolve, undefined, reject));
}

async function init() {
  // Use a URL relative to this game.js file. This works on GitHub Pages even
  // when the repository name contains hyphens or ends with a hyphen.
  const fighterUrl = new URL('./assets/fighter.glb', import.meta.url).href;
  setStatus('Loading your fighter model…');
  try {
    const gltf = await loadGLB(fighterUrl);
    player = gltf.scene;
    fitModel(player, 2.25);
    player.position.set(-1.5, 0, 1);
    player.rotation.y = Math.PI * 0.18;
    scene.add(player);

    // Clone the loaded model for the opposing corner.
    opponent = player.clone(true);
    opponent.traverse(o => {
      if (o.isMesh && o.material) {
        o.material = Array.isArray(o.material)
          ? o.material.map(m => m.clone())
          : o.material.clone();
        const materials = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of materials) if (m.color) m.color.lerp(new THREE.Color(0x9e2637), 0.28);
      }
    });
    opponent.position.set(1.5, 0, -1);
    opponent.rotation.y = Math.PI * 1.18;
    scene.add(opponent);
    groundShadow(-1.5, 1, 0x168bff);
    groundShadow(1.5, -1, 0xff465e);
    setStatus('Your fighter loaded. Fight ready!');
  } catch (error) {
    console.error('Could not load assets/fighter.glb:', fighterUrl, error);
    setStatus('fighter.glb not found or could not load. Showing temporary fighters.');
    player = makeFallbackFighter(0x176eb5, -1.5, 1, Math.PI * 0.18);
    opponent = makeFallbackFighter(0x9d263a, 1.5, -1, Math.PI * 1.18);
  } finally {
    // Never leave the page stuck on the loading overlay if a model is missing.
    loadingEl.classList.add('hidden');
    showMessage('FIGHT!');
  }
}

function setHealth(who, value) {
  if (who === 'player') {
    playerHealth = Math.max(0, value);
    if ($('playerHealth')) $('playerHealth').style.width = playerHealth + '%';
    if ($('playerHealthText')) $('playerHealthText').textContent = Math.round(playerHealth);
  } else {
    opponentHealth = Math.max(0, value);
    if ($('opponentHealth')) $('opponentHealth').style.width = opponentHealth + '%';
    if ($('opponentHealthText')) $('opponentHealthText').textContent = Math.round(opponentHealth);
  }
}
function performAction(action) {
  if (paused || !player || !opponent || performance.now() < actionCooldown) return;
  actionCooldown = performance.now() + 380;
  const cost = action === 'kick' ? 18 : action === 'punch' ? 10 : action === 'dodge' ? 14 : 4;
  stamina = Math.max(0, stamina - cost);
  if ($('playerStamina')) $('playerStamina').textContent = Math.round(stamina);
  if (action === 'block') { showMessage('GUARD'); return; }
  if (action === 'dodge') {
    player.position.x -= 0.35;
    setTimeout(() => { if (player) player.position.x += 0.35; }, 220);
    showMessage('DODGE');
    return;
  }
  showMessage(action === 'kick' ? 'KICK!' : 'PUNCH!');
  const direction = player.position.x < opponent.position.x ? 1 : -1;
  player.position.x += direction * 0.22;
  setTimeout(() => { if (player) player.position.x -= direction * 0.22; }, 160);
  setHealth('opponent', opponentHealth - (action === 'kick' ? 9 : 6));
  slowUntil = performance.now() + 520;
  const oldX = opponent.position.x;
  opponent.position.x += direction * 0.18;
  setTimeout(() => { if (opponent) opponent.position.x = oldX; }, 180);
  if (opponentHealth <= 0) showMessage('PLAYER WINS');
  else if (opponentHealth < 45) showMessage('KNOCKDOWN!');
}

document.querySelectorAll('[data-action]').forEach(button => {
  button.addEventListener('pointerdown', event => {
    event.preventDefault();
    performAction(button.dataset.action);
  });
});
document.querySelectorAll('[data-move]').forEach(button => {
  const direction = button.dataset.move;
  const stop = () => { keys[direction] = false; };
  button.addEventListener('pointerdown', event => {
    event.preventDefault();
    keys[direction] = true;
    if (button.setPointerCapture) button.setPointerCapture(event.pointerId);
  });
  button.addEventListener('pointerup', stop);
  button.addEventListener('pointercancel', stop);
  button.addEventListener('lostpointercapture', stop);
});

if ($('pauseBtn')) $('pauseBtn').onclick = () => {
  paused = true;
  if ($('pausePanel')) $('pausePanel').classList.remove('hidden');
};
if ($('resumeBtn')) $('resumeBtn').onclick = () => {
  paused = false;
  if ($('pausePanel')) $('pausePanel').classList.add('hidden');
};
function restart() {
  playerHealth = 100;
  opponentHealth = 100;
  stamina = 100;
  seconds = 180;
  timerAccumulator = 0;
  setHealth('player', 100);
  setHealth('opponent', 100);
  if ($('playerStamina')) $('playerStamina').textContent = '100';
  if (player) player.position.set(-1.5, 0, 1);
  if (opponent) opponent.position.set(1.5, 0, -1);
  if ($('timer')) $('timer').textContent = '03:00';
  showMessage('FIGHT!');
}
if ($('resetBtn')) $('resetBtn').onclick = restart;
if ($('modalResetBtn')) $('modalResetBtn').onclick = () => {
  restart();
  paused = false;
  if ($('pausePanel')) $('pausePanel').classList.add('hidden');
};

let lastTime = performance.now();
function animate(now) {
  requestAnimationFrame(animate);
  const raw = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;
  const dt = paused ? 0 : raw * (now < slowUntil ? 0.28 : 1);
  if (!paused && player) {
    const speed = 2.15 * dt;
    if (keys.forward) player.position.z -= speed;
    if (keys.back) player.position.z += speed;
    if (keys.left) player.position.x -= speed;
    if (keys.right) player.position.x += speed;
    player.position.x = THREE.MathUtils.clamp(player.position.x, -4.2, 4.2);
    player.position.z = THREE.MathUtils.clamp(player.position.z, -3.8, 3.8);
    if (opponent) {
      const dx = player.position.x - opponent.position.x;
      const dz = player.position.z - opponent.position.z;
      const distance = Math.hypot(dx, dz);
      if (distance > 2.2) {
        opponent.position.x += dx / distance * dt * 0.45;
        opponent.position.z += dz / distance * dt * 0.45;
      }
    }
    timerAccumulator += raw;
    if (timerAccumulator >= 1) {
      seconds = Math.max(0, seconds - 1);
      timerAccumulator -= 1;
      if ($('timer')) $('timer').textContent = String(Math.floor(seconds / 60)).padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0');
    }
  }
  renderer.render(scene, camera);
}

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});
requestAnimationFrame(animate);
init().catch(error => {
  console.error('Game initialization failed:', error);
  setStatus('Game initialization error. Check browser console and network.');
  loadingEl.classList.add('hidden');
});
