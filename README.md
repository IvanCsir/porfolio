# Portfolio · Estadio interactivo

Un portfolio jugable inspirado en el Estadio Bautista Gargantini (Independiente Rivadavia, Mendoza).
El sitio es una cancha en perspectiva dibujada con Canvas: pateás la pelota para descubrir cada sección.

- **Arco izquierdo** → Proyectos (álbum de figuritas)
- **Arco derecho** → Contacto (entrada de la boletería)
- **Muñecos de entrenamiento** → Sobre mí, Habilidades (formación 4-3-3) y Trayectoria (fixture)
- Cada sección visitada llena la tribuna; con las 5 hay vuelta olímpica.
- Botón 🌙 para prender las torres de luz, sonido sintetizado y un **modo lista** clásico.

## Editar el contenido

Todo el texto sale de [`js/data.js`](js/data.js): nombre, rol, letras de las tribunas, habilidades, trayectoria, proyectos y contacto.
Para mostrar una captura en un proyecto agregá `image: "img/mi-proyecto.png"`.

## Correrlo localmente

Es HTML/CSS/JS sin build. Cualquier servidor estático sirve:

```bash
python -m http.server 5173
```

y abrí http://localhost:5173. Para publicarlo, sirve tal cual en GitHub Pages, Netlify o Vercel.

## Archivos

- `index.html` — HUD, intro y panel
- `css/styles.css` — estilos
- `js/ui.js` — paneles, marcador, sonidos
- `js/stadium.js` — cámara en perspectiva, render del estadio y física de la pelota
