# Portfolio · Estadio interactivo

Un portfolio jugable inspirado en el Estadio Bautista Gargantini (Independiente Rivadavia, Mendoza).
El sitio es el estadio en 3D (three.js) visto en primera persona: sos el 10, corrés por el césped con la pelota al pie y cada gol o muñeco abre una sección.

**Controles**
- Celular: arrastrá el dedo sobre la pantalla (arriba = correr, costados = girar); botón **PATEAR**: tocá para pasar, mantené para cargar el remate.
- Compu: **W / ↑** correr, **A D / ← →** girar, **Espacio** patear (mantené para cargar), arrastrá con el mouse para mirar, **C** cambia a tercera persona.
- El minimapa muestra dónde está cada sección; los carteles y el menú de arriba patean solos hacia cada una.

- **Arco izquierdo** → Proyectos (álbum de figuritas)
- **Arco derecho** → Contacto (entrada de la boletería)
- **Muñecos de entrenamiento** → Sobre mí, Habilidades (formación 4-3-3) y Trayectoria (fixture)
- Cada sección visitada llena la tribuna; con las 5 hay vuelta olímpica.
- Botón 🌙 para prender las torres de luz, sonido sintetizado y un **modo lista** clásico.

## Editar el contenido

Todo el texto sale de [`js/data.js`](js/data.js): nombre, rol, letras de las tribunas, habilidades, trayectoria, proyectos y contacto.
Para mostrar una captura en un proyecto agregá `image: "assets/mi-proyecto.png"`.
Los links vacíos o con `#` no se muestran: para sumar el CV, subí `assets/cv.pdf` y poné esa ruta en el link "CV (PDF)".
`ledPhrases` son las frases que alternan con las habilidades en los carteles LED.

## Compartir el link

`index.html` trae la vista previa para LinkedIn/WhatsApp (`assets/og.png`) apuntando a
`https://ivancsir.github.io/porfolio/`. Si lo publicás en otra URL, cambiá `og:url` y `og:image`.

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
- `js/game.js` — escena 3D, cámara en primera persona, controles y física
- `js/textures.js` — texturas dibujadas con Canvas (tribunas, escudo, carteles, cancha)
- `js/world.js` — medidas del estadio compartidas
