# EduTrack · piloto local sintético

Aplicación en español con siete identidades independientes, asistencia persistente, calificaciones/TPs/notas, correcciones revisadas, riesgo explicable, intervenciones, comunicaciones con Mailpit y evaluaciones docentes con umbral de privacidad. No ingresar datos reales. No requiere GPU.

React/TypeScript/Vite y Tailwind compilado; FastAPI/SQLAlchemy/Alembic; PostgreSQL 18; Mailpit y worker de outbox. El sitio Hugo original se conserva. Consulte [verificación](../docs/edutrack/verification.md) antes de interpretar el alcance de las pruebas. Docker/Windows y restauración nativa todavía necesitan ejecutarse en un host adecuado.

## Windows 11 + WSL2

En PowerShell como administrador, si WSL aún no está instalado:

```powershell
wsl --install -d Ubuntu
wsl --update
wsl --list --verbose
```

Reinicie si Windows lo solicita. Instale Docker Desktop, seleccione contenedores Linux y habilite su integración con Ubuntu en WSL2. Abra **Ubuntu** y ejecute:

```bash
sudo apt-get update
sudo apt-get install -y python3 unzip git
docker version
docker compose version
EDU_WIN_PROFILE=$(cmd.exe /c 'echo %USERPROFILE%' 2>/dev/null | tr -d '\r')
EDU_ZIP="$(wslpath "$EDU_WIN_PROFILE")/Downloads/EduTrack_local_pilot.zip"
mkdir -p ~/edutrack-pilot
unzip "$EDU_ZIP" -d ~/edutrack-pilot
cd ~/edutrack-pilot/edutrack
bash scripts/setup.sh
```

Si guardó el ZIP en otra ubicación, ajuste `EDU_ZIP`. Trabajar dentro de `~/edutrack-pilot` evita permisos/rendimiento del montaje de Windows. `scripts/dev.ps1` también permite lanzar el flujo WSL desde una copia existente.

## Linux

Requisitos: Docker Engine con Compose v2, Python 3, unzip; Docker accesible para su usuario. No se instala ni modifica Docker automáticamente.

```bash
mkdir -p ~/edutrack-pilot
unzip ~/Downloads/EduTrack_local_pilot.zip -d ~/edutrack-pilot
cd ~/edutrack-pilot/edutrack
docker version
docker compose version
bash scripts/setup.sh
```

El script genera `.env` con contraseñas aleatorias si no existe, compila, migra y carga la semilla idempotente. No use los marcadores de `.env.example` como contraseñas. Lea `SEED_PASSWORD` en su `.env` local **sin publicarlo**: es la contraseña inicial de todas las cuentas sintéticas. Empiece con `preceptor1`. Cambiar esa variable después de sembrar no cambia los hashes ya guardados; use la gestión de cuentas o un reinicio destructivo explícito del piloto.

| Servicio | URL local |
|---|---|
| Aplicación autenticada | http://localhost:8080/Edutrack/ |
| Salud | http://localhost:8080/api/health |
| Swagger local | http://localhost:8080/api/docs |
| Especificación OpenAPI | http://localhost:8080/api/openapi.json |
| Bandeja Mailpit | http://localhost:8025 |

Use `localhost` para el navegador: la protección de origen debe coincidir con `ALLOWED_ORIGIN`. PostgreSQL, API y SMTP no publican puertos al host; el frontend y Mailpit se vinculan a loopback. La red Compose es interna.

## Cuentas y recorrido

Todos los nombres y correos `@school.invalid` son ficticios. La contraseña proviene de su `.env`.

| Usuario | Identidad / alcance inicial |
|---|---|
| `preceptor1` / `preceptor2` | Juan Rivera: A/B/F; Lucía Torres: B/F |
| `directivo1` / `directivo2` | Ana Molina / Diego Luna: escuela; Diego tiene además autorización de moderación |
| `docente1` / `docente2` | Carlos Martínez: Matemática A/B; Elena Silva: Lengua F |
| `alumno1`…`alumno60` | 20 por curso; cada cuenta ve solo su trayectoria |
| `tutor1` / `tutor2` | María: alumnos 1 y 21; Pablo: alumno 2 |
| `orientacion1` / `orientacion2` | Inés: alumno 1; Omar: alumno 21 mediante concesión explícita |
| `admin1` / `admin2` | Administración técnica sin acceso académico automático |

