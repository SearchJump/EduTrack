# Evidencia de verificación · 16/10/2026

## Ejecutado

| Verificación | Resultado |
|---|---|
| Python / SQLite aislado | 26 pruebas aprobadas; 2 comprobaciones específicas de PostgreSQL omitidas |
| PostgreSQL/WASM, PGlite 0.5.8 con protocolo psycopg | 28 pruebas aprobadas, incluida inicialización con propietario limitado de esquema |
| Ruff y compilación Python | Sin errores |
| `node --check web/app.js` | Sin errores de sintaxis |
| Blueprint `render.yaml` contra el JSON Schema oficial de Render | Válido |
| Chromium, 1440 × 1000 y 390 × 844 | Recorrido completo aprobado; sin errores de JavaScript ni desbordamiento horizontal de página |

El recorrido de navegador incluyó login, carga CSV, verificación de cada fila, guardado, aprobación, consulta de registros, promedio y cambio trimestral, asistente sin IA y configuración. Las tablas y la navegación móvil permiten desplazamiento horizontal dentro de sus propios contenedores.

Las pruebas cubren autenticación, CSRF/origen, permisos y acceso a originales; revocación de sesiones; revisión humana obligatoria; claves de identidad normalizadas; deduplicación por hash; aprobación atómica/idempotente; conflicto entre documentos; edición concurrente; notas inválidas; blancos/códigos; cálculos por materia y períodos consecutivos; correcciones con auditoría; exportación CSV sin fórmulas activas; ZIP inseguro; IA sin clave; respuesta de IA siempre sin verificar; error y reintento persistente; no sobrescritura de cambios humanos; persistencia al reiniciar; rechazo de SQLite en alojamiento; límite de login; esquema privado sin grants a `anon`/`authenticated`; RLS en todas sus tablas; rechazo de bucket público.

Los datos de prueba son ficticios. Las respuestas Groq se simularon en pruebas de contrato: **no se llamó a un modelo real**. La comprobación de Storage usa un transporte simulado para demostrar que se rechaza un bucket público; no acredita una carga en un proyecto Supabase real.

## Comprobaciones en los servicios reales

- Render Free `edutrack-test` está Live. El primer build ejecutó 26 pruebas aprobadas y una omitida antes de publicar. `/healthz` y `/Edutrack/api/status` responden HTTP 200 con la base configurada. La consulta autenticada de Configuración devuelve `database=connected`.
- Supabase `idbkgmiccvbjahckbvab` está ACTIVE_HEALTHY en US East 1; su organización continúa en Free. Se aplicaron migraciones para el rol restringido y las siete tablas. Una consulta a `pg_stat_activity` confirmó conexiones reales como `edutrack_runtime`.
- Las siete tablas pertenecen a `edutrack_runtime`, tienen RLS y no conceden SELECT a `anon` ni `authenticated`. El rol no puede crear esquemas ni objetos en `public` y no tiene privilegios de superusuario, creación de roles/bases ni BYPASSRLS.
- PostgreSQL real detectó que `CREATE SCHEMA IF NOT EXISTS` seguía requiriendo CREATE sobre la base. Se corrigió el arranque para reutilizar el esquema existente sin ese permiso; se añadió una prueba de regresión con un propietario limitado.
- Security Advisors devolvió siete avisos informativos [RLS sin políticas](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy). Es intencional: la aplicación accede como propietario por el backend; no se conceden políticas ni permisos a clientes de la Data API.
- Performance Advisors informó [índices aún sin uso](https://supabase.com/docs/guides/database/database-linter?lint=0005_unused_index), esperables en tablas vacías, y [dos claves foráneas sin índice](https://supabase.com/docs/guides/database/database-linter?lint=0001_unindexed_foreign_keys): `documents.created_by` y `grades.approved_by`. Son mejoras posibles antes de escalar; este piloto no elimina cuentas ni permite más de 100 documentos.
- La API pública alojada pasó 17 comprobaciones: conexión de base, login, cookie Secure/HttpOnly/SameSite, original privado, revisión requerida, deduplicación, guardado, aprobación, idempotencia, promedio, comparación trimestral, asistente sin IA, CSV, IA desactivada, CSRF, permisos de consulta y revocación de sesión.
- El CSV ficticio dio promedio 8,5 y variación +1. Sus dos registros, el documento y la cuenta de consulta ficticia se eliminaron al terminar. Se conservaron los eventos de auditoría de esa verificación.
- Se cargaron los cinco archivos entregados por el propietario: 29 imágenes únicas, 8.113.995 bytes. Se descargó cada original a través de la API autenticada y se verificaron los 29 SHA-256. Todos permanecen como borradores con cero filas transcritas; ninguna imagen fue enviada a Groq.
- El inventario final confirma una cuenta de coordinación, 29 originales en PostgreSQL privado y cero notas aprobadas.
- Tras el redespliegue `dep-db92iurl550s73fl8n40` (Live), se inició una sesión nueva, se recuperaron los mismos 29 documentos y se volvieron a descargar todos los originales. Los 29 hashes y tamaños coincidieron; siguieron en borrador, sin notas aprobadas. El acceso al original sin sesión devolvió HTTP 401. Esta comprobación demuestra persistencia entre esos despliegues; no sustituye una prueba de recuperación de backup.

## Límites de esta evidencia

- PGlite ejecuta PostgreSQL en WASM; no sustituye la comprobación del despliegue contra Supabase ni pruebas de concurrencia de un servidor PostgreSQL nativo.
- El entorno no permitió iniciar PostgreSQL nativo; se usó el motor WASM como alternativa explícita.
- El recorrido completo de interfaz se verificó localmente en Chromium; el recorrido alojado se verificó mediante HTTP contra la API real. Son evidencias diferentes, no una prueba de todos los dispositivos móviles o navegadores.
- No se han medido disponibilidad sostenida ni tiempos garantizados de arranque. La conexión al pooler usa `sslmode=require`; no se ejecutó una auditoría independiente de TLS. No se verificaron exactitud de OCR real, cuota real de Groq ni restauración de un backup completo.
- Starlette emitió un aviso de futura deprecación del adaptador `httpx` de TestClient. No hubo fallos por ese aviso; dependencias y hashes están fijados.

La implementación inicial está en `main`, commit `b3e4ddefd0c410cf7348fd026846f97c4ce845ab`. El pipeline existente de GitLab `2951000543` terminó correctamente; ejecuta la configuración previa del repositorio, no las pruebas nuevas de esta carpeta. No se modificó la CI de la raíz porque el alcance autorizado es exclusivamente `Edutrack/`. Cada build de Render ejecuta las pruebas Python de EduTrack antes de iniciar el servicio.

## Repetir

```bash
cd Edutrack
uv sync --frozen
uv run ruff check app tests
uv run python -m pytest -q
npm ci
npm run test:postgres
npx playwright install chromium
npm run test:browser
```

Los runners crean datos desechables y levantan sus procesos dentro de la misma ejecución. El runner PostgreSQL solo acepta una URL local con base `edutrack_test_disposable`; recrea exclusivamente su esquema de prueba. Nunca apuntarlo a un proyecto escolar. El runner de navegador usa SQLite en memoria. Si Chromium ya está instalado, puede indicarse `CHROMIUM_EXECUTABLE_PATH`.

Antes de activar Groq: configurar la clave y Zero Data Retention según `EMPEZAR.md`, probar una imagen sintética y revisar una muestra de la transcripción real. No confundir un estado de IA configurada con una llamada al proveedor exitosa ni con exactitud de OCR demostrada.
