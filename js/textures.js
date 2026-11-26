/*
 * Texturas del estadio dibujadas con Canvas 2D (se usan como CanvasTexture en la escena 3D).
 * Coordenadas en metros: x = largo de la cancha, y = ancho (+y hacia la tribuna CSIR 1913).
 */
import { HL, HW, BOX_HALF, AREA_HALF, rng } from "./world.js";

export const DISPLAY_FONT = "Anton, Impact, 'Arial Narrow', sans-serif";

export const PITCH_EXTENT = { x: 59, y: 39.5 };

function canvas(w, h) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  return [c, c.getContext("2d")];
}

export function makePitchTex() {
  const k = 20, ex = PITCH_EXTENT.x, ey = PITCH_EXTENT.y;
  const [c, g] = canvas(ex * 2 * k, ey * 2 * k);
  const X = (x) => (x + ex) * k, Y = (y) => (ey - y) * k;
  g.fillStyle = "#2c7333"; g.fillRect(0, 0, c.width, c.height);
  const n = 16, sw = (2 * ex) / n;
  for (let i = 0; i < n; i++) { g.fillStyle = i % 2 ? "#3b8b3d" : "#337e38"; g.fillRect(X(-ex + i * sw), 0, sw * k + 1, c.height); }
  for (let j = 0; j < 8; j++) if (j % 2) { g.fillStyle = "rgba(255,255,255,0.035)"; g.fillRect(0, (j * c.height) / 8, c.width, c.height / 8); }
  const R = rng(7);
  for (let i = 0; i < 60000; i++) {
    g.fillStyle = R() < 0.5 ? "rgba(0,0,0,0.08)" : "rgba(255,255,255,0.05)";
    g.fillRect(R() * c.width, R() * c.height, 2, 3);
  }
  for (const s of [-1, 1]) {
    const gr = g.createRadialGradient(X(s * (HL - 4)), Y(0), 0, X(s * (HL - 4)), Y(0), 9 * k);
    gr.addColorStop(0, "rgba(120,110,60,0.35)"); gr.addColorStop(1, "rgba(120,110,60,0)");
    g.fillStyle = gr; g.fillRect(0, 0, c.width, c.height);
  }
  g.strokeStyle = "rgba(255,255,255,0.93)"; g.fillStyle = "rgba(255,255,255,0.93)";
  g.lineWidth = 0.14 * k;
  g.strokeRect(X(-HL), Y(HW), 2 * HL * k, 2 * HW * k);
  g.beginPath(); g.moveTo(X(0), Y(HW)); g.lineTo(X(0), Y(-HW)); g.stroke();
  g.beginPath(); g.arc(X(0), Y(0), 9.15 * k, 0, Math.PI * 2); g.stroke();
  g.beginPath(); g.arc(X(0), Y(0), 0.25 * k, 0, Math.PI * 2); g.fill();
  for (const s of [-1, 1]) {
    const line = s * HL;
    g.beginPath();
    g.moveTo(X(line), Y(BOX_HALF)); g.lineTo(X(line - s * 16.5), Y(BOX_HALF)); g.lineTo(X(line - s * 16.5), Y(-BOX_HALF)); g.lineTo(X(line), Y(-BOX_HALF));
    g.moveTo(X(line), Y(AREA_HALF)); g.lineTo(X(line - s * 5.5), Y(AREA_HALF)); g.lineTo(X(line - s * 5.5), Y(-AREA_HALF)); g.lineTo(X(line), Y(-AREA_HALF));
    g.stroke();
    const spot = line - s * 11;
    g.beginPath(); g.arc(X(spot), Y(0), 0.2 * k, 0, Math.PI * 2); g.fill();
    const a = Math.acos(5.5 / 9.15);
    g.beginPath();
    if (s < 0) g.arc(X(spot), Y(0), 9.15 * k, -a, a); else g.arc(X(spot), Y(0), 9.15 * k, Math.PI - a, Math.PI + a);
    g.stroke();
    for (const sy of [-1, 1]) {
      g.beginPath();
      const start = s < 0 ? (sy > 0 ? 0 : -Math.PI / 2) : sy > 0 ? Math.PI / 2 : Math.PI;
      g.arc(X(line), Y(sy * HW), 1 * k, start, start + Math.PI / 2);
      g.stroke();
    }
  }
  return c;
}

