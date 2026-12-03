# Despliegue gratuito y recuperación

## Estado del ensayo · 16/10/2026

| Recurso | Estado comprobado |
|---|---|
| Render `edutrack-test` | Free, Virginia, Live; https://edutrack-test.onrender.com/Edutrack/ |
| Servicio Render | `srv-db8hh7u89jmc73dpt3n0`, workspace `tea-db8578qvcj2c7388s1l0` |
| GitLab | Repositorio privado conectado con Render; despliegue automático desde `main` |
| Supabase `edutrack-test` | Proyecto `idbkgmiccvbjahckbvab`, US East 1, ACTIVE_HEALTHY, organización Free |
| Base preparada | Esquema `edutrack_private`, siete tablas, RLS y permisos públicos revocados |
| Acceso de aplicación | Rol `edutrack_runtime`, propietario de ese esquema, sin SUPERUSER/CREATEDB/CREATEROLE/BYPASSRLS; máximo cinco conexiones |
| Conexión Render → Supabase | Activa mediante Session pooler, puerto 5432; rol restringido `edutrack_runtime` |
| Datos e IA | Una cuenta de coordinación, 29 originales privados (8.113.995 bytes), cero notas aprobadas; Groq desactivado |

No crear otro servicio ni otro proyecto. `/healthz` y `/Edutrack/api/status` indican `database_configured=true`. La comprobación autenticada de Configuración confirma `database=connected`; también pasaron carga CSV, revisión, aprobación, informes y controles de acceso.

El hostname `aws-0-us-east-1.pooler.supabase.com` fue proporcionado por el propietario desde Connect → Session pooler. `DATABASE_URL` y la contraseña inicial se guardaron exclusivamente como variables del servidor en Render. No se utilizó la cuenta `postgres` para ejecutar la aplicación. Las siete tablas y los originales residen en el esquema privado de Supabase; no dependen del disco de Render.

La entrada desde teléfono, la contraseña inicial y la activación opcional de Groq están explicadas en [EMPEZAR.md](EMPEZAR.md).

Se verificó la persistencia después de un redespliegue: nueva sesión, mismos 29 documentos y descarga de cada original con hash idéntico. La cuenta de prueba y el CSV ficticio se retiraron; se conservaron sus eventos de auditoría.

El servicio se creó mediante el conector, con root directory vacío y `cd Edutrack &&` en ambos comandos. La configuración actual todavía no tiene el health-check `/healthz` ni el filtro de builds `Edutrack/**` aplicados en el panel; el Blueprint sí contiene ambos. Esos ajustes requieren acceso al dashboard de Render. No recrear el servicio para aplicarlos.

## Configuración de Render

Desde un navegador, crear Web Service → GitLab → `nikcyberintel/ryuusei`. Elegir **Free** y región Virginia. Ningún servicio adicional, disco, worker, cron, base Render, Key Value o preview pago.

Antes de crear el servicio, conectar GitLab en Render → Account Settings → Account Security → Git Deployment Credentials → Add credential → GitLab. La conexión de GitLab con ChatGPT no concede acceso al repositorio a Render. La cuenta conectada debe poder acceder a `nikcyberintel/ryuusei`; para despliegues automáticos necesita permiso Maintainer u Owner. Si Render indica que el repositorio es inválido o no se puede obtener, revisar esa conexión sin cambiar la visibilidad del repositorio.

Si se usa Blueprint, seleccionar `Edutrack/render.yaml` como ruta de configuración. Si se usa creación directa:

| Campo | Valor |
|---|---|
| Runtime | Python |
| Rama | La rama que contiene esta carpeta; `main` una vez incorporada |
| Root directory | `Edutrack` |
| Build command | `bash scripts/render-build.sh` |
| Start command | `python -m uvicorn app.main:app --host 0.0.0.0 --port $PORT --workers 1 --no-access-log` |
| Health check | `/healthz` |
| Python | `3.12.14` |

Si la herramienta de creación no admite Root directory: build `cd Edutrack && bash scripts/render-build.sh`; start `cd Edutrack && python -m uvicorn app.main:app --host 0.0.0.0 --port $PORT --workers 1 --no-access-log`.

Variables obligatorias: `APP_ENV=hosted`, `DATABASE_URL`, `BOOTSTRAP_USER=coordinacion` y `BOOTSTRAP_PASSWORD` aleatoria de al menos 14 caracteres. El Blueprint genera la contraseña; en creación directa debe generarse y guardarse en Environment. `APP_ORIGIN` toma `RENDER_EXTERNAL_URL` automáticamente. Si se cambia el dominio, configurarla con el origen HTTPS exacto, sin `/Edutrack`.

## Supabase

Crear un proyecto **Free** solo en la organización confirmada. Preferir US East para cercanía a Render Virginia; no habilitar IPv4 pago, réplicas, branching ni cómputo adicional.

Para este ensayo están confirmados Render **My Workspace** y la organización Supabase **nikcyberintel@gmail.com's Org** (`ybzlemkfeosvdtiagexq`), cuyo plan Free se volvió a verificar después de crear el proyecto. El conector actualizado permitió crear el proyecto sin una confirmación de costo ficticia. La aplicación se conecta mediante `DATABASE_URL`; no necesita una clave de Groq para funcionar.

