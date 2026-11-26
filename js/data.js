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

  // demo / code vacíos o "#" no se muestran. Para una captura: image: "assets/mi-proyecto.png"
  projects: [
    {
      title: "Citaciones Regatas Andino",
      text: "Web oficial de citaciones del plantel superior de hockey femenino. Lee una planilla de Google Sheets en tiempo real y suma torneo, evaluaciones físicas, estadísticas y un live tracker para el DT. Instalable como PWA.",
      tags: ["JavaScript", "PWA", "Google Sheets"],
      demo: "https://psb-regatas-andino.vercel.app",
      code: "https://github.com/IvanCsir/psb-regatas-andino",
    },
    {
      title: "ClubMember con IA",
      text: "Trabajo integrador final: sistema de reservas para socios de un club con recomendaciones personalizadas generadas con Google Gemini a partir del historial, y un algoritmo de reglas como respaldo.",
      tags: ["Django", "React", "Gemini", "JWT"],
      demo: "",
      code: "https://github.com/IvanCsir/tif3",
    },
    {
      title: "Análisis de sentimientos",
      text: "Microservicio que se integra a un CRM y analiza las conversaciones con clientes para detectar sentimiento, intención de compra y urgencia. API REST desplegada en Render.",
      tags: ["Python", "IA", "API REST"],
      demo: "",
      code: "https://github.com/IvanCsir/analisis_sentimientos",
    },
    {
      title: "Cena de Fin de Año",
      text: "Invitación web para la cena del hockey de Regatas Andino: evento para agendar en el calendario, flyer y confirmación de asistencia con Google Apps Script.",
      tags: ["HTML", "CSS", "Apps Script"],
      demo: "",
      code: "https://github.com/IvanCsir/cena-hockey",
    },
    {
      title: "Este portfolio",
      text: "El estadio Bautista Gargantini en 3D y en primera persona: corrés con la pelota al pie y cada gol abre una sección. Hecho con three.js y texturas dibujadas a mano en Canvas.",
      tags: ["three.js", "WebGL", "JavaScript"],
      demo: "",
      code: "https://github.com/IvanCsir/porfolio",
    },
  ],

  // Frases que alternan con las habilidades en los carteles LED de la cancha
  ledPhrases: [
    "INGENIERO EN INFORMÁTICA",
    "MENDOZA · ARGENTINA",
    "AUTOMATIZACIÓN · WEB · IA",
    "¿ARMAMOS ALGO JUNTOS? → CONTACTO",
  ],

  contact: {
    email: "ivanfreiberg@gmail.com",
    links: [
      { label: "GitHub", url: "https://github.com/IvanCsir" },
      { label: "LinkedIn", url: "https://www.linkedin.com/in/iv%C3%A1n-freiberg-65009717a/" },
      { label: "CV (PDF)", url: "#" },
    ],
  },
};
