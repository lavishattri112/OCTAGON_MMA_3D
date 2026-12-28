import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';
import { GLTFLoader } from 'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/controls/OrbitControls.js';

const stage = document.getElementById('stage');
const statusEl = document.getElementById('status');
const loadingEl = document.getElementById('loading');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x111a29);
scene.fog = new THREE.Fog(0x111a29, 16, 42);

const camera = new THREE.PerspectiveCamera(43, innerWidth / innerHeight, 0.1, 100);
camera.position.set(0, 6.4, 13.8);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.7));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
stage.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enablePan = false;
controls.enableZoom = false;
controls.minPolarAngle = Math.PI * 0.25;
controls.maxPolarAngle = Math.PI * 0.48;
controls.target.set(0, 1.1, 0);
controls.enabled = false;

scene.add(new THREE.HemisphereLight(0xb9d7ff, 0x20202b, 2.0));
const key = new THREE.DirectionalLight(0xffffff, 3.2);
key.position.set(-5, 10, 7); key.castShadow = true; key.shadow.mapSize.set(1024,1024); scene.add(key);
const redLight = new THREE.PointLight(0xff334f, 65, 20); redLight.position.set(5,5,-3); scene.add(redLight);
const blueLight = new THREE.PointLight(0x168bff, 55, 20); blueLight.position.set(-5,5,3); scene.add(blueLight);

const floor = new THREE.Mesh(new THREE.CircleGeometry(18, 64), new THREE.MeshStandardMaterial({color:0x101723, roughness:.92}));
floor.rotation.x = -Math.PI/2; floor.position.y = -0.08; floor.receiveShadow = true; scene.add(floor);

function makeOctagon(){
  const group = new THREE.Group();
  const radius = 5.3, sides = 8;
  const pts = [];
  for(let i=0;i<sides;i++){const a=Math.PI/8+i*Math.PI*2/sides;pts.push(new THREE.Vector3(Math.cos(a)*radius,0,Math.sin(a)*radius));}
  const shape = new THREE.Shape(); shape.moveTo(pts[0].x,pts[0].z); for(let i=1;i<pts.length;i++)shape.lineTo(pts[i].x,pts[i].z); shape.closePath();
  const mat = new THREE.MeshStandardMaterial({color:0x303b4a,roughness:.8});
  const geo = new THREE.ShapeGeometry(shape); const matFloor = new THREE.Mesh(geo,mat); matFloor.rotation.x=-Math.PI/2; matFloor.position.y=.02; matFloor.receiveShadow=true; group.add(matFloor);
  const edgeMat = new THREE.MeshStandardMaterial({color:0xd6dce5,metalness:.35,roughness:.45});
  const points = [...pts,pts[0]];
  const lineGeo = new THREE.BufferGeometry().setFromPoints(points.map(p=>new THREE.Vector3(p.x,.05,p.z)));
  group.add(new THREE.Line(lineGeo,new THREE.LineBasicMaterial({color:0xe7edf5})));
  for(let y=.4;y<=2.6;y+=.55){
    const verts=[]; for(let i=0;i<sides;i++){const p=pts[i],q=pts[(i+1)%sides];verts.push(p.x,y,p.z,q.x,y,q.z);}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));group.add(new THREE.LineSegments(g,new THREE.LineBasicMaterial({color:y===2.6?0xff465e:0x8793a5,transparent:true,opacity:.72})));
  }
  for(const p of pts){const post=new THREE.Mesh(new THREE.CylinderGeometry(.055,.07,2.75,8),edgeMat);post.position.set(p.x,1.35,p.z);post.castShadow=true;group.add(post);}
  const matCenter=new THREE.Mesh(new THREE.CircleGeometry(1.15,48),new THREE.MeshBasicMaterial({color:0x19283b}));matCenter.rotation.x=-Math.PI/2;matCenter.position.y=.035;group.add(matCenter);
  return group;
}
const octagon=makeOctagon();scene.add(octagon);

// Stadium seating, lights and simple crowd-like silhouettes.
const stands = new THREE.Group();
for(let row=0;row<4;row++){
  const ring=new THREE.Mesh(new THREE.TorusGeometry(7.1+row*.75,.18,6,80),new THREE.MeshStandardMaterial({color:row%2?0x263449:0x172337,roughness:.9}));
  ring.rotation.x=Math.PI/2;ring.position.y=1.1+row*.55;stands.add(ring);
}
scene.add(stands);
for(let i=0;i<16;i++){
  const a=i*Math.PI/8, light=new THREE.SpotLight(i%2?0x4c8fff:0xff465e,32,18,Math.PI/7,.5,1.4);
  light.position.set(Math.cos(a)*9,7,Math.sin(a)*9);light.target.position.set(0,0,0);scene.add(light,light.target);
}

