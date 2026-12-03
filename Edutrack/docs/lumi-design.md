# Lumi: diseño, fuentes y alcance

Lumi es un personaje original de estilo anime creado para EduTrack. No representa a una alumna real.

## Archivos

- Avatar generado: `web/lumi-avatar.png` (fondo transparente).
- Página del equipo: `web/equipo/index.html` y `web/equipo/equipo.css`.
- Prompt activo de la IA: `app/lumi_system_prompt.md`, cargado por `app/guide.py`.
- Contenido público y fuentes: `web/guide.json`.

El build sincroniza el avatar, la guía y la página a `portal/public` y `portal/dist-demo`.

## Prompt de imagen

Use case: stylized-concept. Asset type: original anime AI guide avatar for EduTrack, a Spanish-language school project website in Tucumán, Argentina. Create one exceptionally polished, warm, welcoming original character named Lumi. She is a clearly fictional young-adult AI guide, rendered in beautiful contemporary anime illustration with refined clean linework and luminous painterly shading. Bust portrait, centered, face large and readable at a small UI size, complete head and shoulders within frame with generous padding, looking at the viewer with a kind confident smile. Wavy short dark teal hair with luminous mint tips and a small elegant four-point gold star hair pin, expressive green eyes, navy jacket over a modest ivory high-neck top, subtle mint futuristic seam details. Sophisticated and friendly, appropriate for a high-school educational website. Square composition. Truly transparent background, crisp clean alpha edges; no scenery or text, no logos, no border, no floating graphics, no watermark. The avatar must not resemble any real student or existing anime character. Keep the silhouette simple enough to work in a circular avatar, no hand gesture. This is the character illustration itself, not a webpage mockup.

## Base de conocimiento

Fuentes históricas oficiales de CIIDEPT consultadas el 17/10/2026:

- [Historia](https://ciidept.edu.ar/repositorio/ColNacional/HistoriaCN.html)
- [Biblioteca y archivo](https://ciidept.edu.ar/repositorio/ColNacional/BiblioyAr.html)
- [Observatorio](https://ciidept.edu.ar/repositorio/ColNacional/OBSERVATORIO.html)
- [Edificio y patrimonio](https://ciidept.edu.ar/repositorio/ColNacional/Revaloriza.html)

Estas fuentes no se usan como directorio de autoridades o trámites actuales. El pie del portal pertenece a CIIDEPT y no provee contactos del colegio.

Las biografías y los roles son textos aportados por sus autores a través del responsable del proyecto. Se conservaron sus voces y reflexiones, con correcciones de ortografía y puntuación. Los seis estudiantes se presentan por apellido y Nicolás Medina al final. Las tarjetas usan monogramas, no retratos inventados.

## Comportamiento

La búsqueda de la guía se resuelve en el navegador. Solo se envía al backend un identificador de tema incluido en la lista permitida. El backend construye los mensajes con el prompt y el tema verificado; no recibe preguntas libres ni registros escolares. Los enlaces se muestran desde la base revisada, no desde HTML generado por el modelo. El asistente no tiene herramientas para escribir datos ni enviar mensajes.

Ante una consulta sin coincidencias se aclara la falta de información; ante límites del proveedor queda disponible la guía local. El sistema no promete conocer todo sobre el colegio ni sustituye comunicaciones institucionales.
