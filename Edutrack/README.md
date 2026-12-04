# EduTrack · revisión privada de planillas escolares

La aplicación piloto transforma planillas escolares en registros revisados y permite comparar resultados por materia y generar informes. Toda la implementación nueva está dentro de **`Edutrack/`**. La aplicación está publicada en **https://edutrack-test.onrender.com/Edutrack/**.

**Estado al 16/10/2026:** Render Free y Supabase Free están conectados. El acceso, la revisión y los informes se verificaron mediante la API alojada. Los 29 originales autorizados están cargados como borradores privados; todavía no hay notas reales aprobadas. Groq sigue apagado y puede configurarse como siguiente paso. Abrir [la guía para empezar](docs/EMPEZAR.md).

El proyecto previo `edutrack/` y la demostración de GitLab Pages son independientes. Esta carpeta no reemplaza su selector de roles ni conecta datos personales a la demo pública. No modifica el portfolio, el pipeline raíz ni otros directorios.

## Qué funciona sin claves de IA

- Cuentas individuales para coordinación, revisión y consulta; acceso institucional privado.
- Carga JPEG/PNG, ZIP y CSV con validación de tamaño, contenido y SHA-256. El mismo nombre con contenido diferente se conserva; el mismo contenido no se duplica.
- Original junto a transcripción editable: giro, ampliación, datos comunes, observaciones y verificación fila por fila.
- Año, curso, división, identidad estable, materia y trimestre deben completarse. Blancos, códigos e ilegibles son estados diferentes; nunca se inventan notas.
- Aprobación atómica e idempotente: una fila duplicada o un dato pendiente impide incorporar todo el documento.
- Notas verificadas, filtros, promedios con denominador explícito y comparación de la misma materia entre trimestres consecutivos.
- Correcciones por coordinación con valor anterior, motivo e historial. Conflictos de versión bloqueados.
- CSV protegido contra fórmulas e impresión del navegador / guardar como PDF.
- Asistente de consultas verificadas: resumen, comparación y pendientes. No necesita un LLM.
- Revocación inmediata de sesiones cuando una cuenta se desactiva o cambia su contraseña.

## Qué agrega Groq cuando se configura

Transcribe una imagen por solicitud a un borrador estructurado. Todas sus filas vuelven sin verificar y pasan por la misma revisión humana. También redacta explicaciones basadas en recuentos agregados; la aplicación no envía nombres ni identificadores en ese contexto. El usuario debe evitar escribirlos en su pregunta.

Modelo inicial configurable: `qwen/qwen3.8-27b`, verificado en la documentación de Groq el 15/10/2026. No hay una API key en el repositorio. Se requieren `GROQ_API_KEY`, `AI_ENABLED=true` y `GROQ_ZDR_CONFIRMED=true`. Confirmar esta última variable solo después de activar Zero Data Retention en la cuenta Groq. Sin esas condiciones no se hacen solicitudes.

Una solicitud por minuto; 20 al día por defecto (configurable hasta 50). Como máximo tres intentos de extracción por documento; los errores y el plazo de reintento quedan en PostgreSQL. Una interrupción del servidor deja el trabajo recuperable después de dos minutos; no hay un proceso oculto que siga gastando cuota. La aplicación no activa planes pagos ni cambia de proveedor automáticamente. Estos límites no reemplazan los límites y condiciones de la cuenta del proveedor.

### Disponibilidad de Lumi en el portal público · 11/11/2026

La guía pública tiene una configuración independiente de la transcripción: `GROQ_GUIDE_MODEL=openai/gpt-oss-20b`, con `GROQ_GUIDE_FALLBACK=openai/gpt-oss-120b`. Ambos son modelos de producción de Groq; se usa esfuerzo de razonamiento bajo. `GROQ_MODEL` sigue reservado para las operaciones existentes, incluida la lectura de imágenes. Las nuevas variables tienen esos valores predeterminados y no requieren copiar claves al navegador.

