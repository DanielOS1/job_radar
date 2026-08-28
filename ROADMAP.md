# Roadmap

Ordenado por rendimiento por esfuerzo, no por dificultad.

## Inmediato: desplegar en GitHub Actions

El workflow existe (`.github/workflows/radar.yml`) pero **nunca se ha
ejecutado**. Todo lo probado hasta ahora fue local. Falta:

1. Mover el proyecto fuera de OneDrive (sincroniza `.git` y corrompe repos).
2. `git init`, subir a GitHub (repo privado sirve).
3. Crear los secrets `TELEGRAM_BOT_TOKEN` y `TELEGRAM_CHAT_ID`.
4. Settings → Actions → General → **Read and write permissions** (el workflow
   commitea `data/`).
5. Probar con el botón "Run workflow" antes de confiar en el cron.

También falta crear el bot con @BotFather y obtener el `chat_id`: nada de la
capa de notificación se ha probado contra Telegram real todavía.

## Iteración 4: kit de postulación

La que más valor agrega y la que Daniel más quiere. Cuando una oferta se
aprueba, en vez de sólo avisar, preparar en el mismo mensaje:

- análisis de fit ("calzas en 7 de 8 requisitos; el débil es X")
- los 3 puntos de su experiencia que conviene destacar
- un borrador de carta/respuesta adaptado a esa oferta

Necesita un `perfil.json` con su stack, experiencia y postulaciones previas.

**Importante:** llega hasta preparar el material. La postulación la hace él.
Se evaluó automatizarla y se descartó a propósito (ver D11).

Depende de la capa de IA, hoy apagada por presupuesto. Considerar si conviene
una versión sin IA (checklist de fit por keywords) mientras tanto.

## Modo manual para LinkedIn

Pegar la descripción de un aviso y recibir el veredicto del clasificador. Dos
formas posibles: un script CLI (`npx tsx src/scripts/evaluar.ts`, lee de stdin)
o responder por el propio bot de Telegram (requiere polling o webhook, bastante
más trabajo). **Empezar por el CLI.**

## Mejoras menores pendientes

- **Categorías de GetOnBoard**: hoy sólo `programming`. Descubrir los slugs
  válidos con `GET /api/v0/categories` y sumar los relevantes.
- **Paginación de GetOnBoard**: sólo se pide la página 1 (50 ofertas).
- **RSS de Chiletrabajos** (`/rss/informatica`): sin explorar. Podría ser más
  estable que el HTML para detectar novedades.
- **Google Sheets** en vez del CSV, si revisar el historial se vuelve
  incómodo. Requiere credenciales de Google Cloud.
- **Migrar a Postgres (Neon)** si `seen.json` da problemas. Toca sólo
  `storage/seen.ts`.
- **Más portales**: Trabajando.com, Laborum. Cada uno es un archivo en
  `sources/`.

## Ideas descartadas (no reabrir sin motivo nuevo)

- Scraping directo de LinkedIn → D10
- Postulación automática → D11
- Knowledge graph para la memoria del perfil → un `perfil.json` logra el 95%
  del beneficio con el 5% del esfuerzo, a esta escala (decenas de entidades,
  no miles)
