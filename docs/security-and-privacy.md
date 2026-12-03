# Seguridad y privacidad · alcance local sintético

Esta versión rechaza `APP_ENV` distinto de `local`/`test` y `SYNTHETIC_DATA=false`. Esa restricción evita presentar el piloto como servicio listo para alumnos reales. Los correos son ficticios, el SMTP permitido es Mailpit y no existe integración de IA. El documento es un registro técnico; no acredita cumplimiento de Ley 25.326.

## Matriz de acceso

| Identidad | Lectura | Escritura autorizada / denegaciones relevantes |
|---|---|---|
| Alumno | Solo propia trayectoria y comunicaciones | Evaluación elegible y correcciones propias; no compañeros ni incidentes |
| Tutor | Hijos vinculados explícitamente | Corrección de calificación/asistencia; no otra familia ni feedback docente global |
| Docente | Curso/materia asignados, asistencia y feedback propio | Calificaciones, TPs y notas propias en plazo; corrección revisada fuera de plazo; no intervención institucional |
| Preceptor | Cursos asignados y feedback agregado | Asistencia hasta cierre, errores propios, cuatro intervenciones, mensajes; no comentarios docentes brutos |
| Directivo | Curso/escuela según concesión, feedback filtrado | Correcciones asignadas y tres intervenciones; gestión global solo con concesión de escuela |
| Orientación | Alumnos concedidos, agregados autorizados | Apoyo necesario y tres intervenciones; no conversación privada exclusiva de preceptor |
| Técnico | Cuentas, políticas y operación/auditoría permitida | No alumnos ni contenido académico por defecto |
| Moderador adicional | Textos pendientes estrictamente para revisión | Publicación redactada de comentarios/respuestas; separado de docente evaluado |

No hay información médica o psicológica en fixtures, exportaciones públicas o tablas de demo. Un incidente es restringido y revisable, no una etiqueta pública permanente. Los permisos se vuelven a comprobar para cada ID, curso, materia, escuela, exportación y transición, aunque el botón esté oculto.

## Controles implementados

- Argon2 para contraseñas; tokens de sesión/CSRF aleatorios, hashes en base, cookie HttpOnly/SameSite=Strict y Secure cuando el origen es HTTPS. Sesión de 8 horas, revocación y cuenta activa verificadas.
- Origen exacto y CSRF en mutaciones; sin CORS abierto. Login limitado por cliente, otras acciones por sesión, límites específicos para evaluaciones/correo/reportes. El modo test eleva límites para no distorsionar automatización.
- Pydantic rechaza campos extra/valores inválidos; SQL parametrizado; React renderiza texto, sin HTML de usuarios; CSV neutraliza fórmulas. Prueba de XSS almacena y muestra el texto literalmente.
- Nginx entrega CSP de mismo origen, protección de frame, MIME, referer y capacidades; dependencias compiladas y Swagger/fuentes locales. El servidor Vite de desarrollo no sustituye la configuración Nginx.
- Escuela/asignación/titularidad y mínimo privilegio; IDOR lateral y entre escuelas probado. Cambiar el reloj del cliente no amplía permisos.
- Versiones optimistas, transacciones completas, idempotencia y revisiones inmutables. Auditoría registra actor/IDs/decisión/tiempo/cambios necesarios; no vuelca passwords, tokens o cuerpos completos de comunicaciones en logs de acceso.
- Outbox limita destinos/host, idempotencia por solicitud, reintentos finitos y errores reales. No se contactan personas reales.

## Privacidad, acceso y conservación

Evaluaciones: tabla de elegibilidad separada de respuestas, mínimo cinco, sin identificador de alumno en respuesta y sin comentarios brutos para preceptores o docentes. La moderación puede retirar identificadores; el alumno recibe advertencia sobre texto libre. Un administrador de base podría correlacionar cambios/tiempos; no se promete anonimato criptográfico.

Acceso/exportación: perfil propio/vinculado o asignado, CSV/PDF de asistencia limitado, auditoría de exportación. Rectificación: solicitud con motivo, revisor y original/propuesta; rechazo/aprobación queda registrado. No se concede borrado libre de expedientes a alumnos o personal. Una petición de supresión institucional requeriría revisión de obligaciones de conservación y un procedimiento aprobado antes de operar con datos reales.

Sesiones/contadores expirados se eliminan mediante mantenimiento. Incidentes tienen retención inicial de 90 días, efecto cero tras vencimiento y retirada de texto con `python -m app.maintenance --retain`. Los datos académicos no se borran silenciosamente; su política de conservación final aún requiere decisión del propietario. El job es de operador local y no está programado automáticamente: incluya frecuencia y registro operativo al preparar un host.

Backup/restore usa `pg_dump -Fc` y una nueva base de comprobación; no sobreescribe la base original. Debe ejecutarse sin escrituras para comparar conteos. La ejecución nativa todavía está pendiente; no existe evidencia de restore real obtenida solo por tener un script.

## Condiciones antes de datos reales

Decidir base jurídica, información/consentimientos aplicables, derechos de acceso/rectificación/supresión, plazos por categoría, responsables, incidentes y destinatarios con asesoramiento institucional/legal. Aprobar criterios de riesgo y el indicador separado de incidentes. Configurar TLS, MFA/OIDC para personal, secretos administrados, roles PostgreSQL separados, cifrado de volúmenes/backups, recuperación probada, monitoreo y acceso restringido a soporte. Reemplazar fixtures por un procedimiento autorizado; no deshabilitar simplemente la restricción de entorno.

Los hashes/triggers de auditoría detectan modificaciones realizadas por la aplicación, no a un propietario de base malicioso. La red privada Compose no equivale a aislamiento criptográfico. Mailpit contiene mensajes de prueba accesibles al operador local; no debe publicarse. El fallback de Chromium utilizado para pruebas en contenedor no es una recomendación de navegador sin sandbox para usuarios.

## Agente y funciones de IA

No se halló NemoClaw/OpenShell operativo, Docker disponible ni un host Windows en el entorno de ejecución. No se amplió política de red, no se montó socket Docker, no se usaron credenciales GitLab de escritura y no se publicaron cambios. No hay evidencia permitida/denegada de OpenShell que pueda afirmarse como ejecutada.

Si más adelante se habilita IA: sandbox dedicado, datos mínimos agregados, sin credenciales DB ni envío/escritura/sanción, propuestas sujetas a revisión humana, límites, trazas sin datos sensibles, kill switch y pruebas de inyección/exfiltración. Esos controles no se atribuyen a una función que hoy no existe.
