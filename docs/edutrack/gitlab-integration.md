# Integración de GitLab — 10 de octubre de 2026

Se restaura el paquete local verificado `4f5795b1a5f8485402c0c92d7b5e101d974ba73f` sobre `e3fb5098e80d12e4fcc8c75de88fbede6ac2b966`, que continúa siendo la punta de `main` al iniciar esta integración. El trabajo se prepara en `feat/edutrack-local-pilot`.

## Cambios de integración

- Compilación limpia de los dos frontends; eliminación de archivos compilados antiguos que ya no usa el índice.
- Pipeline de rama/MR sin publicación y sin ejecuciones duplicadas al actualizar un MR.
- Artefacto `site_preview` con Hugo y demo sintético, probado por Playwright antes de publicar.
- `publish_pages` restringido a `main` y posterior a todas las pruebas, consumiendo el artefacto ya verificado.
- Reporte JUnit de las pruebas nativas de API en GitLab.
- Actualización del compilador Tailwind a 4.3.3 y dependencias transitivas para resolver los avisos detectados por la nueva auditoría; se conservan los valores visuales base y el CSS de referencia V3 queda congelado para sus capturas.
- Instrucciones actualizadas para clonar la rama y revisar el efecto de la fusión.

Los originales V3/V2, noticias, configuración/contenido/recursos Hugo, `public/` y la referencia del submódulo Blowfish se conservan. Solo cambia la salida de `/Edutrack/` al publicar el artefacto integrado después de una fusión autorizada.

## Verificación

La evidencia histórica del paquete se conserva en [verification.md](verification.md). Comprobaciones locales: 5 pruebas unitarias; ambas compilaciones TypeScript/Vite; Hugo 101 páginas y 40 alias; demostración compilada con 7 roles, persistencia de asistencia y ausencia de solicitudes API/errores JavaScript; rutas `/`, `/noticias/` y `/Edutrack1/` responden 200. `ruff` pasa. Auditorías npm y Python sin vulnerabilidades conocidas en la ejecución del 10 de octubre (JSON con sufijo `-integration`). Se verificó que las rutas originales y el submódulo no cambian respecto de la base.

La rama ya está en GitLab y se revisa en [MR !1](https://gitlab.com/nikcyberintel/ryuusei/-/merge_requests/1). Su pipeline enlazado contiene el estado vigente de las pruebas nativas y los artefactos; no se sustituye ese resultado por la evidencia WASM anterior. Las primeras ejecuciones detectaron una etiqueta GHCR de uv inexistente, la falta de la ruta del módulo `app` al recoger pruebas con pytest y la ausencia de `python3-venv` en la imagen Playwright. Se corrigieron usando Python oficial + uv fijado desde PyPI, configurando `pythonpath` en pytest e instalando el paquete venv dentro del contenedor efímero de CI. No se ha fusionado ni desplegado la rama.

El [trabajo de API 17083550509](https://gitlab.com/nikcyberintel/ryuusei/-/jobs/17083550509) ejecutó **40 pruebas aprobadas, 0 omitidas** con PostgreSQL 18.1 nativo y Mailpit; Ruff y la auditoría Python también pasaron. La compilación frontend y el artefacto Hugo + demo pasaron, y el chequeo de la demo compilada verificó 7 roles y persistencia en Chromium. Las pruebas de la aplicación autenticada se consultan en el pipeline vigente del MR.

La demo pública utiliza solo datos sintéticos y almacenamiento del navegador. El piloto autenticado necesita Compose/API/PostgreSQL en un host separado; la verificación Windows/WSL2/Docker y restauración de backup siguen pendientes hasta ejecutarse en un host adecuado.
