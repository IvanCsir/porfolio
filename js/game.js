/*
 * El estadio en 3D (three.js) en primera persona: sos el 10, corrés por el Gargantini
 * con la pelota al pie y cada gol o muñeco abre una sección del portfolio.
 * Mundo en metros con z hacia arriba: x = largo (-52.5..52.5), y = ancho (+y = tribuna CSIR 1913).
 */
import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js";
import { HL, HW, GOAL_HALF, GOAL_H, GOAL_D, BALL_R, BOARD_X, BOARD_Y, BOARD_H, GRAV, clamp, rng } from "./world.js";
import {
  PITCH_EXTENT, makePitchTex, makeNorthTex, makeEastTex, makeBoardTex,
  makePlainSeats, makeRoofTex, makeBallTex, makeBlobTex, makeGlowTex, makeScreenTex,
} from "./textures.js";

const D = window.PORTFOLIO;
const UI = window.UI;
const TOUCH = matchMedia("(pointer: coarse)").matches;
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
THREE.Object3D.DEFAULT_UP.set(0, 0, 1);

/* ---------------- Render ---------------- */
const overlay = document.getElementById("stadium"); // canvas 2D encima: carteles, minimapa, joystick
const octx = overlay.getContext("2d");
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
renderer.domElement.className = "gl";
overlay.before(renderer.domElement);
const maxAniso = renderer.capabilities.getMaxAnisotropy();

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 4000);
let W = 0, H = 0, DPR = 1;
let night = (() => { const h = new Date().getHours(); return h >= 20 || h < 7; })();
let camMode = "fp"; // "fp" primera persona | "tp" detrás del jugador

function canvasTex(c, repeat) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = maxAniso;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  return t;
}
const lambert = (opts) => new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, ...opts });

/* ---------------- Geometría auxiliar ---------------- */
const V3 = (x, y, z = 0) => new THREE.Vector3(x, y, z);
// cuadrilátero con UV: A arriba-izq, B arriba-der, C abajo-der, Dd abajo-izq (vistos desde la cancha)
function quad(A, B, C, Dd, material) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([A.x, A.y, A.z, B.x, B.y, B.z, C.x, C.y, C.z, Dd.x, Dd.y, Dd.z], 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0], 2));
  g.setIndex([0, 3, 1, 1, 3, 2]);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, material);
  scene.add(m);
  return m;
}
function polygon(points, material) {
  const pos = [];
  for (let i = 1; i < points.length - 1; i++) [points[0], points[i], points[i + 1]].forEach((p) => pos.push(p.x, p.y, p.z));
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, material);
  scene.add(m);
  return m;
}
function lines(pairs, color, opacity = 1) {
  const pos = [];
  for (const [a, b] of pairs) pos.push(a.x, a.y, a.z, b.x, b.y, b.z);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  const m = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color, transparent: opacity < 1, opacity }));
  scene.add(m);
  return m;
}
function pole(a, b, radius, material) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const g = new THREE.CylinderGeometry(radius, radius, dir.length(), 10);
  const m = new THREE.Mesh(g, material);
  m.position.copy(a).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  scene.add(m);
  return m;
}

/* ---------------- Luces, cielo y niebla ---------------- */
const hemi = new THREE.HemisphereLight(0xdfeaff, 0x5a6a3a, 1.6);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff1dc, 1.9);
sun.position.set(-60, -80, 120);
scene.add(sun);
scene.fog = new THREE.Fog(0xe6dccb, 160, 1700);

const skyGeo = new THREE.SphereGeometry(3000, 32, 16);
const sky = new THREE.Mesh(skyGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
sky.rotation.x = Math.PI / 2; // polos de la esfera sobre el eje z
scene.add(sky);
function paintSky() {
  const pos = skyGeo.attributes.position, cols = [];
  const top = new THREE.Color(night ? 0x030818 : 0x4f86c6), mid = new THREE.Color(night ? 0x0f1a40 : 0xa9c6e4), hor = new THREE.Color(night ? 0x1b2a5a : 0xeedfc4);
  for (let i = 0; i < pos.count; i++) {
    const h = pos.getY(i) / 3000; // antes de rotar, y es la altura
    const c = h > 0.25 ? mid.clone().lerp(top, (h - 0.25) / 0.75) : h > 0 ? hor.clone().lerp(mid, h / 0.25) : hor.clone();
    cols.push(c.r, c.g, c.b);
  }
  skyGeo.setAttribute("color", new THREE.Float32BufferAttribute(cols, 3));
}

/* ---------------- Cancha ---------------- */
const tex = {
  pitch: canvasTex(makePitchTex()),
  north: canvasTex(makeNorthTex(D)),
  east: canvasTex(makeEastTex(null)),
  boardLong: canvasTex(makeBoardTex(D, 113)),
  boardShort: canvasTex(makeBoardTex(D, 74)),
  south: canvasTex(makePlainSeats(1600, 200, 14, "#1a2d66", "#203774")),
  west: canvasTex(makePlainSeats(1080, 220, 16, "#22336a", "#1c2c5e")),
  roof: canvasTex(makeRoofTex()),
  ball: canvasTex(makeBallTex()),
  blob: canvasTex(makeBlobTex()),
  glow: canvasTex(makeGlowTex()),
};

const groundMat = lambert({ color: 0x8f8a67 });
const ground = new THREE.Mesh(new THREE.CircleGeometry(2600, 48), groundMat);
ground.position.z = -0.4;
scene.add(ground);
const apronMat = lambert({ color: 0x9a9aa0 });
quad(V3(-80, 58, -0.15), V3(78, 58, -0.15), V3(78, -58, -0.15), V3(-80, -58, -0.15), apronMat);
const ex = PITCH_EXTENT.x, ey = PITCH_EXTENT.y;
quad(V3(-ex, ey), V3(ex, ey), V3(ex, -ey), V3(-ex, -ey), lambert({ map: tex.pitch }));

const navy = lambert({ color: 0x0d1a40 }), navy2 = lambert({ color: 0x14245a });
const concrete = lambert({ color: 0xa9adb5 }), concreteDark = 0x7c828c;

// Norte: tribuna CSIR 1913
quad(V3(-50, 52, 12), V3(50, 52, 12), V3(50, 38, 1.2), V3(-50, 38, 1.2), lambert({ map: tex.north }));
quad(V3(-50, 38, 1.2), V3(50, 38, 1.2), V3(50, 38, 0), V3(-50, 38, 0), navy);
quad(V3(-50, 52, 12), V3(50, 52, 12), V3(50, 52, 0), V3(-50, 52, 0), navy2);
for (const x of [-50, 50]) polygon([V3(x, 38, 0), V3(x, 38, 1.2), V3(x, 52, 12), V3(x, 52, 0)], navy2);

// Este: cabecera con el escudo y alambrado
const eastMat = lambert({ map: tex.east });
quad(V3(72, 36, 12), V3(72, -36, 12), V3(58, -36, 1.2), V3(58, 36, 1.2), eastMat);
quad(V3(58, 36, 1.2), V3(58, -36, 1.2), V3(58, -36, 0), V3(58, 36, 0), navy);
quad(V3(72, 36, 12), V3(72, -36, 12), V3(72, -36, 0), V3(72, 36, 0), navy2);
for (const y of [-36, 36]) polygon([V3(58, y, 0), V3(58, y, 1.2), V3(72, y, 12), V3(72, y, 0)], navy2);
{
  const pairs = [];
  for (let y = -36; y <= 36.01; y += 2) pairs.push([V3(57.6, y, 0), V3(57.6, y, 3.4)]);
  pairs.push([V3(57.6, -36, 3.4), V3(57.6, 36, 3.4)], [V3(57.6, -36, 1.7), V3(57.6, 36, 1.7)]);
  lines(pairs, 0xdfe5ef, 0.55);
}

// Sur: platea techada
quad(V3(48, -50, 7), V3(-48, -50, 7), V3(-48, -38, 1), V3(48, -38, 1), lambert({ map: tex.south }));
quad(V3(-48, -38, 1), V3(48, -38, 1), V3(48, -38, 0), V3(-48, -38, 0), navy);
quad(V3(-48, -50, 7), V3(48, -50, 7), V3(48, -50, 0), V3(-48, -50, 0), lambert({ color: 0x1a2a62 }));
for (const x of [-48, 48]) polygon([V3(x, -38, 0), V3(x, -38, 1), V3(x, -50, 7), V3(x, -50, 0)], concrete);
quad(V3(-49, -45, 9.5), V3(49, -45, 9.5), V3(49, -53, 9), V3(-49, -53, 9), lambert({ map: tex.roof }));
quad(V3(-49, -45, 9.5), V3(49, -45, 9.5), V3(49, -45, 8.9), V3(-49, -45, 8.9), lambert({ color: 0xf4f6fa }));
{
  const colMat = lambert({ color: 0xe4e7ee });
  for (let x = -48; x <= 48.01; x += 12) pole(V3(x, -45.5, 4.2), V3(x, -45.5, 9.3), 0.18, colMat);
}

// Oeste: cabecera sobre estructura de hormigón con diagonales
quad(V3(-70, -30, 10), V3(-70, 30, 10), V3(-58, 30, 1.2), V3(-58, -30, 1.2), lambert({ map: tex.west }));
quad(V3(-58, -30, 1.2), V3(-58, 30, 1.2), V3(-58, 30, 0), V3(-58, -30, 0), navy);
quad(V3(-70, 30, 10), V3(-70, -30, 10), V3(-70, -30, 0), V3(-70, 30, 0), concrete);
for (const y of [-30, 30]) polygon([V3(-58, y, 0), V3(-58, y, 1.2), V3(-70, y, 10), V3(-70, y, 0)], concrete);
{
  const pairs = [];
  for (let y = -30; y < 30; y += 6) pairs.push([V3(-70.05, y, 0), V3(-70.05, y, 10)], [V3(-70.05, y, 0), V3(-70.05, y + 6, 10)]);
  pairs.push([V3(-70.05, -30, 5), V3(-70.05, 30, 5)]);
  for (const y of [-30.05, 30.05]) pairs.push([V3(-61, y, 0), V3(-61, y, 3.4)], [V3(-64, y, 0), V3(-64, y, 5.6)], [V3(-67, y, 0), V3(-67, y, 7.8)], [V3(-58, y, 0), V3(-64, y, 5.6)], [V3(-64, y, 0), V3(-70, y, 10)]);
  lines(pairs, concreteDark);
}

// Carteles publicitarios (frente con las habilidades, dorso oscuro)
const boardSpecs = [
  [V3(-BOARD_X, BOARD_Y, BOARD_H), V3(BOARD_X, BOARD_Y, BOARD_H), tex.boardLong],
  [V3(BOARD_X, -BOARD_Y, BOARD_H), V3(-BOARD_X, -BOARD_Y, BOARD_H), tex.boardLong],
  [V3(-BOARD_X, -BOARD_Y, BOARD_H), V3(-BOARD_X, BOARD_Y, BOARD_H), tex.boardShort],
  [V3(BOARD_X, BOARD_Y, BOARD_H), V3(BOARD_X, -BOARD_Y, BOARD_H), tex.boardShort],
];
for (const [A, B, t] of boardSpecs) {
  const C = V3(B.x, B.y, 0), Dd = V3(A.x, A.y, 0);
  const n = new THREE.Vector3(-Math.sign(A.x + B.x) * (Math.abs(A.x - B.x) < 1 ? 1 : 0), -Math.sign(A.y + B.y) * (Math.abs(A.y - B.y) < 1 ? 1 : 0), 0).multiplyScalar(0.03);
  const off = (p) => p.clone().sub(n);
  quad(A, B, C, Dd, new THREE.MeshLambertMaterial({ map: t, side: THREE.FrontSide }));
  quad(off(B), off(A), off(Dd), off(C), new THREE.MeshLambertMaterial({ color: 0x0b1530, side: THREE.FrontSide }));
}

// Pantalla gigante arriba de la cabecera oeste, detrás del arco de Proyectos: los va mostrando de a uno
const screenTex = canvasTex(makeScreenTex(D.projects[0], 0, D.projects.length));
quad(V3(-71, -11, 21.5), V3(-71, 11, 21.5), V3(-71, 11, 11), V3(-71, -11, 11), new THREE.MeshBasicMaterial({ map: screenTex, side: THREE.FrontSide }));
{
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.6, 23, 11.6), lambert({ color: 0x0b1530 }));
  frame.position.set(-71.35, 0, 16.25);
  scene.add(frame);
  const steel = lambert({ color: 0x59627a });
  for (const y of [-8, 8]) pole(V3(-71.5, y, 0), V3(-71.5, y, 11), 0.35, steel);
}
let screenIdx = 0, screenAt = 0;
// Carteles LED: alternan entre habilidades y frases
const boardImgs = {};
function buildBoardImages() {
  boardImgs.skillsL = makeBoardTex(D, 113); boardImgs.skillsS = makeBoardTex(D, 74);
  boardImgs.phraseL = makeBoardTex(D, 113, D.ledPhrases); boardImgs.phraseS = makeBoardTex(D, 74, D.ledPhrases);
}
buildBoardImages();
let ledPhrase = false, ledAt = 0;
function rotateDisplays() {
  if (now - screenAt > 6 && D.projects.length > 1) {
    screenAt = now;
    screenIdx = (screenIdx + 1) % D.projects.length;
    screenTex.image = makeScreenTex(D.projects[screenIdx], screenIdx, D.projects.length);
    screenTex.needsUpdate = true;
  }
  if (now - ledAt > 8 && D.ledPhrases && D.ledPhrases.length) {
    ledAt = now;
    ledPhrase = !ledPhrase;
    tex.boardLong.image = ledPhrase ? boardImgs.phraseL : boardImgs.skillsL;
    tex.boardShort.image = ledPhrase ? boardImgs.phraseS : boardImgs.skillsS;
    tex.boardLong.needsUpdate = tex.boardShort.needsUpdate = true;
  }
}

