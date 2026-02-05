import * as THREE from 'https://esm.sh/three@0.160.0';
import { PointerLockControls } from 'https://esm.sh/three@0.160.0/examples/jsm/controls/PointerLockControls.js';

const WORLD_SIZE = 220;
const GRAVITY = 30;
const PLAYER_HEIGHT = 1.75;
const PLAYER_RADIUS = 0.35;

const weaponDefs = [
  { key: '1', name: 'Pistol', magSize: 12, reserve: 84, rpm: 320, damage: 30, range: 90, spread: 0.012, reload: 1.2, mode: 'SEMI', pellets: 1, recoil: 0.012 },
  { key: '2', name: 'AR-4', magSize: 30, reserve: 180, rpm: 740, damage: 22, range: 110, spread: 0.017, reload: 1.9, mode: 'AUTO', pellets: 1, recoil: 0.019 },
  { key: '3', name: 'SMG', magSize: 36, reserve: 216, rpm: 920, damage: 16, range: 70, spread: 0.022, reload: 1.8, mode: 'AUTO', pellets: 1, recoil: 0.018 },
  { key: '4', name: 'Shotgun', magSize: 8, reserve: 64, rpm: 85, damage: 12, range: 45, spread: 0.09, reload: 2.4, mode: 'PUMP', pellets: 8, recoil: 0.038 },
  { key: '5', name: 'Sniper', magSize: 5, reserve: 30, rpm: 48, damage: 140, range: 170, spread: 0.005, reload: 2.5, mode: 'BOLT', pellets: 1, recoil: 0.05 },
  { key: '6', name: 'Machete', magSize: 1, reserve: 0, rpm: 80, damage: 60, range: 2.8, spread: 0.1, reload: 0, mode: 'MELEE', pellets: 1, recoil: 0.01 }
];

const state = {
  keys: new Set(),
  canShoot: true,
  mouseDown: false,
  aiming: false,
  player: {
    velocity: new THREE.Vector3(),
    onGround: true,
    health: 100,
    armor: 60,
    credits: 0,
    score: 0,
    damageLevel: 1
  },
  wave: 1,
  livingZombies: [],
  obstacles: [],
  pickups: [],
  sounds: new Map(),
  lastStep: 0,
  gameOver: false
};

const menu = document.getElementById('menu');
const hud = document.getElementById('hud');
const startButton = document.getElementById('startButton');
const waveLabel = document.getElementById('wave');
const scoreLabel = document.getElementById('score');
const message = document.getElementById('message');
const healthFill = document.getElementById('healthFill');
const armorFill = document.getElementById('armorFill');
const weaponName = document.getElementById('weaponName');
const ammo = document.getElementById('ammo');
const fireMode = document.getElementById('fireMode');
const creditsLabel = document.getElementById('credits');
const damageLevelLabel = document.getElementById('damageLevel');
const hitMarker = document.getElementById('hitMarker');
const minimap = document.getElementById('minimap');
const minimapCtx = minimap.getContext('2d');

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.shadowMap.enabled = true;
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x91c5e8);
scene.fog = new THREE.Fog(0x91c5e8, 50, 240);

const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 260);
camera.position.set(0, PLAYER_HEIGHT, 8);

const controls = new PointerLockControls(camera, document.body);
scene.add(controls.getObject());

const hemi = new THREE.HemisphereLight(0xe8f6ff, 0x4b4539, 0.95);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 1.25);
sun.position.set(-40, 80, 18);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 250;
sun.shadow.camera.left = -100;
sun.shadow.camera.right = 100;
sun.shadow.camera.top = 100;
sun.shadow.camera.bottom = -100;
scene.add(sun);

const floorMat = new THREE.MeshStandardMaterial({ color: 0x819b70, roughness: 0.9 });
const floor = new THREE.Mesh(new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE), floorMat);
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);

