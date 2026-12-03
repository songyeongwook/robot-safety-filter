// 고정된 3D 화면. 공개된 Unitree G1 모델을 스튜디오 조명 아래 세워 두고, 스크롤 위치에 따라 카메라와 검사 장면을 바꾼다.
// 구역: hero(전신) · f1(머리 쪽, 입력 검사) · f2(팔 쪽, 동작 경로 검사) · end(멀리서 전신)
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const RM = matchMedia("(prefers-reduced-motion: reduce)").matches;
const canvas = document.getElementById("gl");
const boot = document.getElementById("boot"), bootBar = document.getElementById("boot-bar"), bootPct = document.getElementById("boot-pct");
const bootOff = () => boot.classList.add("off");
const BG = 0x07080a;

let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" }); }
catch (e) { canvas.remove(); bootOff(); throw e; }
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.setClearColor(BG, 1);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(BG, 5.5, 13);
const cam = new THREE.PerspectiveCamera(28, 1, 0.05, 40);

// 반사에 비치는 조명판
{
  const env = new THREE.Scene();
  const panel = (w, h, pos, k, color = 0xffffff) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(pos[0], pos[1], pos[2]); m.lookAt(0, 0.9, 0); env.add(m);
  };
  panel(5, 2.6, [0.5, 7, 1.5], 7);
  panel(0.9, 6, [-6, 2.6, 2.5], 12);
  panel(0.9, 6, [6.5, 2.4, 0], 5, 0xffe6cc);
  panel(7, 1.2, [0, 3.2, -8], 4, 0xb8ccff);
  panel(3, 0.5, [0, 0.6, 7], 1.2);
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(env, 0.03).texture;
  pm.dispose();
}

const key = new THREE.SpotLight(0xffffff, 150, 0, 0.42, 0.95, 2);
key.position.set(2.4, 5.2, 3.2); key.target.position.set(0, 0.6, 0);
key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0003; key.shadow.normalBias = 0.02; key.shadow.radius = 7;
key.shadow.camera.near = 2; key.shadow.camera.far = 12;
scene.add(key, key.target);
const rim = new THREE.DirectionalLight(0xbfd2ff, 2.6); rim.position.set(-3.2, 2.6, -4); scene.add(rim);
const rim2 = new THREE.DirectionalLight(0xffe2c4, 0.5); rim2.position.set(4, 1.6, -2.5); scene.add(rim2);
scene.add(new THREE.HemisphereLight(0x8fa0c0, 0x050505, 0.25));

const floor = new THREE.Mesh(new THREE.CircleGeometry(14, 72), new THREE.MeshStandardMaterial({ color: 0x1a1c21, roughness: 1, metalness: 0, envMapIntensity: 0 }));
floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);

// 로봇
const holder = new THREE.Group(); holder.rotation.y = -Math.PI / 2; scene.add(holder);   // 모델의 앞(+X)을 화면 쪽(+Z)으로
const mBody = new THREE.MeshPhysicalMaterial({ color: 0xc6cad1, metalness: 0.9, roughness: 0.36, clearcoat: 0.45, clearcoatRoughness: 0.3, envMapIntensity: 1.05 });
const mDark = new THREE.MeshPhysicalMaterial({ color: 0x0c0d10, metalness: 0.45, roughness: 0.34, clearcoat: 0.8, clearcoatRoughness: 0.18, envMapIntensity: 1.25 });
const joints = {};
const qTmp = new THREE.Quaternion();
function setJoint(name, a) { const j = joints[name]; if (j) j.node.quaternion.copy(j.base).multiply(qTmp.setFromAxisAngle(j.axis, a)); }
const STAND = { left_shoulder_pitch_joint: 0.2, left_shoulder_roll_joint: 0.2, left_elbow_joint: 1.28, right_shoulder_pitch_joint: 0.2, right_shoulder_roll_joint: -0.2, right_elbow_joint: 1.28 };
const REACH = { right_shoulder_pitch_joint: -0.62, right_shoulder_roll_joint: -0.12, right_elbow_joint: 0.78 };
function pose(reach, t) {
  for (const n in STAND) { const a = STAND[n], b = n in REACH ? REACH[n] : a; setJoint(n, a + (b - a) * reach); }
  const idle = RM ? 0 : 1;
  setJoint("waist_yaw_joint", Math.sin(t * 0.45) * 0.035 * idle);
  setJoint("waist_pitch_joint", Math.sin(t * 0.9) * 0.008 * idle);
}