// Banderines del córner
{
  const white = lambert({ color: 0xf2f2f2 }), flag = lambert({ color: 0x2a56c6 });
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    pole(V3(sx * HL, sy * HW, 0), V3(sx * HL, sy * HW, 1.5), 0.025, white);
    polygon([V3(sx * HL, sy * HW, 1.5), V3(sx * HL - sx * 0.45, sy * HW, 1.35), V3(sx * HL, sy * HW, 1.2)], flag);
  }
}

// Torres de iluminación
const TOWERS = [V3(-66, 44), V3(-20, 60), V3(22, 60), V3(66, 44), V3(-66, -46), V3(66, -46)];
const lampMat = new THREE.MeshBasicMaterial({ color: 0xe6e9ef });
const glowMat = new THREE.SpriteMaterial({ map: tex.glow, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 });
{
  const pairs = [], headMat = lambert({ color: 0x59627a });
  for (const B of TOWERS) {
    const toC = new THREE.Vector3(-B.x, -B.y, 0).normalize();
    const side = new THREE.Vector3(-toC.y, toC.x, 0);
    const legs = [[-1.4, -1.4], [1.4, -1.4], [1.4, 1.4], [-1.4, 1.4]].map(([a, b]) => [B.clone().addScaledVector(side, a).addScaledVector(toC, b), B.clone().addScaledVector(side, a * 0.35).addScaledVector(toC, b * 0.35).setZ(36)]);
    legs.forEach(([b0, t0]) => pairs.push([b0, t0]));
    for (let i = 0; i < 14; i++) {
      const t0 = i / 14, t1 = (i + 1) / 14;
      for (let k = 0; k < 4; k++) {
        const [a0, a1] = legs[k], [b0, b1] = legs[(k + 1) % 4];
        pairs.push([a0.clone().lerp(a1, t0), b0.clone().lerp(b1, t1)]);
      }
    }
    const head = new THREE.Mesh(new THREE.BoxGeometry(7, 0.6, 4.2), headMat);
    head.position.copy(B).setZ(38);
    head.rotation.z = Math.atan2(toC.y, toC.x) - Math.PI / 2;
    scene.add(head);
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 3.6), lampMat);
    panel.position.copy(head.position).addScaledVector(toC, 0.35);
    panel.lookAt(V3(0, 0, 0));
    scene.add(panel);
    const glow = new THREE.Sprite(glowMat);
    glow.position.copy(panel.position).addScaledVector(toC, 0.5);
    glow.scale.set(26, 26, 1);
    scene.add(glow);
  }
  lines(pairs, 0xc9d0da, 0.9);
}

