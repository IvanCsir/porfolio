/*
 * ============================================================
 *  CONTENIDO DEL PORTFOLIO
 *  Editá este archivo con tus datos reales. Todo el estadio
 *  (tribunas, carteles, paneles) se arma a partir de acá.
 * ============================================================
 */
window.PORTFOLIO = {
  name: "Iván",
  fullName: "Iván Apellido",
  initials: "IA",
  role: "Desarrollador Full Stack",
  location: "Mendoza, Argentina",

  // Letras pintadas en las tribunas
  stadium: {
    small: "ESTADIO BAUTISTA GARGANTINI",
    big: "CSIR",
    number: "1913",
  },

  about: {
    paragraphs: [
      "Soy desarrollador de Mendoza. Me gusta construir productos web que se sientan vivos: rápidos, claros y con algún detalle que te saque una sonrisa.",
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
    { date: "2024 — Hoy", team: "Empresa Actual", role: "Desarrollador Full Stack", result: "Titular", text: "Liderando el desarrollo de productos web de punta a punta." },
    { date: "2022 — 2024", team: "Otra Empresa", role: "Desarrollador Frontend", result: "Titular", text: "Interfaces en React para miles de usuarios." },
    { date: "2020 — 2022", team: "Universidad", role: "Estudiante", result: "Inferiores", text: "Formación en sistemas y primeros proyectos." },
  ],

  projects: [
    { title: "Proyecto Uno", text: "Una app web que resuelve un problema concreto. Contá qué hiciste y qué impacto tuvo.", tags: ["React", "Node.js"], demo: "#", code: "#" },
    { title: "Proyecto Dos", text: "Dashboard con datos en tiempo real y una interfaz cuidada.", tags: ["Next.js", "Supabase"], demo: "#", code: "#" },
    { title: "Proyecto Tres", text: "API y herramientas internas para automatizar procesos.", tags: ["TypeScript", "SQL"], demo: "#", code: "#" },
    { title: "Este portfolio", text: "Un estadio jugable hecho a mano con Canvas, sin librerías.", tags: ["Canvas", "JavaScript"], demo: "#", code: "#" },
  ],

  contact: {
    email: "tu@email.com",
    links: [
      { label: "GitHub", url: "https://github.com/" },
      { label: "LinkedIn", url: "https://www.linkedin.com/" },
      { label: "CV (PDF)", url: "#" },
    ],
  },
};