const roadMat = new THREE.MeshStandardMaterial({ color: 0x484848, roughness: 0.85 });
const road = new THREE.Mesh(new THREE.PlaneGeometry(24, WORLD_SIZE), roadMat);
road.rotation.x = -Math.PI / 2;
road.position.y = 0.02;
road.receiveShadow = true;
scene.add(road);

const buildingGeo = new THREE.BoxGeometry(1, 1, 1);
for (let i = 0; i < 46; i++) {
  const w = 6 + Math.random() * 12;
  const d = 6 + Math.random() * 12;
  const h = 8 + Math.random() * 30;
  const x = (Math.random() - 0.5) * WORLD_SIZE * 0.88;
  const z = (Math.random() - 0.5) * WORLD_SIZE * 0.88;
  if (Math.abs(x) < 16) continue;
  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color().setHSL(0.05 + Math.random() * 0.08, 0.08, 0.25 + Math.random() * 0.15),
    roughness: 0.95,
    metalness: 0.05
  });
  const m = new THREE.Mesh(buildingGeo, mat);
  m.scale.set(w, h, d);
  m.position.set(x, h / 2, z);
  m.castShadow = true;
  m.receiveShadow = true;
  scene.add(m);
  state.obstacles.push({ min: new THREE.Vector3(x - w / 2, 0, z - d / 2), max: new THREE.Vector3(x + w / 2, h, z + d / 2) });
}

const barrelGeo = new THREE.CylinderGeometry(0.55, 0.6, 1.2, 16);
for (let i = 0; i < 60; i++) {
  const x = (Math.random() - 0.5) * WORLD_SIZE * 0.8;
  const z = (Math.random() - 0.5) * WORLD_SIZE * 0.8;
  const barrel = new THREE.Mesh(barrelGeo, new THREE.MeshStandardMaterial({ color: 0x883b29, metalness: 0.4, roughness: 0.65 }));
  barrel.position.set(x, 0.6, z);
  barrel.castShadow = true;
  scene.add(barrel);
  state.obstacles.push({ min: new THREE.Vector3(x - 0.6, 0, z - 0.6), max: new THREE.Vector3(x + 0.6, 1.2, z + 0.6) });
}

const reticleLight = new THREE.PointLight(0xffe2bf, 0, 4);
camera.add(reticleLight);

const weaponStates = weaponDefs.map((w) => ({ ...w, inMag: w.magSize }));
let activeWeapon = 0;
let shootingCooldown = 0;
let reloading = false;

function makeZombie(type) {
  const g = new THREE.Group();
  const bodyColor = { slow: 0x86a081, runner: 0x8a7c5f, armored: 0x575f66, boss: 0x4e374f }[type];
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.45, 1.0, 5, 8), new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.95 }));
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.33, 12, 10), new THREE.MeshStandardMaterial({ color: 0x9b8f78 }));
  head.position.y = 1.15;
  const eye = new THREE.PointLight(0xff5050, 0.65, 3);
  eye.position.y = 1.1;
  g.add(body, head, eye);
  g.castShadow = true;
  g.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });

  const base = {
    slow: { speed: 1.35, health: 80, damage: 8, reward: 35, scale: 1, cooldown: 1.1 },
    runner: { speed: 2.45, health: 55, damage: 11, reward: 45, scale: 0.92, cooldown: 0.8 },
    armored: { speed: 1.15, health: 170, damage: 13, reward: 70, scale: 1.1, cooldown: 1.2 },
    boss: { speed: 1.6, health: 420, damage: 22, reward: 240, scale: 1.65, cooldown: 0.65 }
  }[type];

  g.scale.setScalar(base.scale);
  scene.add(g);

  return {
    mesh: g,
    type,
    health: base.health + state.wave * (type === 'boss' ? 14 : 6),
    speed: base.speed + state.wave * 0.03,
    damage: base.damage + state.wave * 0.4,
    reward: base.reward,
    attackCooldown: base.cooldown,
    attackTimer: Math.random(),
    ragdollTime: 0,
    dead: false
  };
}