/* ---------------- Entorno: árboles, edificios y cordillera ---------------- */
{
  const R = rng(1913);
  const treeColors = [0xc8642d, 0xd9823b, 0xb5532a, 0xe09a45, 0x7a8f3a, 0x2f5d34, 0x3e6b35, 0x2a4f2e];
  const blobs = [], trunks = [];
  const placeTree = (x, y) => {
    const r = 2.4 + R() * 3.2, h = 6 + R() * 8, color = treeColors[Math.floor(R() * treeColors.length)];
    trunks.push([x, y, h]);
    const n = 3 + Math.floor(R() * 3);
    for (let j = 0; j < n; j++) blobs.push([x + (R() - 0.5) * r, y + (R() - 0.5) * r, h * 0.65 + (R() - 0.3) * r * 0.6, r * (0.6 + R() * 0.45), color]);
  };
  for (let i = 0; i < 190; i++) { const a = R() * Math.PI * 2, rad = 68 + R() * 40; placeTree(Math.cos(a) * rad * 1.3, Math.sin(a) * rad); }
  for (let i = 0; i < 40; i++) placeTree(-78 - R() * 20, -40 + R() * 80); // los árboles detrás de la cabecera oeste
  const blobMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshLambertMaterial({ flatShading: true }), blobs.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), col = new THREE.Color();
  blobs.forEach(([x, y, z, r, c], i) => { blobMesh.setMatrixAt(i, m.compose(p.set(x, y, z), q, s.set(r, r, r * 0.9))); blobMesh.setColorAt(i, col.set(c)); });
  scene.add(blobMesh);
  const trunkMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.5, 1), new THREE.MeshLambertMaterial({ color: 0x4a3524 }), trunks.length);
  trunks.forEach(([x, y, h], i) => trunkMesh.setMatrixAt(i, m.compose(p.set(x, y, h * 0.35), q, s.set(1, 1, h * 0.7))));
  scene.add(trunkMesh);

  const bldColors = [0xd8c7a8, 0xc9b28f, 0xe3d6bf, 0xbfae94, 0xd2c4b0, 0xb9a17f];
  const blds = [];
  for (let i = 0; i < 150; i++) {
    const a = R() * Math.PI * 2, rad = 110 + R() * 220, tall = R() < 0.14;
    blds.push([Math.cos(a) * rad * 1.25, Math.sin(a) * rad, 10 + R() * 20, 9 + R() * 16, tall ? 24 + R() * 24 : 5 + R() * 12, bldColors[Math.floor(R() * bldColors.length)], R() * Math.PI]);
  }
  blds.push([62, 95, 24, 16, 34, 0xe3d6bf, 0.1], [128, 104, 20, 16, 30, 0xd8b98a, 0.3]);
  const bMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(), blds.length);
  blds.forEach(([x, y, w, d, h, c, rot], i) => {
    q.setFromAxisAngle(new THREE.Vector3(0, 0, 1), rot);
    bMesh.setMatrixAt(i, m.compose(p.set(x, y, h / 2), q, s.set(w, d, h)));
    bMesh.setColorAt(i, col.set(c));
  });
  q.identity();
  scene.add(bMesh);

  // Cordillera de los Andes alrededor, bien lejos
  const ring = [], R2 = rng(1810), N = 160, rad = 1500;
  const heights = [];
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI * 2;
    const westness = Math.max(0, -Math.cos(a)) * 0.8 + 0.25; // más altas hacia el oeste, como en Mendoza
    heights.push((40 + 90 * (0.5 + 0.5 * Math.sin(a * 7 + 1)) + 40 * Math.sin(a * 23) + R2() * 25) * westness + 20);
  }
  for (let i = 0; i < N; i++) {
    const a0 = (i / N) * Math.PI * 2, a1 = ((i + 1) / N) * Math.PI * 2;
    const p0 = [Math.cos(a0) * rad, Math.sin(a0) * rad], p1 = [Math.cos(a1) * rad, Math.sin(a1) * rad];
    ring.push(p0[0], p0[1], -5, p1[0], p1[1], -5, p1[0], p1[1], heights[i + 1], p0[0], p0[1], -5, p1[0], p1[1], heights[i + 1], p0[0], p0[1], heights[i]);
  }
  const mg = new THREE.BufferGeometry();
  mg.setAttribute("position", new THREE.Float32BufferAttribute(ring, 3));
  var mountainMat = new THREE.MeshBasicMaterial({ color: 0xa3b0c4, side: THREE.DoubleSide, fog: false });
  scene.add(new THREE.Mesh(mg, mountainMat));
}

/* ---------------- Hinchada (instancias) ---------------- */
const FAN_N = 1300;
const fans = [];
{
  const R = rng(42);
  for (let i = 0; i < FAN_N; i++) {
    const s = R(), zone = R();
    let P;
    if (zone < 0.44) P = [-48 + R() * 96, 38.6 + 13.4 * s, 1.2 + 10.8 * s];
    else if (zone < 0.66) P = [58.6 + 13.4 * s, -34 + R() * 68, 1.2 + 10.8 * s];
    else if (zone < 0.86) P = [-58.6 - 11.4 * s, -29 + R() * 58, 1.2 + 8.8 * s];
    else P = [-46 + R() * 92, -38.6 - 10.4 * s, 1 + 5.4 * s];
    fans.push({ P, th: R(), ph: R() * 10, shirt: [0xffffff, 0x1d3f94, 0x2a56c6, 0x0b1a44, 0xa9c8ff, 0x1d3f94][Math.floor(R() * 6)], skin: [0xe8bd96, 0xc68d64, 0x8d5a3b, 0xf1c9a5][Math.floor(R() * 4)] });
  }
}
const fanBodies = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.32, 0.8), new THREE.MeshLambertMaterial(), FAN_N);
const fanHeads = new THREE.InstancedMesh(new THREE.BoxGeometry(0.26, 0.26, 0.28), new THREE.MeshLambertMaterial(), FAN_N);
{
  const c = new THREE.Color();
  fans.forEach((f, i) => { fanBodies.setColorAt(i, c.set(f.shirt)); fanHeads.setColorAt(i, c.set(f.skin)); });
}
fanBodies.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
fanHeads.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
scene.add(fanBodies, fanHeads);
let crowdLevel = 0.04, crowdTarget = 0.04, celebrate = 0;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
function updateFans(t) {
  for (let i = 0; i < FAN_N; i++) {
    const f = fans[i];
    const on = f.th <= crowdLevel;
    const jump = !on ? 0 : celebrate > 0 ? Math.abs(Math.sin(t * 9 + f.ph)) * 0.6 : Math.max(0, Math.sin(t * 1.3 + f.ph)) * 0.05;
    const k = on ? 1 : 0;
    _s.set(k, k, k);
    fanBodies.setMatrixAt(i, _m.compose(_p.set(f.P[0], f.P[1], f.P[2] + 0.4 + jump), _q, _s));
    fanHeads.setMatrixAt(i, _m.compose(_p.set(f.P[0], f.P[1], f.P[2] + 0.95 + jump), _q, _s));
  }
  fanBodies.instanceMatrix.needsUpdate = true;
  fanHeads.instanceMatrix.needsUpdate = true;
}

/* ---------------- Arcos ---------------- */
{
  const white = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const netMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.1, side: THREE.DoubleSide, depthWrite: false });
  for (const s of [-1, 1]) {
    const x0 = s * HL, xb = s * (HL + GOAL_D), xt = s * (HL + GOAL_D * 0.7), zt = GOAL_H * 0.95, gh = GOAL_HALF;
    pole(V3(x0, -gh, 0), V3(x0, -gh, GOAL_H), 0.06, white);
    pole(V3(x0, gh, 0), V3(x0, gh, GOAL_H), 0.06, white);
    pole(V3(x0, -gh - 0.06, GOAL_H), V3(x0, gh + 0.06, GOAL_H), 0.06, white);
    const bbL = V3(xb, -gh, 0), bbR = V3(xb, gh, 0), btL = V3(xt, -gh, zt), btR = V3(xt, gh, zt);
    quad(btL, btR, bbR, bbL, netMat);
    quad(V3(x0, -gh, GOAL_H), btL, bbL, V3(x0, -gh, 0), netMat);
    quad(V3(x0, gh, GOAL_H), btR, bbR, V3(x0, gh, 0), netMat);
    quad(V3(x0, -gh, GOAL_H), V3(x0, gh, GOAL_H), btR, btL, netMat);
    const pairs = [];
    for (let y = -gh; y <= gh + 0.01; y += 0.25) pairs.push([V3(x0, y, GOAL_H), V3(xt, y, zt)], [V3(xt, y, zt), V3(xb, y, 0)]);
    for (let z = 0.25; z < zt; z += 0.25) {
      const xx = xb + (xt - xb) * (z / zt);
      pairs.push([V3(xx, -gh, z), V3(xx, gh, z)], [V3(x0, -gh, z), V3(xx, -gh, z)], [V3(x0, gh, z), V3(xx, gh, z)]);
    }
    for (let t = 0.25; t < 1; t += 0.25) {
      const xx = x0 + (xt - x0) * t;
      pairs.push([V3(xx, -gh, GOAL_H), V3(xx, gh, GOAL_H)]);
      const xs = x0 + (xb - x0) * t;
      pairs.push([V3(xs, -gh, 0), V3(x0 + (xt - x0) * t, -gh, GOAL_H - (GOAL_H - zt) * t)], [V3(xs, gh, 0), V3(x0 + (xt - x0) * t, gh, GOAL_H - (GOAL_H - zt) * t)]);
    }
    lines(pairs, 0xffffff, 0.45);
  }
}