const loader = new GLTFLoader();
let player=null, opponent=null, ringLoaded=false;
let playerHealth=100, opponentHealth=100, stamina=100, seconds=180, paused=false, slowUntil=0, actionCooldown=0;
const keys={forward:false,back:false,left:false,right:false};
const fighters=[];

function groundShadow(x,z,color){
  const m=new THREE.Mesh(new THREE.CircleGeometry(.72,32),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.23}));
  m.rotation.x=-Math.PI/2;m.position.set(x,.045,z);scene.add(m);return m;
}
function makeFallbackFighter(color,x,z,rot){
  const g=new THREE.Group();
  const mat=new THREE.MeshStandardMaterial({color,roughness:.55,metalness:.05});
  const skin=new THREE.MeshStandardMaterial({color:0xb98262,roughness:.8});
  const torso=new THREE.Mesh(new THREE.CapsuleGeometry(.38,.8,6,12),mat);torso.position.y=1.25;torso.castShadow=true;g.add(torso);
  const head=new THREE.Mesh(new THREE.SphereGeometry(.25,16,12),skin);head.position.y=2.02;head.castShadow=true;g.add(head);
  for(const side of [-1,1]){
    const arm=new THREE.Mesh(new THREE.CapsuleGeometry(.13,.58,5,10),skin);arm.position.set(side*.52,1.42,.02);arm.rotation.z=side*.28;g.add(arm);
    const leg=new THREE.Mesh(new THREE.CapsuleGeometry(.17,.65,5,10),mat);leg.position.set(side*.2,.48,0);g.add(leg);
  }
  g.position.set(x,0,z);g.rotation.y=rot;g.userData.fallback=true;scene.add(g);groundShadow(x,z,color);
  return g;
}
function fitModel(root, targetHeight=2.25){
  const box=new THREE.Box3().setFromObject(root), size=box.getSize(new THREE.Vector3());
  if(size.y>0){root.scale.setScalar(targetHeight/size.y);const b2=new THREE.Box3().setFromObject(root);root.position.y-=b2.min.y;}
  root.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;if(o.material){o.material.side=THREE.DoubleSide;}}});
}
function loadAsset(url){
  return new Promise((resolve,reject)=>loader.load(url,g=>resolve(g),undefined,e=>reject(e)));
}
async function init(){
  try{
    const ring=await loadAsset('assets/Ring.glb');
    ring.scene.scale.setScalar(1);
    const b=new THREE.Box3().setFromObject(ring.scene), sz=b.getSize(new THREE.Vector3());
    if(sz.x>0 && sz.z>0 && Math.max(sz.x,sz.z)<35){ring.scene.position.y-=b.min.y;ring.scene.position.y+=.03;scene.add(ring.scene);ringLoaded=true;}
    statusEl.textContent='Arena loaded. Loading player model…';
  }catch(e){statusEl.textContent='Using built-in octagon arena (Ring.glb could not load).';}

  try{
    const char=await loadAsset('assets/Character.glb');
    player=char.scene;fitModel(player,2.25);player.position.set(-1.5,0,1.0);player.rotation.y=Math.PI*.18;scene.add(player);
    const box=new THREE.Box3().setFromObject(player);statusEl.textContent='Character model loaded. Preparing opponent…';
    opponent=player.clone(true);
    opponent.traverse(o=>{if(o.isMesh && o.material){o.material=o.material.clone();o.material.color.lerp(new THREE.Color(0x9e2637),.28);}});
    opponent.position.set(1.5,0,-1.0);opponent.rotation.y=Math.PI*1.18;scene.add(opponent);
    groundShadow(-1.5,1,0x168bff);groundShadow(1.5,-1,0xff465e);
  }catch(e){
    statusEl.textContent='Character.glb could not load — showing demo fighters. Check asset filename and hosting.';
    player=makeFallbackFighter(0x176eb5,-1.5,1,Math.PI*.18);
    opponent=makeFallbackFighter(0x9d263a,1.5,-1,Math.PI*1.18);
  }
  loadingEl.classList.add('hidden');
  showMessage('FIGHT!');
  statusEl.textContent='Demo ready • use the controls to move and attack.';
}
function showMessage(text){const el=document.getElementById('centerMessage');el.textContent=text;el.classList.remove('show');void el.offsetWidth;el.classList.add('show');}
function setHealth(who,value){
  if(who==='player'){playerHealth=Math.max(0,value);document.getElementById('playerHealth').style.width=playerHealth+'%';document.getElementById('playerHealthText').textContent=Math.round(playerHealth);}
  else{opponentHealth=Math.max(0,value);document.getElementById('opponentHealth').style.width=opponentHealth+'%';document.getElementById('opponentHealthText').textContent=Math.round(opponentHealth);}
}
function performAction(action){
  if(paused||!player||!opponent||performance.now()<actionCooldown)return;
  actionCooldown=performance.now()+380;
  const cost=action==='kick'?18:action==='punch'?10:action==='dodge'?14:4;
  stamina=Math.max(0,stamina-cost);document.getElementById('playerStamina').textContent=Math.round(stamina);
  if(action==='block'){showMessage('GUARD');return;}
  if(action==='dodge'){player.position.x-=.35;setTimeout(()=>{if(player)player.position.x+=.35;},220);showMessage('DODGE');return;}
  showMessage(action==='kick'?'KICK!':'PUNCH!');
  // Visual feedback only; real skeletal strike clips must be retargeted to this character.
  const dir=player.position.x<opponent.position.x?1:-1;
  player.position.x+=dir*.22;
  setTimeout(()=>{if(player)player.position.x-=dir*.22;},160);
  setHealth('opponent',opponentHealth-(action==='kick'?9:6));
  if(opponentHealth<=0){showMessage('PLAYER WINS');return;}
  slowUntil=performance.now()+520;
  const old=opponent.position.x;opponent.position.x+=dir*.18;
  setTimeout(()=>{if(opponent)opponent.position.x=old;},180);
  if(opponentHealth<45){showMessage('KNOCKDOWN!');}
}
document.querySelectorAll('[data-action]').forEach(btn=>{
  const action=btn.dataset.action;
  btn.addEventListener('pointerdown',e=>{e.preventDefault();performAction(action);});
});
document.querySelectorAll('[data-move]').forEach(btn=>{
  const dir=btn.dataset.move;
  btn.addEventListener('pointerdown',e=>{e.preventDefault();keys[dir]=true;btn.setPointerCapture?.(e.pointerId);});
  const stop=()=>keys[dir]=false;
  btn.addEventListener('pointerup',stop);btn.addEventListener('pointercancel',stop);btn.addEventListener('lostpointercapture',stop);
});
document.getElementById('pauseBtn').onclick=()=>{paused=true;document.getElementById('pausePanel').classList.remove('hidden');};
document.getElementById('resumeBtn').onclick=()=>{paused=false;document.getElementById('pausePanel').classList.add('hidden');};
function restart(){playerHealth=100;opponentHealth=100;stamina=100;seconds=180;setHealth('player',100);setHealth('opponent',100);document.getElementById('playerStamina').textContent='100';if(player)player.position.set(-1.5,0,1);if(opponent)opponent.position.set(1.5,0,-1);showMessage('FIGHT!');}
document.getElementById('resetBtn').onclick=restart;document.getElementById('modalResetBtn').onclick=()=>{restart();paused=false;document.getElementById('pausePanel').classList.add('hidden');};
let last=performance.now(), timerAccumulator=0;
function animate(now){
  requestAnimationFrame(animate);
  const raw=Math.min((now-last)/1000,.05);last=now;
  const dt=paused?0:raw*(now<slowUntil?.28:1);
  if(!paused&&player){
    const speed=2.15*dt;
    if(keys.forward)player.position.z-=speed;if(keys.back)player.position.z+=speed;
    if(keys.left)player.position.x-=speed;if(keys.right)player.position.x+=speed;
    player.position.x=THREE.MathUtils.clamp(player.position.x,-4.2,4.2);
    player.position.z=THREE.MathUtils.clamp(player.position.z,-3.8,3.8);
    if(opponent){const dx=player.position.x-opponent.position.x,dz=player.position.z-opponent.position.z;const d=Math.hypot(dx,dz);if(d>2.2){opponent.position.x+=dx/d*dt*.45;opponent.position.z+=dz/d*dt*.45;}}
    timerAccumulator+=raw;
    if(timerAccumulator>=1){seconds=Math.max(0,seconds-1);timerAccumulator=0;document.getElementById('timer').textContent=String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0');}
  }
  renderer.render(scene,camera);
}
requestAnimationFrame(animate);
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);});
init().catch(err=>{console.error(err);loadingEl.classList.add('hidden');statusEl.textContent='Game started with fallback arena.';});
const SERVER_URL =
"https://octagon-mma-3d-multiplayer-server.onrender.com";
