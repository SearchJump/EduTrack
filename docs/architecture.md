# Arquitectura del piloto EduTrack

Base conservada: commit `e3fb5098e80d12e4fcc8c75de88fbede6ac2b966`, Hugo/Blowfish, `static/Edutrack` V3, `static/Edutrack1` V2 y `static/noticias`. El nuevo código vive en `edutrack/`. El pipeline compila Hugo en un destino temporal, incorpora únicamente el demo sintético en `/Edutrack/` y lo verifica con un navegador. La publicación consume ese artefacto y queda restringida a `main`, después de las pruebas; la rama genera un artefacto revisable sin desplegar.

## Tres sistemas independientes

| Sistema | Responsabilidad y frontera |
|---|---|
| Aplicación EduTrack | React → API autenticada → PostgreSQL; el servidor aplica escuela, curso, materia, titularidad y concesiones |
| Agente que construye código | Herramientas de desarrollo del operador; no tiene identidad escolar ni autoridad para enviar mensajes reales |
| IA opcional dentro de EduTrack | No implementada/habilitada; no se transmiten registros a modelos externos |

NemoClaw/OpenShell no sustituye la aplicación, su base de datos ni sus permisos. No estaba disponible en este entorno; no se inventaron comandos, política efectiva ni evidencia de confinamiento.

## Componentes y despliegue

El navegador usa `/Edutrack/` y `/api/` en el mismo origen. Nginx sirve assets compilados y proxifica API; no hay CDN de Tailwind, iconos, fuentes o Swagger en el piloto. FastAPI expone OpenAPI y valida entradas. SQLAlchemy usa transacciones y consultas parametrizadas. Alembic crea relaciones, índices, unicidad y restricciones, incluyendo triggers de inmutabilidad. PostgreSQL nativo es el destino de Compose/CI. PGlite es una alternativa de ejecución de pruebas, con limitaciones de concurrencia documentadas.

Compose contiene `db`, `migrate`, `api`, `frontend`, `worker`, `mailpit`, red interna y volumen persistente. Solo frontend/Mailpit publican puertos loopback. API/worker usan usuario sin privilegios, filesystem de solo lectura, capacidades eliminadas y directorio temporal. El proceso de migración dispone de DDL; la credencial de base se comparte en este piloto local. Separar roles migrador/aplicación es un gate antes de cualquier host con datos reales.

`dist-demo` se construye con un adaptador de datos separado. Solo contiene fixtures sintéticos minimizados y máscaras de identidad. Los cambios soportados se guardan en almacenamiento del navegador; no son sesiones autenticadas ni evidencia de persistencia escolar. `dist` nunca habilita el selector demo.

## Datos y autorización

Escuela → año/período → cursos/horarios/matrículas, materias y asignaciones docentes. Usuarios tienen rol principal y concesiones explícitas; vínculos tutor/alumno y permisos de orientación son relaciones separadas. Calificaciones referencian evaluaciones; TPs y entregas permiten derivar pendientes. Sesiones de asistencia y registros tienen unicidad por curso/fecha y alumno/sesión. Notas, revisiones, correcciones, riesgos, alertas, intervenciones/eventos, incidentes, evaluaciones docentes, avisos, notificaciones y auditoría incluyen alcance escolar.

Cada lectura comprueba identidad y propósito. Un director puede tener alcance de curso o escuela; las operaciones de gestión institucional exigen concesión global. El administrador técnico no obtiene un conjunto de alumnos por ser administrador. El historial expandido aplica las mismas restricciones que el perfil; las notas personales permanecen con el autor salvo revisión concreta compartida con el director asignado.

## Transacciones y tiempo

Las mutaciones autenticadas bloquean primero la fila de escuela para ordenar escrituras sensibles y el encadenado de auditoría. Los registros editables tienen versiones; una escritura obsoleta recibe 409. Asistencia guarda una lista completa de forma atómica y admite claves de idempotencia vinculadas a actor/operación/contenido. La corrección excepcional conserva versión objetivo, original/propuesta, razón y revisión; un original modificado impide aprobar silenciosamente una solicitud obsoleta.

La dependencia SQLAlchemy es de alcance de función: commit/rollback termina antes de devolver la respuesta. El middleware ejecuta limitación y auditoría síncronas en un threadpool, para no bloquear el event loop mientras otra petición conserva una conexión. La prueba HTTP de corrección con lecturas concurrentes cubre el bloqueo encontrado durante la revisión.

Timestamps se guardan con zona UTC; las fechas de negocio se evalúan en `America/Argentina/Buenos_Aires`. Horarios, feriados y cierres excepcionales viven en el servidor. La edición de notas/calificaciones usa cinco días hábiles configurables. Asistencia cierra en el instante exacto del fin de la jornada del curso. `DEV_CLOCK` solo afecta tiempo académico en esta compilación restringida local/test; sesiones y límites usan tiempo real.

## Riesgo, privacidad y comunicaciones

El motor determina Bajo/Medio/Alto mediante calificaciones, caída, asistencia reciente y entregas vencidas. Persiste factores y métricas, recalcula ante cambios y genera alertas deduplicadas con reconocimiento. No estima una probabilidad de abandono ni ejecuta sanciones.

Elegibilidad de evaluación y respuesta se almacenan en tablas distintas, sin `student_id` en la respuesta. Unicidad de elegibilidad permite una respuesta por alumno/docente/curso/período. Cohortes menores de cinco se suprimen; comentarios requieren moderación autorizada y prevención de identificación. Esta separación no promete anonimato absoluto frente al propietario de la base o a texto identificable. Las respuestas docentes también se moderan antes de mostrarse al curso.

El outbox se crea junto a la notificación en una transacción. El worker toma filas con `FOR UPDATE SKIP LOCKED`, valida destino ficticio y host Mailpit, realiza SMTP y solo entonces marca `aceptado`. Hay reintentos acotados, estado de error y reintento explícito. Semántica **al menos una vez**: Message-ID estable ayuda a identificar duplicados, pero un fallo entre aceptación SMTP y commit puede repetir entrega. Una propuesta de llamada/reunión no prueba que haya ocurrido.

Auditoría encadena hashes de payload canónico UTC y triggers impiden cambios desde la aplicación. No protege contra un administrador propietario de PostgreSQL que desactive controles. La verificación local y el mantenimiento de retención están en `app.maintenance`.