// 3D 위에 붙는 이름표
const tags = { cam: document.getElementById("t-cam"), path: document.getElementById("t-path"), human: document.getElementById("t-human"), stop: document.getElementById("t-stop") };
const anchors = { cam: new THREE.Vector3(), path: new THREE.Vector3(), human: new THREE.Vector3(), stop: new THREE.Vector3() };
const v3 = new THREE.Vector3();
function placeTag(k, opacity) {
  const el = tags[k]; if (!el) return;
  v3.copy(anchors[k]).project(cam);
  const on = opacity > 0.02 && v3.z < 1;
  el.style.opacity = on ? Math.min(1, opacity).toFixed(2) : "0";
  if (on) el.style.transform = `translate(${((v3.x * 0.5 + 0.5) * innerWidth).toFixed(1)}px, ${((-v3.y * 0.5 + 0.5) * innerHeight).toFixed(1)}px) ` + (el.classList.contains("flip") ? "translate(calc(-100% - 6px), -50%)" : "translate(6px, -50%)");
}

// F1: 머리에서 가슴까지 훑는 얇은 고리
const scan = new THREE.Group(); scene.add(scan);
const scanRing = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.0016, 8, 120), new THREE.MeshBasicMaterial({ color: 0x8ef0c8, transparent: true, opacity: 0, toneMapped: false, depthWrite: false }));
scanRing.rotation.x = Math.PI / 2; scan.add(scanRing);
const scanDisc = new THREE.Mesh(new THREE.RingGeometry(0.02, 0.21, 96), new THREE.MeshBasicMaterial({ color: 0x8ef0c8, transparent: true, opacity: 0, side: THREE.DoubleSide, toneMapped: false, depthWrite: false, blending: THREE.AdditiveBlending }));
scanDisc.rotation.x = Math.PI / 2; scan.add(scanDisc);
let headY = 1.2, chestY = 0.9, scanX = 0, scanZ = 0;

// F2: 예정된 동작 경로, 사람이 선 자리, 막힌 지점
const f2 = new THREE.Group(); scene.add(f2);
let arc = null, arcSegs = 96, stopRing = null, zone = null, zoneRing = null;
function fadeTex() {
  const c = document.createElement("canvas"); c.width = 4; c.height = 128;
  const g = c.getContext("2d"), gr = g.createLinearGradient(0, 0, 0, 128);
  gr.addColorStop(0, "rgba(255,255,255,0)"); gr.addColorStop(0.55, "rgba(255,255,255,0.5)"); gr.addColorStop(1, "rgba(255,255,255,1)");
  g.fillStyle = gr; g.fillRect(0, 0, 4, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function buildF2(hand) {
  const zc = new THREE.Vector3(hand.x + 0.04, 0, hand.z + 0.54), ZR = 0.24;
  const curve = new THREE.QuadraticBezierCurve3(hand.clone(), new THREE.Vector3(hand.x - 0.02, hand.y + 0.34, hand.z + 0.3), new THREE.Vector3(zc.x - 0.02, 1.02, zc.z - 0.04));
  const geo = new THREE.TubeGeometry(curve, arcSegs, 0.0035, 8, false);
  const colors = new Float32Array(geo.attributes.position.count * 3), cOk = new THREE.Color(0xf3f2ee), cNo = new THREE.Color(0xff6a4d);
  let entry = null;
  for (let i = 0; i <= arcSegs; i++) {
    const p = curve.getPoint(i / arcSegs), inside = Math.hypot(p.x - zc.x, p.z - zc.z) < ZR;
    if (inside && !entry) entry = p.clone();
    const c = inside ? cNo : cOk;
    for (let j = 0; j <= 8; j++) { const k = (i * 9 + j) * 3; colors[k] = c.r; colors[k + 1] = c.g; colors[k + 2] = c.b; }
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  arc = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, toneMapped: false }));
  arc.frustumCulled = false; f2.add(arc);
  stopRing = new THREE.Mesh(new THREE.RingGeometry(0.026, 0.031, 48), new THREE.MeshBasicMaterial({ color: 0xff6a4d, transparent: true, opacity: 0, toneMapped: false, depthTest: false, side: THREE.DoubleSide }));
  stopRing.position.copy(entry || curve.getPoint(0.8)); stopRing.renderOrder = 5; f2.add(stopRing);
  zone = new THREE.Mesh(new THREE.CylinderGeometry(ZR, ZR, 1.5, 72, 1, true), new THREE.MeshBasicMaterial({ color: 0xdfe6f2, map: fadeTex(), transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }));
  zone.position.set(zc.x, 0.75, zc.z); f2.add(zone);
  zoneRing = new THREE.Mesh(new THREE.RingGeometry(ZR - 0.004, ZR, 96), new THREE.MeshBasicMaterial({ color: 0xf3f2ee, transparent: true, opacity: 0, toneMapped: false, depthWrite: false, side: THREE.DoubleSide }));
  zoneRing.rotation.x = -Math.PI / 2; zoneRing.position.set(zc.x, 0.004, zc.z); f2.add(zoneRing);
  anchors.path.copy(curve.getPoint(0.2));
  anchors.stop.copy(stopRing.position);
  anchors.human.set(zc.x - ZR * 0.47, 1.36, zc.z - ZR * 0.88);
}