/* ---------------- Muñecos de entrenamiento ---------------- */
const DUMMY_R = 0.45, DUMMY_H = 1.9;
const dummies = [
  { id: "about", x: -24, y: 12 },
  { id: "skills", x: 0, y: 20 },
  { id: "career", x: 24, y: 12 },
].map((d) => ({ ...d, wob: 0, wobV: 0, last: -9 }));
{
  const body = new THREE.MeshLambertMaterial({ color: 0x1d3f94 }), stripe = new THREE.MeshLambertMaterial({ color: 0xffffff }), headM = new THREE.MeshLambertMaterial({ color: 0x0b1a44 });
  for (const d of dummies) {
    const g = new THREE.Group();
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 1.0, 4, 12), body);
    torso.rotation.x = Math.PI / 2; torso.position.z = 0.95;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.335, 0.335, 0.14, 16), stripe);
    band.rotation.x = Math.PI / 2; band.position.z = 1.2;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12), headM);
    head.position.z = 1.72;
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.5, 0.12, 20), headM);
    foot.rotation.x = Math.PI / 2; foot.position.z = 0.06;
    g.add(torso, band, head, foot);
    g.position.set(d.x, d.y, 0);
    scene.add(g);
    d.mesh = g;
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.6, 1.85, 40), new THREE.MeshBasicMaterial({ color: 0xffcf4a, transparent: true, opacity: 0.7, depthWrite: false }));
    ring.position.set(d.x, d.y, 0.02);
    scene.add(ring);
    d.ring = ring;
  }
}

/* ---------------- Pelota, jugador y sombras ---------------- */
const START = { x: 0, y: -8 };
const BALL_AHEAD = 1.25;
const ball = { x: START.x, y: START.y + BALL_AHEAD, z: 0, vx: 0, vy: 0, vz: 0, state: "play", netSide: 0, auto: null, shot: null };
const ballMesh = new THREE.Mesh(new THREE.SphereGeometry(BALL_R, 24, 16), new THREE.MeshLambertMaterial({ map: tex.ball }));
scene.add(ballMesh);
const shadowMat = new THREE.MeshBasicMaterial({ map: tex.blob, transparent: true, depthWrite: false });
const ballShadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), shadowMat);
scene.add(ballShadow);

const player = { x: START.x, y: START.y, vx: 0, vy: 0, face: Math.PI / 2, run: 0, kickAnim: 0 };
const PLAYER_R = 0.4, EYE = 1.62;
const playerMesh = new THREE.Group();
const legs = [];
{
  const shirt = new THREE.MeshLambertMaterial({ color: 0x1d3f94 }), shorts = new THREE.MeshLambertMaterial({ color: 0xf4f6fa });
  const skin = new THREE.MeshLambertMaterial({ color: 0xe8bd96 }), sock = new THREE.MeshLambertMaterial({ color: 0x0b1a44 }), hair = new THREE.MeshLambertMaterial({ color: 0x2b1d14 });
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.46, 0.62), shirt); torso.position.z = 1.28;
  const hip = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.42, 0.26), shorts); hip.position.z = 0.92;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12), skin); head.position.z = 1.74;
  const hairM = new THREE.Mesh(new THREE.SphereGeometry(0.135, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), hair); hairM.position.z = 1.76; hairM.rotation.x = Math.PI / 2;
  playerMesh.add(torso, hip, head, hairM);
  for (const side of [-1, 1]) {
    const leg = new THREE.Group(); leg.position.set(0, side * 0.11, 0.84);
    const l = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.13, 0.8), sock); l.position.z = -0.4;
    leg.add(l); playerMesh.add(leg); legs.push(leg);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.55), skin); arm.position.set(0, side * 0.3, 1.3);
    playerMesh.add(arm); legs.push(arm);
  }
}
scene.add(playerMesh);
const playerShadow = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), shadowMat);
scene.add(playerShadow);

/* ---------------- Noche / día ---------------- */
function applyLighting() {
  paintSky();
  if (night) {
    hemi.color.set(0x8fa3d6); hemi.groundColor.set(0x1a2333); hemi.intensity = 0.55;
    sun.color.set(0xfff4dc); sun.intensity = 2.2; sun.position.set(0, -20, 120);
    scene.fog.color.set(0x0c1636);
    groundMat.color.set(0x141c38); apronMat.color.set(0x2a3150);
    lampMat.color.set(0xfffbe8); glowMat.opacity = 1;
    mountainMat.color.set(0x141d40);
  } else {
    hemi.color.set(0xdfeaff); hemi.groundColor.set(0x5a6a3a); hemi.intensity = 1.6;
    sun.color.set(0xfff1dc); sun.intensity = 1.9; sun.position.set(-60, -80, 120);
    scene.fog.color.set(0xe6dccb);
    groundMat.color.set(0x8f8a67); apronMat.color.set(0x9a9aa0);
    lampMat.color.set(0xe6e9ef); glowMat.opacity = 0;
    mountainMat.color.set(0xa3b0c4);
  }
}

/* ---------------- Física ---------------- */
const ROLL_C = 1.1, ROLL_K = 0.35;
const GOAL_SECTION = { "-1": "projects", "1": "contact" };
let goals = 0, shots = 0, now = 0, possession = true, kickCd = 0, hasMoved = false, hasKicked = false, pendingOlympic = false;

function rollDistance(v0) { return v0 / ROLL_K - (ROLL_C / (ROLL_K * ROLL_K)) * Math.log(1 + (ROLL_K * v0) / ROLL_C); }
function rollSpeed(dist) {
  let lo = 0, hi = 90;
  for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; rollDistance(m) < dist ? (lo = m) : (hi = m); }
  return hi;
}
const inNet = (s, x, y, z) => s * x > HL && s * x < HL + GOAL_D && Math.abs(y) < GOAL_HALF && z + BALL_R < GOAL_H;

function kick(vx, vy, vz, power) {
  ball.vx = vx; ball.vy = vy; ball.vz = vz;
  if (ball.z <= 0) ball.z = 0.001;
  UI.sfx.kick(power);
}
function placeBall(x, y, z = 0) {
  Object.assign(ball, { x, y, z, vx: 0, vy: 0, vz: 0, state: "play", auto: null, shot: null });
}
function ballToFeet() {
  placeBall(player.x + Math.cos(player.face) * BALL_AHEAD, player.y + Math.sin(player.face) * BALL_AHEAD);
  possession = true; kickCd = 0;
}

function physics(dt) {
  const b = ball;
  const px = b.x, py = b.y, pz = b.z;
  b.vz -= GRAV * dt;
  const sp = Math.hypot(b.vx, b.vy);
  if (b.z <= 0.001 && b.vz <= 0) {
    const ns = Math.max(0, sp - (ROLL_C + ROLL_K * sp) * dt);
    if (sp > 0) { b.vx *= ns / sp; b.vy *= ns / sp; }
  } else { const k = 1 - 0.05 * dt; b.vx *= k; b.vy *= k; }
  b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
  if (b.z < 0) {
    b.z = 0;
    if (b.vz < -1.6) { b.vz = -b.vz * 0.5; b.vx *= 0.9; b.vy *= 0.9; } else b.vz = 0;
  }

  if (b.state === "net") {
    const s = b.netSide, back = HL + GOAL_D * 0.7 - BALL_R;
    if (s * b.x > back) { b.x = s * back; b.vx *= -0.15; }
    if (s * b.x < HL + BALL_R) { b.x = s * (HL + BALL_R); b.vx = Math.abs(b.vx) * 0.2 * s; }
    if (Math.abs(b.y) > GOAL_HALF - BALL_R) { b.y = Math.sign(b.y) * (GOAL_HALF - BALL_R); b.vy *= -0.2; }
    if (b.z + 2 * BALL_R > GOAL_H) { b.z = GOAL_H - 2 * BALL_R; b.vz = Math.min(0, b.vz); }
    return;
  }

  for (const s of [-1, 1]) {
    if (s * px <= HL && s * b.x > HL) {
      const t = (s * HL - px) / (b.x - px);
      const cy = py + (b.y - py) * t, cz = pz + (b.z - pz) * t + BALL_R, ay = Math.abs(cy);
      if (ay < GOAL_HALF - BALL_R && cz < GOAL_H - BALL_R) { scoreGoal(s); return; }
      if (Math.abs(ay - GOAL_HALF) < BALL_R + 0.07 && cz < GOAL_H + BALL_R) {
        b.x = s * (HL - 0.02); b.vx = -b.vx * 0.6; b.vy += (ay > GOAL_HALF ? 1 : -1) * Math.sign(cy) * 2;
        UI.sfx.post(); UI.toast("¡Palo! 😱"); b.shot = null; b.auto = null; possession = false; kickCd = 0.4;
      } else if (ay < GOAL_HALF && Math.abs(cz - GOAL_H) < BALL_R + 0.07) {
        b.x = s * (HL - 0.02); b.vx = -b.vx * 0.55; b.vz = cz > GOAL_H ? Math.abs(b.vz) + 1.5 : -Math.abs(b.vz);
        UI.sfx.post(); UI.toast("¡Travesaño! 😱"); b.shot = null; b.auto = null;
      } else if (b.shot) {
        UI.toast(cz > GOAL_H ? "¡Se fue alta! Probá con menos fuerza" : "¡Afuera! Casi…");
        b.shot = null;
      }
    }
    if (inNet(s, b.x, b.y, b.z) && !inNet(s, px, py, pz)) {
      b.x = px; b.y = py; b.z = pz;
      if (s * px >= HL + GOAL_D * 0.6) b.vx = -b.vx * 0.3;
      else if (Math.abs(py) >= GOAL_HALF) b.vy = -b.vy * 0.3;
      else b.vz = Math.abs(b.vz) * 0.3;
    }
  }

  const fast = Math.hypot(b.vx, b.vy) > 6 && !possession;
  if (Math.abs(b.x) > BOARD_X - BALL_R) { b.x = Math.sign(b.x) * (BOARD_X - BALL_R); b.vx = -b.vx * 0.5; if (fast) UI.sfx.thud(); }
  if (Math.abs(b.y) > BOARD_Y - BALL_R) { b.y = Math.sign(b.y) * (BOARD_Y - BALL_R); b.vy = -b.vy * 0.5; if (fast) UI.sfx.thud(); }

  for (const d of dummies) {
    if (b.auto && b.auto !== d.id) continue;
    const dx = b.x - d.x, dy = b.y - d.y, dist = Math.hypot(dx, dy), min = DUMMY_R + BALL_R;
    if (dist >= min || b.z > DUMMY_H) continue;
    const nx = dist > 0 ? dx / dist : 0, ny = dist > 0 ? dy / dist : 1;
    b.x = d.x + nx * min; b.y = d.y + ny * min;
    const vn = b.vx * nx + b.vy * ny, speed = Math.hypot(b.vx, b.vy);
    if (vn < 0) { b.vx -= 1.55 * vn * nx; b.vy -= 1.55 * vn * ny; }
    if (possession) { possession = false; kickCd = 0.6; b.vx += nx * 3; b.vy += ny * 3; }
    d.wobV += Math.min(speed, 25) * 0.05;
    if (now - d.last > 3 && (speed > 2 || b.auto === d.id)) {
      d.last = now;
      UI.sfx.thud();
      UI.toast(`¡Le pegaste a «${UI.labels[d.id]}»!`);
      b.auto = null; b.shot = null;
      setTimeout(() => UI.openSection(d.id), reduceMotion ? 0 : 450);
    }
  }

  if (Math.hypot(b.vx, b.vy) < 0.05 && b.z <= 0.001 && Math.abs(b.vz) < 0.01) { b.vx = b.vy = 0; b.auto = null; b.shot = null; }
}