function spawnWave() {
  const count = 7 + state.wave * 3;
  for (let i = 0; i < count; i++) {
    const roll = Math.random();
    let type = 'slow';
    if (state.wave > 2 && roll > 0.55) type = 'runner';
    if (state.wave > 4 && roll > 0.78) type = 'armored';
    if (state.wave % 5 === 0 && i === count - 1) type = 'boss';
    const z = makeZombie(type);
    const edge = Math.random() > 0.5 ? 1 : -1;
    z.mesh.position.set((Math.random() - 0.5) * WORLD_SIZE * 0.85, 1, edge * (90 + Math.random() * 16));
    state.livingZombies.push(z);
  }
  waveLabel.textContent = `Wave ${state.wave}`;
  flashMessage(`Wave ${state.wave} incoming!`);
}

function flashMessage(text, time = 1800) {
  message.textContent = text;
  message.style.opacity = 1;
  setTimeout(() => {
    message.style.opacity = 0;
  }, time);
}

function playTone(f, duration = 0.08, type = 'square', gain = 0.03) {
  const ctx = window.__audioCtx || (window.__audioCtx = new AudioContext());
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.value = f;
  g.gain.value = gain;
  o.connect(g).connect(ctx.destination);
  o.start();
  o.stop(ctx.currentTime + duration);
}

function setWeapon(index) {
  if (index < 0 || index >= weaponStates.length) return;
  activeWeapon = index;
  const w = weaponStates[activeWeapon];
  weaponName.textContent = w.name;
  fireMode.textContent = w.mode;
  updateAmmo();
}

function updateAmmo() {
  const w = weaponStates[activeWeapon];
  ammo.textContent = w.mode === 'MELEE' ? '∞' : `${w.inMag} / ${w.reserve}`;
}

function attemptReload() {
  const w = weaponStates[activeWeapon];
  if (reloading || w.mode === 'MELEE') return;
  if (w.inMag >= w.magSize || w.reserve <= 0) return;
  reloading = true;
  flashMessage('Reloading...');
  playTone(180, 0.12, 'triangle');
  setTimeout(() => {
    const need = w.magSize - w.inMag;
    const load = Math.min(need, w.reserve);
    w.inMag += load;
    w.reserve -= load;
    reloading = false;
    updateAmmo();
  }, w.reload * 1000);
}

function raycastShot(range, spread) {
  const dir = new THREE.Vector3();
  camera.getWorldDirection(dir);
  dir.x += (Math.random() - 0.5) * spread;
  dir.y += (Math.random() - 0.5) * spread;
  dir.z += (Math.random() - 0.5) * spread;
  dir.normalize();

  let closest = null;
  let bestD = range;

  for (const zombie of state.livingZombies) {
    if (zombie.dead) continue;
    const to = zombie.mesh.position.clone().add(new THREE.Vector3(0, 1, 0)).sub(camera.position);
    const proj = to.dot(dir);
    if (proj < 0 || proj > range) continue;
    const point = camera.position.clone().addScaledVector(dir, proj);
    const d = point.distanceTo(zombie.mesh.position.clone().add(new THREE.Vector3(0, 1, 0)));
    if (d < 0.9 * zombie.mesh.scale.x && proj < bestD) {
      bestD = proj;
      closest = zombie;
    }
  }
  return closest;
}

