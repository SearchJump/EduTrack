# Matriz de requisitos y aceptación

Fuente: [Master Build Prompt](edutrack/build-requirements.md), §0–13, más el V3 realmente inspeccionado. Export previo y PDF original no disponibles. P0 = esencial, P1 = soporte/calidad, P2 = opcional. **I** = implementado en el piloto sintético; **P** = gate de entorno pendiente; **L** = límite declarado. Los resultados ejecutados se detallan en [verificación](edutrack/verification.md): I no implica que Windows/Docker esté probado.

Roles: A alumno, T tutor, D docente, P preceptor, R directivo, O orientación, X técnico. Los nombres de pruebas son abreviaciones de `test_*` en `edutrack/tests/backend/test_acceptance.py`. UI = `frontend/tests/e2e/pilot.spec.ts`; demo = `frontend/tests/unit/demo.test.ts` y `scripts/check-demo.mjs`.

| ID | Fuente / prioridad | Pantalla / rol | API, DB o artefacto | Éxito y denegación verificados | Estado |
|---|---|---|---|---|---|
| SRC-01 | §0–1 P0 | Repositorio / operador | Feature branch desde e3fb509; V3/V2/noticias/Hugo/public intactos | Git diff y Hugo build | I |
| SRC-02 | §0 P0 | Fuentes | Prompt preservado; sin atribuir lectura de PDF/export ausentes | Documentación de fuentes | L |
| SRC-03 | §1,9 P1 | Todas / todos | Sidebar/paleta/tarjetas/gráficos/modales/emojis; responsividad | Capturas 375/768/1440 y axe | I |
| SRC-04 | §1 P1 | Plan histórico | Investigación/estudio, creación y ejecución; contexto de 70 días | Decisiones; sin deadline ficticio | I |
| ARC-01 | §2 P0 | Arquitectura | Separar aplicación, agente constructor e IA opcional | Arquitectura/config | I |
| ARC-02 | §2 P0 | `/Edutrack/` / todos | React TS Vite/Tailwind compilado, FastAPI, OpenAPI | Builds/typecheck y suite API | I; respuestas parcialmente tipadas |
| ARC-03 | §2,10 P0 | Persistencia | SQLAlchemy/Alembic/PostgreSQL, UTC y calendario | Migrations, reinicios, timezone/cutoff | I; nativo P |
| ARC-04 | §2 P1 | Despliegue local | Compose db/migrate/api/frontend/worker/Mailpit, salud/volumen/env | Scripts y CI nativos | P: Docker ausente |
| ARC-05 | §2 P1 | Agente constructor | Detección OpenShell/NemoClaw, no políticas inventadas | Runtime ausente en este entorno | P |
| ARC-06 | §2,13 P1 | Showcase / público | Build ficticio aislado sin API, staging Pages local | Demo 7 máscaras/no API; fuentes intactas | I |
| ID-01 | §3 P0 | Login / todos | Identidad autenticada distinta de máscara demo | UI 7 roles; csrf/session test | I |
| ID-02 | §3 P0 | Perfil / A,T | Propio/hijos vinculados, corrección propia | `all_roles_isolation_and_privacy` | I |
| ID-03 | §3 P0 | Cursos / D | Curso/materia/período asignados; autor original | `seed_percentages_and_course_scope`, ownership | I |
| ID-04 | §3–4 P0 | Asistencia / P | Cursos asignados, toma exclusiva, feedback agregado | Attendance roles/replay; comentarios denegados | I |
| ID-05 | §3 P0 | Institución / R | Concesión curso/escuela, revisión asignada; gestión global explícita | `management_activation_revocation_and_course_limited_director` | I |
| ID-06 | §3 P0 | Apoyo / O | Concesión por alumno/propósito/vencimiento, sin acceso universal | Isolation/expired grants; private-talk denegado | I |
| ID-07 | §3 P0 | Cuentas/políticas / X | Gestión técnica sin lectura académica automática | Management test, alumnos vacíos | I |
| ID-08 | §3,11 P0 | Todas / todos | Tenant y ámbito por petición/ID/exportación | IDOR otra escuela/curso/titular | I |
| ID-09 | §3 P2 | Login institucional | OIDC/MFA requiere proveedor/política | No habilitado; gate antes de datos reales | P2 |
| AT-01 | §4 P0 | Dashboard / D,P,R | 90/95/85 de registros reales, fórmula/rango/última actualización | Seed por rol, `attendance_formula`, UI roster | I |
| AT-02 | §4 P0 | Tomar asistencia / P | Curso/roster/búsqueda/conteos/progreso, cuatro estados, bulk confirmado, cambios pendientes, save atómico | `attendance_atomic_idempotent_ownership_and_replay`; UI reload | I |
| AT-03 | §4 P0 | Jornada / P; excepción R | Cierre exclusivo por horario/feriado/closure/TZ servidor, clock dev | `cutoff_exclusive_server_timezone_and_shift`, `client_clock_holiday_and_tenant` | I |
| AT-03a | §4 P0 | Guardado / P | Versión, idempotencia, matrículas, no duplicados | `concurrent_stale_writers_one_wins`, atomic/replay | I; concurrencia nativa P |
| AT-03b | §4 P0 | Corrección / P,R | Excepción revisada con original/nuevo e historial | `exception_after_attendance_cutoff_keeps_original` | I |
| AT-04 | §4 P0 | Informes/perfil / ámbito | Historial/tendencia, filtro curso/fecha, CSV/PDF, alumno vs agregado | `exports_and_suppression`, UI CSV, scopes | I |
| AC-01 | §5 P0 | Materias/perfil / D | Evaluaciones, grades, promedio, validación y versión | `tp_grade_risk_and_thresholds`, window/owner | I |
| AC-02 | §5 P0 | TPs / D; A,T lectura | Assignments/submissions, due dates, pendiente derivado | TP/risk test, demo tests | I |
| AC-03 | §5 P0 | Notas / D | Cinco hábiles, autor, candado, revisiones | `note_window_ownership_correction_revision`, `calendar_five_business_days` | I |
| AC-04 | §5 P0 | Reportar error / A,T,D,P; R revisa | Contexto/ID/evidencia/revisor/estado/decisión/notificación | Correcciones API; UI teacher→director | I |
| AC-05 | §5 P0 | Nota personal | Solo autor y revisor concreto al compartir solicitud | `private_note_review_only_assigned_director` | I |
| AC-06 | §5,9 P1 | Perfil / ámbito | Timeline, promedios, tendencias, TPs, notas, riesgo y mensajes | UI roles/perfil, scope/export | I |
| RK-01 | §6 P0 | Alertas/perfil / ámbito | Regla configurable: bajas, caída, asistencia 30 días, TPs; snapshot/factores | TP/grade/risk thresholds y cambios asistencia | I |
| RK-02 | §6 P0 | Ver todo / P,R,D ámbito | Curso, TPs junto al nombre, `+` historia fecha/fuente/redacción | Scope/TP y UI alumnos | I |
| RK-03 | §6 P1 | Dashboard/perfil | Curso/gravedad/fecha, gráficos y recomendaciones explicables | UI navegación/filtros y API risk | I |
| RK-04 | §6 P0 | Alertas / personal | Recalcular, deduplicar, reconocer; rectificar insumos | TP/risk tests y alertas API | I |
| RK-05 | §6 P0 | Explicación / todos | Sin probabilidad inventada ni disciplina automática | Motor determinista y texto UI | I |
| RK-06 | §6,11 P2 | IA opcional | Off; futura minimización/sandbox/revisión/kill switch | Sin LLM ni envío externo de alumnos | P2 |
| IN-01 | §7 P0 | Intervenciones / P,R,O | Propuesta, cuatro/tres/tres acciones; no voto inventado | `intervention_roles` parametrizado, UI 4/3/3 | I |
| IN-02 | §7 P0 | Seguimiento / ámbito | Responsable/razón/agenda/resultado/destinatarios, estados y eventos inmutables | `intervention_state_history_and_outbox` | I |
| IN-03 | §7 P0 | Mensajes / P,R,O; bandeja por ámbito | Destinatarios, mensaje, leído, outbox/retry/preview | `real_mailpit_acceptance_retry_and_idempotency`, UI SMTP | I |
| IN-04 | §7 P0 | Entrega / worker | Éxito tras SMTP, error real, retries/idempotencia | SMTP Mailpit real, destino inválido y retry | I |
| IN-05 | §7 P2 | Correo externo | Gmail/SMTP opt-in futuro con secretos/aprobación | Hoy hosts/destinos externos rechazados | P2 |
| EV-01 | §8 P0 | Evaluación / A | Elegible, selección 1–5 persistente, comentario/recibo, una por período | `evaluation_selected_rating_privacy_and_moderated_reply`, UI score 2 | I |
| EV-02 | §8 P0 | Desempeño / D propio, P agregado, R ámbito | Elegibilidad/respuesta separadas, n≥5, scopes, textos revisados | Cohorte pequeña/duplicates/otra asignación/comments denied | I |
| EV-03 | §8 P0 | Moderación/respuesta / capacidad explícita y D | Comentario filtrado, respuesta moderada pública al curso | Evaluation/reply test y UI | I |
| EV-04 | §8 P1 | Recursos / D | Buscar; ritmo, manejo aula, desescalada, diferenciación, feedback | UI guía y búsqueda | I |
| EV-05 | §8 P0 | Incidentes / D; P,R,O revisan | Evidencia, recursos/revisión, indicador separado −0,5 configurable | `misconduct_separate_indicator_appeal` | I |
| EV-06 | §8,11 P0 | Apelación/retención | Undo/revisión, vencimiento 90 días, no tocar rating anónimo | Incident appeal/expiry y maintenance | I; política real P |
| SO-01 | §9 P1 | Sociología / R,O | Zonas ficticias, filtros/trend, n<5, sin hogares | `exports_and_suppression`, demo/UI | I |
| SO-02 | §9 P1 | Avisos/cuenta / ámbito | Avisos, contraseña/identidad/ayuda | Management API, UI todos roles | I |
| SO-03 | §9 P2 | Territorio opcional | Distancia/transporte/trabajo familiar | Ausentes del dossier | P2 |
| UX-01 | §9 P1 | Cada pantalla / todos | Ayuda contexto/acciones/límites/cifras, Escape/foco, labels/contraste/responsive | Axe 2/2.1 A/AA y capturas | I; sin certificación total |
| UX-02 | §9 P1 | Forms/listas | Loading/empty/error/retry/offline, disable durante envío | UI y errores API; race contactos corregida | I |
| DB-01 | §10 P0 | Modelo | Entidades requeridas, FK/unique/índices/school_id | Migrations, integridad y autorización | I |
| DB-02 | §10 P0 | Semilla | 60 alumnos A/B/F, 2 por staff, escenarios históricos/feedback/roles | Reseed por test y exactos 90/95/85 | I |
| DB-03 | §10 P0 | Escuela | Políticas editables; calendarios/horarios/matrículas por seed/migration | Calendar/cutoff/management | I; sin onboarding completo |
| SEC-01 | §11 P0 | Login/API | Argon2, cookies/CSRF/origen/expiry, límites login/mail/eval/report | `csrf_xss_mass_assignment_expiry_rate_audit_and_expired_grants` | I |
| SEC-02 | §11 P0 | Entradas/export | Schema/SQL parametrizado, XSS literal, CSV neutralizado, IDOR | Security API y UI texto malicioso literal | I |
| SEC-03 | §11 P0 | Host/assets | CSP, mismo origen, pinning/scans, secretos fuera de git | npm/pip audits, config/revisión paquete | I; TLS/cifrado real P |
| SEC-04 | §11 P0 | Backup / operador | pg_dump/restore a DB nueva y conteos, sin sobreescritura | Scripts entregados; native-check | P: ejecución nativa |
| SEC-05 | §11 P0 | Derechos/retención | Acceso/export/corrección, retiro incidentes; supresión institucional revisada | Scopes/export/correction/maintenance + checklist | I; revisión legal P |
| SEC-06 | §11 P0 | Auditoría / ámbito | Actor/IDs/decisión/tiempo, hash UTC, triggers, historial | Hash/tamper/revision tests y maintenance | I; no protege de DB owner |
| SEC-07 | §11 P2 | Agente IA | Sin credenciales DB ni envío/escritura/disciplina; tests si se habilita | Función ausente, límites documentados | P2 |
| DL-01 | §12–13 P0 | Entrega | Rama/bundle, código/migrations/seed/env/builds/tests/CI/docs | Bundle/ZIP/SHA256 y suites | I |
| DL-02 | §12–13 P0 | Windows/WSL2/Linux | Setup/cuentas/URLs/reset/backup exactos | README y native-check | P: host nativo |
| DL-03 | §12–13 P1 | CI | API PG/Mailpit, frontend, browser, gate Compose | Config entregada; remoto sin push | P: pipeline remoto |
| DL-04 | §0,12 P0 | Publicación | Sin push/merge/deploy sin permiso | Git local; Pages original sin sustituir | I |