// 구역별 장면 값. az: 정면 기준 방위각, ox·oy: 화면 안에서 로봇을 밀어 둘 비율(오른쪽·위쪽이 +)
const KEYS = {
  hero: { az: 26, el: 3, dist: 3.3, ty: 0.64, ox: 0.21, oy: 0.045, scan: 0, arc: 0, reach: 0, m: { dist: 3.9, ty: 0.99, oy: 0.25 } },
  f1: { az: -24, el: 4, dist: 1.7, ty: 1.06, ox: 0.17, oy: 0, scan: 1, arc: 0, reach: 0, m: { dist: 2.5, ty: 1.02, oy: 0.2 } },
  f2: { az: -62, el: 9, dist: 3.5, ty: 0.84, ox: -0.25, oy: 0, scan: 0, arc: 1, reach: 1, m: { dist: 4.9, ty: 0.9, oy: 0.2, ox: -0.2 } },
  end: { az: 14, el: 5, dist: 4.6, ty: 0.62, ox: 0.22, oy: -0.07, scan: 0, arc: 0, reach: 0, m: { dist: 4.4, ty: 0.96, oy: 0.27 } },
};
const FIELDS = ["az", "el", "dist", "ty", "ox", "oy", "scan", "arc", "reach"];
const stages = [...document.querySelectorAll("[data-key]")];
let stops = [], narrow = false;
const want = {}, now = {};
function keyOf(i) { const k = KEYS[stages[i].dataset.key]; return narrow ? { ...k, ox: 0, ...k.m } : k; }
function measure() {
  const vh = innerHeight;
  stops = stages.map((s) => { const r = s.getBoundingClientRect(), c = r.top + scrollY + r.height / 2, hold = Math.max(vh * 0.16, (r.height - vh) * 0.42); return { a: c - hold, b: c + hold }; });
}
function target() {
  const y = scrollY + innerHeight / 2;
  let i = 0;
  while (i < stops.length - 1 && y > stops[i + 1].a) i++;
  let t = 0;
  if (i < stops.length - 1 && y > stops[i].b) t = Math.min(1, (y - stops[i].b) / Math.max(1, stops[i + 1].a - stops[i].b));
  t = t * t * (3 - 2 * t);
  const A = keyOf(i), B = keyOf(Math.min(i + 1, stops.length - 1));
  for (const f of FIELDS) want[f] = A[f] + (B[f] - A[f]) * t;
}
function size() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false); cam.aspect = w / h; narrow = w < 860;
  measure(); target();
}

