# Decisiones y compatibilidad

| Tema | Decisión y fundamento |
|---|---|
| Fuente principal | `edutrack/build-requirements.md` conserva el prompt recibido; el código V3 y el historial Git son referencias reales |
| Fuentes ausentes | No se suministraron el export original de conversaciones ni el PDF del proyecto. Ningún detalle se atribuye a una lectura independiente de esos documentos |
| Baseline visual | Render local de V3; su HTML queda intacto. Sidebar slate, tarjetas, indigo, emerald y estructura reconocible; ajustes de contraste/foco/375px justificados |
| Prototipo y piloto | V3 queda como referencia; React/API independiente con demo estático aparte. Pages no ejecuta FastAPI/PostgreSQL |
| Notas y notas numéricas | Cinco días hábiles, calendario escolar y autor original. Parámetro configurable; decisión institucional pendiente antes de datos reales |
| Asistencia | Solo preceptor asignado. Cierre exclusivo por horario real del curso; director usa corrección excepcional con razón, no pantalla ordinaria de toma |
| Concurrencia | Lista completa atómica, versión e idempotencia. Locks de escuela favorecen corrección y auditoría del piloto sobre máximo throughput |
| Director por curso | Solo alcance concedido. Cuentas, políticas generales, avisos y auditoría institucional requieren autorización global |
| Orientación | Identidad separada, concesión por alumno/propósito/fecha; sin acceso universal y sin conversación privada del preceptor |
| Corrección de nota personal | Compartición concreta y explícita solo con director revisor asignado; no habilita lectura general de notas privadas |
| Evaluaciones | Una por período/docente/curso; respuestas separadas de elegibilidad; n mínimo 5, textos moderados y advertencia de anonimato limitado |
| Moderación | Capacidad adicional `moderador`; en semilla, `directivo2`. Director ordinario recibe texto ya revisado, no comentario bruto |
| Incidentes | Indicador de gestión separado; ajuste −0,5 configurable solo con revisión y recursos ofrecidos. Apelación revierte ajuste; vencimiento elimina efecto/texto mediante mantenimiento |
| Intervención | Propuesta y decisión; no se inventa una votación colegiada. Historial inmutable y estados explícitos; acción privada solo preceptor |
| Correo | Solo Mailpit y `.invalid`. `aceptado` indica aceptación SMTP, no lectura. No se simula Gmail ni se promete exactamente una entrega |
| Riesgo | Reglas explicables; se elimina la probabilidad ficticia de V3. Toda decisión de acompañamiento sigue siendo humana |
| Sociología | Zonas sintéticas, supresión n<5; sin direcciones, pines de hogares, transporte, empleo familiar ni historiales médicos |
| Gestión de institución nueva | Calendarios, horarios, matrículas y períodos se definen en semilla/migraciones del piloto. No se presenta como un editor completo de incorporación de escuelas |
| Seguridad de despliegue | Solo local/test y datos sintéticos; no hay modo producción habilitado. TLS/MFA, aislamiento de credenciales DB y revisión institucional son gates reales |
| 70 días | Se conserva el contexto académico: investigación/estudio, creación y ejecución, dentro de un plan histórico total de 70 días. No es una promesa ni fecha límite ficticia de esta construcción |
| Recuperación | Dos reinicios del espacio temporal exigieron restauración. Los resultados finales se obtienen nuevamente en la rama reconstruida; evidencia histórica fallida no se convierte en aprobada |

## Inventario del V3 y migración

V3 concentra HTML, CSS Tailwind vía CDN, datos en JavaScript y selección de cinco máscaras (orientación/directivo estaban combinados). Menús: alertas, alumnos/historia, materias/curso, desempeño docente, evaluaciones, intervenciones, sociología y ayuda contextual. Tarjetas, gráficos, filtros, modales y expansores se conservan como patrones; el prototipo incluye porcentaje de riesgo fijo, toasts de Gmail y evaluación parcial que no prueban persistencia.

El piloto incorpora login real, siete identidades, tres tarjetas de asistencia calculadas, lista completa, cierre de jornada, corrección revisada, comunicaciones con outbox y estados, evaluaciones/moderación/respuestas, cuentas/políticas y avisos. Cada opción visible navega o ejecuta una acción; la demostración pública ofrece un subconjunto explícito, sin controles que aparenten ejecutar procesos institucionales reales. La matriz de requisitos vincula cada flujo a operaciones y pruebas.

## Diferidos y gates

P2: LLM/ML (no necesario para reglas), OIDC/MFA (requiere proveedor y política), Gmail/SMTP externo (requiere secretos, destinatarios y aprobación), datos de distancia/transporte/trabajo familiar (revisión de necesidad/consentimiento), Decap para contenido editorial (sin necesidad actual).

**No son P2**: iniciar y verificar Windows 11/WSL2/Docker, PostgreSQL nativo, restore real, pipeline remoto y seguridad del host. Se entregan scripts para esos gates, pero se declaran pendientes donde no pudieron ejecutarse. Nada ha sido fusionado, enviado a GitLab ni desplegado.
