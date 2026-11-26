/*
 * El estadio: cámara en perspectiva, render en Canvas 2D y física de la pelota.
 * Coordenadas del mundo en metros: x = largo de la cancha (-52.5 a 52.5),
 * y = ancho (-34 a 34, +y hacia la tribuna principal), z = altura.
 */
(() => {
  "use strict";
  const D = window.PORTFOLIO;
  const UI = window.UI;
  const canvas = document.getElementById("stadium");
  const ctx = canvas.getContext("2d");
  const bg = document.createElement("canvas");
  const bgx = bg.getContext("2d");
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

  let W = 0, H = 0, DPR = 1;
  let BQ = 1; // resolución del fondo pre-renderizado (más alta para poder hacer zoom sin que se pixele)
  const TOUCH = matchMedia("(pointer: coarse)").matches;
  let night = (() => { const h = new Date().getHours(); return h >= 20 || h < 7; })();

  /* ---------------- Constantes de la cancha ---------------- */
  const HL = 52.5, HW = 34;
  const GOAL_HALF = 5, GOAL_H = 3.2, GOAL_D = 2.6;
  const BALL_R = 0.75;
  const BOARD_X = 56.6, BOARD_Y = 37, BOARD_H = 1.1;
  const GRAV = 15;
  const START = { x: 0, y: -8 };
  const ROLL_C = 1.4, ROLL_K = 0.45;
  const DUMMY_R = 0.75, DUMMY_H = 2.1;
  const BALL_VIS = 1.6; // la pelota se dibuja más grande que su tamaño físico para que se vea

  /* ---------------- Utilidades ---------------- */
  const V = (x, y, z = 0) => ({ x, y, z });
  const sub = (a, b) => V(a.x - b.x, a.y - b.y, a.z - b.z);
  const add = (a, b) => V(a.x + b.x, a.y + b.y, a.z + b.z);
  const mul = (a, k) => V(a.x * k, a.y * k, a.z * k);
  const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
  const cross = (a, b) => V(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
  const norm = (a) => { const l = Math.hypot(a.x, a.y, a.z) || 1; return V(a.x / l, a.y / l, a.z / l); };
  const lerp3 = (a, b, t) => V(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function rng(seed) {
    return () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function mix(hexA, hexB, t) {
    const a = parseInt(hexA.slice(1), 16), b = parseInt(hexB.slice(1), 16);
    const r = Math.round(((a >> 16) & 255) * (1 - t) + ((b >> 16) & 255) * t);
    const g = Math.round(((a >> 8) & 255) * (1 - t) + ((b >> 8) & 255) * t);
    const bl = Math.round((a & 255) * (1 - t) + (b & 255) * t);
    return `rgb(${r},${g},${bl})`;
  }

  /* ---------------- Cámara ---------------- */
  const cam = { C: V(0, 0, 0), f: V(0, 1, 0), r: V(1, 0, 0), u: V(0, 0, 1), S: 1, ox: 0, oy: 0, portrait: false };

  function setCamera() {
    cam.portrait = H > W * 1.05;
    let C, T;
    if (!cam.portrait) { T = V(0, 5, 0); C = V(0, -94, 50); }
    else { T = V(8, 0, 0); C = V(-86, 0, 92); }
    cam.C = C;
    cam.f = norm(sub(T, C));
    cam.r = norm(cross(cam.f, V(0, 0, 1)));
    cam.u = cross(cam.r, cam.f);

    const pts = [];
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) pts.push(V(sx * 57, sy * 38, 0));
    pts.push(V(-50, 52, 12), V(50, 52, 12), V(72, -36, 12), V(72, 36, 12));
    pts.push(V(-49, -53, 9.5), V(49, -53, 9.5), V(-70, -30, 10), V(-70, 30, 10));
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const P of pts) {
      const p = sub(P, C), zc = dot(p, cam.f);
      const x = dot(p, cam.r) / zc, y = -dot(p, cam.u) / zc;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    const topReserve = W < 900 ? 150 : 96;
    const availH = Math.max(120, (H - topReserve) * 0.96);
    cam.S = Math.max(10, Math.min((Math.max(W, 120) * 0.98) / (x1 - x0), availH / (y1 - y0)));
    cam.ox = W / 2 - (cam.S * (x0 + x1)) / 2;
    cam.oy = H - (W < 600 ? 92 : 52) - cam.S * y1;
  }

  function project(P) {
    const p = sub(P, cam.C);
    const zc = dot(p, cam.f);
    return { x: cam.ox + (cam.S * dot(p, cam.r)) / zc, y: cam.oy - (cam.S * dot(p, cam.u)) / zc, s: cam.S / zc, d: zc };
  }

  function unproject(sx, sy, z = 0) {
    const a = (sx - cam.ox) / cam.S, b = -(sy - cam.oy) / cam.S;
    const d = add(add(cam.f, mul(cam.r, a)), mul(cam.u, b));
    if (d.z >= -1e-6) return null;
    const t = (z - cam.C.z) / d.z;
    return add(cam.C, mul(d, t));
  }

  /* Textura sobre un cuadrilátero 3D (A arriba-izq, B arriba-der, C abajo-der, Dd abajo-izq). */
  function texQuad(c, tex, A, B, Cc, Dd, nx, ny) {
    const tw = tex.width, th = tex.height, cw = tw / nx, ch = th / ny;
    const grid = [];
    for (let j = 0; j <= ny; j++) {
      const L = lerp3(A, Dd, j / ny), R = lerp3(B, Cc, j / ny), row = [];
      for (let i = 0; i <= nx; i++) row.push(project(lerp3(L, R, i / nx)));
      grid.push(row);
    }
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        const p00 = grid[j][i], p10 = grid[j][i + 1], p01 = grid[j + 1][i], p11 = grid[j + 1][i + 1];
        // promedio de los dos triángulos del paralelogramo para repartir el error de perspectiva
        const ex = ((p10.x - p00.x) + (p11.x - p01.x)) / 2, ey = ((p10.y - p00.y) + (p11.y - p01.y)) / 2;
        const fx = ((p01.x - p00.x) + (p11.x - p10.x)) / 2, fy = ((p01.y - p00.y) + (p11.y - p10.y)) / 2;
        c.setTransform((BQ * ex) / cw, (BQ * ey) / cw, (BQ * fx) / ch, (BQ * fy) / ch, BQ * p00.x, BQ * p00.y);
        const sw = Math.min(cw + 2, tw - i * cw), sh = Math.min(ch + 2, th - j * ch);
        c.drawImage(tex, i * cw, j * ch, sw, sh, 0, 0, sw, sh);
      }
    }
    c.setTransform(BQ, 0, 0, BQ, 0, 0);
  }

  function poly(c, pts, fill, stroke, lw = 1) {
    c.beginPath();
    pts.forEach((P, i) => { const p = project(P); i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y); });
    c.closePath();
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); }
  }
  function line3(c, pts) {
    pts.forEach((P, i) => { const p = project(P); i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y); });
  }

  /* ---------------- Texturas ---------------- */
  const tex = {};
  const DISPLAY_FONT = "Anton, Impact, 'Arial Narrow', sans-serif";

  function makePitchTex() {
    const k = 14, ex = 59, ey = 39.5;
    const c = document.createElement("canvas");
    c.width = ex * 2 * k; c.height = ey * 2 * k;
    const g = c.getContext("2d");
    const X = (x) => (x + ex) * k, Y = (y) => (ey - y) * k;
    g.fillStyle = "#2c7333"; g.fillRect(0, 0, c.width, c.height);
    const n = 16, sw = (2 * ex) / n;
    for (let i = 0; i < n; i++) { g.fillStyle = i % 2 ? "#3b8b3d" : "#337e38"; g.fillRect(X(-ex + i * sw), 0, sw * k + 1, c.height); }
    for (let j = 0; j < 8; j++) if (j % 2) { g.fillStyle = "rgba(255,255,255,0.035)"; g.fillRect(0, (j * c.height) / 8, c.width, c.height / 8); }
    const R = rng(7);
    for (let i = 0; i < 26000; i++) {
      g.fillStyle = R() < 0.5 ? "rgba(0,0,0,0.07)" : "rgba(255,255,255,0.05)";
      g.fillRect(R() * c.width, R() * c.height, 2, 2);
    }
    // zonas gastadas frente a los arcos
    for (const s of [-1, 1]) {
      const gr = g.createRadialGradient(X(s * (HL - 4)), Y(0), 0, X(s * (HL - 4)), Y(0), 9 * k);
      gr.addColorStop(0, "rgba(120,110,60,0.35)"); gr.addColorStop(1, "rgba(120,110,60,0)");
      g.fillStyle = gr; g.fillRect(0, 0, c.width, c.height);
    }
    // líneas
    g.strokeStyle = "rgba(255,255,255,0.93)"; g.fillStyle = "rgba(255,255,255,0.93)";
    g.lineWidth = 0.26 * k;
    g.strokeRect(X(-HL), Y(HW), 2 * HL * k, 2 * HW * k);
    g.beginPath(); g.moveTo(X(0), Y(HW)); g.lineTo(X(0), Y(-HW)); g.stroke();
    g.beginPath(); g.arc(X(0), Y(0), 9.15 * k, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.arc(X(0), Y(0), 0.35 * k, 0, Math.PI * 2); g.fill();
    const boxHalf = GOAL_HALF + 16.5, areaHalf = GOAL_HALF + 5.5;
    for (const s of [-1, 1]) {
      const line = s * HL;
      g.beginPath();
      g.moveTo(X(line), Y(boxHalf)); g.lineTo(X(line - s * 16.5), Y(boxHalf)); g.lineTo(X(line - s * 16.5), Y(-boxHalf)); g.lineTo(X(line), Y(-boxHalf));
      g.moveTo(X(line), Y(areaHalf)); g.lineTo(X(line - s * 5.5), Y(areaHalf)); g.lineTo(X(line - s * 5.5), Y(-areaHalf)); g.lineTo(X(line), Y(-areaHalf));
      g.stroke();
      const spot = line - s * 11;
      g.beginPath(); g.arc(X(spot), Y(0), 0.3 * k, 0, Math.PI * 2); g.fill();
      const a = Math.acos(5.5 / 9.15);
      g.beginPath();
      if (s < 0) g.arc(X(spot), Y(0), 9.15 * k, -a, a); else g.arc(X(spot), Y(0), 9.15 * k, Math.PI - a, Math.PI + a);
      g.stroke();
      for (const sy of [-1, 1]) {
        g.beginPath();
        const cx = X(line), cy = Y(sy * HW);
        const start = s < 0 ? (sy > 0 ? 0 : -Math.PI / 2) : sy > 0 ? Math.PI / 2 : Math.PI;
        g.arc(cx, cy, 1 * k, start, start + Math.PI / 2);
        g.stroke();
      }
    }
    return c;
  }

  function seatRows(g, w, h, rows, base, alt) {
    const rh = h / rows;
    for (let i = 0; i < rows; i++) {
      g.fillStyle = i % 2 ? base : alt;
      g.fillRect(0, i * rh, w, rh + 1);
    }
    return rh;
  }
  function seatGaps(g, w, h, rows) {
    const rh = h / rows;
    for (let i = 1; i < rows; i++) {
      g.fillStyle = "rgba(5,12,35,0.55)"; g.fillRect(0, i * rh - 1.5, w, 3);
      g.fillStyle = "rgba(255,255,255,0.07)"; g.fillRect(0, i * rh + 1.5, w, 1.5);
    }
  }
  function fitFont(g, text, size, maxW, family) {
    g.font = `${size}px ${family}`;
    const m = g.measureText(text).width;
    if (m > maxW) { size = Math.floor((size * maxW) / m); g.font = `${size}px ${family}`; }
    return size;
  }

  function makeNorthTex() {
    const c = document.createElement("canvas");
    c.width = 1800; c.height = 320;
    const g = c.getContext("2d");
    const rows = 22;
    seatRows(g, c.width, c.height, rows, "#1a2d66", "#203774");
    g.fillStyle = "rgba(255,255,255,0.95)";
    g.textAlign = "center"; g.textBaseline = "alphabetic";
    if ("letterSpacing" in g) g.letterSpacing = "6px";
    fitFont(g, D.stadium.small, 46, 1300, DISPLAY_FONT);
    g.fillText(D.stadium.small, 900, 108);
    if ("letterSpacing" in g) g.letterSpacing = "14px";
    const big = `${D.stadium.big}   ${D.stadium.number}`;
    fitFont(g, big, 196, 1600, DISPLAY_FONT);
    g.fillText(big, 900, 300);
    seatGaps(g, c.width, c.height, rows);
    return c;
  }

  const crestImg = new Image();
  crestImg.src = "assets/escudo-csir.png";
  crestImg.onload = () => { if (tex.east) { tex.east = makeEastTex(); if (W) renderStatic(); } };

  function makeEastTex() {
    const c = document.createElement("canvas");
    c.width = 1296; c.height = 320;
    const g = c.getContext("2d");
    const rows = 22;
    seatRows(g, c.width, c.height, rows, "#1a2d66", "#203774");
    // Escudo pintado en el centro de la cabecera: anillo exterior grueso + monograma CSIR
    // apenas corrido hacia la platea para que el cartel del arco no lo tape desde la cámara
    const cx = c.width * 0.6, cy = 160, r = 140;
    g.strokeStyle = "rgba(255,255,255,0.95)";
    g.lineWidth = 20; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke();
    if (crestImg.complete && crestImg.naturalWidth) {
      const s = (r - 24) * 2;
      g.drawImage(crestImg, cx - s / 2, cy - s / 2, s, s);
    }
    seatGaps(g, c.width, c.height, rows);
    return c;
  }

  function makeBoardTex(lengthM) {
    const c = document.createElement("canvas");
    c.width = Math.round(lengthM * 30); c.height = 34;
    const g = c.getContext("2d");
    const gr = g.createLinearGradient(0, 0, 0, c.height);
    gr.addColorStop(0, "#14275f"); gr.addColorStop(1, "#0a1636");
    g.fillStyle = gr; g.fillRect(0, 0, c.width, c.height);
    const s = D.skills;
    const words = [...s.attack, ...s.midfield, ...s.defense, ...s.keeper, ...s.bench];
    g.font = `22px ${DISPLAY_FONT}`;
    g.textBaseline = "middle";
    const colors = ["#ffffff", "#a9c8ff", "#ffcf4a"];
    let x = 20, i = 0;
    while (x < c.width) {
      const w = words[i % words.length];
      g.fillStyle = colors[i % colors.length];
      g.fillText(w.toUpperCase(), x, c.height / 2 + 1);
      x += g.measureText(w.toUpperCase()).width + 28;
      g.fillStyle = "rgba(255,255,255,0.35)";
      g.fillText("•", x - 18, c.height / 2 + 1);
      i++;
    }
    g.fillStyle = "rgba(255,255,255,0.12)"; g.fillRect(0, 0, c.width, 2);
    return c;
  }

  function makePlainSeats(w, h, rows, base, alt) {
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    const g = c.getContext("2d");
    seatRows(g, w, h, rows, base, alt);
    seatGaps(g, w, h, rows);
    // escaleras de acceso
    g.fillStyle = "rgba(200,208,224,0.35)";
    for (let x = w / 8; x < w; x += w / 8) g.fillRect(x - 6, 0, 12, h);
    return c;
  }

  // Techo de la platea: módulos blancos a dos aguas, como se ven desde arriba
  function makeRoofTex() {
    const c = document.createElement("canvas");
    c.width = 1600; c.height = 160;
    const g = c.getContext("2d");
    const mw = 80;
    for (let x = 0; x < c.width; x += mw) {
      const gr = g.createLinearGradient(x, 0, x + mw, 0);
      gr.addColorStop(0, "#c9ced8"); gr.addColorStop(0.5, "#ffffff"); gr.addColorStop(0.52, "#dfe3ea"); gr.addColorStop(1, "#b7bdc9");
      g.fillStyle = gr; g.fillRect(x, 0, mw, c.height);
      g.fillStyle = "rgba(60,70,90,0.35)"; g.fillRect(x, 0, 2, c.height);
    }
    g.fillStyle = "rgba(255,255,255,0.5)"; g.fillRect(0, 0, c.width, 6);
    g.fillStyle = "rgba(40,50,70,0.25)"; g.fillRect(0, c.height - 8, c.width, 8);
    return c;
  }

  function buildTextures() {
    tex.pitch = makePitchTex();
    tex.north = makeNorthTex();
    tex.east = makeEastTex();
    tex.boardLong = makeBoardTex(113);
    tex.boardShort = makeBoardTex(74);
    tex.south = makePlainSeats(1600, 200, 14, "#1a2d66", "#203774");
    tex.west = makePlainSeats(1080, 220, 16, "#22336a", "#1c2c5e");
    tex.roof = makeRoofTex();
  }

  /* ---------------- Escenografía (árboles y edificios de Mendoza) ---------------- */
  const scenery = [];
  (function makeScenery() {
    const R = rng(1913);
    const treeColors = ["#c8642d", "#d9823b", "#b5532a", "#e09a45", "#7a8f3a", "#2f5d34", "#3e6b35"];
    const bldColors = ["#d8c7a8", "#c9b28f", "#e3d6bf", "#bfae94", "#d2c4b0", "#b9a17f"];
    for (let i = 0; i < 170; i++) {
      const a = R() * Math.PI * 2, rad = 66 + R() * 34;
      const blobs = [];
      const n = 4 + Math.floor(R() * 4);
      for (let j = 0; j < n; j++) blobs.push([(R() - 0.5) * 1.4, (R() - 0.5) * 0.9, 0.55 + R() * 0.5]);
      scenery.push({ type: "tree", x: Math.cos(a) * rad * 1.3, y: Math.sin(a) * rad, r: 2.6 + R() * 3.6, h: 7 + R() * 9, color: treeColors[Math.floor(R() * treeColors.length)], blobs });
    }
    for (let i = 0; i < 120; i++) {
      const a = R() * Math.PI * 2, rad = 105 + R() * 170;
      const tall = R() < 0.12;
      scenery.push({ type: "bld", x: Math.cos(a) * rad * 1.25, y: Math.sin(a) * rad, w: 9 + R() * 20, h: tall ? 24 + R() * 22 : 5 + R() * 12, color: bldColors[Math.floor(R() * bldColors.length)], seed: Math.floor(R() * 1e9) });
    }
    scenery.push({ type: "bld", x: 62, y: 92, w: 24, h: 34, color: "#e3d6bf", seed: 11 });
    scenery.push({ type: "bld", x: 128, y: 104, w: 20, h: 30, color: "#d8b98a", seed: 12 });
  })();

  const TOWERS = [V(-66, 44), V(-20, 60), V(22, 60), V(66, 44)];

  /* ---------------- Render estático ---------------- */
  let lamps = [];
  function horizonY() {
    const h = norm(V(cam.f.x, cam.f.y, 0));
    return project(V(cam.C.x + h.x * 1e5, cam.C.y + h.y * 1e5, 0)).y;
  }

  function drawScenery(c) {
    const haze = night ? "#0c1636" : "#e6dccb";
    const hc = norm(V(cam.f.x, cam.f.y, 0));
    const items = [];
    for (const o of scenery) {
      const p = project(V(o.x, o.y, 0));
      if (p.d < 25) continue;
      if (o.x * hc.x + o.y * hc.y < -45) continue;
      items.push([p.d, o, p]);
    }
    items.sort((a, b) => b[0] - a[0]);
    for (const [d, o, p] of items) {
      const fog = clamp((d - 90) / 260, 0, 0.75);
      if (o.type === "bld") {
        const top = project(V(o.x, o.y, o.h));
        const w = o.w * p.s, x = p.x - w / 2;
        c.fillStyle = mix(o.color.startsWith("#") ? o.color : "#cccccc", haze, fog);
        c.fillRect(x, top.y, w, p.y - top.y);
        c.fillStyle = `rgba(0,0,0,${0.12 * (1 - fog)})`;
        c.fillRect(x + w * 0.78, top.y, w * 0.22, p.y - top.y);
        const R = rng(o.seed);
        const floors = Math.floor(o.h / 3), fh = (p.y - top.y) / Math.max(floors, 1);
        if (fh > 2.2) {
          for (let f = 0; f < floors; f++) {
            for (let k = 0; k < 4; k++) {
              const lit = night && R() < 0.45;
              c.fillStyle = lit ? `rgba(255,214,140,${0.85 - fog * 0.6})` : `rgba(40,50,70,${0.28 * (1 - fog)})`;
              c.fillRect(x + w * (0.08 + k * 0.22), top.y + f * fh + fh * 0.3, w * 0.12, fh * 0.4);
            }
          }
        }
      } else {
        const r = o.r * p.s, cy = project(V(o.x, o.y, o.h * 0.62)).y;
        c.strokeStyle = mix("#4a3524", haze, fog); c.lineWidth = Math.max(1, r * 0.18);
        c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x, cy); c.stroke();
        for (const [bx, by, br] of o.blobs) {
          c.fillStyle = mix(o.color, haze, fog * (0.6 + br * 0.3));
          c.beginPath(); c.arc(p.x + bx * r, cy + by * r, br * r, 0, Math.PI * 2); c.fill();
        }
      }
    }
  }

  function drawTower(c, B) {
    const T = V(B.x, B.y, 36);
    const r = cam.r;
    const bl = add(B, mul(r, -1.3)), br = add(B, mul(r, 1.3));
    const tl = add(T, mul(r, -0.5)), tr = add(T, mul(r, 0.5));
    c.strokeStyle = night ? "#5b6788" : "#c9d0da";
    c.lineWidth = 1.2;
    c.beginPath(); line3(c, [bl, tl]); line3(c, [br, tr]);
    const n = 14;
    for (let i = 0; i < n; i++) {
      const a = lerp3(i % 2 ? br : bl, i % 2 ? tr : tl, i / n), b = lerp3(i % 2 ? bl : br, i % 2 ? tl : tr, (i + 1) / n);
      line3(c, [a, b]);
    }
    c.stroke();
    const hw = 3.2, hh = 4;
    const h0 = add(T, mul(r, -hw)), h1 = add(T, mul(r, hw));
    poly(c, [V(h0.x, h0.y, 35), V(h1.x, h1.y, 35), V(h1.x, h1.y, 35 + hh), V(h0.x, h0.y, 35 + hh)], night ? "#1d2440" : "#59627a", night ? "#8fa0c8" : "#cfd6e0", 1);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) {
      const P = add(lerp3(h0, h1, (i + 0.5) / 4), V(0, 0, -1 + (j + 0.5) * (hh / 3)));
      const p = project(P);
      const s = clamp(0.9 * p.s, 1.5, 5);
      c.fillStyle = night ? "#fffbe8" : "#e6e9ef";
      c.fillRect(p.x - s / 2, p.y - s / 2, s, s);
      lamps.push(p);
    }
  }

  function drawNorthStand(c) {
    const A = V(-50, 52, 12), B = V(50, 52, 12), Cc = V(50, 38, 1.2), Dd = V(-50, 38, 1.2);
    texQuad(c, tex.north, A, B, Cc, Dd, 36, 10);
    poly(c, [V(-50, 38, 0), V(50, 38, 0), V(50, 38, 1.2), V(-50, 38, 1.2)], "#0d1a40");
    c.beginPath(); line3(c, [A, B]); c.strokeStyle = "rgba(255,255,255,0.4)"; c.lineWidth = 1; c.stroke();
    if (cam.C.x < -50) poly(c, [V(-50, 38, 0), V(-50, 38, 1.2), V(-50, 52, 12), V(-50, 52, 0)], "#14245a");
    if (cam.C.x > 50) poly(c, [V(50, 38, 0), V(50, 38, 1.2), V(50, 52, 12), V(50, 52, 0)], "#14245a");
  }

  function drawEastStand(c) {
    const A = V(72, 36, 12), B = V(72, -36, 12), Cc = V(58, -36, 1.2), Dd = V(58, 36, 1.2);
    texQuad(c, tex.east, A, B, Cc, Dd, 28, 10);
    poly(c, [V(58, 36, 0), V(58, -36, 0), V(58, -36, 1.2), V(58, 36, 1.2)], "#0d1a40");
    if (cam.C.y < -36) poly(c, [V(58, -36, 0), V(58, -36, 1.2), V(72, -36, 12), V(72, -36, 0)], "#14245a");
    if (cam.C.y > 36) poly(c, [V(58, 36, 0), V(58, 36, 1.2), V(72, 36, 12), V(72, 36, 0)], "#14245a");
    // alambrado
    c.beginPath();
    for (let y = -36; y <= 36.01; y += 1.6) line3(c, [V(57.6, y, 0), V(57.6, y, 3.4)]);
    line3(c, [V(57.6, -36, 3.4), V(57.6, 36, 3.4)]);
    c.strokeStyle = "rgba(220,228,240,0.45)"; c.lineWidth = 0.8; c.stroke();
  }

  // Platea (sur): gradas bajas con techo de módulos blancos sobre las filas de atrás
  function drawSouthStand(c) {
    const x0 = -48, x1 = 48;
    const concrete = night ? "#2a3150" : "#b8bcc4";
    if (cam.C.y < -50) {
      poly(c, [V(x0, -50, 0), V(x1, -50, 0), V(x1, -50, 7), V(x0, -50, 7)], night ? "#121d48" : "#1a2a62");
      for (let x = x0 + 6; x < x1; x += 12) poly(c, [V(x, -50, 0), V(x + 3, -50, 0), V(x + 3, -50, 2.4), V(x, -50, 2.4)], "#0a1230");
    }
    texQuad(c, tex.south, V(x1, -50, 7), V(x0, -50, 7), V(x0, -38, 1), V(x1, -38, 1), 30, 8);
    poly(c, [V(x0, -38, 0), V(x1, -38, 0), V(x1, -38, 1), V(x0, -38, 1)], "#0d1a40");
    if (cam.C.x < x0) poly(c, [V(x0, -38, 0), V(x0, -38, 1), V(x0, -50, 7), V(x0, -50, 0)], concrete);
    if (cam.C.x > x1) poly(c, [V(x1, -38, 0), V(x1, -38, 1), V(x1, -50, 7), V(x1, -50, 0)], concrete);
    // columnas del techo
    c.beginPath();
    for (let x = x0; x <= x1 + 0.01; x += 12) line3(c, [V(x, -45.5, 4.2), V(x, -45.5, 9.3)]);
    c.strokeStyle = night ? "#8892b0" : "#e4e7ee"; c.lineWidth = 1.6; c.stroke();
    texQuad(c, tex.roof, V(x0 - 1, -45, 9.5), V(x1 + 1, -45, 9.5), V(x1 + 1, -53, 9), V(x0 - 1, -53, 9), 24, 2);
    poly(c, [V(x0 - 1, -45, 9.5), V(x1 + 1, -45, 9.5), V(x1 + 1, -45, 8.9), V(x0 - 1, -45, 8.9)], night ? "#9aa3bd" : "#f4f6fa");
  }

  // Cabecera oeste: gradas sobre una estructura de hormigón con columnas y diagonales
  function drawWestStand(c) {
    const y0 = -30, y1 = 30;
    const concrete = night ? "#30374f" : "#a9adb5", dark = night ? "#20263a" : "#8a8f99";
    const braces = (pts) => { c.beginPath(); pts.forEach((p) => line3(c, p)); c.strokeStyle = dark; c.lineWidth = 2; c.stroke(); };
    if (cam.C.x < -70) {
      poly(c, [V(-70, y1, 0), V(-70, y0, 0), V(-70, y0, 10), V(-70, y1, 10)], concrete);
      const segs = [];
      for (let y = y0; y < y1; y += 6) segs.push([V(-70, y, 0), V(-70, y, 10)], [V(-70, y, 0), V(-70, y + 6, 10)]);
      segs.push([V(-70, y0, 5), V(-70, y1, 5)]);
      braces(segs);
    }
    texQuad(c, tex.west, V(-70, y0, 10), V(-70, y1, 10), V(-58, y1, 1.2), V(-58, y0, 1.2), 22, 8);
    poly(c, [V(-58, y0, 0), V(-58, y1, 0), V(-58, y1, 1.2), V(-58, y0, 1.2)], "#0d1a40");
    for (const sy of [-1, 1]) {
      const y = sy * 30;
      if (sy * cam.C.y <= 30) continue;
      poly(c, [V(-58, y, 0), V(-58, y, 1.2), V(-70, y, 10), V(-70, y, 0)], concrete);
      braces([[V(-61, y, 0), V(-61, y, 3.4)], [V(-64, y, 0), V(-64, y, 5.6)], [V(-67, y, 0), V(-67, y, 7.8)], [V(-58, y, 0), V(-64, y, 5.6)], [V(-64, y, 0), V(-70, y, 10)]]);
    }
    c.beginPath(); line3(c, [V(-70, y0, 10), V(-70, y1, 10)]);
    c.strokeStyle = "rgba(255,255,255,0.4)"; c.lineWidth = 1; c.stroke();
  }

  // La cordillera de los Andes en el horizonte
  function drawMountains(c, hy) {
    const R = rng(1810);
    const layers = night ? [["#141d40", 1], ["#101834", 0.7]] : [["#a7b3c6", 1], ["#93a2b8", 0.65]];
    layers.forEach(([color, k], li) => {
      c.beginPath(); c.moveTo(0, hy + 2);
      for (let x = 0; x <= W + 10; x += Math.max(6, W / 90)) {
        const t = x / W;
        const h = (0.012 + 0.03 * (0.5 + 0.5 * Math.sin(t * 6.3 + li * 2)) + 0.012 * Math.sin(t * 23 + li) + R() * 0.006) * H * k;
        c.lineTo(x, hy - h);
      }
      c.lineTo(W, hy + 2); c.closePath();
      c.fillStyle = color; c.fill();
    });
  }

  const BOARDS = [
    { A: V(-BOARD_X, BOARD_Y, BOARD_H), B: V(BOARD_X, BOARD_Y, BOARD_H), n: V(0, -1, 0), long: true },
    { A: V(BOARD_X, -BOARD_Y, BOARD_H), B: V(-BOARD_X, -BOARD_Y, BOARD_H), n: V(0, 1, 0), long: true },
    { A: V(-BOARD_X, -BOARD_Y, BOARD_H), B: V(-BOARD_X, BOARD_Y, BOARD_H), n: V(1, 0, 0), long: false },
    { A: V(BOARD_X, BOARD_Y, BOARD_H), B: V(BOARD_X, -BOARD_Y, BOARD_H), n: V(-1, 0, 0), long: false },
  ];
  function drawBoard(c, b) {
    const Cc = V(b.B.x, b.B.y, 0), Dd = V(b.A.x, b.A.y, 0);
    const mid = lerp3(b.A, Cc, 0.5);
    if (dot(b.n, sub(cam.C, mid)) > 0) texQuad(c, b.long ? tex.boardLong : tex.boardShort, b.A, b.B, Cc, Dd, b.long ? 40 : 26, 1);
    else poly(c, [b.A, b.B, Cc, Dd], "#0b1530");
  }

  function drawCornerFlags(c) {
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      const base = V(sx * HL, sy * HW, 0), top = V(sx * HL, sy * HW, 1.6);
      c.beginPath(); line3(c, [base, top]); c.strokeStyle = "#f2f2f2"; c.lineWidth = 1.4; c.stroke();
      poly(c, [top, V(sx * HL - sx * 0.9, sy * HW, 1.35), V(sx * HL, sy * HW, 1.1)], "#2a56c6");
    }
  }

  function renderStatic() {
    const c = bgx;
    c.setTransform(BQ, 0, 0, BQ, 0, 0);
    c.imageSmoothingQuality = "high";
    lamps = [];
    const hy = horizonY();

    // cielo
    const sky = c.createLinearGradient(0, 0, 0, hy);
    if (night) { sky.addColorStop(0, "#030818"); sky.addColorStop(1, "#1b2a5a"); }
    else { sky.addColorStop(0, "#7fa9d6"); sky.addColorStop(0.65, "#b9cfe2"); sky.addColorStop(1, "#ecdcc0"); }
    c.fillStyle = sky; c.fillRect(0, 0, W, Math.max(hy, 0) + 2);
    if (night) {
      const R = rng(3);
      for (let i = 0; i < 160; i++) {
        c.fillStyle = `rgba(255,255,255,${0.2 + R() * 0.6})`;
        const s = R() < 0.1 ? 2 : 1;
        c.fillRect(R() * W, R() * hy * 0.9, s, s);
      }
    }
    // suelo lejano
    const gr = c.createLinearGradient(0, hy, 0, H);
    if (night) { gr.addColorStop(0, "#141c38"); gr.addColorStop(1, "#0a1026"); }
    else { gr.addColorStop(0, "#c9bfa4"); gr.addColorStop(0.3, "#8f8a67"); gr.addColorStop(1, "#5c6046"); }
    c.fillStyle = gr; c.fillRect(0, hy, W, H - hy);
    drawMountains(c, hy);

    drawScenery(c);
    // playón de cemento alrededor de la cancha
    poly(c, [V(-80, -58), V(78, -58), V(78, 56), V(-80, 56)], night ? "#1c2238" : "#9a9aa0");
    texQuad(c, tex.pitch, V(-59, 39.5), V(59, 39.5), V(59, -39.5), V(-59, -39.5), 44, 28);
    drawCornerFlags(c);

    const solids = [
      { d: project(V(0, 45, 6)).d, draw: () => drawNorthStand(c) },
      { d: project(V(65, 0, 6)).d, draw: () => drawEastStand(c) },
      { d: project(V(0, -46, 5)).d, draw: () => drawSouthStand(c) },
      { d: project(V(-64, 0, 5)).d, draw: () => drawWestStand(c) },
      ...TOWERS.map((T) => ({ d: project(T).d, draw: () => drawTower(c, T) })),
      ...BOARDS.map((b) => ({ d: project(lerp3(b.A, b.B, 0.5)).d, draw: () => drawBoard(c, b) })),
    ].sort((a, b) => b.d - a.d);
    solids.forEach((s) => s.draw());

    if (night) {
      c.fillStyle = "rgba(3,8,30,0.5)";
      c.fillRect(0, 0, W, H);
      c.globalAlpha = 0.55;
      texQuad(c, tex.pitch, V(-59, 39.5), V(59, 39.5), V(59, -39.5), V(-59, -39.5), 44, 28);
      c.globalAlpha = 1;
      c.globalCompositeOperation = "lighter";
      for (const p of lamps) {
        const rad = clamp(p.s * 6, 10, 20);
        const g = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, rad);
        g.addColorStop(0, "rgba(255,245,215,0.35)"); g.addColorStop(1, "rgba(255,245,215,0)");
        c.fillStyle = g; c.fillRect(p.x - rad, p.y - rad, rad * 2, rad * 2);
      }
      const center = project(V(0, 0, 0));
      const g = c.createRadialGradient(center.x, center.y, 0, center.x, center.y, W * 0.5);
      g.addColorStop(0, "rgba(255,250,230,0.10)"); g.addColorStop(1, "rgba(255,250,230,0)");
      c.fillStyle = g; c.fillRect(0, 0, W, H);
      c.globalCompositeOperation = "source-over";
    }
  }

  /* ---------------- Hinchada ---------------- */
  const fans = [];
  (function makeFans() {
    const R = rng(42);
    const shirts = ["#ffffff", "#1d3f94", "#2a56c6", "#0b1a44", "#a9c8ff", "#1d3f94", "#ffffff"];
    const skins = ["#e8bd96", "#c68d64", "#8d5a3b", "#f1c9a5"];
    for (let i = 0; i < 1500; i++) {
      const s = R(), zone = R();
      let P, south = false;
      if (zone < 0.46) P = V(-48 + R() * 96, 38.6 + 13.4 * s, 1.2 + 10.8 * s + 0.1); // norte: CSIR 1913
      else if (zone < 0.68) P = V(58.6 + 13.4 * s, -34 + R() * 68, 1.2 + 10.8 * s + 0.1); // este: escudo
      else if (zone < 0.88) P = V(-58.6 - 11.4 * s, -29 + R() * 58, 1.2 + 8.8 * s + 0.1); // oeste: cabecera de hormigón
      else { P = V(-46 + R() * 92, -38.6 - 5.6 * s, 1 + 3 * s + 0.1); south = true; } // sur: primeras filas de la platea
      fans.push({ P, south, shirt: shirts[Math.floor(R() * shirts.length)], skin: skins[Math.floor(R() * skins.length)], th: R(), ph: R() * 10, sx: 0, sy: 0, sc: 0 });
    }
  })();
  function projectFans() {
    for (const f of fans) { const p = project(f.P); f.sx = p.x; f.sy = p.y; f.sc = p.s; }
    fans.sort((a, b) => a.sy - b.sy);
  }
  let crowdLevel = 0.04, crowdTarget = 0.04, celebrate = 0;

  function drawFans(t) {
    for (const f of fans) {
      if (f.th > crowdLevel || (f.south && cam.C.y < -40)) continue; // el techo de la platea los tapa
      const s = f.sc;
      const jump = celebrate > 0 ? Math.abs(Math.sin(t * 9 + f.ph)) * 0.8 * s : Math.max(0, Math.sin(t * 1.3 + f.ph)) * 0.08 * s;
      const w = Math.max(1.5, 0.55 * s), h = Math.max(2, 0.75 * s), hd = Math.max(1.2, 0.36 * s);
      const y = f.sy - jump;
      ctx.fillStyle = f.shirt; ctx.fillRect(f.sx - w / 2, y - h, w, h);
      ctx.fillStyle = f.skin; ctx.fillRect(f.sx - hd / 2, y - h - hd, hd, hd);
      if (celebrate > 0 && f.ph < 1.2) { // brazos arriba
        ctx.fillStyle = f.shirt;
        ctx.fillRect(f.sx - w / 2 - w * 0.3, y - h - hd * 1.4, w * 0.25, h * 0.7);
        ctx.fillRect(f.sx + w / 2 + w * 0.05, y - h - hd * 1.4, w * 0.25, h * 0.7);
      }
    }
  }

  /* ---------------- Objetos dinámicos ---------------- */
  const ball = { x: START.x, y: START.y, z: 0, vx: 0, vy: 0, vz: 0, rot: 0, dirx: 1, diry: 0, state: "play", netSide: 0, auto: null, shot: null };
  const PLAYER_START = { x: START.x - 3, y: START.y };
  const player = { x: PLAYER_START.x, y: PLAYER_START.y, vx: 0, vy: 0, face: 0, run: 0, kickAnim: 0 };
  const PLAYER_H = 1.8, PLAYER_VIS = 2.2, PLAYER_R = 0.45;
  const DUMMY_VIS_H = DUMMY_H * 1.6;
  const dummies = [
    { id: "about", x: -24, y: 12, wob: 0, wobV: 0, last: -9 },
    { id: "skills", x: 0, y: 20, wob: 0, wobV: 0, last: -9 },
    { id: "career", x: 24, y: 12, wob: 0, wobV: 0, last: -9 },
  ];
  const GOAL_SECTION = { "-1": "projects", "1": "contact" };
  let goals = 0, shots = 0, labels = [], hover = null, now = 0;
  let possession = false, kickCd = 0, hasDribbled = false, hasKicked = false;
  let pendingOlympic = false, passMarker = null;

  /* ---------------- Vista: zoom que sigue al jugador ---------------- */
  const view = { z: 1, fx: 0, fy: 0, ox: 0, oy: 0 };
  function viewZoom() { return cam.portrait ? 3.2 : W < 1100 ? 1.7 : 1.5; }
  function updateView(dt, snap) {
    view.z = viewZoom();
    const pull = possession ? 0 : 0.35;
    const p = project(V(player.x + (ball.x - player.x) * pull, player.y + (ball.y - player.y) * pull, 1));
    const k = snap ? 1 : 1 - Math.exp(-dt * 4);
    view.fx += (p.x - view.fx) * k;
    view.fy += (p.y - view.fy) * k;
    view.ox = clamp(W / 2 - view.z * view.fx, W - view.z * W, 0);
    view.oy = clamp(H * 0.6 - view.z * view.fy, H - view.z * H, 0);
  }
  const toScreen = (p) => ({ x: view.ox + view.z * p.x, y: view.oy + view.z * p.y });
  const toBase = (pt) => ({ x: (pt.x - view.ox) / view.z, y: (pt.y - view.oy) / view.z });

  /* ---------------- Dibujo de objetos ---------------- */
  function drawGoal(c, s) {
    const x0 = s * HL, xb = s * (HL + GOAL_D), xt = s * (HL + GOAL_D * 0.7), zt = GOAL_H * 0.92;
    const gh = GOAL_HALF;
    const A = V(x0, -gh, 0), B = V(x0, -gh, GOAL_H), Cc = V(x0, gh, GOAL_H), Dd = V(x0, gh, 0);
    const bbL = V(xb, -gh, 0), bbR = V(xb, gh, 0), btL = V(xt, -gh, zt), btR = V(xt, gh, zt);
    const fill = "rgba(255,255,255,0.09)";
    poly(c, [bbL, bbR, btR, btL], fill);
    poly(c, [A, B, btL, bbL], fill);
    poly(c, [Dd, Cc, btR, bbR], fill);
    poly(c, [B, Cc, btR, btL], fill);
    c.beginPath();
    for (let y = -gh; y <= gh + 0.01; y += 0.7) line3(c, [V(x0, y, GOAL_H), V(xt, y, zt), V(xb, y, 0)]);
    for (let z = 0.45; z < zt; z += 0.45) {
      const t = z / zt, xx = xb + (xt - xb) * t;
      line3(c, [V(xx, -gh, z), V(xx, gh, z)]);
      line3(c, [V(x0, -gh, Math.min(z, GOAL_H)), V(xx, -gh, z)]);
      line3(c, [V(x0, gh, Math.min(z, GOAL_H)), V(xx, gh, z)]);
    }
    c.strokeStyle = "rgba(255,255,255,0.38)"; c.lineWidth = 0.8 / view.z; c.stroke();
    const sc = project(V(x0, 0, 1)).s;
    c.beginPath(); line3(c, [A, B, Cc, Dd]);
    c.strokeStyle = "#ffffff"; c.lineWidth = Math.max(2 / view.z, 0.18 * sc); c.lineCap = "round"; c.lineJoin = "round"; c.stroke();
    c.lineCap = "butt";
  }

  function groundRing(c, x, y, r, color, lw, dash) {
    c.beginPath();
    for (let i = 0; i <= 40; i++) {
      const a = (i / 40) * Math.PI * 2, p = project(V(x + Math.cos(a) * r, y + Math.sin(a) * r, 0.02));
      i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y);
    }
    c.strokeStyle = color; c.lineWidth = lw / view.z;
    c.setLineDash(dash ? dash.map((v) => v / view.z) : []); c.stroke(); c.setLineDash([]);
  }

  function drawDummy(c, d) {
    const p = project(V(d.x, d.y, 0));
    const h = DUMMY_VIS_H * p.s, w = h * 0.42;
    c.fillStyle = "rgba(0,0,0,0.28)";
    c.beginPath(); c.ellipse(p.x, p.y, w * 0.7, w * 0.25, 0, 0, Math.PI * 2); c.fill();
    c.save();
    c.translate(p.x, p.y); c.rotate(d.wob);
    const g = c.createLinearGradient(-w / 2, 0, w / 2, 0);
    g.addColorStop(0, "#2a56c6"); g.addColorStop(1, "#0b1a44");
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(-w * 0.32, 0); c.lineTo(-w * 0.42, -h * 0.45); c.lineTo(-w * 0.5, -h * 0.72);
    c.quadraticCurveTo(-w * 0.5, -h * 0.8, -w * 0.3, -h * 0.8); c.lineTo(w * 0.3, -h * 0.8);
    c.quadraticCurveTo(w * 0.5, -h * 0.8, w * 0.5, -h * 0.72); c.lineTo(w * 0.42, -h * 0.45); c.lineTo(w * 0.32, 0);
    c.closePath(); c.fill();
    c.fillStyle = "rgba(255,255,255,0.9)";
    c.fillRect(-w * 0.07, -h * 0.79, w * 0.14, h * 0.79);
    c.fillStyle = "#0b1a44";
    c.beginPath(); c.arc(0, -h * 0.9, w * 0.24, 0, Math.PI * 2); c.fill();
    c.restore();
  }

  function drawBall(c) {
    const b = ball;
    const p = project(V(b.x, b.y, b.z + BALL_R * BALL_VIS));
    const r = Math.max(5 / view.z, BALL_R * p.s * BALL_VIS);
    const g = c.createRadialGradient(p.x - r * 0.35, p.y - r * 0.35, r * 0.1, p.x, p.y, r);
    g.addColorStop(0, "#ffffff"); g.addColorStop(0.7, "#e9ebf0"); g.addColorStop(1, "#a7adbb");
    c.fillStyle = g;
    c.beginPath(); c.arc(p.x, p.y, r, 0, Math.PI * 2); c.fill();
    c.save(); c.clip();
    const dx = b.dirx, dy = b.diry, px = -dy, py = dx;
    c.fillStyle = "#1b2440";
    for (let i = 0; i < 6; i++) {
      const ph = b.rot + i * (Math.PI / 3);
      const depth = Math.cos(ph);
      if (depth < -0.1) continue;
      const along = Math.sin(ph) * r * 0.75, off = (i % 2 ? 0.42 : -0.38) * r * (i % 3 ? 1 : 0.1);
      const cx = p.x + dx * along + px * off, cy = p.y + dy * along + py * off;
      const s = r * 0.26 * (0.45 + depth * 0.55);
      c.beginPath();
      for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2 + ph; const xx = cx + Math.cos(a) * s, yy = cy + Math.sin(a) * s; k ? c.lineTo(xx, yy) : c.moveTo(xx, yy); }
      c.fill();
    }
    c.restore();
    c.strokeStyle = "rgba(10,20,50,0.35)"; c.lineWidth = 1 / view.z;
    c.beginPath(); c.arc(p.x, p.y, r, 0, Math.PI * 2); c.stroke();
  }

  function drawShadow(c, x, y, rw, alpha) {
    const p = project(V(x, y, 0));
    const r = Math.max(4 / view.z, rw * p.s);
    c.fillStyle = `rgba(0,0,0,${alpha})`;
    c.beginPath(); c.ellipse(p.x, p.y, r, r * 0.4, 0, 0, Math.PI * 2); c.fill();
  }

  // Jugador con la camiseta azul: piernas y brazos animados según la carrera
  function drawPlayer(c) {
    const pl = player;
    const base = project(V(pl.x, pl.y, 0));
    const h = PLAYER_H * PLAYER_VIS * base.s, w = h * 0.34; // de pie, a escala del suelo (la cámara alta lo achataría)
    const fx = Math.cos(pl.face), fy = Math.sin(pl.face);
    const ahead = project(V(pl.x + fx, pl.y + fy, 0));
    const sdx = ahead.x - base.x, sdy = ahead.y - base.y;
    const side = Math.abs(sdx) > 1e-3 ? Math.sign(sdx) : 1;      // hacia dónde mira en pantalla
    const away = sdy < -Math.abs(sdx) * 0.6;                       // de espaldas a la cámara
    const speed = Math.hypot(pl.vx, pl.vy);
    const sw = Math.sin(pl.run * Math.PI * 2) * Math.min(1, speed / 6);
    c.save();
    c.translate(base.x, base.y);
    c.lineCap = "round";
    // piernas
    const hipY = -h * 0.47, legW = w * 0.3;
    const legs = [[-w * 0.18, sw], [w * 0.18, -sw]];
    legs.forEach(([lx, s], i) => {
      let footX = lx + s * w * 0.55 * side, footY = 0;
      if (pl.kickAnim > 0 && i === 1) { footX = lx + side * w * 0.9; footY = -h * 0.12; }
      c.strokeStyle = "#1d3f94"; c.lineWidth = legW;
      c.beginPath(); c.moveTo(lx, hipY + h * 0.12); c.lineTo(footX, footY - h * 0.02); c.stroke();
      c.strokeStyle = "#f4f6fa"; c.lineWidth = legW * 1.15;
      c.beginPath(); c.moveTo(lx, hipY); c.lineTo(lx + (footX - lx) * 0.3, hipY + h * 0.12); c.stroke();
      c.fillStyle = "#111827";
      c.beginPath(); c.ellipse(footX + side * legW * 0.3, footY - h * 0.015, legW * 0.75, legW * 0.4, 0, 0, Math.PI * 2); c.fill();
    });
    // brazos
    c.strokeStyle = "#e8bd96"; c.lineWidth = w * 0.2;
    [[-1, -sw], [1, sw]].forEach(([sx, s]) => {
      c.beginPath(); c.moveTo(sx * w * 0.42, -h * 0.78); c.lineTo(sx * w * 0.5 + s * w * 0.35 * side, -h * 0.56); c.stroke();
    });
    // torso
    const g = c.createLinearGradient(-w / 2, 0, w / 2, 0);
    g.addColorStop(0, "#2a56c6"); g.addColorStop(1, "#13275e");
    c.fillStyle = g;
    c.beginPath(); c.roundRect(-w / 2, -h * 0.84, w, h * 0.4, w * 0.22); c.fill();
    c.fillStyle = "rgba(255,255,255,0.9)";
    c.fillRect(-w / 2, -h * 0.84 + h * 0.06, w, h * 0.035);
    if (away) {
      c.fillStyle = "#ffffff";
      c.font = `${Math.round(h * 0.17)}px ${DISPLAY_FONT}`;
      c.textAlign = "center"; c.textBaseline = "middle";
      c.fillText("10", 0, -h * 0.62);
    }
    // cabeza
    c.fillStyle = "#e8bd96";
    c.beginPath(); c.arc(side * w * 0.04, -h * 0.92, w * 0.3, 0, Math.PI * 2); c.fill();
    c.fillStyle = "#2b1d14";
    c.beginPath();
    if (away) c.arc(side * w * 0.04, -h * 0.93, w * 0.31, 0, Math.PI * 2);
    else c.arc(side * w * 0.04 - side * w * 0.06, -h * 0.96, w * 0.28, Math.PI, Math.PI * 2);
    c.fill();
    c.restore();
  }

  function pill(c, x, y, text, id, active, visited) {
    c.font = "700 13px Archivo, system-ui, sans-serif";
    const label = visited ? `✓ ${text}` : text;
    const w = c.measureText(label).width + 22, h = 26;
    const ax = x;
    x = clamp(x, w / 2 + 6, W - w / 2 - 6); // que no se corte en los bordes de la pantalla
    const bx = Math.round(x - w / 2), by = Math.round(y - h);
    c.fillStyle = active ? "#ffcf4a" : visited ? "#0b1a44" : "#ffffff";
    c.shadowColor = "rgba(0,0,0,0.35)"; c.shadowBlur = 10; c.shadowOffsetY = 3;
    c.beginPath(); c.roundRect(bx, by, w, h, 13); c.fill();
    c.shadowColor = "transparent";
    const tx = clamp(ax, bx + 10, bx + w - 10);
    c.beginPath(); c.moveTo(tx - 6, by + h); c.lineTo(tx + 6, by + h); c.lineTo(tx, by + h + 6); c.fill();
    c.fillStyle = active ? "#0b1a44" : visited ? "#ffffff" : "#0b1a44";
    c.textAlign = "center"; c.textBaseline = "middle";
    c.fillText(label, x, by + h / 2 + 1);
    labels.push({ id, x: bx, y: by, w, h: h + 6 });
  }

  // Flecha en el césped: hacia dónde va a salir el remate y con cuánta fuerza
  function drawKickArrow(c) {
    if (!possession && !input.charging) return;
    const power = input.charging ? input.charge : 0;
    const { x: dx, y: dy } = kickDir(power);
    const L = 2.5 + power * 18;
    const sx = player.x + dx * 2.2, sy = player.y + dy * 2.2;
    const end = V(sx + dx * L, sy + dy * L, 0.05);
    const color = power < 0.5 ? "rgba(255,255,255,0.85)" : power < 0.8 ? "#ffcf4a" : "#ff6b4a";
    const ps = project(V(sx, sy, 0.05)), pe = project(end);
    const pw = project(V(end.x - dy * 1.2, end.y + dx * 1.2, 0.05)), pw2 = project(V(end.x + dy * 1.2, end.y - dx * 1.2, 0.05));
    const tip = project(V(end.x + dx * 2, end.y + dy * 2, 0.05));
    c.strokeStyle = color; c.fillStyle = color; c.lineCap = "round";
    c.lineWidth = Math.max(2.5 / view.z, 0.4 * pe.s);
    c.beginPath(); c.moveTo(ps.x, ps.y); c.lineTo(pe.x, pe.y); c.stroke();
    c.beginPath(); c.moveTo(pw.x, pw.y); c.lineTo(tip.x, tip.y); c.lineTo(pw2.x, pw2.y); c.closePath(); c.fill();
    c.lineCap = "butt";
  }

  /* ---------------- Confetti ---------------- */
  const confetti = [];
  function burst(n = 160) {
    if (reduceMotion) n = 30;
    const colors = ["#ffffff", "#1d3f94", "#2a56c6", "#a9c8ff", "#ffcf4a"];
    for (let i = 0; i < n; i++) {
      confetti.push({ x: Math.random() * W, y: -20 - Math.random() * H * 0.4, vx: (Math.random() - 0.5) * 60, vy: 60 + Math.random() * 120, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 10, c: colors[i % colors.length], w: 6 + Math.random() * 6, h: 3 + Math.random() * 4, life: 5 });
    }
  }
  function drawConfetti(c, dt) {
    for (let i = confetti.length - 1; i >= 0; i--) {
      const p = confetti[i];
      p.life -= dt; p.vy += 30 * dt; p.x += (p.vx + Math.sin(now * 3 + i) * 30) * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
      if (p.life <= 0 || p.y > H + 20) { confetti.splice(i, 1); continue; }
      c.save(); c.translate(p.x, p.y); c.rotate(p.rot);
      c.fillStyle = p.c; c.globalAlpha = Math.min(1, p.life);
      c.fillRect(-p.w / 2, -p.h / 2, p.w, Math.abs(Math.cos(p.rot * 2)) * p.h + 1);
      c.restore();
    }
    c.globalAlpha = 1;
  }

  /* ---------------- Física de la pelota ---------------- */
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
    hasKicked = true;
    UI.hideHint();
  }

  function placeBall(x, y) {
    Object.assign(ball, { x, y, z: 5, vx: 0, vy: 0, vz: 0, state: "play", auto: null, shot: null });
    possession = false;
  }

  function physics(dt) {
    const b = ball;
    const px = b.x, py = b.y, pz = b.z;
    b.vz -= GRAV * dt;
    const sp = Math.hypot(b.vx, b.vy);
    if (b.z <= 0.001 && b.vz <= 0) {
      const ns = Math.max(0, sp - (ROLL_C + ROLL_K * sp) * dt);
      if (sp > 0) { b.vx *= ns / sp; b.vy *= ns / sp; }
    } else {
      const k = 1 - 0.06 * dt; b.vx *= k; b.vy *= k;
    }
    b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
    if (b.z < 0) {
      b.z = 0;
      if (b.vz < -2.2) { b.vz = -b.vz * 0.5; b.vx *= 0.88; b.vy *= 0.88; }
      else b.vz = 0;
    }
    if (sp > 0.05) {
      b.rot += (sp * dt) / BALL_R;
      const p0 = project(V(b.x, b.y, 0)), p1 = project(V(b.x + b.vx, b.y + b.vy, 0));
      const l = Math.hypot(p1.x - p0.x, p1.y - p0.y);
      if (l > 0.01) { b.dirx = (p1.x - p0.x) / l; b.diry = (p1.y - p0.y) / l; }
    }

    if (b.state === "net") {
      const s = b.netSide, back = HL + GOAL_D * 0.75 - BALL_R;
      if (s * b.x > back) { b.x = s * back; b.vx *= -0.15; }
      if (s * b.x < HL + BALL_R * 0.3) { b.x = s * (HL + BALL_R * 0.3); b.vx = Math.abs(b.vx) * 0.2 * s; }
      if (Math.abs(b.y) > GOAL_HALF - BALL_R) { b.y = Math.sign(b.y) * (GOAL_HALF - BALL_R); b.vy *= -0.2; }
      if (b.z + 2 * BALL_R > GOAL_H) { b.z = GOAL_H - 2 * BALL_R; b.vz = Math.min(0, b.vz); }
      return;
    }

    for (const s of [-1, 1]) {
      if (s * px <= HL && s * b.x > HL) {
        const t = (s * HL - px) / (b.x - px);
        const cy = py + (b.y - py) * t, cz = pz + (b.z - pz) * t + BALL_R, ay = Math.abs(cy);
        if (ay < GOAL_HALF - BALL_R * 0.6 && cz < GOAL_H - BALL_R * 0.4) { scoreGoal(s); return; }
        if (Math.abs(ay - GOAL_HALF) < BALL_R + 0.12 && cz < GOAL_H + BALL_R * 0.5) {
          b.x = s * (HL - 0.05); b.vx = -b.vx * 0.6; b.vy += (ay > GOAL_HALF ? 1 : -1) * Math.sign(cy) * 3;
          UI.sfx.post(); UI.toast("¡Palo! 😱"); b.shot = null; b.auto = null; possession = false; kickCd = 0.5;
        } else if (ay < GOAL_HALF && Math.abs(cz - GOAL_H) < BALL_R + 0.12) {
          b.x = s * (HL - 0.05); b.vx = -b.vx * 0.55; b.vz = cz > GOAL_H ? Math.abs(b.vz) + 2 : -Math.abs(b.vz);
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
      if (possession) { possession = false; kickCd = 0.6; b.vx += nx * 4; b.vy += ny * 4; }
      d.wobV += (-nx * cam.r.x - ny * cam.r.y) * Math.min(speed, 30) * 0.12;
      if (now - d.last > 3 && (speed > 2.5 || b.auto === d.id)) {
        d.last = now;
        UI.sfx.thud();
        UI.toast(`¡Le pegaste a «${UI.labels[d.id]}»!`);
        b.auto = null; b.shot = null;
        setTimeout(() => UI.openSection(d.id), reduceMotion ? 0 : 500);
      }
    }

    if (Math.hypot(b.vx, b.vy) < 0.06 && b.z <= 0.001 && Math.abs(b.vz) < 0.01) {
      b.vx = b.vy = 0;
      b.auto = null;
      if (b.shot) b.shot = null;
    }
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
    const section = GOAL_SECTION[String(s)];
    setTimeout(() => UI.openSection(section, respawn), reduceMotion ? 200 : 1500);
  }

  function respawn() {
    if (ball.state !== "net") return;
    placeBall(START.x, START.y);
    Object.assign(player, { x: PLAYER_START.x, y: PLAYER_START.y, vx: 0, vy: 0, face: 0 });
    kickCd = 0.3;
  }

  /* ---------------- Jugador ---------------- */
  const input = { keys: new Set(), charging: false, charge: 0, moveTarget: null };
  const joy = { id: null, ox: 0, oy: 0, dx: 0, dy: 0 };
  const JOY_R = 48;

  function forwardDir() { return norm(V(cam.f.x, cam.f.y, 0)); }
  // pantalla (derecha, abajo) → dirección en el césped, relativa a la cámara
  function screenToWorldDir(ix, iy) {
    const h = forwardDir();
    return { x: cam.r.x * ix - h.x * iy, y: cam.r.y * ix - h.y * iy };
  }

  function updatePlayer(dt) {
    const pl = player;
    let ix = joy.dx, iy = joy.dy;
    const k = input.keys;
    if (k.has("arrowleft") || k.has("a")) ix -= 1;
    if (k.has("arrowright") || k.has("d")) ix += 1;
    if (k.has("arrowup") || k.has("w")) iy -= 1;
    if (k.has("arrowdown") || k.has("s")) iy += 1;
    let { x: wx, y: wy } = screenToWorldDir(ix, iy);
    let mag = Math.hypot(wx, wy);
    if (mag > 0.05) input.moveTarget = null;
    else if (input.moveTarget) {
      const dx = input.moveTarget.x - pl.x, dy = input.moveTarget.y - pl.y, dist = Math.hypot(dx, dy);
      if (dist < 0.8) input.moveTarget = null;
      else { const m = Math.min(1, dist / 3); wx = (dx / dist) * m; wy = (dy / dist) * m; mag = m; }
    }
    if (mag > 1) { wx /= mag; wy /= mag; }
    const maxV = possession ? 9.5 : 11;
    const a = 1 - Math.exp(-dt * 9);
    pl.vx += (wx * maxV - pl.vx) * a;
    pl.vy += (wy * maxV - pl.vy) * a;
    pl.x += pl.vx * dt; pl.y += pl.vy * dt;

    // límites: carteles, arcos y muñecos
    pl.x = clamp(pl.x, -BOARD_X + 0.8, BOARD_X - 0.8);
    pl.y = clamp(pl.y, -BOARD_Y + 0.8, BOARD_Y - 0.8);
    if (Math.abs(pl.x) > HL - 0.3 && Math.abs(pl.y) < GOAL_HALF + 0.5) pl.x = Math.sign(pl.x) * (HL - 0.3);
    for (const d of dummies) {
      const dx = pl.x - d.x, dy = pl.y - d.y, dist = Math.hypot(dx, dy), min = DUMMY_R + PLAYER_R;
      if (dist < min && dist > 0) { pl.x = d.x + (dx / dist) * min; pl.y = d.y + (dy / dist) * min; }
    }

    const speed = Math.hypot(pl.vx, pl.vy);
    if (speed > 0.6) {
      const target = Math.atan2(pl.vy, pl.vx);
      let diff = target - pl.face;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      pl.face += diff * Math.min(1, dt * 14);
    }
    pl.run += speed * dt * 0.28;
    pl.kickAnim = Math.max(0, pl.kickAnim - dt);
  }

  function updatePossession(dt) {
    kickCd = Math.max(0, kickCd - dt);
    const b = ball, pl = player;
    if (b.state !== "play") { possession = false; return; }
    const d = Math.hypot(b.x - pl.x, b.y - pl.y);
    if (!possession && kickCd <= 0 && !b.auto && b.z < 0.7 && d < 2.1) {
      if (Math.hypot(b.vx - pl.vx, b.vy - pl.vy) < 24) {
        possession = true; b.shot = null;
        if (!hasDribbled) { hasDribbled = true; UI.hideHint(); }
      }
    }
    if (!possession) return;
    if (d > 4.5) { possession = false; return; }
    const fx = Math.cos(pl.face), fy = Math.sin(pl.face);
    const tx = pl.x + fx * 1.35, ty = pl.y + fy * 1.35;
    b.vx = pl.vx + (tx - b.x) * 12;
    b.vy = pl.vy + (ty - b.y) * 12;
    if (b.z > 0.02) b.vz = Math.min(b.vz, 0);
  }

  // dirección del remate, con una ayuda suave hacia el arco si apuntás cerca
  function kickDir(power) {
    let dx = Math.cos(player.face), dy = Math.sin(player.face);
    if (power > 0.25) {
      for (const s of [-1, 1]) {
        const toLine = s * HL - ball.x;
        if (s * toLine <= 0.5 || Math.abs(toLine) > 50 || s * dx <= 0.15) continue;
        // dónde cruzaría la línea de gol y, si pasa cerca, lo metemos adentro respetando el palo elegido
        const yCross = ball.y + (dy / dx) * toLine;
        if (Math.abs(yCross) > GOAL_HALF + 12) continue;
        const ty = clamp(yCross, -GOAL_HALF * 0.65, GOAL_HALF * 0.65);
        const gx = s * (HL + 0.5) - ball.x, gy = ty - ball.y, l = Math.hypot(gx, gy);
        dx = gx / l; dy = gy / l;
      }
    }
    return { x: dx, y: dy };
  }

  function doKick(power) {
    const b = ball, pl = player;
    const d = Math.hypot(b.x - pl.x, b.y - pl.y);
    if (b.state !== "play" || (!possession && !(d < 2.8 && b.z < 1.2))) return;
    possession = false; kickCd = 0.45;
    const dir = kickDir(power);
    const speed = 12 + power * 32;
    const vz = power > 0.5 ? (power - 0.5) * 20 : power > 0.3 ? 1.5 : 0;
    b.auto = null;
    if (power >= 0.25) { b.shot = { t: now }; shots++; UI.setScore(goals, shots); }
    else b.shot = null;
    kick(dir.x * speed + pl.vx * 0.25, dir.y * speed + pl.vy * 0.25, vz, power);
    pl.kickAnim = 0.25;
  }

  function startCharge() {
    if (UI.isPanelOpen() || input.charging) return;
    input.charging = true; input.charge = 0;
  }
  function releaseCharge() {
    if (!input.charging) return;
    input.charging = false;
    doKick(Math.max(0.15, input.charge));
    input.charge = 0;
  }
  function resetInput() {
    input.keys.clear(); input.charging = false; input.charge = 0; input.moveTarget = null;
    joy.id = null; joy.dx = joy.dy = 0;
  }

  /* ---------------- Tiros automáticos (menú y carteles) ---------------- */
  function autoShoot(id) {
    if (UI.isPanelOpen()) return;
    if (reduceMotion) { UI.openSection(id); return; }
    const b = ball;
    possession = false; kickCd = 1.2;
    let delay = 0;
    const isGoal = id === "projects" || id === "contact";
    if (b.state === "net" || b.z > 1.5) { placeBall(START.x, START.y); delay = 650; }
    if (isGoal) {
      const s = id === "projects" ? -1 : 1;
      const toLine = HL - s * b.x;
      if (toLine < 5 || Math.abs(b.y) > toLine * 0.7 + 2) { placeBall(s * 26, -3); delay = 650; }
    } else {
      const d = dummies.find((x) => x.id === id);
      if (Math.hypot(b.x - d.x, b.y - d.y) < 5) { placeBall(d.x, d.y - 14); delay = 650; }
    }
    setTimeout(() => {
      let tx, ty;
      if (isGoal) { const s = id === "projects" ? -1 : 1; tx = s * (HL + 1.2); ty = 0; }
      else { const d = dummies.find((x) => x.id === id); tx = d.x; ty = d.y; }
      const dx = tx - b.x, dy = ty - b.y, dist = Math.hypot(dx, dy);
      const v = rollSpeed(dist) + (isGoal ? 10 : 6);
      b.auto = id;
      possession = false; kickCd = 1.2;
      kick((dx / dist) * v, (dy / dist) * v, 0, 0.6);
      if (isGoal) { shots++; UI.setScore(goals, shots); }
    }, delay);
  }
  UI.onGo(autoShoot);

  /* ---------------- Entrada ---------------- */
  function pointerPos(e) {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  function hitLabel(pt) {
    return labels.find((l) => pt.x >= l.x && pt.x <= l.x + l.w && pt.y >= l.y && pt.y <= l.y + l.h);
  }
  function hitDummy(bp) {
    return dummies.find((d) => {
      const p = project(V(d.x, d.y, 0)), ty = p.y - DUMMY_VIS_H * p.s;
      const w = Math.max(14 / view.z, DUMMY_R * 2 * p.s);
      return bp.x > p.x - w / 2 && bp.x < p.x + w / 2 && bp.y > ty - 8 / view.z && bp.y < p.y + 4 / view.z;
    });
  }

  canvas.addEventListener("pointerdown", (e) => {
    if (UI.isPanelOpen()) return;
    const pt = pointerPos(e);
    const lab = hitLabel(pt);
    if (lab) { autoShoot(lab.id); return; }
    if (e.pointerType !== "mouse") {
      // joystick flotante donde apoyás el dedo
      if (joy.id !== null) return;
      joy.id = e.pointerId; joy.ox = pt.x; joy.oy = pt.y; joy.dx = joy.dy = 0;
      try { canvas.setPointerCapture(e.pointerId); } catch { /* sin captura igual funciona */ }
      UI.hideHint();
      return;
    }
    const bp = toBase(pt);
    const d = hitDummy(bp);
    if (d) { autoShoot(d.id); return; }
    const P = unproject(bp.x, bp.y);
    if (!P) return;
    input.moveTarget = { x: clamp(P.x, -BOARD_X + 1, BOARD_X - 1), y: clamp(P.y, -BOARD_Y + 1, BOARD_Y - 1) };
    passMarker = { x: input.moveTarget.x, y: input.moveTarget.y, t: 1 };
  });

  canvas.addEventListener("pointermove", (e) => {
    const pt = pointerPos(e);
    if (e.pointerId === joy.id) {
      let dx = pt.x - joy.ox, dy = pt.y - joy.oy;
      const l = Math.hypot(dx, dy);
      if (l > JOY_R) { joy.ox += (dx / l) * (l - JOY_R); joy.oy += (dy / l) * (l - JOY_R); dx = pt.x - joy.ox; dy = pt.y - joy.oy; }
      joy.dx = dx / JOY_R; joy.dy = dy / JOY_R;
      return;
    }
    if (e.pointerType !== "mouse" || UI.isPanelOpen()) return;
    const lab = hitLabel(pt), d = hitDummy(toBase(pt));
    hover = lab ? lab.id : d ? d.id : null;
    canvas.style.cursor = hover ? "pointer" : "crosshair";
  });
  const endJoy = (e) => { if (e.pointerId === joy.id) { joy.id = null; joy.dx = joy.dy = 0; } };
  canvas.addEventListener("pointerup", endJoy);
  canvas.addEventListener("pointercancel", endJoy);

  const KEYS = ["arrowleft", "arrowright", "arrowup", "arrowdown", "a", "d", "w", "s"];
  window.addEventListener("keydown", (e) => {
    if (UI.isPanelOpen() || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (KEYS.includes(k)) { input.keys.add(k); e.preventDefault(); UI.hideHint(); }
    else if (k === " " || k === "spacebar") { e.preventDefault(); if (!e.repeat) startCharge(); }
  });
  window.addEventListener("keyup", (e) => {
    const k = e.key.toLowerCase();
    input.keys.delete(k);
    if (k === " " || k === "spacebar") { e.preventDefault(); releaseCharge(); }
  });
  window.addEventListener("blur", resetInput);
  // que los botones del menú no se queden con el foco (si no, Espacio los vuelve a apretar)
  document.querySelectorAll(".hud-nav button, .toggles button").forEach((b) => b.addEventListener("click", () => b.blur()));

  const kickBtn = document.getElementById("btn-kick");
  kickBtn.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    try { kickBtn.setPointerCapture(e.pointerId); } catch { /* sin captura igual funciona */ }
    kickBtn.classList.add("down");
    startCharge();
  });
  const kickUp = () => { kickBtn.classList.remove("down"); releaseCharge(); };
  kickBtn.addEventListener("pointerup", kickUp);
  kickBtn.addEventListener("pointercancel", kickUp);
  kickBtn.addEventListener("contextmenu", (e) => e.preventDefault());

  document.getElementById("btn-night").addEventListener("click", () => {
    night = !night;
    document.getElementById("btn-night").textContent = night ? "☀️" : "🌙";
    renderStatic();
  });

  UI.onVisit((n, total) => {
    crowdTarget = 0.04 + 0.96 * (n / total);
    celebrate = Math.max(celebrate, 1.2);
    if (n === total) pendingOlympic = true;
  });
  document.getElementById("panel").addEventListener("close", () => {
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

  /* ---------------- Loop ---------------- */
  function resize() {
    W = window.innerWidth; H = window.innerHeight;
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
    setCamera();
    BQ = Math.min(5, DPR * viewZoom());
    bg.width = Math.round(W * BQ); bg.height = Math.round(H * BQ);
    renderStatic();
    projectFans();
    updateView(0, true);
  }

  let last = performance.now(), acc = 0;
  function frame(t) {
    const dt = Math.min(0.5, (t - last) / 1000);
    last = t; now = t / 1000;
    if (UI.isPanelOpen() && (joy.id !== null || input.keys.size || input.charging || input.moveTarget)) resetInput();
    if (input.charging) input.charge = Math.min(1, input.charge + dt / 1.1);
    acc += dt;
    while (acc >= 1 / 120) {
      updatePlayer(1 / 120);
      updatePossession(1 / 120);
      physics(1 / 120);
      acc -= 1 / 120;
    }
    const sdt = Math.min(dt, 1 / 30);
    for (const d of dummies) { d.wobV += (-d.wob * 70 - d.wobV * 5) * sdt; d.wob += d.wobV * sdt; }
    crowdLevel += (crowdTarget - crowdLevel) * Math.min(1, dt * 1.5);
    celebrate = Math.max(0, celebrate - dt);
    updateView(dt, false);
    draw(dt);
    requestAnimationFrame(frame);
  }

  function draw(dt) {
    const z = view.z;
    ctx.setTransform((DPR * z) / BQ, 0, 0, (DPR * z) / BQ, DPR * view.ox, DPR * view.oy);
    ctx.drawImage(bg, 0, 0);
    ctx.setTransform(DPR * z, 0, 0, DPR * z, DPR * view.ox, DPR * view.oy);
    drawFans(now);

    // marcas en el césped
    const pulse = 0.5 + 0.5 * Math.sin(now * 3);
    for (const d of dummies) {
      const visited = UI.isVisited(d.id);
      groundRing(ctx, d.x, d.y, 2.6 + pulse * 0.4, visited ? "rgba(255,255,255,0.35)" : `rgba(255,207,74,${0.45 + pulse * 0.4})`, 2, visited ? [] : [6, 5]);
    }
    if (passMarker) {
      passMarker.t -= dt * 1.2;
      if (passMarker.t <= 0) passMarker = null;
      else groundRing(ctx, passMarker.x, passMarker.y, 1.2 + (1 - passMarker.t) * 1.5, `rgba(255,255,255,${passMarker.t})`, 2);
    }
    if (!hasDribbled && ball.state === "play") groundRing(ctx, ball.x, ball.y, 1.8 + pulse, `rgba(255,255,255,${0.9 - pulse * 0.6})`, 2.5);
    if (input.charging) groundRing(ctx, player.x, player.y, 1.2 + input.charge * 0.6, input.charge < 0.5 ? "#ffffff" : input.charge < 0.8 ? "#ffcf4a" : "#ff6b4a", 3);
    drawKickArrow(ctx);
    drawShadow(ctx, ball.x, ball.y, BALL_R * BALL_VIS * (1.05 + ball.z * 0.06), 0.35 / (1 + ball.z * 0.35));
    drawShadow(ctx, player.x, player.y, 0.6 * PLAYER_VIS, 0.3);

    const objs = [];
    for (const s of [-1, 1]) objs.push({ d: project(V(s * (HL + GOAL_D * 0.4), 0, 1)).d, draw: () => drawGoal(ctx, s) });
    for (const d of dummies) objs.push({ d: project(V(d.x, d.y, 1)).d, draw: () => drawDummy(ctx, d) });
    objs.push({ d: project(V(player.x, player.y, 1)).d, draw: () => drawPlayer(ctx) });
    const bd = project(V(ball.x, ball.y, ball.z + BALL_R)).d + (ball.state === "net" ? 3 : 0);
    objs.push({ d: bd, draw: () => drawBall(ctx) });
    objs.sort((a, b) => b.d - a.d).forEach((o) => o.draw());

    // capa de interfaz, en coordenadas de pantalla
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    labels = [];
    for (const d of dummies) {
      const b0 = project(V(d.x, d.y, 0)), p = toScreen({ x: b0.x, y: b0.y - (DUMMY_VIS_H + 0.7) * b0.s });
      pill(ctx, p.x, p.y, UI.labels[d.id], d.id, hover === d.id, UI.isVisited(d.id));
    }
    for (const s of [-1, 1]) {
      const id = GOAL_SECTION[String(s)];
      const p = toScreen(project(V(s * (HL + GOAL_D * 0.4), 0, GOAL_H + 1.6)));
      pill(ctx, p.x, p.y, `⚽ ${UI.labels[id]}`, id, hover === id, UI.isVisited(id));
    }
    if (!hasKicked && ball.state === "play") {
      const msg = !hasDribbled ? "¡Andá a buscar la pelota!" : TOUCH ? "¡Ahora tocá PATEAR!" : "¡Ahora apretá ESPACIO!";
      const b0 = project(V(player.x, player.y, 0)), p = toScreen({ x: b0.x, y: b0.y - (PLAYER_H * PLAYER_VIS + 0.5) * b0.s });
      ctx.font = "800 13px Archivo, system-ui, sans-serif";
      ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
      ctx.fillStyle = "#ffffff"; ctx.shadowColor = "rgba(0,0,0,0.7)"; ctx.shadowBlur = 6;
      ctx.fillText(msg, p.x, p.y - 4 - pulse * 3);
      ctx.shadowColor = "transparent";
    }
    if (joy.id !== null) {
      ctx.fillStyle = "rgba(255,255,255,0.12)"; ctx.strokeStyle = "rgba(255,255,255,0.45)"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(joy.ox, joy.oy, JOY_R, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      ctx.beginPath(); ctx.arc(joy.ox + joy.dx * JOY_R, joy.oy + joy.dy * JOY_R, 22, 0, Math.PI * 2); ctx.fill();
    }
    drawConfetti(ctx, dt);
  }

  if (night) document.getElementById("btn-night").textContent = "☀️";
  document.getElementById("hint").textContent = TOUCH
    ? "Apoyá el dedo en la cancha para mover al jugador · PATEAR: tocá para pasar, mantené para fuerza"
    : "WASD / flechas para correr · Espacio para patear (mantené para cargar) · Click en el césped para ir ahí";
  if (location.search.includes("debug")) window.__game = { player, ball, view, input, joy, project, toScreen, doKick, get possession() { return possession; } };
  buildTextures();
  resize();
  window.addEventListener("resize", resize);
  requestAnimationFrame(frame);
  if (document.fonts && document.fonts.load) {
    Promise.all([document.fonts.load(`100px Anton`), document.fonts.load(`700 13px Archivo`)])
      .then(() => { buildTextures(); renderStatic(); })
      .catch(() => {});
  }
})();