function seatRows(g, w, h, rows, base, alt) {
  const rh = h / rows;
  for (let i = 0; i < rows; i++) { g.fillStyle = i % 2 ? base : alt; g.fillRect(0, i * rh, w, rh + 1); }
}
function seatGaps(g, w, h, rows) {
  const rh = h / rows;
  for (let i = 1; i < rows; i++) {
    g.fillStyle = "rgba(5,12,35,0.55)"; g.fillRect(0, i * rh - 2, w, 4);
    g.fillStyle = "rgba(255,255,255,0.07)"; g.fillRect(0, i * rh + 2, w, 2);
  }
}
function fitFont(g, text, size, maxW) {
  g.font = `${size}px ${DISPLAY_FONT}`;
  const m = g.measureText(text).width;
  if (m > maxW) { size = Math.floor((size * maxW) / m); g.font = `${size}px ${DISPLAY_FONT}`; }
  return size;
}

// Tribuna norte: ESTADIO BAUTISTA GARGANTINI / CSIR 1913
export function makeNorthTex(D) {
  const [c, g] = canvas(2400, 430);
  const rows = 22;
  seatRows(g, c.width, c.height, rows, "#1a2d66", "#203774");
  g.fillStyle = "rgba(255,255,255,0.95)";
  g.textAlign = "center"; g.textBaseline = "alphabetic";
  if ("letterSpacing" in g) g.letterSpacing = "8px";
  fitFont(g, D.stadium.small, 62, 1750);
  g.fillText(D.stadium.small, 1200, 145);
  if ("letterSpacing" in g) g.letterSpacing = "18px";
  const big = `${D.stadium.big}   ${D.stadium.number}`;
  fitFont(g, big, 262, 2150);
  g.fillText(big, 1200, 402);
  seatGaps(g, c.width, c.height, rows);
  return c;
}

// Cabecera este: escudo pintado sobre las butacas
export function makeEastTex(crestImg) {
  const [c, g] = canvas(1728, 430);
  const rows = 22;
  seatRows(g, c.width, c.height, rows, "#1a2d66", "#203774");
  const cx = c.width / 2, cy = 215, r = 186;
  g.strokeStyle = "rgba(255,255,255,0.95)";
  g.lineWidth = 26; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke();
  if (crestImg && crestImg.complete && crestImg.naturalWidth) {
    const s = (r - 32) * 2;
    g.drawImage(crestImg, cx - s / 2, cy - s / 2, s, s);
  }
  seatGaps(g, c.width, c.height, rows);
  return c;
}

// Carteles publicitarios con las habilidades
export function makeBoardTex(D, lengthM, list) {
  const [c, g] = canvas(Math.min(8192, Math.round(lengthM * 56)), 64);
  const gr = g.createLinearGradient(0, 0, 0, c.height);
  gr.addColorStop(0, "#14275f"); gr.addColorStop(1, "#0a1636");
  g.fillStyle = gr; g.fillRect(0, 0, c.width, c.height);
  const s = D.skills;
  const words = list && list.length ? list : [...s.attack, ...s.midfield, ...s.defense, ...s.keeper, ...s.bench];
  g.font = `40px ${DISPLAY_FONT}`;
  g.textBaseline = "middle";
  const colors = ["#ffffff", "#a9c8ff", "#ffcf4a"];
  let x = 30, i = 0;
  while (x < c.width) {
    const w = words[i % words.length].toUpperCase();
    g.fillStyle = colors[i % colors.length];
    g.fillText(w, x, c.height / 2 + 2);
    x += g.measureText(w).width + 50;
    g.fillStyle = "rgba(255,255,255,0.35)";
    g.fillText("•", x - 32, c.height / 2 + 2);
    i++;
  }
  g.fillStyle = "rgba(255,255,255,0.12)"; g.fillRect(0, 0, c.width, 3);
  return c;
}

export function makePlainSeats(w, h, rows, base, alt) {
  const [c, g] = canvas(w, h);
  seatRows(g, w, h, rows, base, alt);
  seatGaps(g, w, h, rows);
  g.fillStyle = "rgba(200,208,224,0.35)";
  for (let x = w / 8; x < w; x += w / 8) g.fillRect(x - 6, 0, 12, h);
  return c;
}