function fireWeapon() {
  const w = weaponStates[activeWeapon];
  if (reloading || shootingCooldown > 0) return;
  if (w.mode !== 'MELEE' && w.inMag <= 0) {
    playTone(120, 0.05, 'sawtooth', 0.03);
    return;
  }

  if (w.mode !== 'MELEE') w.inMag -= 1;
  updateAmmo();
  shootingCooldown = 60 / w.rpm;
  reticleLight.intensity = 0.9;
  setTimeout(() => (reticleLight.intensity = 0), 30);
  playTone(140 + Math.random() * 60, 0.04, 'square', 0.045);

  const totalDamage = w.damage + (state.player.damageLevel - 1) * 25;
  for (let i = 0; i < w.pellets; i++) {
    const target = raycastShot(w.range, state.aiming ? w.spread * 0.4 : w.spread);
    if (!target) continue;
    const distFactor = 1 - Math.min(target.mesh.position.distanceTo(camera.position) / w.range, 0.85);
    const dmg = Math.max(1, totalDamage * (0.35 + distFactor));
    target.health -= dmg;
    target.mesh.position.addScaledVector(camera.getWorldDirection(new THREE.Vector3()), 0.06);
    showHitMarker();
    if (target.health <= 0 && !target.dead) {
      killZombie(target);
    }
  }

  if (w.mode !== 'MELEE') {
    camera.rotation.x = Math.min(camera.rotation.x + w.recoil, 1.2);
  }
}

function showHitMarker() {
  hitMarker.classList.remove('hidden');
  setTimeout(() => hitMarker.classList.add('hidden'), 55);
}

function killZombie(zombie) {
  zombie.dead = true;
  zombie.ragdollTime = 2.2;
  zombie.mesh.rotation.z = (Math.random() - 0.5) * 1.2;
  state.player.score += zombie.reward;
  state.player.credits += zombie.reward;
  scoreLabel.textContent = `Score: ${state.player.score}`;
  creditsLabel.textContent = state.player.credits;
  maybeDropPickup(zombie.mesh.position);
  playTone(260, 0.05, 'triangle', 0.03);
}

function maybeDropPickup(position) {
  if (Math.random() > 0.35) return;
  const kind = Math.random() > 0.45 ? 'ammo' : 'med';
  const mesh = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.35, 0),
    new THREE.MeshStandardMaterial({ color: kind === 'ammo' ? 0x50d8ff : 0x9bff88, emissive: kind === 'ammo' ? 0x102f38 : 0x14321a })
  );
  mesh.position.copy(position).setY(0.5);
  scene.add(mesh);
  state.pickups.push({ kind, mesh });
}

function takeDamage(amount) {
  let dmg = amount;
  if (state.player.armor > 0) {
    const absorb = Math.min(state.player.armor, dmg * 0.65);
    state.player.armor -= absorb;
    dmg -= absorb;
  }
  state.player.health -= dmg;
  if (state.player.health <= 0 && !state.gameOver) {
    state.player.health = 0;
    gameOver();
  }
  refreshHud();
}

function refreshHud() {
  healthFill.style.width = `${Math.max(0, state.player.health)}%`;
  armorFill.style.width = `${Math.max(0, state.player.armor)}%`;
  creditsLabel.textContent = state.player.credits;
  damageLevelLabel.textContent = state.player.damageLevel;
}

function upgradeDamage() {
  const cost = state.player.damageLevel * 200;
  if (state.player.credits < cost) {
    flashMessage(`Need ${cost} credits.`);
    return;
  }
  state.player.credits -= cost;
  state.player.damageLevel += 1;
  playTone(420, 0.1, 'sine', 0.03);
  refreshHud();
}

function interactPickup() {
  for (let i = state.pickups.length - 1; i >= 0; i--) {
    const p = state.pickups[i];
    if (p.mesh.position.distanceTo(camera.position) < 2.4) {
      if (p.kind === 'med') {
        state.player.health = Math.min(100, state.player.health + 35);
        state.player.armor = Math.min(100, state.player.armor + 15);
        flashMessage('Medical kit applied');
      } else {
        for (const w of weaponStates) {
          if (w.reserve > 0) w.reserve += Math.floor(w.magSize * 0.75);
        }
        flashMessage('Ammo cache collected');
      }
      scene.remove(p.mesh);
      state.pickups.splice(i, 1);
      refreshHud();
      updateAmmo();
      playTone(520, 0.07, 'sine', 0.04);
      break;
    }
  }
}