function scoreGoal(s) {
  const b = ball;
  b.state = "net"; b.netSide = s;
  b.vx *= 0.35; b.vy *= 0.5;
  b.auto = null; b.shot = null;
  possession = false;
  goals++;
  UI.setScore(goals, shots);
  UI.banner("¡GOOOL!");
  UI.sfx.whistle(); UI.sfx.crowd(1);
  celebrate = 3.2;
  crowdLevel = Math.max(crowdLevel, 0.25);
  burst();
  setTimeout(() => UI.openSection(GOAL_SECTION[String(s)], respawn), reduceMotion ? 200 : 1600);
}
function respawn() {
  if (ball.state !== "net") return;
  Object.assign(player, { x: START.x, y: START.y, vx: 0, vy: 0, face: Math.PI / 2 });
  ballToFeet();
}

/* ---------------- Jugador ---------------- */
const input = { keys: new Set(), charging: false, charge: 0, dragYaw: 0 };
const joy = { id: null, ox: 0, oy: 0, dx: 0, dy: 0 };
const JOY_R = 52;

function updatePlayer(dt) {
  const pl = player, k = input.keys;
  let fwd = -joy.dy, turn = joy.dx;
  if (k.has("arrowup") || k.has("w")) fwd += 1;
  if (k.has("arrowdown") || k.has("s")) fwd -= 1;
  if (k.has("arrowleft") || k.has("a")) turn -= 1;
  if (k.has("arrowright") || k.has("d")) turn += 1;
  fwd = clamp(fwd, -1, 1); turn = clamp(turn, -1, 1);
  // con el joystick, girar un poco frena (así podés pivotear sobre la pelota)
  const turnRate = 2.6 * (1 - Math.min(0.4, Math.abs(fwd) * 0.3));
  pl.face -= turn * turnRate * dt;
  pl.face -= input.dragYaw; input.dragYaw = 0;
  if (Math.abs(fwd) > 0.05 || Math.abs(turn) > 0.05) hasMoved = true;

  const maxV = (possession ? 8 : 9) * (fwd < 0 ? 0.45 : 1);
  const fx = Math.cos(pl.face), fy = Math.sin(pl.face);
  const tvx = fx * fwd * maxV, tvy = fy * fwd * maxV;
  const a = 1 - Math.exp(-dt * 6);
  pl.vx += (tvx - pl.vx) * a; pl.vy += (tvy - pl.vy) * a;
  const px = pl.x;
  pl.x += pl.vx * dt; pl.y += pl.vy * dt;

  pl.x = clamp(pl.x, -BOARD_X + 0.6, BOARD_X - 0.6);
  pl.y = clamp(pl.y, -BOARD_Y + 0.6, BOARD_Y - 0.6);
  // arcos: no se puede entrar por adelante ni atravesar la red
  if (Math.abs(pl.x) > HL - 0.35 && Math.abs(pl.y) < GOAL_HALF + 0.45 && Math.abs(pl.x) < HL + GOAL_D + 0.4) {
    if (Math.abs(px) <= HL - 0.35) pl.x = Math.sign(pl.x) * (HL - 0.35);
    else pl.y = Math.sign(pl.y || 1) * (GOAL_HALF + 0.45);
  }
  for (const d of dummies) {
    const dx = pl.x - d.x, dy = pl.y - d.y, dist = Math.hypot(dx, dy), min = DUMMY_R + PLAYER_R;
    if (dist < min && dist > 0) { pl.x = d.x + (dx / dist) * min; pl.y = d.y + (dy / dist) * min; }
  }
  const speed = Math.hypot(pl.vx, pl.vy);
  pl.run += speed * dt * 0.32;
  pl.kickAnim = Math.max(0, pl.kickAnim - dt);
}

function updatePossession(dt) {
  kickCd = Math.max(0, kickCd - dt);
  const b = ball, pl = player;
  if (b.state !== "play") { possession = false; return; }
  const fx = Math.cos(pl.face), fy = Math.sin(pl.face);
  const tx = pl.x + fx * BALL_AHEAD, ty = pl.y + fy * BALL_AHEAD;
  const d = Math.hypot(b.x - pl.x, b.y - pl.y);
  if (!possession && kickCd <= 0 && !b.auto && b.z < 0.5 && d < 1.7 && Math.hypot(b.vx - pl.vx, b.vy - pl.vy) < 20) possession = true;
  if (!possession) return;
  if (d > 3.5) { possession = false; return; }
  b.vx = pl.vx + (tx - b.x) * 14;
  b.vy = pl.vy + (ty - b.y) * 14;
  if (b.z > 0.02) b.vz = Math.min(b.vz, 0);
}

// dirección del remate: hacia donde mirás, con ayuda si el tiro va cerca del arco
function kickDir(power) {
  let dx = Math.cos(player.face), dy = Math.sin(player.face);
  if (power > 0.25) {
    for (const s of [-1, 1]) {
      const toLine = s * HL - ball.x;
      if (s * toLine <= 0.5 || Math.abs(toLine) > 45 || s * dx <= 0.15) continue;
      const yCross = ball.y + (dy / dx) * toLine;
      if (Math.abs(yCross) > GOAL_HALF + 9) continue;
      const ty = clamp(yCross, -GOAL_HALF * 0.7, GOAL_HALF * 0.7);
      const gx = s * (HL + 0.5) - ball.x, gy = ty - ball.y, l = Math.hypot(gx, gy);
      dx = gx / l; dy = gy / l;
    }
  }
  return { x: dx, y: dy };
}

function doKick(power) {
  const b = ball, pl = player;
  const d = Math.hypot(b.x - pl.x, b.y - pl.y);
  if (b.state !== "play" || (!possession && !(d < 2.2 && b.z < 0.8))) return;
  possession = false; kickCd = 0.45;
  const dir = kickDir(power);
  const speed = 9 + power * 24;
  const vz = power > 0.6 ? (power - 0.6) * 14 : power > 0.3 ? 1.2 : 0;
  b.auto = null;
  if (power >= 0.25) { b.shot = { t: now }; shots++; UI.setScore(goals, shots); } else b.shot = null;
  kick(dir.x * speed + pl.vx * 0.2, dir.y * speed + pl.vy * 0.2, vz, power);
  pl.kickAnim = 0.25;
  hasKicked = true;
  UI.hideHint();
}
function startCharge() { if (!UI.isPanelOpen() && !input.charging) { input.charging = true; input.charge = 0; } }
function releaseCharge() { if (!input.charging) return; input.charging = false; doKick(Math.max(0.15, input.charge)); input.charge = 0; }
function resetInput() { input.keys.clear(); input.charging = false; input.charge = 0; joy.id = null; joy.dx = joy.dy = 0; drag = null; }