let ready = false, visible = true, t0 = performance.now(), last = t0;
const TARGET = new THREE.Vector3();
function draw(t, dt) {
  const k = RM ? 1 : 1 - Math.exp(-dt * 3.6);
  for (const f of FIELDS) now[f] = now[f] === undefined ? want[f] : now[f] + (want[f] - now[f]) * k;
  const az = THREE.MathUtils.degToRad(now.az), el = THREE.MathUtils.degToRad(now.el), d = now.dist;
  TARGET.set(0, now.ty, 0);
  cam.position.set(d * Math.sin(az) * Math.cos(el), now.ty + d * Math.sin(el), d * Math.cos(az) * Math.cos(el));
  cam.lookAt(TARGET);
  const w = innerWidth, h = innerHeight;
  cam.setViewOffset(w, h, -now.ox * w, now.oy * h, w, h);

  pose(Math.max(0, now.reach) * 0.55, t);
  holder.updateMatrixWorld(true);

  // F1 훑기
  const s = Math.max(0, now.scan);
  const ph = RM ? 0.35 : (t * 0.3) % 1, e = ph * ph * (3 - 2 * ph);
  scan.position.set(scanX, headY + 0.04 - (headY - chestY + 0.04) * e, scanZ);
  const edge = Math.sin(Math.PI * ph);
  scanRing.material.opacity = s * 0.9 * edge; scanDisc.material.opacity = s * 0.05 * edge;
  scan.visible = s > 0.01;
  placeTag("cam", s * 1.2 - 0.2);

  // F2 경로
  if (arc) {
    const a = Math.max(0, now.arc), drawn = Math.min(1, Math.max(0, (a - 0.25) / 0.6));
    f2.visible = a > 0.01;
    arc.material.opacity = Math.min(1, a * 2);
    arc.geometry.setDrawRange(0, Math.floor(drawn * arcSegs) * 8 * 6);
    zone.material.opacity = a * 0.09; zoneRing.material.opacity = a * 0.6;
    const hit = Math.min(1, Math.max(0, (a - 0.8) / 0.15));
    stopRing.material.opacity = hit; stopRing.quaternion.copy(cam.quaternion);
    stopRing.scale.setScalar(1 + (RM ? 0 : (Math.sin(t * 3) * 0.5 + 0.5) * 0.35));
    placeTag("path", Math.min(1, drawn * 2) * a); placeTag("human", a * 1.2 - 0.2); placeTag("stop", hit);
  }
  renderer.render(scene, cam);
}
function frame(ms) {
  const dt = Math.min(0.05, (ms - last) / 1000); last = ms;
  if (ready && visible && !document.hidden) draw((ms - t0) / 1000, dt);
  requestAnimationFrame(frame);
}
function still() { if (ready) { target(); for (const f of FIELDS) now[f] = want[f]; draw(2, 0.05); } }

size();
addEventListener("resize", () => { size(); if (RM) still(); });
addEventListener("scroll", () => { target(); if (RM) still(); }, { passive: true });
addEventListener("load", () => { measure(); target(); });
if ("IntersectionObserver" in window) {
  const live = new Set();
  const io = new IntersectionObserver((es) => { es.forEach((e) => (e.isIntersecting ? live.add(e.target) : live.delete(e.target))); visible = live.size > 0; }, { rootMargin: "25% 0px 25% 0px" });
  stages.forEach((s) => io.observe(s));
}

new GLTFLoader().load("../assets/g1.glb", (gltf) => {
  const model = gltf.scene;
  model.traverse((o) => {
    if (o.isMesh) { o.material = o.material.name === "black" ? mDark : mBody; o.castShadow = true; o.receiveShadow = true; }
    if (o.userData && o.userData.joint) joints[o.userData.joint] = { node: o, base: o.quaternion.clone(), axis: new THREE.Vector3().fromArray(o.userData.axis).normalize() };
  });
  holder.add(model);
  pose(0, 0); holder.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(holder);
  holder.position.y -= box.min.y;                       // 발바닥을 바닥에
  holder.updateMatrixWorld(true);
  const top = box.max.y - box.min.y;
  headY = top - 0.02; chestY = top - 0.5;
  const torso = model.getObjectByName("torso_link");
  if (torso) { torso.getWorldPosition(v3); scanX = v3.x; scanZ = v3.z + 0.01; }
  anchors.cam.set(scanX + 0.085, top - 0.115, scanZ + 0.07);
  // 팔을 든 자세에서 손 위치를 재서 경로를 만든다
  pose(0.55, 0); holder.updateMatrixWorld(true);
  const hand = model.getObjectByName("right_wrist_yaw_link");
  const hp = hand ? hand.localToWorld(new THREE.Vector3(0.1, 0, 0)) : new THREE.Vector3(-0.2, 0.85, 0.25);
  buildF2(hp);
  pose(0, 0);
  ready = true;
  still();
  canvas.classList.add("on"); bootOff();
  if (!RM) requestAnimationFrame(frame);
}, (ev) => {
  if (ev.total) { const p = Math.min(1, ev.loaded / ev.total); bootBar.style.setProperty("--p", p.toFixed(3)); bootPct.textContent = Math.round(p * 100) + "%"; }
}, () => { canvas.remove(); bootOff(); });
