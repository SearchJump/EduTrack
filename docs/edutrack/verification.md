> Evidencia del paquete local anterior a la integración remota. El estado posterior de GitLab figura en [gitlab-integration.md](gitlab-integration.md).

# Verificación del piloto

Los informes de `evidence/` proceden de ejecuciones en la rama reconstruida, con datos sintéticos. Se entregan XML/JSON de pruebas, compilaciones, auditorías de dependencias, capturas y PDF. No se ha hecho push, merge ni despliegue.

## Alcance y evidencia

| Comprobación | Evidencia y alcance |
|---|---|
| API/políticas/integración | `pytest.xml`: 40 casos, con migrations, seed, scopes, clocks, versiones, privacidad, correcciones, intervenciones, SMTP y auditoría |
| Frontend unitario | `vitest.json`: cinco casos de fórmulas, máscaras, atomicidad/persistencia demo, evaluación y supresión |
| Browser | `playwright.json`: 16 casos, siete roles, ayudas/axe, attendance save/reload, evaluación, 4/3/3, responsive, teacher→director y SMTP |
| Builds | `frontend-build.txt`; dist real/dist-demo separados, TypeScript/Vite y tipos OpenAPI |
| Demo compilado | `showcase.json`: siete máscaras, persistencia del navegador, cero peticiones API y cero errores JS |
| Reinicios | `persistence.json`: nota y sesión tras reinicio API; nota tras reinicio PostgreSQL/WASM |
| SMTP | `mailpit.json`, tests API/browser; worker real y aceptación en Mailpit, retry/error/idempotencia |
| PDF | `attendance-synthetic.pdf`, alcance docente A/B; DejaVu incrustada y render Poppler inspeccionado |
| Lint/scans | `ruff.txt`, `npm-audit.json`, `pip-audit.json`; resultado de esas bases de avisos, no garantía absoluta |
| Visual | `baseline-*.png` y `pilot-*.png`: 375/768/1440; `showcase-desktop.png` |
| Sitio original | `hugo-build.txt`, Hugo 0.154.5; rutas de contenido/static/config/public/submódulo intactas |

## Entorno y límites obligatorios

Backend probado con PostgreSQL/WASM PGlite por protocolo PostgreSQL y psycopg, migrations/restricciones y almacenamiento en disco. **No equivale a verificar PostgreSQL nativo, su concurrencia, contenedores, Windows/WSL2 ni pg_dump/pg_restore.** Los scripts y trabajos CI nativos se incluyen, pero esos gates siguen pendientes en un host adecuado. No se ejecutó el pipeline remoto porque no se ha publicado la rama. No hubo runtime OpenShell/NemoClaw instalado ni evidencia inventada de política permitida/denegada.

Los runners levantan frontend 8080, API 8000, Mailpit 8025/1025 y PGlite 55432 dentro de un único proceso padre/espacio de red y los detienen al terminar. No hay URL pública de preview ni despliegue permanente.

Chromium 153 provino de `@sparticuz/chromium` tras fallar la descarga oficial de Playwright con archivos vacíos en una ejecución previa. Se excluyeron sus flags de desactivar seguridad web/aislamiento y `--single-process`. Es un fallback de test de contenedor, no configuración de navegador recomendada para usuarios. En un host normal, use `npx playwright install chromium`.

Axe evalúa WCAG 2/2.1 A/AA en páginas/ayuda; se prueba Escape/foco y se inspeccionan screenshots con datos/fuentes listos. No se realizó auditoría humana NVDA/VoiceOver ni se declara conformidad universal. Las capturas de asistencia muestran parte del roster de 20 alumnos dentro del viewport.

SMTP se prueba invocando el worker real una vez después de encolar; Compose lo ejecuta continuamente. Esto comprueba aceptación y estados sin fingir concurrencia nativa del multiplexer WASM ni lectura del destinatario. Los correos son ficticios y se limitan a Mailpit.

El editor completo de nuevas escuelas/calendarios no está incluido: horarios, matrículas, períodos y feriados del piloto están en seed/migrations. Algunas respuestas compuestas no tienen schema de salida exhaustivo, aunque las entradas y varias respuestas sí están tipadas y hay pruebas de contrato. OIDC/MFA, LLM e integración externa de correo son P2; la verificación nativa y revisión institucional son gates reales.

## Reproducción

Instale las dependencias según `edutrack/README.md`. Desde raíz:

```bash
python3 edutrack/scripts/run-with-db.py "$PWD/edutrack/backend/.venv/bin/python" -m pytest -q --junitxml=../../docs/edutrack/evidence/pytest.xml
python3 edutrack/scripts/run-with-db.py "$PWD/edutrack/backend/.venv/bin/python" "$PWD/edutrack/scripts/run-e2e.py"
node edutrack/scripts/capture-baseline.mjs
node edutrack/scripts/check-demo.mjs
python3 edutrack/scripts/run-with-db.py "$PWD/edutrack/backend/.venv/bin/python" "$PWD/edutrack/scripts/check-persistence.py"
python3 edutrack/scripts/run-with-db.py "$PWD/edutrack/backend/.venv/bin/python" "$PWD/edutrack/scripts/check-persistence.py" --verify-database-restart
```

No ejecute runners simultáneos contra `.local/pglite-test`. `prepare.py` vacía/migra/siembra exclusivamente una base `APP_ENV=test`; nunca usar una base escolar. Builds, unidad, scans y Ruff se ejecutan con los comandos del README/config CI. Para Docker/Windows y restore real: `bash scripts/native-check.sh` en un piloto descartable recién sembrado.

## Correcciones relevantes y observaciones

- Hash de auditoría normalizado a UTC; de otro modo la zona devuelta por una conexión cambiaba la verificación.
- Cleanup de diálogo ajustado para StrictMode y foco. Usuario técnico obtiene lista académica vacía; no se cambia la política para satisfacer una expectativa errónea del test.
- Middleware síncrono de base podía bloquear el event loop durante lecturas concurrentes. Se pasa a threadpool y commit/rollback finaliza antes de responder.
- Componer correo espera la lista de contactos y muestra fallo/reintento o vacío; se evita un modal sin destinatarios por carrera de carga.
- Test de logout espera revocación/login; la nota antigua de corrección pertenece a alumno 2. Teacher→director se verifica en navegador.
- PDF con DejaVu incrustada; emojis decorativos con Noto explícito; capturas esperan contenido/fuentes. El footer reserva espacio para no tapar Guardar con `?`.
- Hugo conserva advertencia original `params.author`; Starlette avisa de deprecación del transporte TestClient/httpx. No se ocultan como si no existieran.
- Tras la última recuperación hubo una ejecución WASM con una consulta inicial de seed vacía y 39 casos aprobados. Se conserva esa evidencia inicial y se vuelve a verificar; no se atribuye una causa nativa que no se haya demostrado. La validación PostgreSQL/Docker sigue siendo un gate.

## Resultado final del paquete

40 pruebas API aprobadas en 99.7 s; 5 unitarias de frontend aprobadas; 16 pruebas browser aprobadas en 148.3 s, sin omitidas ni reintentos. El primer resultado WASM anómalo no reapareció en los cuatro casos de seed ni en la suite completa posterior; se conserva `pytest-initial-wasm.xml`. La causa no se atribuye a PostgreSQL nativo sin verificarlo.

Persistencia tras reinicios de API/base WASM y siete máscaras demo sin API/errores comprobadas. Windows/WSL2/Docker/PostgreSQL nativo y restauración de backup siguen pendientes. Las capturas y PDF fueron inspeccionados visualmente. No se ha hecho push, merge ni despliegue.