1. Con `preceptor1`, compruebe `6to A 90%`, `6to B 95%`, `6to F 85%`. Abra **Tomar asistencia**, A, marque todos presentes y cambie uno a ausente. Guarde y recargue: A pasa a 91,7% con 55/60 oportunidades; B conserva 95%.
2. Abra **Alumnos (Ver todo)**; compruebe agrupación, TPs junto al nombre y el `+` de historia autorizada. En un perfil, los gráficos tienen una tabla accesible de datos.
3. Con `docente1`, registre una nota para Sofía. El perfil de Lucas (`alumno2`) contiene una nota antigua bloqueada: **Solicitar corrección**, motivo y propuesta. Con `directivo1`, revise y apruebe con fundamento. La revisión conserva original, propuesta y autor.
4. Con `alumno1`, **Evaluar docentes**: seleccione 2 y envíe. Recargar conserva la selección registrada y bloquea duplicados del período. `directivo2` modera textos; solo comentarios revisados y cohortes suficientes se publican.
5. En **Intervenciones**, preceptor tiene cuatro acciones; directivo/orientación tres. Proponer no significa completar: aprobación, programación y resultado tienen transiciones e historial.
6. En **Comunicaciones**, seleccione un tutor ficticio, escriba un mensaje y marque entrega a Mailpit. Recargue hasta ver **Correo: aceptado** y compruebe la bandeja. Un fallo no se presenta como envío exitoso.
7. Pruebe CSV/PDF, filtros y el botón `?` en cada pantalla. Los permisos también se comprueban en el servidor.

## Reloj, calendarios y fórmula

La configuración inicial fija `DEV_CLOCK=2026-09-29T11:00:00-03:00`. La interfaz lo identifica como simulado. A cierra a las 13:00, B a las 17:00 y F a las 18:00 de Buenos Aires, excluyendo el instante de cierre. La sesión/credencial usa tiempo real incluso cuando el calendario académico está simulado. Vacíe `DEV_CLOCK` en `.env` y recree `api`/`worker` para usar el reloj real:

```bash
docker compose up -d --force-recreate api worker
```

Los horarios, feriados y matrículas de esta institución de prueba se configuran en la semilla/migraciones; no hay un editor completo de incorporación de nuevas escuelas. Las políticas de riesgo y edición tienen gestión autorizada. No use cambios del reloj del navegador para probar permisos: el servidor decide.

Asistencia = `100 × (presentes + tardías) / (registros − justificados)` con las políticas iniciales. La semilla aporta dos días hábiles anteriores, 20 alumnos por curso: A 36/40, B 38/40, F 34/40. Sin denominador aparece **Sin datos**. El porcentaje individual utiliza únicamente las oportunidades de ese alumno.

## Operación, copia y restauración

```bash
docker compose ps
docker compose logs --tail=100 api worker
docker compose stop
docker compose start
```

Para una copia consistente sin escrituras concurrentes:

```bash
docker compose stop api worker
bash scripts/backup.sh
# Sustituya el nombre por el archivo que imprimió backup.sh:
bash scripts/restore-check.sh backups/edutrack-FECHA.dump
docker compose start api worker
```

La restauración crea una **base nueva**, compara conteos y deja el piloto original intacto. El script imprime cómo eliminar la copia de comprobación tras revisarla. Los dumps se excluyen de git. En una futura implantación, cifrado, acceso, destino y retención de backups requieren configuración institucional.

```bash
docker compose exec api python -m app.maintenance
docker compose exec api python -m app.maintenance --retain
```

El segundo comando elimina sesiones/contadores vencidos y retira texto de incidentes al vencer su retención; no borra historia académica. Para **borrar todos los datos sintéticos** y volver a sembrar, solo cuando esa sea su intención:

