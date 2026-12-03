# Componentes distribuidos

`package-lock.json` y `uv.lock` registran versiones exactas. El paquete conserva assets compilados necesarios para servir sin CDN.

| Componente | Uso y licencia |
|---|---|
| Swagger UI 5.33.0 | Documentación API local; Apache-2.0; `backend/vendor/swagger/LICENSE` |
| DejaVu Sans / Sans Bold | Fuentes incrustadas en PDF; licencia Bitstream Vera/DejaVu en `backend/vendor/fonts/LICENSE` |
| Noto Emoji 5.3.2 (Fontsource) | Emojis locales accesibles; SIL OFL; licencia copiada en `frontend/vendor-licenses/noto-emoji.txt` |
| React, Vite, Tailwind, Lucide y dependencias | Versiones/licencias en sus paquetes npm; instalación reproducible por lockfile |
| FastAPI, SQLAlchemy, Alembic, ReportLab y dependencias | Versiones/licencias en paquetes Python fijados por uv |
| Hugo/Blowfish | Se conserva el repositorio y submódulo original; no se redistribuye el árbol completo dentro del paquete autónomo |

Los binarios de test Chromium/Mailpit/Hugo y los directorios node_modules/.venv no se incluyen en la entrega. Font Awesome/Chart.js se usan para renderizar el baseline original sin modificar sus fuentes.

La referencia visual V3 usa `frontend/vendor/baseline-v3.css`, compilada con Tailwind 3.4.19 contra el V3 original y su paleta. Se conserva como CSS estático para reproducir las capturas, sin mantener el compilador antiguo en las dependencias. Licencia MIT en `frontend/vendor-licenses/tailwindcss-v3.txt`. El piloto utiliza Tailwind 4.3.3. Consulte la [guía oficial de migración](https://tailwindcss.com/docs/upgrade-guide) y el [aviso de braces sin parche](https://github.com/advisories/GHSA-vfj7-8cjw-p6xm) que motivó retirar la cadena antigua.
