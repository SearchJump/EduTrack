# Revisar e integrar EduTrack desde GitLab

La implementación se entrega en `feat/edutrack-local-pilot`, sobre la base `e3fb5098e80d12e4fcc8c75de88fbede6ac2b966`. No se modifica `main` durante la preparación.

```bash
git clone --recursive --branch feat/edutrack-local-pilot https://gitlab.com/nikcyberintel/ryuusei.git ~/ryuusei-edutrack
cd ~/ryuusei-edutrack/edutrack
bash scripts/setup.sh
```

Consulte [edutrack/README.md](edutrack/README.md) para prerrequisitos, cuentas sintéticas, URLs y recuperación de datos. El piloto autenticado se ejecuta en Compose; GitLab Pages no ejecuta su API ni PostgreSQL.

## Revisión del sitio antes de publicar

Los pipelines de rama y merge request compilan ambos frontends, ejecutan pruebas de API con PostgreSQL nativo/Mailpit y prueban el piloto y la demostración con Playwright. `site_preview` construye Hugo y superpone únicamente el demo en `/Edutrack/`. El artefacto descargable contiene el sitio completo, y `edutrack_browser` verifica ese mismo artefacto. El estado y las limitaciones figuran en [gitlab-integration.md](docs/edutrack/gitlab-integration.md).

Para revisar el sitio localmente, desde la raíz con Node 24 y Hugo instalados:

```bash
sh edutrack/scripts/stage-pages.sh
python3 -m http.server 8090 --bind 127.0.0.1 --directory edutrack/.local/pages
```

Abra http://localhost:8090/Edutrack/. `static/Edutrack` conserva V3, `static/Edutrack1` conserva V2 y `static/noticias` conserva el diario. `public/` versionado no se utiliza como destino de compilación.

## Efecto de fusionar

La fusión en `main`, una vez autorizada, activa `publish_pages` tras superar las pruebas. Publica el mismo artefacto Hugo + demo en la URL Pages existente; no despliega ningún backend ni transmite correo real. La rama y el merge request no publican. No se habilita fusión automática.

El bundle del ZIP anterior sigue siendo una copia de la entrega local; no incluye necesariamente los ajustes posteriores de CI. Para continuar el trabajo utilice la rama de GitLab. Un host autenticado, la validación Docker/Windows y los gates institucionales siguen siendo necesarios antes de cualquier implantación escolar real.