Supabase → Connect → Session pooler, puerto 5432. Copiar host y usuario exactos del panel; no deducir el nombre del host. URL PostgreSQL en `DATABASE_URL` dentro de Render; codificar caracteres especiales de la contraseña. La conexión usa TLS y un pool de dos conexiones. No poner la URL en GitLab ni el frontend.

Preparar el esquema `edutrack_private` con su rol propietario antes del primer arranque restringido. El arranque reutiliza ese esquema y crea las tablas faltantes; si el esquema no existe, su creación requiere un administrador con permiso CREATE sobre la base. RLS está habilitado y se revocan permisos de `PUBLIC`, `anon` y `authenticated`. No añadir ese esquema a los esquemas expuestos por Data API. Los usuarios se autentican contra el backend, no contra claves públicas de Supabase.

Para aislar privilegios, usar un rol de aplicación que sea propietario solo de `edutrack_private`, sin SUPERUSER, CREATEROLE ni CREATEDB. Crear el esquema con ese propietario desde SQL Editor y usar `edutrack_runtime.[PROJECT-REF]` como usuario del Session pooler. El arranque necesita permisos DDL en su propio esquema. No ejecutar incondicionalmente `CREATE SCHEMA IF NOT EXISTS`: PostgreSQL comprueba CREATE sobre la base aun cuando el esquema existe. La aplicación comprueba primero su existencia. La primera versión usa creación idempotente de tablas; futuras modificaciones de columnas necesitan migraciones versionadas, no basta con `create_all`.

Storage es opcional: la pareja `SUPABASE_URL` y `SUPABASE_SECRET_KEY` habilita el bucket privado de originales. La clave secreta solo vive en Render. El backend comprueba que el bucket no sea público antes de subir. Si falta la pareja, guarda los archivos dentro de PostgreSQL; nunca en el disco efímero de Render.

## Primera entrada

1. Esperar estado Live en Render y HTTP 200 en `/healthz`.
2. `/healthz` prueba el proceso; no prueba credenciales ni una llamada de IA. `/Edutrack/api/status` indica si hay configuración de base.
3. Ingresar y abrir Configuración para verificar la conexión real. Cargar un CSV ficticio, revisar y aprobar; confirmar su presencia tras reiniciar el servicio.
4. Cambiar la contraseña inicial; la acción cierra todas las sesiones de esa cuenta. Quitar `BOOTSTRAP_PASSWORD` del entorno después de verificar acceso. No se reutiliza para cambiar una contraseña ya creada.
5. Crear una cuenta por persona. Los permisos aplican a toda la institución en este ensayo.

## Groq, después

Usar una cuenta Free. En Groq activar Zero Data Retention; luego agregar la clave en Render Environment y fijar `GROQ_ZDR_CONFIRMED=true`, `AI_ENABLED=true`. Conservar `AI_DAILY_LIMIT=20` al comenzar. El modelo inicial es `qwen/qwen3.8-27b`; comprobar su disponibilidad en la cuenta antes del primer uso.

Una imagen de un documento se procesa por solicitud. Primero probar con material sintético. La API real y la exactitud de transcripción no pueden verificarse sin la clave. Respuestas incompletas, inválidas o errores de cuota no se convierten en notas. Reintentar es una acción humana; no hay llamadas en bucle ni actualización automática a un plan pago.

Para apagar IA inmediatamente: `AI_ENABLED=false` y redesplegar. El resto del flujo sigue disponible. Los límites internos son una protección adicional; mantener el plan del proveedor sin facturación y revisar su propia cuota.

## Copia y recuperación

Conservar los originales en un lugar privado bajo control de la institución y exportar CSV después de cada sesión de revisión. El CSV es una exportación de trabajo, no un backup completo: no incluye cuentas, historial ni borradores.

Para una copia completa de la base usar `pg_dump` contra Supabase, incluir el esquema `edutrack_private`, cifrar el resultado y almacenarlo fuera de GitLab. Si se habilitó Storage, incluir también los objetos del bucket privado; un dump de PostgreSQL no copia esos archivos. Recuperar siempre en un proyecto de prueba vacío antes de sustituir el original. No se afirma una restauración de backup completo hasta haberla ejecutado.

Si Render se duerme: abrir la página y esperar el arranque, sin pings artificiales. Si Supabase se pausa: restaurar desde su panel. Si falla la base, la aplicación devuelve indisponibilidad; no usa una base temporal alternativa. Los datos sobreviven al reinicio de Render porque están fuera de su disco.

Si una extracción queda en curso tras un reinicio, esperar dos minutos y reintentar desde el documento. Las notas oficiales no cambian. Si otra persona editó el borrador mientras la IA trabajaba, el resultado no lo sobrescribe.

## Referencias consultadas el 15/10/2026

- https://render.com/docs/free
- https://render.com/docs/blueprint-spec
- https://render.com/docs/git-provider
- https://supabase.com/pricing
- https://supabase.com/docs/guides/database/connecting-to-postgres
- https://supabase.com/docs/guides/storage/buckets/fundamentals
- https://supabase.com/changelog/cbc-tls-ciphers-deprecated
- https://console.groq.com/docs/vision
- https://console.groq.com/docs/rate-limits
- https://console.groq.com/docs/your-data