```bash
bash scripts/reset.sh --delete-synthetic-database
```

La comprobación nativa completa, sobre una semilla nueva y descartable:

```bash
bash scripts/native-check.sh
```

Verifica Compose, SMTP, reinicio, auditoría y restauración. Este comando aún no se ha ejecutado en Windows/Docker en el entorno de construcción.

## Desarrollo y pruebas

Navegador moderno (Chrome 111+, Safari 16.4+ o Firefox 128+) para el compilado Tailwind 4. Node 24, Python 3.12 y `uv`; dependencias fijadas en `package-lock.json`/`uv.lock`. Desde la raíz del repositorio:

```bash
cd edutrack/backend
uv sync --frozen
cd ../frontend
npm ci
npm test
npm run build
npm run build:demo
npx playwright install chromium
cd ../..
python3 edutrack/scripts/run-with-db.py
python3 edutrack/scripts/run-with-db.py "$PWD/edutrack/backend/.venv/bin/python" "$PWD/edutrack/scripts/run-e2e.py"
```

`run-with-db.py` usa PostgreSQL/WASM (PGlite) en `.local`, exclusivamente con `APP_ENV=test`, para una alternativa sin Docker. **No ejecute dos instancias contra esa misma carpeta**. El runner prepara una base sintética descartable; nunca apunte `prepare.py` ni pytest a una base escolar. Para verificar SMTP instale Mailpit local en `.local/mailpit/mailpit` o proporcione `MAILPIT_API` y `SMTP_HOST` para un Mailpit existente. Sin Mailpit la prueba SMTP de navegador queda explícitamente omitida; no cuenta como evidencia de entrega.

Las pruebas de CI usan PostgreSQL nativo y servicios Mailpit. El gate manual de Compose requiere un runner etiquetado `edutrack-local-docker` y `EDUTRACK_NATIVE_GATE=1`. El estado de la ejecución remota se documenta en `docs/edutrack/gitlab-integration.md`. `npm run generate:types` regenera los tipos a partir de `docs/edutrack/openapi.json`.

## Demostración estática y GitLab Pages

`frontend/dist` es el piloto autenticado y requiere API. `frontend/dist-demo` es una compilación distinta con identidades ficticias y almacenamiento del navegador, sin solicitudes al API. La demostración permite explorar las pantallas habilitadas, registrar asistencia y evaluaciones locales; los procesos institucionales completos se verifican en el piloto. Nunca conecte el selector de identidades demo a una base real.

Desde `edutrack/`:

```bash
mkdir -p .local/demo-preview/Edutrack
cp -a frontend/dist-demo/. .local/demo-preview/Edutrack/
python3 -m http.server 8090 --bind 127.0.0.1 --directory .local/demo-preview
```

Abra http://localhost:8090/Edutrack/ y **Entrar a la demostración**. Para reiniciar la demostración, borre los datos del sitio de ese origen en su navegador; esto afecta solo al almacenamiento ficticio. Para revisar una futura integración con Hugo, con Hugo instalado y el repositorio completo, ejecute `bash edutrack/scripts/stage-pages.sh` desde la raíz. Genera `.local/pages`, conserva las demás páginas y sustituye únicamente `Edutrack` en ese destino temporal. El pipeline crea el artefacto `site_preview` con Hugo y el demo, y el navegador prueba ese mismo artefacto antes de publicar. En una rama o merge request solo se generan pruebas y artefactos. Al fusionar en `main`, `publish_pages` publica el sitio completo con el demo en `/Edutrack/`, después de pasar todos los trabajos anteriores. Los originales `static/Edutrack`, `static/Edutrack1`, `static/noticias` y el directorio versionado `public/` se conservan. La fusión y publicación requieren autorización explícita.

La rama incluye todo el código y las compilaciones. Vea `INTEGRATION.md` para clonar la rama, revisar el artefacto y conocer el efecto de la fusión. Los requisitos P2 diferidos son IA/LLM, OIDC/MFA e integración de correo externo; la validación nativa pendiente es un gate de entrega, no una función P2.
