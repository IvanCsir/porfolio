/*
 * ============================================================
 *  CONTENIDO DEL PORTFOLIO
 *  Editá este archivo con tus datos reales. Todo el estadio
 *  (tribunas, carteles, paneles) se arma a partir de acá.
 * ============================================================
 */
window.PORTFOLIO = {
  name: "Iván",
  fullName: "Iván Freiberg",
  initials: "IF",
  role: "Ingeniero en Informática",
  location: "Mendoza, Argentina",

  // Letras pintadas en las tribunas
  stadium: {
    small: "ESTADIO BAUTISTA GARGANTINI",
    big: "CSIR",
    number: "1913",
  },

  about: {
    paragraphs: [
      "Soy Ingeniero en Informática de Mendoza, Argentina. Me gusta construir productos web que se sientan vivos: rápidos, claros y con algún detalle que te saque una sonrisa.",
      "Juego de enganche: conecto diseño, frontend y backend para que la pelota llegue redonda al usuario final.",
    ],
    facts: [
      ["Posición", "Full Stack"],
      ["Pierna hábil", "Frontend"],
      ["Base", "Mendoza, AR"],
      ["Camiseta", "Azul, siempre"],
    ],
  },

  // 11 titulares (formación 1-4-3-3: arquero, defensa, medio, delantera) + suplentes
  skills: {
    keeper: ["Git"],
    defense: ["SQL", "Node.js", "APIs REST", "Testing"],
    midfield: ["TypeScript", "JavaScript", "CSS"],
    attack: ["React", "Next.js", "UI/UX"],
    bench: ["Docker", "Python", "Figma", "Supabase"],
  },

  career: [
    { date: "2026 — Hoy", team: "Accenture", role: "SW/App/Cloud Tech Support Associate", result: "Titular", text: "Predominan tareas relacionadas con Web Filtering y seguridad de la información." },
    { date: "2025 — 2025", team: "PxSol", role: "Ingeniero de Automatización", result: "Titular", text: "Automatización de procesos mediante N8n." },
    { date: "2018 — 2025", team: "Universidad", role: "Estudiante", result: "Inferiores", text: "Formación en informática y primeros proyectos." },
  ],

  projects: [
    { title: "Proyecto Uno", text: "Una app web que resuelve un problema concreto. Contá qué hiciste y qué impacto tuvo.", tags: ["React", "Node.js"], demo: "#", code: "#" },
    { title: "Proyecto Dos", text: "Dashboard con datos en tiempo real y una interfaz cuidada.", tags: ["Next.js", "Supabase"], demo: "#", code: "#" },
    { title: "Proyecto Tres", text: "API y herramientas internas para automatizar procesos.", tags: ["TypeScript", "SQL"], demo: "#", code: "#" },
    { title: "Este portfolio", text: "Un estadio jugable hecho a mano con Canvas, sin librerías.", tags: ["Canvas", "JavaScript"], demo: "#", code: "#" },
  ],

  contact: {
    email: "ivanfreiberg@email.com",
    links: [
      { label: "GitHub", url: "https://github.com/" },
      { label: "LinkedIn", url: "https://www.linkedin.com/in/iv%C3%A1n-freiberg-65009717a/" },
      { label: "CV (PDF)", url: "#" },
    ],
  },
};