- Cada consulta admite como máximo dos intentos de proveedor, con tiempo de espera de 8 segundos por operación de red. Un error de credenciales no dispara otro intento. Los fallos activan una pausa antes de nuevas llamadas.
- Solo se aceptan los 18 temas públicos revisados. Las explicaciones se guardan durante siete días en PostgreSQL y en memoria; la caché se invalida cuando cambia el tema, el prompt o los modelos. El navegador reutiliza respuestas de la misma sesión. No se almacenan búsquedas, sesiones privadas ni registros escolares en esta caché.
- Los aciertos de caché no consumen cuota. El límite independiente de la guía es tres intentos por minuto y 40 por día (`GUIDE_DAILY_LIMIT`, máximo 100); el segundo modelo también consume un intento. La transcripción conserva sus límites anteriores. Solicitudes simultáneas sin respuesta guardada reciben la guía local mientras termina la primera llamada.
- La guía local se muestra inmediatamente y sigue disponible si falla la IA o la base de datos. El navegador deja de esperar a los 45 segundos y distingue una explicación con IA, una explicación guardada y una respuesta local. No hay reintentos automáticos ni llamadas periódicas para mantener Render despierto.

Fuentes de configuración: [modelos Groq](https://console.groq.com/docs/models), [GPT OSS 20B](https://console.groq.com/docs/model/openai/gpt-oss-20b) y [razonamiento](https://console.groq.com/docs/reasoning), revisadas el 11/11/2026. La caché y los modelos alternativos reducen llamadas y fallos evitables; Render Free y las cuotas de Groq siguen limitando la disponibilidad de nuevas respuestas.

### Chatear con Lumi

El portal abre «Chateá conmigo»: permite escribir preguntas, conversar y pedir ayuda para estudiar, con una voz cercana y voseo argentino. «Guía de EduTrack» conserva la consulta de temas públicos y sus fuentes. El encabezado y el mensaje para escribir permanecen visibles en pantallas pequeñas; solo se desplaza la conversación. Las negritas, párrafos y listas de las respuestas se muestran con elementos DOM seguros, sin interpretar HTML del modelo.

`POST /Edutrack/api/chat` recibe únicamente una conversación breve: hasta cinco mensajes alternados, con un máximo conjunto de 6000 caracteres. No acepta mensajes de sistema, archivos, objetos escolares ni instrucciones de herramientas. La interfaz informa antes de enviar que comparte el mensaje y las últimas dos rondas de conversación con Groq. La charla permanece en memoria de esa página: no se guarda en PostgreSQL, localStorage ni sessionStorage, y «Borrar charla» la elimina de la interfaz. La caché compartida sigue siendo exclusiva de los temas públicos; nunca almacena conversaciones libres.

El chat requiere `AI_ENABLED`, clave y `GROQ_ZDR_CONFIRMED`, usa los mismos modelos de texto y admite como máximo dos intentos por mensaje. Tiene límites separados: seis intentos por minuto y `CHAT_DAILY_LIMIT=80` por día (máximo configurable 200). Cada intento, incluido el segundo modelo, consume cuota. Las solicitudes en curso no se duplican y los fallos respetan una pausa antes de reintentar. No hay cambios de permisos sobre datos escolares ni acceso del modelo a la aplicación privada. El contexto institucional se limita a dos temas relevantes de la guía pública revisada; no se usa para inventar información administrativa vigente.

## Proveedores y costo

| Componente | Proveedor | Uso |
|---|---|---|
| Código | GitLab existente | Solo `Edutrack/` |
| Aplicación y API | Render **Free** | Un servicio Python, un proceso, sin disco ni worker pago |
| Datos persistentes | Supabase **Free** | PostgreSQL, esquema privado `edutrack_private` |
| Originales | PostgreSQL privado inicialmente; Supabase Storage privado opcional | Hasta 100 archivos / 50 MB en esta prueba |
| IA opcional | Groq **Free** | Transcripción y borradores con límites |

El material disponible contiene aproximadamente 8 MB en 29 imágenes: cabe en el límite de la prueba. **Las imágenes y las identidades reales no están en este repositorio.** El piloto puede conservar esos originales en PostgreSQL sin una segunda clave de almacenamiento. Al configurar la pareja `SUPABASE_URL` y `SUPABASE_SECRET_KEY`, las nuevas cargas van al bucket privado `edutrack-originals`; los originales anteriores siguen siendo accesibles en PostgreSQL. Nunca se crean URLs públicas.

Render Free puede dormirse y tener arranque lento. Supabase Free puede pausarse por inactividad y no incluye backups automáticos. No usar pings para eludir esos límites. Mantener cuentas Free, sin agregar medios de pago ni complementos; revisar los límites vigentes antes de habilitar servicios. Este es un ensayo institucional, no una promesa de disponibilidad permanente.

## Desplegar desde el navegador

Las instrucciones exactas están en [docs/DEPLOY.md](docs/DEPLOY.md). No hace falta una PC ni instalar NemoClaw.

1. Confirmar la organización Supabase y el workspace Render que recibirán el proyecto.
2. Crear un proyecto Supabase Free y una conexión PostgreSQL del **Session pooler, puerto 5432**. Guardar su URL como secreto `DATABASE_URL` en Render.
3. Crear el servicio Render Free a partir de este repositorio, con Blueprint path **`Edutrack/render.yaml`**. La contraseña inicial se genera en Render.
4. Abrir `/Edutrack/`, ingresar con `coordinacion` y la contraseña de `BOOTSTRAP_PASSWORD` (visible solo en Render Environment), cambiarla dentro de la aplicación y retirar esa variable después del primer arranque.
5. Crear cuentas individuales. Cargar los originales desde un teléfono o navegador; revisar primero una planilla y luego el resto.
6. Agregar Groq más adelante si se desea. La carga manual ya funciona.

Render debe tener acceso al repositorio privado mediante la conexión GitLab del propietario. Conectar el plugin GitLab en ChatGPT no concede automáticamente a Render permisos para clonar ese repositorio.

## Límites del alcance

Una institución y personal adulto de confianza. Coordinación/revisión tienen acceso a todos sus originales; consulta ve los registros aprobados. No se ofrecen cuentas de alumnos ni aislamiento entre cursos o escuelas en esta versión. No reutilizarla como sistema multiinstitucional sin ampliar autorización y probar el aislamiento.

No hay datos suficientes para asistencia, entregas o predicciones de abandono. No se deducen causas, diagnósticos, umbrales oficiales de aprobación ni significado de colores/códigos. No hay correo, teléfono, WhatsApp ni acciones autónomas externas. El asistente tiene acciones de lectura predefinidas, no acceso a shell, SQL arbitrario o edición de notas. **No es una instalación de NemoClaw/OpenShell**: es una integración ligera apropiada para el presupuesto y los recursos disponibles.

## Desarrollo y verificación

Python 3.12; dependencias resueltas en `uv.lock` y exportadas con hashes a `requirements*.txt`. Interfaz HTML/CSS/JavaScript sin compilador, CDN o dependencias de navegador.

```bash
cd Edutrack
uv sync --frozen
uv run python -m pytest -q
uv run ruff check app tests
node --check web/app.js
node tests/lumi-format.test.cjs
```

`scripts/check.sh` agrupa estas verificaciones. `scripts/render-build.sh` ejecuta las pruebas aisladas antes de publicar cada despliegue. `Edutrack/.gitlab-ci.yml` puede incluirse como child pipeline en el futuro; no queda conectado al pipeline raíz, para respetar el alcance de carpeta pedido. El CI anterior del repositorio no es evidencia de las pruebas de esta aplicación.

Para desarrollo local opcional, usar `APP_ENV=development`, `APP_ORIGIN=http://localhost:8000`, `DATABASE_URL=sqlite:///private/dev.db`, una contraseña inicial de al menos 14 caracteres y `uv run uvicorn app.main:app --port 8000`. Crear primero la carpeta `private/`. SQLite está prohibido en modo alojado.

Las pruebas opcionales PostgreSQL/WASM y navegador se ejecutan con `npm ci`, `npm run test:postgres` y `npm run test:browser` (instalar Chromium con `npx playwright install chromium`). Esas dependencias solo son de verificación; Render no necesita Node.

La evidencia de verificaciones y pendientes está en [docs/VERIFICATION.md](docs/VERIFICATION.md). El recorrido para el equipo está en [docs/GUIA.md](docs/GUIA.md).