function gameOver() {
  state.gameOver = true;
  controls.unlock();
  menu.classList.add('visible');
  menu.querySelector('h1').textContent = 'Mission Failed';
  menu.querySelector('p').textContent = `You survived to wave ${state.wave}. Score ${state.player.score}.`;
}

function resolvePlayerCollision(nextPos) {
  for (const box of state.obstacles) {
    const closestX = Math.max(box.min.x, Math.min(nextPos.x, box.max.x));
    const closestZ = Math.max(box.min.z, Math.min(nextPos.z, box.max.z));
    const dx = nextPos.x - closestX;
    const dz = nextPos.z - closestZ;
    if (dx * dx + dz * dz < PLAYER_RADIUS * PLAYER_RADIUS && nextPos.y < box.max.y + PLAYER_HEIGHT) {
      return false;
    }
  }
  return Math.abs(nextPos.x) < WORLD_SIZE / 2 - 1 && Math.abs(nextPos.z) < WORLD_SIZE / 2 - 1;
}

function updateMinimap() {
  minimapCtx.clearRect(0, 0, minimap.width, minimap.height);
  minimapCtx.fillStyle = 'rgba(30, 45, 60, 0.5)';
  minimapCtx.fillRect(0, 0, minimap.width, minimap.height);
  const center = minimap.width / 2;
  const scale = 0.6;
  minimapCtx.fillStyle = '#77f5ff';
  minimapCtx.beginPath();
  minimapCtx.arc(center, center, 4, 0, Math.PI * 2);
  minimapCtx.fill();

  for (const z of state.livingZombies) {
    if (z.dead) continue;
    const dx = (z.mesh.position.x - camera.position.x) * scale;
    const dz = (z.mesh.position.z - camera.position.z) * scale;
    if (Math.abs(dx) > center || Math.abs(dz) > center) continue;
    minimapCtx.fillStyle = z.type === 'boss' ? '#ff40a3' : '#ff7154';
    minimapCtx.fillRect(center + dx - 2, center + dz - 2, 4, 4);
  }
}

function updatePlayer(delta) {
  if (!controls.isLocked || state.gameOver) return;
  const speed = state.keys.has('ShiftLeft') ? 8.7 : 5.2;
  const crouch = state.keys.has('KeyC');
  camera.position.y = THREE.MathUtils.lerp(camera.position.y, crouch ? 1.25 : PLAYER_HEIGHT, 10 * delta);

  const forward = new THREE.Vector3();
  camera.getWorldDirection(forward);
  forward.y = 0;
  forward.normalize();
  const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();

  const move = new THREE.Vector3();
  if (state.keys.has('KeyW')) move.add(forward);
  if (state.keys.has('KeyS')) move.sub(forward);
  if (state.keys.has('KeyA')) move.add(right);
  if (state.keys.has('KeyD')) move.sub(right);
  move.normalize();

  state.player.velocity.x = THREE.MathUtils.lerp(state.player.velocity.x, move.x * speed, 12 * delta);
  state.player.velocity.z = THREE.MathUtils.lerp(state.player.velocity.z, move.z * speed, 12 * delta);

  if (state.keys.has('Space') && state.player.onGround) {
    state.player.velocity.y = 10.5;
    state.player.onGround = false;
  }

  state.player.velocity.y -= GRAVITY * delta;

  const next = camera.position.clone().addScaledVector(state.player.velocity, delta);
  if (next.y <= (crouch ? 1.25 : PLAYER_HEIGHT)) {
    next.y = crouch ? 1.25 : PLAYER_HEIGHT;
    state.player.velocity.y = 0;
    state.player.onGround = true;
  }
  if (resolvePlayerCollision(next)) {
    camera.position.copy(next);
  } else {
    state.player.velocity.x *= -0.2;
    state.player.velocity.z *= -0.2;
  }

  if (move.lengthSq() > 0.1 && state.player.onGround && performance.now() - state.lastStep > 320) {
    state.lastStep = performance.now();
    playTone(80, 0.03, 'triangle', 0.014);
  }
}