/* ---------------- Tiros automáticos (menú y carteles) ---------------- */
function autoShoot(id) {
  if (UI.isPanelOpen()) return;
  if (reduceMotion) { UI.openSection(id); return; }
  const b = ball;
  possession = false; kickCd = 1.2;
  const isGoal = id === "projects" || id === "contact";
  let from;
  if (isGoal) { const s = id === "projects" ? -1 : 1; from = { x: s * 30, y: -2 }; }
  else { const d = dummies.find((x) => x.id === id); from = { x: d.x, y: d.y - 12 }; }
  // si la pelota está en mala posición, aparece en un lugar limpio para el tiro
  const target = isGoal ? { x: (id === "projects" ? -1 : 1) * (HL + 1), y: 0 } : dummies.find((x) => x.id === id);
  const bad = b.state !== "play" || b.z > 1 || (isGoal && (HL - Math.abs(b.x) < 6 || Math.sign(b.x) !== Math.sign(target.x) && Math.abs(b.x) > 5 || Math.abs(b.y) > 25)) || (!isGoal && Math.hypot(b.x - target.x, b.y - target.y) < 4);
  if (bad) placeBall(from.x, from.y, 3);
  setTimeout(() => {
    const dx = target.x - b.x, dy = target.y - b.y, dist = Math.hypot(dx, dy);
    const v = rollSpeed(dist) + (isGoal ? 8 : 5);
    b.auto = id; possession = false; kickCd = 1.2;
    kick((dx / dist) * v, (dy / dist) * v, 0, 0.6);
    if (isGoal) { shots++; UI.setScore(goals, shots); }
  }, bad ? 700 : 0);
}
UI.onGo(autoShoot);

/* ---------------- Proyección para la capa 2D ---------------- */
const _v = new THREE.Vector3();
function toScreen(x, y, z) {
  _v.set(x, y, z).project(camera);
  if (_v.z > 1 || _v.z < -1) return null;
  return { x: ((_v.x + 1) / 2) * W, y: ((1 - _v.y) / 2) * H };
}

/* ---------------- Entrada ---------------- */
let labels = [], hover = null, drag = null;
function pointerPos(e) { const r = overlay.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
const hitLabel = (pt) => labels.find((l) => pt.x >= l.x && pt.x <= l.x + l.w && pt.y >= l.y && pt.y <= l.y + l.h);

overlay.addEventListener("pointerdown", (e) => {
  if (UI.isPanelOpen()) return;
  const pt = pointerPos(e);
  const lab = hitLabel(pt);
  if (lab && lab.turnTo !== undefined) { player.face = lab.turnTo; hasMoved = true; return; } // girar hacia esa sección
  if (lab) { autoShoot(lab.id); return; }
  try { overlay.setPointerCapture(e.pointerId); } catch { /* no pasa nada */ }
  if (e.pointerType !== "mouse") {
    if (joy.id !== null) return;
    joy.id = e.pointerId; joy.ox = pt.x; joy.oy = pt.y; joy.dx = joy.dy = 0;
    UI.hideHint();
  } else {
    drag = { x: pt.x }; // con el mouse: arrastrar para mirar a los costados
    overlay.style.cursor = "grabbing";
  }
});
overlay.addEventListener("pointermove", (e) => {
  const pt = pointerPos(e);
  if (e.pointerId === joy.id) {
    let dx = pt.x - joy.ox, dy = pt.y - joy.oy;
    const l = Math.hypot(dx, dy);
    if (l > JOY_R) { joy.ox += (dx / l) * (l - JOY_R); joy.oy += (dy / l) * (l - JOY_R); dx = pt.x - joy.ox; dy = pt.y - joy.oy; }
    joy.dx = dx / JOY_R; joy.dy = dy / JOY_R;
    return;
  }
  if (drag) { input.dragYaw += (pt.x - drag.x) * 0.006; drag.x = pt.x; hasMoved = true; return; }
  if (e.pointerType === "mouse" && !UI.isPanelOpen()) {
    const lab = hitLabel(pt);
    hover = lab ? lab.id : null;
    overlay.style.cursor = hover ? "pointer" : "grab";
  }
});
const endPointer = (e) => {
  if (e.pointerId === joy.id) { joy.id = null; joy.dx = joy.dy = 0; }
  if (drag) { drag = null; overlay.style.cursor = "grab"; }
};
overlay.addEventListener("pointerup", endPointer);
overlay.addEventListener("pointercancel", endPointer);

const KEYS = ["arrowleft", "arrowright", "arrowup", "arrowdown", "a", "d", "w", "s"];
window.addEventListener("keydown", (e) => {
  if (UI.isPanelOpen() || e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (KEYS.includes(k)) { input.keys.add(k); e.preventDefault(); UI.hideHint(); }
  else if (k === " " || k === "spacebar") { e.preventDefault(); if (!e.repeat) startCharge(); }
  else if (k === "c") toggleCam();
});
window.addEventListener("keyup", (e) => {
  const k = e.key.toLowerCase();
  input.keys.delete(k);
  if (k === " " || k === "spacebar") { e.preventDefault(); releaseCharge(); }
});
window.addEventListener("blur", resetInput);
document.querySelectorAll(".menu button, .toggles button").forEach((b) => b.addEventListener("click", () => b.blur()));

const kickBtn = document.getElementById("btn-kick");
kickBtn.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  try { kickBtn.setPointerCapture(e.pointerId); } catch { /* no pasa nada */ }
  kickBtn.classList.add("down");
  startCharge();
});
const kickUp = () => { kickBtn.classList.remove("down"); releaseCharge(); };
kickBtn.addEventListener("pointerup", kickUp);
kickBtn.addEventListener("pointercancel", kickUp);
kickBtn.addEventListener("contextmenu", (e) => e.preventDefault());

const camBtn = document.getElementById("btn-cam");
function toggleCam() {
  camMode = camMode === "fp" ? "tp" : "fp";
  const label = camMode === "fp" ? "Cámara en 3ª persona (tecla C)" : "Cámara en 1ª persona (tecla C)";
  camBtn.textContent = camMode === "fp" ? "🎥" : "👀";
  camBtn.title = label; camBtn.setAttribute("aria-label", label);
}
camBtn.addEventListener("click", toggleCam);

const nightBtn = document.getElementById("btn-night");
const nightLabel = () => {
  const label = night ? "Modo día" : "Modo noche";
  nightBtn.textContent = night ? "☀️" : "🌙";
  nightBtn.title = label; nightBtn.setAttribute("aria-label", label);
};
nightBtn.addEventListener("click", () => { night = !night; nightLabel(); applyLighting(); });

UI.onVisit((n, total) => {
  crowdTarget = 0.04 + 0.96 * (n / total);
  celebrate = Math.max(celebrate, 1.2);
  if (n === total) pendingOlympic = true;
});
document.getElementById("panel").addEventListener("close", () => {
  // al volver de una sección, la pelota vuelve a tus pies si quedó lejos
  setTimeout(() => {
    if (ball.state === "play" && !possession && Math.hypot(ball.x - player.x, ball.y - player.y) > 6) ballToFeet();
  }, 50);
  if (!pendingOlympic) return;
  pendingOlympic = false;
  setTimeout(() => {
    UI.banner("¡VUELTA OLÍMPICA!");
    UI.sfx.crowd(1.3); UI.sfx.whistle(true);
    celebrate = 5;
    burst(260);
    UI.toast("¡Llenaste el estadio! Gracias por la visita 💙", 3500);
  }, 400);
});

/* ---------------- Cámara ---------------- */
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
function updateCamera(dt, snap) {
  const pl = player, fx = Math.cos(pl.face), fy = Math.sin(pl.face);
  const speed = Math.hypot(pl.vx, pl.vy);
  const bob = reduceMotion ? 0 : Math.sin(pl.run * Math.PI * 4) * 0.035 * Math.min(1, speed / 5);
  let pos, look;
  if (camMode === "fp") {
    // los ojos van apenas detrás del jugador para que la pelota al pie entre en cuadro
    pos = _p.set(pl.x - fx * 0.8, pl.y - fy * 0.8, EYE + bob);
    look = new THREE.Vector3(pl.x + fx * 6, pl.y + fy * 6, EYE * 0.2);
  } else {
    pos = _p.set(pl.x - fx * 5.5, pl.y - fy * 5.5, 3.1);
    look = new THREE.Vector3(pl.x + fx * 5, pl.y + fy * 5, 0.6);
  }
  const k = snap ? 1 : 1 - Math.exp(-dt * (camMode === "fp" ? 30 : 8));
  camPos.lerp(pos, k);
  camLook.lerp(look, k);
  if (snap) { camPos.copy(pos); camLook.copy(look); }
  camera.position.copy(camPos);
  camera.lookAt(camLook);
  playerMesh.visible = camMode === "tp";
  playerShadow.visible = camMode === "tp";
}