## Doce escenarios mínimos

| Nº | Requisitos y evidencia |
|---|---|
| 1 | AT-01/ID-03: seed API por rol y UI, fórmula demo |
| 2 | AT-02: lista, guardar, reload y cambio independiente A/B |
| 3 | AT-03/03a/03b: antes/exacto/después, turno distinto, reloj servidor, revisión |
| 4 | ID-02–08/EV-02: alumno/tutor/docente/preceptor/directivo/otra escuela |
| 5 | AC-03–05: cinco hábiles/autor/corrección; teacher→director browser |
| 6 | RK-02/AC-02: grupos por curso, conteo TP, historia autorizada |
| 7 | EV-01–03: 2 persistente, duplicado, n mínimo, comentario/respuesta |
| 8 | IN-01–02: 4/3/3, denegaciones, estados y eventos/notificaciones |
| 9 | IN-03–04: SMTP Mailpit real y retry/error/idempotencia |
| 10 | RK-01–04/UX-01/AC-04/AT-04: recomputación, ayudas, filtros, export, error |
| 11 | SRC-03/UX-01: 375/768/1440, axe, Escape/foco, fuentes y footer |
| 12 | DL-02/ARC-04/SEC-04: reinicio API/WASM; **Windows/Docker/restore nativo pendientes** |

La cobertura es concreta, no una afirmación de probar toda combinación. Lectores de pantalla humanos, host nativo, proveedor de identidad y aprobación de datos reales están fuera de los resultados locales.
