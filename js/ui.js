/* Interfaz: paneles, HUD, sonido y textos. Expone window.UI para el estadio. */
(() => {
  "use strict";
  const D = window.PORTFOLIO;
  const $ = (s) => document.querySelector(s);
  const realUrl = (u) => !!u && u !== "#"; // los links sin completar no se muestran
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  document.querySelectorAll("[data-bind]").forEach((el) => { el.textContent = D[el.dataset.bind] || ""; });
  document.title = `${D.fullName} · Portfolio`;

  const SECTIONS = {
    about: { kicker: "Ficha técnica", title: "Sobre mí", render: renderAbout },
    skills: { kicker: "Formación titular", title: "Habilidades", render: renderSkills },
    career: { kicker: "Fixture", title: "Trayectoria", render: renderCareer },
    projects: { kicker: "Álbum de figuritas", title: "Proyectos", render: renderProjects },
    contact: { kicker: "Boletería", title: "Contacto", render: renderContact },
  };
  const ORDER = ["about", "skills", "career", "projects", "contact"];

  /* ---------------- Render de secciones ---------------- */
  function renderAbout() {
    const a = D.about;
    return `<div class="about">
      <div class="avatar" aria-hidden="true">${esc(D.initials)}</div>
      <div>
        ${a.paragraphs.map((p) => `<p>${esc(p)}</p>`).join("")}
        <dl class="facts">${a.facts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>
      </div>
    </div>`;
  }

  function renderSkills() {
    const s = D.skills;
    const lines = [
      { list: s.attack, y: 18, cls: "" },
      { list: s.midfield, y: 44, cls: "" },
      { list: s.defense, y: 68, cls: "" },
      { list: s.keeper, y: 89, cls: "gk" },
    ];
    let n = 0;
    const players = lines.map(({ list, y, cls }) =>
      list.map((name, i) => {
        const x = ((i + 1) / (list.length + 1)) * 100;
        n++;
        return `<div class="player ${cls}" style="left:${x}%;top:${y}%;animation-delay:${n * 50}ms"><i>${n}</i><span>${esc(name)}</span></div>`;
      }).join("")
    ).join("");
    return `<div class="formation" role="list" aria-label="Habilidades principales">${players}</div>
      <div class="bench"><b>Suplentes</b>${s.bench.map((b) => `<span class="chip">${esc(b)}</span>`).join("")}</div>`;
  }

  function renderCareer() {
    return `<ol class="fixture">${D.career.map((c) => `<li>
      <span class="fx-date">${esc(c.date)}</span>
      <div><div class="fx-team">${esc(c.team)}</div><div class="fx-role">${esc(c.role)}</div><div class="fx-text">${esc(c.text)}</div></div>
      <span class="fx-result">${esc(c.result)}</span>
    </li>`).join("")}</ol>`;
  }

  const CARD_COLORS = [["#1d3f94", "#0b1a44"], ["#2f7a35", "#0b3d1a"], ["#c8642d", "#7a2a12"], ["#3c4f8f", "#151f45"]];
  function renderProjects() {
    return `<div class="cards">${D.projects.map((p, i) => {
      const [c1, c2] = CARD_COLORS[i % CARD_COLORS.length];
      const initials = p.title.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
      const links = [realUrl(p.demo) && `<a href="${esc(p.demo)}" target="_blank" rel="noopener">Ver demo ↗</a>`, realUrl(p.code) && `<a href="${esc(p.code)}" target="_blank" rel="noopener">Código ↗</a>`].filter(Boolean).join("");
      return `<article class="card">
        <div class="card-art" style="--c1:${c1};--c2:${c2}">${p.image ? `<img src="${esc(p.image)}" alt="">` : esc(initials)}<span class="card-num">#${String(i + 1).padStart(2, "0")}</span></div>
        <div class="card-body">
          <h4>${esc(p.title)}</h4>
          <p>${esc(p.text)}</p>
          <div class="card-tags">${p.tags.map((t) => `<span class="chip">${esc(t)}</span>`).join("")}</div>
          <div class="card-links">${links}</div>
        </div>
      </article>`;
    }).join("")}</div>`;
  }

  function renderContact() {
    const c = D.contact;
    return `<div class="ticket">
      <div class="ticket-main">
        <small>Entrada general · Escribime</small>
        <a class="t-email" href="mailto:${esc(c.email)}">${esc(c.email)}</a>
        <div class="ticket-links">
          ${c.links.filter((l) => realUrl(l.url)).map((l) => `<a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label)}</a>`).join("")}
          <button class="copy-btn" data-copy="${esc(c.email)}">Copiar email</button>
        </div>
      </div>
      <div class="ticket-stub">
        <div>Tribuna<b>Norte</b></div>
        <div>Fila<b>13</b></div>
        <div>Asiento<b>${new Date().getFullYear()}</b></div>
      </div>
    </div>`;
  }

  /* ---------------- Panel ---------------- */
  const panel = $("#panel");
  let onPanelClose = null;

  function openSection(id, onClose) {
    if (id === "all") {
      $("#panel-kicker").textContent = "Versión clásica";
      $("#panel-title").textContent = D.fullName;
      $("#panel-body").innerHTML = `<p>${esc(D.role)} · ${esc(D.location)}</p>` +
        ORDER.map((k, i) => `${i ? "" : ""}<h3>${SECTIONS[k].title}</h3>${SECTIONS[k].render()}`).join("");
      ORDER.forEach(markVisited);
    } else {
      const s = SECTIONS[id];
      if (!s) return;
      $("#panel-kicker").textContent = s.kicker;
      $("#panel-title").textContent = s.title;
      $("#panel-body").innerHTML = s.render();
      markVisited(id);
    }
    onPanelClose = onClose || null;
    if (!panel.open) panel.showModal();
    panel.querySelector(".panel-inner").scrollTop = 0;
  }
  $("#panel-close").addEventListener("click", () => panel.close());
  panel.addEventListener("click", (e) => { if (e.target === panel) panel.close(); });
  panel.addEventListener("close", () => { const cb = onPanelClose; onPanelClose = null; cb && cb(); });
  panel.addEventListener("click", (e) => {
    const b = e.target.closest("[data-copy]");
    if (!b) return;
    navigator.clipboard?.writeText(b.dataset.copy).then(() => { b.textContent = "¡Copiado!"; });
  });

  /* ---------------- Progreso ---------------- */
  const visited = new Set();
  const listeners = { visit: [], go: [] };
  function markVisited(id) {
    if (visited.has(id)) return;
    visited.add(id);
    document.querySelector(`[data-go="${id}"]`)?.classList.add("visited");
    $("#sb-fill").style.width = `${(visited.size / ORDER.length) * 100}%`;
    $("#sb-count").textContent = `${visited.size}/${ORDER.length}`;
    listeners.visit.forEach((f) => f(visited.size, ORDER.length, id));
  }

  function setScore(goals, shots) {
    bumpSet("#sb-goals", goals);
    bumpSet("#sb-shots", shots);
  }
  function bumpSet(sel, v) {
    const el = $(sel);
    if (el.textContent === String(v)) return;
    el.textContent = v;
    el.classList.remove("bump"); void el.offsetWidth; el.classList.add("bump");
  }


  // Reloj del partido: un minuto cada 4 segundos
  const t0 = performance.now();
  setInterval(() => {
    const m = Math.floor((performance.now() - t0) / 4000);
    $("#sb-clock").textContent = m > 90 ? `90+${m - 90}′` : `${m}′`;
  }, 1000);

  /* ---------------- Toast / banner ---------------- */
  let toastTimer;
  function toast(msg, ms = 1800) {
    const t = $("#toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("show"), ms);
  }
  function banner(text) {
    const b = $("#banner");
    b.textContent = text;
    b.classList.remove("show"); void b.offsetWidth; b.classList.add("show");
  }

  /* ---------------- Sonido (sintetizado, sin archivos) ---------------- */
  let ac = null, muted = false, noiseBuf = null;
  function audio() {
    if (muted) return null;
    if (!ac) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ac = new AC();
      noiseBuf = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ac.state === "suspended") ac.resume();
    return ac;
  }
  function env(g, t, a, peak, dur) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }
  const sfx = {
    kick(power = 0.5) {
      const a = audio(); if (!a) return;
      const t = a.currentTime, o = a.createOscillator(), g = a.createGain();
      o.frequency.setValueAtTime(160, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
      env(g, t, 0.005, 0.25 + power * 0.35, 0.18);
      o.connect(g).connect(a.destination); o.start(t); o.stop(t + 0.2);
      const n = a.createBufferSource(), ng = a.createGain(), f = a.createBiquadFilter();
      n.buffer = noiseBuf; f.type = "lowpass"; f.frequency.value = 1400;
      env(ng, t, 0.002, 0.18, 0.06);
      n.connect(f).connect(ng).connect(a.destination); n.start(t); n.stop(t + 0.08);
    },
    post() {
      const a = audio(); if (!a) return;
      const t = a.currentTime;
      [880, 1320, 2210].forEach((fq, i) => {
        const o = a.createOscillator(), g = a.createGain();
        o.type = "triangle"; o.frequency.value = fq;
        env(g, t, 0.003, 0.12 / (i + 1), 0.9);
        o.connect(g).connect(a.destination); o.start(t); o.stop(t + 1);
      });
    },
    thud() {
      const a = audio(); if (!a) return;
      const t = a.currentTime, n = a.createBufferSource(), g = a.createGain(), f = a.createBiquadFilter();
      n.buffer = noiseBuf; f.type = "lowpass"; f.frequency.value = 500;
      env(g, t, 0.003, 0.25, 0.12);
      n.connect(f).connect(g).connect(a.destination); n.start(t); n.stop(t + 0.15);
    },
    whistle(long = false) {
      const a = audio(); if (!a) return;
      const t = a.currentTime, dur = long ? 0.9 : 0.35;
      const g = a.createGain(), lfo = a.createOscillator(), lg = a.createGain();
      lfo.frequency.value = 28; lg.gain.value = 0.05;
      lfo.connect(lg).connect(g.gain);
      [2900, 3050].forEach((fq) => {
        const o = a.createOscillator(); o.frequency.value = fq; o.connect(g); o.start(t); o.stop(t + dur);
      });
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.06, t + 0.02);
      g.gain.setValueAtTime(0.06, t + dur - 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      g.connect(a.destination); lfo.start(t); lfo.stop(t + dur);
    },
    crowd(intensity = 1) {
      const a = audio(); if (!a) return;
      const t = a.currentTime, n = a.createBufferSource(), g = a.createGain();
      const f1 = a.createBiquadFilter(), f2 = a.createBiquadFilter();
      n.buffer = noiseBuf; n.loop = true;
      f1.type = "bandpass"; f1.frequency.value = 700; f1.Q.value = 0.6;
      f2.type = "peaking"; f2.frequency.value = 1800; f2.gain.value = 6;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.35 * intensity, t + 0.35);
      g.gain.exponentialRampToValueAtTime(0.2 * intensity, t + 1.6);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 3.6);
      n.connect(f1).connect(f2).connect(g).connect(a.destination); n.start(t); n.stop(t + 3.7);
    },
  };

  /* ---------------- Controles ---------------- */
  // Menú ☰: secciones y opciones
  const menu = $("#menu"), menuBtn = $("#btn-menu");
  function setMenu(open) {
    menu.hidden = !open;
    menuBtn.setAttribute("aria-expanded", String(open));
    menuBtn.textContent = open ? "✕" : "☰";
  }
  menuBtn.addEventListener("click", (e) => { e.stopPropagation(); setMenu(menu.hidden); });
  document.addEventListener("pointerdown", (e) => { if (!menu.hidden && !menu.contains(e.target) && e.target !== menuBtn) setMenu(false); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !menu.hidden) setMenu(false); });
  document.querySelectorAll("[data-go]").forEach((b) =>
    b.addEventListener("click", () => { setMenu(false); listeners.go.forEach((f) => f(b.dataset.go)); })
  );
  $("#btn-quick").addEventListener("click", () => openSection("all"));

  // Contenido completo en HTML (oculto a la vista): para lectores de pantalla y buscadores
  $("#seo-content").innerHTML = `<h1>${esc(D.fullName)}</h1><p>${esc(D.role)} · ${esc(D.location)}</p>` +
    ORDER.map((k) => `<section><h2>${SECTIONS[k].title}</h2>${SECTIONS[k].render()}</section>`).join("");

  const soundBtn = $("#btn-sound");
  soundBtn.addEventListener("click", () => {
    muted = !muted;
    soundBtn.textContent = muted ? "🔇" : "🔊";
    soundBtn.title = muted ? "Sonido apagado" : "Sonido";
    soundBtn.setAttribute("aria-pressed", String(!muted));
  });

  const intro = $("#intro");
  function closeIntro(thenList) {
    intro.classList.add("hide");
    setTimeout(() => intro.remove(), 600);
    audio();
    sfx.whistle(true);
    if (thenList) openSection("all");
  }
  const startBtn = $("#btn-start");
  startBtn.addEventListener("click", () => { if (!startBtn.disabled) closeIntro(false); });
  $("#btn-start-list").addEventListener("click", () => closeIntro(true));
  $("#btn-start-list").focus();
  // El botón de jugar se habilita cuando el estadio 3D terminó de cargar
  function stadiumReady() {
    if (!startBtn.disabled) return;
    startBtn.disabled = false;
    startBtn.textContent = "¡Que ruede la pelota! ⚽";
    if (document.activeElement === $("#btn-start-list") || document.activeElement === document.body) startBtn.focus();
  }
  if (window.__stadiumReady) stadiumReady();
  window.addEventListener("stadium-ready", stadiumReady);
  setTimeout(() => {
    if (!startBtn.disabled) return;
    startBtn.textContent = "No se pudo cargar el estadio 3D";
    $("#btn-start-list").classList.replace("btn-ghost", "btn-primary");
  }, 20000);

  function hideHint() { /* la ayuda ahora vive en la intro y en el mensaje del centro */ }

  window.UI = {
    openSection, toast, banner, setScore, sfx, hideHint,
    isPanelOpen: () => panel.open || !!document.getElementById("intro"),
    onVisit: (f) => listeners.visit.push(f),
    onGo: (f) => listeners.go.push(f),
    visitedCount: () => visited.size,
    isVisited: (id) => visited.has(id),
    labels: Object.fromEntries(ORDER.map((k) => [k, SECTIONS[k].title])),
  };
})();
