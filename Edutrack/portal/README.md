# EduTrack · portal de gestión escolar

Ideas de **Alison Cardozo, Daniel Medina, Rocío Monteros, Iara Toledo, Joan Toledo y Amy Zapata**, estudiantes del **Colegio Nacional Bartolomé Mitre**.

Diseño de IA, diseño y revisión de seguridad, comportamiento de IA, diseño web e implementación: **Nicolás Medina**, exalumno.

[Conocé al equipo](https://ryuusei-56b292.gitlab.io/Edutrack/equipo/).
[LinkedIn](https://www.linkedin.com/in/nmedina777/) · nikcyberintel@gmail.com

El portal permite registrar asistencia, revisar planillas y gestionar correcciones con datos **simulados**. Se puede probar desde
el teléfono, sin instalar nada ni escribir una contraseña. No representa a
estudiantes reales ni implica una aprobación institucional del colegio.

## Un recorrido de diez minutos

1. Entrá como **preceptoría**, abrí **Tomar asistencia**, elegí un curso, revisá
   cada estado y guardá. El informe se actualiza con esos registros.
2. En **Planillas de ejemplo**, probá **Transcribir ejemplo con IA** o
   **Cargar ejemplo manual**. Compará los dos legajos y notas con la imagen,
   marcá cada fila revisada y aprobá. Aparecen dos notas en los perfiles ficticios.
3. Cambiá a **docente**. En **Mis cursos** creá una evaluación o un trabajo
   práctico. Desde el perfil de un estudiante cargá una nota, una observación
   o marcá una entrega. Las ediciones conservan el historial y piden un motivo.
4. Como **estudiante** o **familia**, consultá los datos y enviá una solicitud
   de corrección. Cambiá a **dirección** para revisarla y fundamentar la decisión.
5. En **Intervenciones**, probá proponer un apoyo, aprobarlo, programarlo y
   completar su seguimiento. **Comunicaciones** permite ensayar una bandeja
   interna: no envía correos ni mensajes a teléfonos.
6. Como estudiante, probá **Evaluar docentes**. Dirección modera los comentarios;
   el docente puede responder. Los grupos pequeños se reservan.
7. **Administración** crea cuentas ficticias; **dirección** autoriza su ámbito.
   Para probar una cuenta creada, usá la opción debajo del selector de perfiles.
8. Exportá un CSV o elegí **Imprimir / PDF**. Los informes llevan la marca
   de simulación. **Reiniciar demo** restaura los ejemplos de este navegador.

**Lumi** explica las pantallas con una guía local disponible en todo momento.
Incluye un avatar original, información histórica del colegio con fuentes y la página del equipo.
El prompt activo está en `app/lumi_system_prompt.md`; la base verificada está en `web/guide.json`.
Su opción de IA reformula un tema de ayuda fijo: nunca envía la búsqueda libre
ni consulta registros privados. La transcripción pública solo procesa la imagen
simulada incluida, no acepta documentos de visitantes.

## Qué se guarda y qué falta para uso institucional

Las acciones del portal se guardan en `localStorage` de este navegador. Cambiar
de perfil permite ensayar roles, pero no autentica a una persona. Las pruebas
no se comparten entre equipos. No ingreses información real en esta demo.
El reloj está fijado al 10/11/2026, a las 11:00 de Argentina, para repetir la prueba de asistencia.

## Datos de la demostración de noviembre

La carga incluye 174 perfiles ficticios: 20 en 6° A, 20 en 6° B, 42 en 6° C,
37 en 6° D, 35 en 6° E y 20 en 6° F. Un alumno conserva además su matrícula
histórica de 5° F de 2025, sin duplicarse en la lista general.

Las 29 imágenes se transcribieron en 109 boletines únicos. La hoja de traslado
se concilió con su matrícula posterior. Los boletines de las imágenes tienen
precedencia en los campos legibles; se conserva la información anterior cuando
una celda nueva está vacía. No se fusionan personas por compartir solo un nombre.
Se corrigieron los rótulos IV/VI y la ubicación de ATE cuando la hoja completa
permite distinguirla de Proyecto de Inserción y Desarrollo Social.

Hay 4.188 notas numéricas y 360 conceptos cualitativos. Cada fila de trimestre
indica **referencia** o **simulado**. Las identidades son ficticias; las celdas
ilegibles o sin información se completan de forma determinista para la demo.
No se publican fotografías, documentos de identidad ni firmas.

Los 2.351 registros de asistencia producen inicialmente **90% en 6° A**,
**95% en 6° B** y **85% en 6° F**, según la fórmula de la escuela. Son valores
calculados de registros por alumno y fecha; editar la asistencia los modifica.
También hay familias vinculadas a todos los alumnos, tareas y entregas,
calificaciones recientes editables, solicitudes de corrección, comunicaciones,
intervenciones en varios estados, ejemplos de moderación, evaluaciones docentes
y zonas ficticias con suficientes integrantes para explorar los agregados.

El cambio de `dataset_revision` renueva automáticamente la antigua semilla al
abrir el portal. **Reiniciar demo** permite recuperar esta carga inicial.

El [acceso del equipo](https://edutrack-test.onrender.com/Edutrack/) es otra
aplicación: tiene cuentas individuales, documentos privados y persistencia
en Supabase mediante el backend de Render. Los originales no se mezclan con
los ejemplos públicos; los datos desconocidos quedan pendientes de revisión.

El servicio gratuito puede tardar en despertar. La IA comparte un límite
de una solicitud por minuto y veinte por día; si se alcanza, sigue disponible
la guía local y la carga manual. No se activa una alternativa de pago.

Para uso institucional compartido todavía deben definirse las cuentas reales,
los permisos y políticas del colegio, y trasladar los recorridos simulados al
backend con validación y pruebas de acceso. Los indicadores de esta demo son
reglas de ejemplo para conversar sobre apoyos; no son diagnósticos.

## Construcción y publicación

Desde `Edutrack/`, ejecutar `bash scripts/build-portal.sh`. Sincroniza los
recursos de Lumi, instala dependencias fijadas, ejecuta pruebas, construye
`portal/dist-demo` y genera `portal/build.sha256`.

Los archivos compilados se versionan para que Render los sirva en
`/Edutrack/demo/` sin instalar Node. El job de Pages ejecuta
`scripts/publish-portal.sh`, que verifica los hashes y copia solo el directorio
de EduTrack al artefacto preparado por el pipeline existente. No cambia el
sitio de portfolio ni la aplicación heredada en `edutrack/`.

Comprobación de interfaz: instalar las dependencias Python de prueba y ejecutar
`TEST_CHROMIUM=/ruta/a/chromium node scripts/check-portal.mjs` desde `Edutrack/`.
El chequeo usa una base SQLite descartable, recorre los siete roles, revisa
una planilla y comprueba las vistas de escritorio y teléfono.