/* ---------------- Capa 2D: carteles, minimapa, joystick, confetti ---------------- */
// Cartel flotante: primero se mide (para acomodarlo sin pisar otros) y después se dibuja
function measurePill(x, y, text, visited) {
  octx.font = "700 13px Archivo, system-ui, sans-serif";
  const label = visited ? `✓ ${text}` : text;
  const w = octx.measureText(label).width + 22, h = 26;
  const cx = clamp(x, w / 2 + 6, W - w / 2 - 6);
  return { label, ax: x, ay: y, x: Math.round(cx - w / 2), y: Math.round(y - h - 6), w, h };
}
function drawPill(r, active, visited) {
  const c = octx;
  c.font = "700 13px Archivo, system-ui, sans-serif";
  c.fillStyle = active ? "#ffcf4a" : visited ? "#0b1a44" : "#ffffff";
  c.shadowColor = "rgba(0,0,0,0.35)"; c.shadowBlur = 10; c.shadowOffsetY = 3;
  c.beginPath(); c.roundRect(r.x, r.y, r.w, r.h, 13); c.fill();
  c.shadowColor = "transparent";
  const tx = clamp(r.ax, r.x + 10, r.x + r.w - 10);
  if (r.ay - (r.y + r.h) > 8) { // si se movió para no pisar otro, una línea lo une con su objetivo
    c.strokeStyle = c.fillStyle; c.lineWidth = 2;
    c.beginPath(); c.moveTo(tx, r.y + r.h); c.lineTo(r.ax, r.ay); c.stroke();
  } else {
    c.beginPath(); c.moveTo(tx - 6, r.y + r.h); c.lineTo(tx + 6, r.y + r.h); c.lineTo(tx, r.y + r.h + 6); c.fill();
  }
  c.fillStyle = active || !visited ? "#0b1a44" : "#ffffff";
  c.textAlign = "center"; c.textBaseline = "middle";
  c.fillText(r.label, r.x + r.w / 2, r.y + r.h / 2 + 1);
}
const overlaps = (a, b) => a.x < b.x + b.w + 4 && b.x < a.x + a.w + 4 && a.y < b.y + b.h + 4 && b.y < a.y + a.h + 4;
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const minimap = { x: 0, y: 0, w: 0, h: 0 };
function layoutMinimap() {
  const hud = document.querySelector(".hud-top").getBoundingClientRect();
  minimap.w = W < 600 ? 116 : 168;
  minimap.h = minimap.w * (2 * BOARD_Y) / (2 * BOARD_X);
  minimap.x = W - minimap.w - (W < 600 ? 10 : 18);
  minimap.y = hud.bottom + 8;
}
function drawMinimap() {
  const c = octx, m = minimap;
  const X = (x) => m.x + ((x + BOARD_X) / (2 * BOARD_X)) * m.w, Y = (y) => m.y + ((BOARD_Y - y) / (2 * BOARD_Y)) * m.h;
  c.save();
  c.globalAlpha = 0.92;
  c.fillStyle = "#2f7a35"; c.strokeStyle = "rgba(255,255,255,0.9)"; c.lineWidth = 1.5;
  c.beginPath(); c.roundRect(m.x - 4, m.y - 4, m.w + 8, m.h + 8, 8); c.fillStyle = "rgba(5,10,28,0.7)"; c.fill();
  c.fillStyle = "#2f7a35"; c.fillRect(m.x, m.y, m.w, m.h);
  c.lineWidth = 1; c.strokeRect(X(-HL), Y(HW), X(HL) - X(-HL), Y(-HW) - Y(HW));
  c.beginPath(); c.moveTo(X(0), Y(HW)); c.lineTo(X(0), Y(-HW)); c.stroke();
  c.beginPath(); c.arc(X(0), Y(0), (9.15 / (2 * BOARD_X)) * m.w, 0, Math.PI * 2); c.stroke();
  c.font = "700 9px Archivo, system-ui, sans-serif"; c.textAlign = "center"; c.textBaseline = "middle";
  for (const s of [-1, 1]) {
    const id = GOAL_SECTION[String(s)], vis = UI.isVisited(id);
    c.fillStyle = vis ? "#ffffff" : "#ffcf4a";
    c.fillRect(X(s * HL) - (s > 0 ? 0 : 3), Y(GOAL_HALF * 2.2), 3, Y(-GOAL_HALF * 2.2) - Y(GOAL_HALF * 2.2));
  }
  for (const d of dummies) {
    const vis = UI.isVisited(d.id);
    c.fillStyle = vis ? "#ffffff" : "#ffcf4a";
    c.beginPath(); c.arc(X(d.x), Y(d.y), 3.5, 0, Math.PI * 2); c.fill();
  }
  c.fillStyle = "#ffffff"; c.beginPath(); c.arc(X(ball.x), Y(ball.y), 2.2, 0, Math.PI * 2); c.fill();
  const a = player.face, px = X(player.x), py = Y(player.y);
  c.fillStyle = "#4f86ff"; c.strokeStyle = "#ffffff"; c.lineWidth = 1.2;
  c.beginPath();
  c.moveTo(px + Math.cos(a) * 7, py - Math.sin(a) * 7);
  c.lineTo(px + Math.cos(a + 2.5) * 5, py - Math.sin(a + 2.5) * 5);
  c.lineTo(px + Math.cos(a - 2.5) * 5, py - Math.sin(a - 2.5) * 5);
  c.closePath(); c.fill(); c.stroke();
  c.restore();
}

const confetti = [];
function burst(n = 160) {
  if (reduceMotion) n = 30;
  const colors = ["#ffffff", "#1d3f94", "#2a56c6", "#a9c8ff", "#ffcf4a"];
  for (let i = 0; i < n; i++) confetti.push({ x: Math.random() * W, y: -20 - Math.random() * H * 0.4, vx: (Math.random() - 0.5) * 60, vy: 60 + Math.random() * 120, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 10, c: colors[i % colors.length], w: 6 + Math.random() * 6, h: 3 + Math.random() * 4, life: 5 });
}
function drawConfetti(dt) {
  const c = octx;
  for (let i = confetti.length - 1; i >= 0; i--) {
    const p = confetti[i];
    p.life -= dt; p.vy += 30 * dt; p.x += (p.vx + Math.sin(now * 3 + i) * 30) * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
    if (p.life <= 0 || p.y > H + 20) { confetti.splice(i, 1); continue; }
    c.save(); c.translate(p.x, p.y); c.rotate(p.rot);
    c.fillStyle = p.c; c.globalAlpha = Math.min(1, p.life);
    c.fillRect(-p.w / 2, -p.h / 2, p.w, Math.abs(Math.cos(p.rot * 2)) * p.h + 1);
    c.restore();
  }
}

