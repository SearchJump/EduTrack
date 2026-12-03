# Inventario V3 y migración

Fuente inspeccionada: `static/Edutrack/index.html`, base `e3fb5098e80d12e4fcc8c75de88fbede6ac2b966`. Capturas locales a 375, 768 y 1440 px, reemplazando solicitudes CDN por dependencias equivalentes locales sin modificar el archivo. V2 histórico se conserva en `static/Edutrack1`.

| Vista/control V3 | Comportamiento real del prototipo | Piloto |
|---|---|---|
| Login / selector / Entrar | Cinco máscaras; directivo y orientación juntos, datos JS | Siete identidades, sesión real y demo aparte |
| Sidebar/avatar/cerrar sesión | Menú según máscara y destrucción de Chart al salir | Layout slate de 288px/80px, sesión revocada y menú móvil |
| Navegación | Reemplazo de main, timeout que simula red | Componentes y carga/error/reintento de API |
| Reportar Error | Invoca `modal-error`, elemento ausente | Wizard de registro, propuesta, razón y revisor |
| `?` / Entendido | Textos según siete vistas; abrir/cerrar clase hidden | Diálogo accesible por pantalla, Escape y restauración de foco |
| Alertas IA | Sofía, cuatro TPs y probabilidad fija 68% | Regla explicable, factores y curso 90/95/85; sin probabilidad ficticia |
| Ver Todos / Analizar Perfil | Navegación a lista/perfil fijo | Datos autorizados y filtros funcionales |
| Alumnos / `+` / Ver Perfil | Cursos, TPs, emojis, actas/notas en memoria | Conteos derivados, fecha/fuente y redacción por rol |
| Perfil / Evolución Académica | Porcentaje fijo, Chart.js marzo–actual con valores generados del promedio | Timeline/calificaciones/TPs/asistencia real y tabla accesible de series |
| Acción de Intervención | Coordinador/directivo; radios llamada/reunión/aviso y hablar a solas solo coordinador | Cuatro/tres/tres P/R/O, responsable, aprobación, agenda y resultado |
| Cancelar / Ejecutar Acción | Selección obligatoria y toast Gmail simulado | Estado de tarea y outbox real; aceptación SMTP comprobable |
| Mis Cursos / Editar / candado | Notas en JS; tooltip Bloqueado: +5 días | Autor/asignación, cinco hábiles, versión e historial |
| Editar nota / Cancelar / Guardar | Textarea y cambio en memoria | Persistencia, revisión auditada y solicitud fuera de plazo |
| Mi Evaluación | 4,2/5 y comentario fijos | Agregado propio, n mínimo, textos revisados/respuestas |
| Evaluar Docentes | Un selector; círculos 1–5 sin selección persistente; alert de enviado | Rating seleccionado/guardado, elegibilidad, recibo, duplicados |
| Anonimato | Promesa absoluta de criptografía sin soporte | Tablas separadas y límites de cohortes/texto libre explícitos |
| Sociología | Mancha visual Zona Sur y texto, sin filtro/datos | Zonas sintéticas agregadas, tendencias y supresión n<5 |

No hay filtros funcionales de curso/fecha/riesgo en esas vistas del V3; se añaden en el piloto. El original no contiene roster persistente, horarios de cierre, backend, sesiones reales, restore ni outbox. Sus ayudas mencionan guía de mejora/territorio sin implementar todas esas operaciones. La vista de teléfono original desborda por sidebar fijo; las capturas se conservan sin retoque. El piloto conserva colores, tarjetas, jerarquía y gráficos, corrigiendo responsividad/contraste y sustituyendo simulaciones por operaciones reales.