// Techo de la platea: módulos blancos a dos aguas
export function makeRoofTex() {
  const [c, g] = canvas(1600, 160);
  const mw = 80;
  for (let x = 0; x < c.width; x += mw) {
    const gr = g.createLinearGradient(x, 0, x + mw, 0);
    gr.addColorStop(0, "#c9ced8"); gr.addColorStop(0.5, "#ffffff"); gr.addColorStop(0.52, "#dfe3ea"); gr.addColorStop(1, "#b7bdc9");
    g.fillStyle = gr; g.fillRect(x, 0, mw, c.height);
    g.fillStyle = "rgba(60,70,90,0.35)"; g.fillRect(x, 0, 2, c.height);
  }
  return c;
}

// Pelota: paneles oscuros sobre blanco, en proyección equirectangular para la esfera
export function makeBallTex() {
  const [c, g] = canvas(512, 256);
  g.fillStyle = "#f4f5f8"; g.fillRect(0, 0, 512, 256);
  g.fillStyle = "#1b2440";
  const spots = [[0.5, 0.5], [0.0, 0.5], [0.25, 0.22], [0.75, 0.22], [0.25, 0.78], [0.75, 0.78], [0.5, 0.05], [0.5, 0.95], [1, 0.5]];
  for (const [u, v] of spots) {
    const cx = u * 512, cy = v * 256, r = 26 / Math.max(0.35, Math.sin(v * Math.PI));
    g.beginPath();
    for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2 - Math.PI / 2; g.lineTo(cx + Math.cos(a) * Math.min(r, 120), cy + Math.sin(a) * 26); }
    g.closePath(); g.fill();
  }
  return c;
}

// Sombra difusa redonda para pelota y jugador
export function makeBlobTex() {
  const [c, g] = canvas(64, 64);
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, "rgba(0,0,0,0.55)"); gr.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return c;
}

// Brillo de los reflectores (se suma a la escena de noche)
export function makeGlowTex() {
  const [c, g] = canvas(64, 64);
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, "rgba(255,248,225,1)"); gr.addColorStop(0.25, "rgba(255,240,200,0.5)"); gr.addColorStop(1, "rgba(255,240,200,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return c;
}

// Pantalla gigante: muestra un proyecto por vez
export function makeScreenTex(p, index, total) {
  const [c, g] = canvas(1024, 512);
  const gr = g.createLinearGradient(0, 0, 0, 512);
  gr.addColorStop(0, "#0e1f55"); gr.addColorStop(1, "#060d26");
  g.fillStyle = gr; g.fillRect(0, 0, 1024, 512);
  g.fillStyle = "#1d3f94"; g.fillRect(0, 0, 1024, 70);
  g.fillStyle = "#ffcf4a"; g.font = `40px ${DISPLAY_FONT}`; g.textBaseline = "middle";
  g.fillText("PROYECTOS", 36, 37);
  g.textAlign = "right"; g.fillStyle = "#ffffff";
  g.fillText(`${String(index + 1).padStart(2, "0")} / ${String(total).padStart(2, "0")}`, 988, 37);
  g.textAlign = "left";
  if (p) {
    g.fillStyle = "#ffffff";
    fitFont(g, p.title.toUpperCase(), 92, 950);
    g.fillText(p.title.toUpperCase(), 36, 148);
    // texto en hasta 3 renglones
    g.font = "600 30px Archivo, system-ui, sans-serif"; g.fillStyle = "#c9d6f5";
    const words = p.text.split(/\s+/), linesOut = [];
    let line = "";
    for (const w of words) {
      const t = line ? line + " " + w : w;
      if (g.measureText(t).width > 950) { linesOut.push(line); line = w; } else line = t;
    }
    if (line) linesOut.push(line);
    linesOut.slice(0, 3).forEach((l, i) => g.fillText(i === 2 && linesOut.length > 3 ? l.replace(/\s*\S*$/, " …") : l, 36, 236 + i * 44));
    let x = 36;
    g.font = "800 26px Archivo, system-ui, sans-serif";
    for (const t of p.tags) {
      const w = g.measureText(t).width + 32;
      g.fillStyle = "#ffcf4a"; g.beginPath(); g.roundRect(x, 384, w, 44, 22); g.fill();
      g.fillStyle = "#0b1a44"; g.fillText(t, x + 16, 407);
      x += w + 12;
    }
  }
  g.fillStyle = "rgba(255,255,255,0.55)"; g.font = "600 24px Archivo, system-ui, sans-serif";
  g.fillText("⚽ Hacé un gol en este arco para ver todos", 36, 478);
  // textura de LED
  g.fillStyle = "rgba(0,0,0,0.18)";
  for (let y = 0; y < 512; y += 4) g.fillRect(0, y, 1024, 1);
  return c;
}