function drawOverlay(dt) {
  const c = octx;
  c.setTransform(DPR, 0, 0, DPR, 0, 0);
  c.clearRect(0, 0, W, H);
  labels = [];
  const items = [
    ...dummies.map((d) => ({ id: d.id, text: UI.labels[d.id], x: d.x, y: d.y, z: DUMMY_H + 0.7 })),
    ...[-1, 1].map((s) => ({ goal: true, id: GOAL_SECTION[String(s)], text: `⚽ ${UI.labels[GOAL_SECTION[String(s)]]}`, x: s * HL, y: 0, z: GOAL_H + 0.55 })),
  ];
  // los más cercanos eligen lugar primero; los lejanos se corren hacia arriba si se pisan
  const hudBottom = minimap.y - 8;
  const placed = [{ x: minimap.x - 6, y: minimap.y - 6, w: minimap.w + 12, h: minimap.h + 12 }];
  const shown = [], offscreen = [];
  items.sort((a, b) => Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(b.x - player.x, b.y - player.y));
  for (const it of items) {
    const vis = UI.isVisited(it.id);
    const p = toScreen(it.x, it.y, it.z);
    if (!p || p.x < -20 || p.x > W + 20) { if (!vis) offscreen.push(it); continue; }
    // solo los carteles cercanos (los arcos se ven desde más lejos); se desvanecen al alejarse
    const dist = Math.hypot(it.x - player.x, it.y - player.y), maxD = it.goal ? 64 : 36;
    if (dist > maxD || p.y < hudBottom) continue;
    const r = measurePill(p.x, p.y, it.text, vis);
    r.alpha = clamp((maxD - dist) / 10, 0, 1);
    for (let tries = 0; tries < 4 && placed.some((o) => overlaps(r, o)); tries++) r.y -= r.h + 6;
    if (r.y < hudBottom) continue;
    placed.push(r);
    shown.push([r, it, vis]);
  }
  for (const [r, it, vis] of shown.reverse()) {
    c.globalAlpha = r.alpha;
    drawPill(r, hover === it.id, vis);
    c.globalAlpha = 1;
    labels.push({ id: it.id, x: r.x, y: r.y, w: r.w, h: r.h + 6 });
  }

  // una flecha en el borde hacia la sección pendiente más cercana que no estás mirando
  offscreen.sort((a, b) => Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(b.x - player.x, b.y - player.y));
  const side = { left: 0, right: 0 };
  for (const it of offscreen.slice(0, 1)) {
    const bearing = Math.atan2(it.y - player.y, it.x - player.x);
    const rel = wrapAngle(bearing - player.face);
    const left = rel > 0;
    const k = left ? side.left++ : side.right++;
    const text = left ? `◀ ${UI.labels[it.id]}` : `${UI.labels[it.id]} ▶`;
    c.font = "800 13px Archivo, system-ui, sans-serif";
    const w = c.measureText(text).width + 20, h = 28;
    const x = left ? 8 : W - w - 8, y = H * 0.42 + k * (h + 8);
    c.fillStyle = "rgba(255,207,74,0.95)";
    c.shadowColor = "rgba(0,0,0,0.35)"; c.shadowBlur = 8;
    c.beginPath(); c.roundRect(x, y, w, h, 14); c.fill();
    c.shadowColor = "transparent";
    c.fillStyle = "#0b1a44"; c.textAlign = "center"; c.textBaseline = "middle";
    c.fillText(text, x + w / 2, y + h / 2 + 1);
    labels.push({ id: it.id, x, y, w, h, turnTo: bearing });
  }
  // potencia del remate
  if (input.charging) {
    const w = Math.min(220, W * 0.5), x = (W - w) / 2, y = H - (TOUCH ? 150 : 70);
    c.fillStyle = "rgba(5,10,28,0.7)"; c.beginPath(); c.roundRect(x - 4, y - 4, w + 8, 18, 9); c.fill();
    const p = input.charge;
    c.fillStyle = p < 0.5 ? "#ffffff" : p < 0.8 ? "#ffcf4a" : "#ff6b4a";
    c.beginPath(); c.roundRect(x, y, w * p, 10, 5); c.fill();
    c.font = "800 12px Archivo, system-ui, sans-serif"; c.textAlign = "center"; c.fillStyle = "#fff";
    c.fillText(p > 0.8 ? "¡Va alta!" : "Potencia", W / 2, y - 12);
  }

  // mensajes de arranque
  if (!hasKicked) {
    const msg = !hasMoved ? (TOUCH ? "Apoyá el dedo y arrastrá para correr" : "W / flechas para correr · A D para girar") : TOUCH ? "¡Tocá PATEAR!" : "¡Apretá ESPACIO para patear!";
    c.font = "800 15px Archivo, system-ui, sans-serif"; c.textAlign = "center"; c.textBaseline = "middle";
    c.fillStyle = "#ffffff"; c.shadowColor = "rgba(0,0,0,0.75)"; c.shadowBlur = 8;
    c.fillText(msg, W / 2, H * 0.56 + Math.sin(now * 3) * 3);
    c.shadowColor = "transparent";
  }

  if (joy.id !== null) {
    c.fillStyle = "rgba(255,255,255,0.12)"; c.strokeStyle = "rgba(255,255,255,0.5)"; c.lineWidth = 2;
    c.beginPath(); c.arc(joy.ox, joy.oy, JOY_R, 0, Math.PI * 2); c.fill(); c.stroke();
    c.fillStyle = "rgba(255,255,255,0.85)";
    c.beginPath(); c.arc(joy.ox + joy.dx * JOY_R, joy.oy + joy.dy * JOY_R, 22, 0, Math.PI * 2); c.fill();
  }
  drawMinimap();
  drawConfetti(dt);
}

/* ---------------- Loop ---------------- */
function resize() {
  W = window.innerWidth; H = window.innerHeight;
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setSize(W, H);
  overlay.width = Math.round(W * DPR); overlay.height = Math.round(H * DPR);
  camera.aspect = W / H;
  const hfov = (W < H ? 70 : 84) * (Math.PI / 180);
  camera.fov = clamp((2 * Math.atan(Math.tan(hfov / 2) / camera.aspect) * 180) / Math.PI, 50, 100);
  camera.updateProjectionMatrix();
  layoutMinimap();
}

// Calidad automática: si el teléfono no llega a ~40 FPS, bajamos la resolución
const perf = { t: 0, frames: 0, level: 0 };
function trackPerformance(raw) {
  if (perf.level >= 2 || UI.isPanelOpen() || document.hidden || raw > 0.5) return;
  perf.t += raw; perf.frames++;
  if (perf.t < 3) return;
  const fps = perf.frames / perf.t;
  perf.t = 0; perf.frames = 0;
  if (fps >= 40) return;
  perf.level++;
  const base = Math.min(window.devicePixelRatio || 1, 1.75);
  renderer.setPixelRatio(perf.level === 1 ? Math.min(base, 1) : 0.75);
  if (perf.level === 2) fanHeads.visible = false;
  renderer.setSize(W, H);
}

let ready = false;
let last = performance.now(), acc = 0;
function frame(t) {
  const raw = (t - last) / 1000;
  const dt = Math.min(0.25, raw);
  trackPerformance(raw);
  rotateDisplays();
  last = t; now = t / 1000;
  if (UI.isPanelOpen() && (joy.id !== null || input.keys.size || input.charging || drag)) resetInput();
  if (input.charging) input.charge = Math.min(1, input.charge + dt / 1.1);
  acc += dt;
  while (acc >= 1 / 120) { updatePlayer(1 / 120); updatePossession(1 / 120); physics(1 / 120); acc -= 1 / 120; }

  // pelota: posición y rodado
  const sp = Math.hypot(ball.vx, ball.vy);
  ballMesh.position.set(ball.x, ball.y, ball.z + BALL_R);
  if (sp > 0.02) {
    _q.setFromAxisAngle(_s.set(-ball.vy / sp, ball.vx / sp, 0), (sp * dt) / BALL_R);
    ballMesh.quaternion.premultiply(_q);
    _q.identity();
  }
  ballShadow.position.set(ball.x, ball.y, 0.015);
  const bs = 0.5 + ball.z * 0.15;
  ballShadow.scale.set(bs, bs, 1);

  // jugador (se ve en tercera persona)
  playerMesh.position.set(player.x, player.y, 0);
  playerMesh.rotation.z = player.face;
  const pspeed = Math.hypot(player.vx, player.vy), swing = Math.sin(player.run * Math.PI * 2) * Math.min(1, pspeed / 5) * 0.7;
  legs[0].rotation.y = swing; legs[2].rotation.y = player.kickAnim > 0 ? -1.1 : -swing;
  legs[1].rotation.y = -swing * 0.8; legs[3].rotation.y = swing * 0.8;
  playerShadow.position.set(player.x, player.y, 0.012);

  // muñecos y anillos
  const sdt = Math.min(dt, 1 / 30), pulse = 0.5 + 0.5 * Math.sin(now * 3);
  for (const d of dummies) {
    d.wobV += (-d.wob * 70 - d.wobV * 5) * sdt; d.wob += d.wobV * sdt;
    d.mesh.rotation.x = d.wob * 0.5;
    const vis = UI.isVisited(d.id);
    d.ring.material.color.set(vis ? 0xffffff : 0xffcf4a);
    d.ring.material.opacity = vis ? 0.35 : 0.45 + pulse * 0.45;
  }

  crowdLevel += (crowdTarget - crowdLevel) * Math.min(1, dt * 1.5);
  celebrate = Math.max(0, celebrate - dt);
  updateFans(now);
  updateCamera(dt, false);
  renderer.render(scene, camera);
  drawOverlay(dt);
  if (!ready) { ready = true; window.__stadiumReady = true; window.dispatchEvent(new Event("stadium-ready")); }
  requestAnimationFrame(frame);
}

/* ---------------- Arranque ---------------- */
nightLabel();
applyLighting();
resize();
updateCamera(0, true);
window.addEventListener("resize", resize);
requestAnimationFrame(frame);

// el escudo y las fuentes llegan después: rehacer esas texturas
const crestImg = new Image();
crestImg.onload = () => { tex.east.image = makeEastTex(crestImg); tex.east.needsUpdate = true; };
crestImg.src = "assets/escudo-csir.png";
if (document.fonts && document.fonts.load) {
  Promise.all([document.fonts.load(`100px Anton`), document.fonts.load(`700 13px Archivo`)]).then(() => {
    tex.north.image = makeNorthTex(D); tex.north.needsUpdate = true;
    buildBoardImages();
    tex.boardLong.image = ledPhrase ? boardImgs.phraseL : boardImgs.skillsL; tex.boardLong.needsUpdate = true;
    tex.boardShort.image = ledPhrase ? boardImgs.phraseS : boardImgs.skillsS; tex.boardShort.needsUpdate = true;
    screenTex.image = makeScreenTex(D.projects[screenIdx], screenIdx, D.projects.length); screenTex.needsUpdate = true;
  }).catch(() => {});
}
void eastMat;

if (location.search.includes("debug")) window.__game = { player, ball, joy, input, camera, renderer, scene, doKick, get possession() { return possession; } };