function updateZombies(delta) {
  for (let i = state.livingZombies.length - 1; i >= 0; i--) {
    const z = state.livingZombies[i];
    if (z.dead) {
      z.ragdollTime -= delta;
      z.mesh.position.y = Math.max(0.15, z.mesh.position.y - delta * 1.2);
      if (z.ragdollTime <= 0) {
        scene.remove(z.mesh);
        state.livingZombies.splice(i, 1);
      }
      continue;
    }
    const toPlayer = camera.position.clone().sub(z.mesh.position);
    const dist = toPlayer.length();
    toPlayer.normalize();
    z.mesh.position.addScaledVector(toPlayer, z.speed * delta);
    z.mesh.lookAt(camera.position.x, z.mesh.position.y, camera.position.z);
    z.mesh.position.y = 1;

    z.attackTimer -= delta;
    if (dist < 1.7 && z.attackTimer <= 0) {
      z.attackTimer = z.attackCooldown;
      takeDamage(z.damage);
      playTone(95, 0.06, 'sawtooth', 0.04);
    }
  }

  if (!state.gameOver && state.livingZombies.length === 0) {
    state.wave += 1;
    state.player.health = Math.min(100, state.player.health + 20);
    state.player.armor = Math.min(100, state.player.armor + 25);
    refreshHud();
    spawnWave();
  }
}

function animate(time) {
  const delta = Math.min(0.033, (time - (animate.last || time)) / 1000);
  animate.last = time;

  shootingCooldown = Math.max(0, shootingCooldown - delta);
  if (state.mouseDown && controls.isLocked && !state.gameOver) {
    const mode = weaponStates[activeWeapon].mode;
    if (mode === 'AUTO') fireWeapon();
  }

  updatePlayer(delta);
  updateZombies(delta);
  for (const p of state.pickups) p.mesh.rotation.y += delta * 2;
  updateMinimap();

  renderer.render(scene, camera);
  requestAnimationFrame(animate);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

window.addEventListener('keydown', (e) => {
  state.keys.add(e.code);
  if (e.code === 'KeyR') attemptReload();
  if (e.code === 'KeyU') upgradeDamage();
  if (e.code === 'KeyF') interactPickup();
  const idx = weaponDefs.findIndex((w) => w.key === e.key);
  if (idx >= 0) setWeapon(idx);
});
window.addEventListener('keyup', (e) => state.keys.delete(e.code));

window.addEventListener('mousedown', (e) => {
  if (e.button === 0) {
    state.mouseDown = true;
    const mode = weaponStates[activeWeapon].mode;
    if (mode !== 'AUTO') fireWeapon();
  }
  if (e.button === 2) state.aiming = true;
});
window.addEventListener('mouseup', (e) => {
  if (e.button === 0) state.mouseDown = false;
  if (e.button === 2) state.aiming = false;
});
window.addEventListener('contextmenu', (e) => e.preventDefault());

startButton.addEventListener('click', () => {
  menu.classList.remove('visible');
  menu.classList.add('hidden');
  hud.classList.remove('hidden');
  controls.lock();
  flashMessage('Hold the line. Clear each wave.');
});

controls.addEventListener('unlock', () => {
  if (!state.gameOver) {
    menu.classList.add('visible');
    menu.classList.remove('hidden');
    hud.classList.add('hidden');
    menu.querySelector('h1').textContent = 'Paused';
    menu.querySelector('p').textContent = 'Click Start Mission to resume.';
  }
});
controls.addEventListener('lock', () => {
  menu.classList.remove('visible');
  menu.classList.add('hidden');
  hud.classList.remove('hidden');
});

setWeapon(0);
refreshHud();
spawnWave();
animate();
