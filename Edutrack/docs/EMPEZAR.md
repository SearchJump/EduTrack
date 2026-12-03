# Empezar con EduTrack desde el teléfono

La aplicación está en https://edutrack-test.onrender.com/Edutrack/. Render y Supabase usan sus planes Free. No hace falta instalar nada en una computadora.

## Entrar por primera vez

1. Abrí el [servicio de Render](https://dashboard.render.com/web/srv-db8hh7u89jmc73dpt3n0) con tu cuenta.
2. En **Environment**, buscá `BOOTSTRAP_PASSWORD` y copiá su valor. No lo compartas en chats, capturas ni GitLab.
3. Abrí EduTrack. Usuario: **coordinacion**. Contraseña: el valor copiado.
4. En Configuración, cambiá la contraseña por una propia. Esa acción cierra la sesión; volvé a entrar con la nueva contraseña.
5. Una vez confirmado el acceso, quitá `BOOTSTRAP_PASSWORD` de Render. El usuario ya está guardado en Supabase: retirar esa variable no lo elimina.

Si la página tarda en abrir, puede estar arrancando después de la pausa de Render Free. Esperá y volvé a abrirla; no hace falta pagar ni crear otro servicio.

## Qué vas a encontrar

- **Documentos:** tus 29 imágenes originales, conservadas en privado. Están pendientes de transcripción y revisión.
- **Vista general:** inicialmente no hay notas aprobadas. Cargar una imagen no convierte automáticamente su contenido en registros oficiales.
- **Registros verificados:** se completa cuando una persona revisa y aprueba un documento.
- **Asistente:** puede consultar resúmenes, cambios y pendientes sin una clave de IA. Las explicaciones generadas y la transcripción automática requieren Groq.

Para trabajar sin IA: abrir un documento, completar sus filas, comparar cada dato con el original, marcar las filas verificadas y guardar. Aprobar solo cuando esté completo. Un casillero vacío no es un cero; un dato ilegible debe resolverse antes de aprobar. Exportar CSV o usar imprimir/guardar como PDF después de la revisión.

Crear una cuenta individual por persona del equipo. Coordinación administra cuentas y correcciones; revisión procesa documentos; consulta ve registros aprobados. Este piloto tiene acceso institucional, no cuentas de alumnos ni separación entre escuelas.

## Agregar Groq cuando quieras

La aplicación ya está preparada para recibir la clave; la integración real todavía debe probarse. Mantener Groq en Free y no habilitar facturación ni complementos pagos.

1. Crear una API key en Groq Console siguiendo su [guía oficial](https://console.groq.com/docs/quickstart).
2. En Groq, abrir [Data Controls](https://console.groq.com/settings/data-controls) y activar **Zero Data Retention** antes de enviar imágenes escolares. Groq documenta esta opción para todos sus clientes; los metadatos de uso siguen conservándose.
3. En Render → `edutrack-test` → **Environment**, guardar:

| Variable | Valor |
|---|---|
| `GROQ_API_KEY` | Tu clave real, solo en este campo privado de Render |
| `AI_ENABLED` | `true` |
| `GROQ_ZDR_CONFIRMED` | `true`, únicamente después de activar ZDR en Groq |

4. Guardar y desplegar; esperar estado **Live**. En EduTrack → Configuración, comprobar que la IA figure configurada.
5. Probar primero una imagen ficticia. Luego solicitar la transcripción de un original y revisar todas sus filas antes de aprobar. Una respuesta de IA siempre es un borrador.

El modelo configurado es `qwen/qwen3.8-27b`, con soporte de imágenes y JSON verificado en la documentación de Groq. El límite del piloto es una solicitud por minuto y 20 al día, con hasta tres intentos por documento. Si se agota la cuota, continuar manualmente o esperar su renovación. No se cambia a un servicio pago.

Si todavía no activaste ZDR, dejar `AI_ENABLED=false` y `GROQ_ZDR_CONFIRMED=false`. Guardar una clave por sí solo no envía documentos ni inicia un procesamiento masivo.

## Qué falta comprobar con la clave

Acceso al modelo desde tu cuenta, respuesta real de la API y precisión de la transcripción de estas imágenes. El flujo manual, los permisos y la conexión con Supabase ya se comprobaron. Guardar copias privadas de los originales; el CSV no es una copia completa de la base.

Referencias: [visión](https://console.groq.com/docs/vision), [tratamiento de datos](https://console.groq.com/docs/your-data), [evidencia de pruebas](VERIFICATION.md).
