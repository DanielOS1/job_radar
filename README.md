# Job Radar

Bot que vigila portales de empleo, lee la descripción completa de cada aviso
—no solo el filtro que puso el anunciante— y clasifica cada oferta como
apta, dudosa o descartada para un perfil **junior 100% remoto**. Corre solo
cada 3 horas vía GitHub Actions y avisa por Telegram. Sin servidor, sin
infraestructura propia: el repo es la base de datos.

## Por qué existe

Los filtros de los portales de empleo son poco confiables: marcan como
"remoto" trabajos híbridos, o como "junior" puestos que piden 3+ años de
experiencia. Revisar a mano decenas de avisos al día para separar lo real de
lo camuflado es lento y se presta a error. Job Radar automatiza esa lectura y
solo notifica lo que realmente vale la pena revisar.

## Qué hace exactamente

- Obtiene ofertas nuevas de **GetOnBoard** (API pública) y **Chiletrabajos**
  (scraping), Proximamente **Computrabajo** e **Indeed**
- Lee la descripción completa del aviso, no solo la metadata declarada por
  el portal (que puede contradecirla)
- Clasifica cada oferta como **aprobada / ambigua / descartada** según
  reglas explícitas: modalidad, seniority, años de experiencia, tipo de rol
- Evita duplicados entre corridas (dedupe vía `seen.json`)
- Notifica por Telegram las aprobadas y las ambiguas (marcadas "revisar")
- Registra **todo** lo analizado en un CSV, incluso lo descartado y con qué
  razón, para poder auditar el filtro
- Corre automáticamente cada 3 horas vía GitHub Actions
- Totalmente funcional y corriendo en producción (GitHub Actions)
- Scraping de GetOnBoard y Chiletrabajos completamente operativo
- Pendiente: integración Claude Haiku (próxima prioridad)


## Stack

- TypeScript / Node.js (ESM), ejecutado sin paso de build con `tsx`
- `cheerio` para scraping de HTML
- Telegram Bot API para las notificaciones
- GitHub Actions como scheduler y como única infraestructura (cron +
  persistencia commiteada al propio repo)

## Cómo instalarlo y correrlo

```bash
git clone <url-del-repo>
cd job-radar
npm install
npm run test:classifier   # debe dar 10/10
npm run dry                # corrida real contra las fuentes, sin enviar a Telegram
```

Para activar las notificaciones reales:

```bash
cp .env.example .env       # completa TELEGRAM_BOT_TOKEN y TELEGRAM_CHAT_ID
npm start
```

- El token y el `chat_id` se obtienen hablando con **@BotFather** en Telegram
  y luego consultando `https://api.telegram.org/bot<TOKEN>/getUpdates`.
- Para que corra solo: sube el repo a GitHub, crea los secrets
  `TELEGRAM_BOT_TOKEN` y `TELEGRAM_CHAT_ID`, habilita permisos de escritura
  para Actions y dispara el workflow `Job Radar` una vez a mano.

## Ejemplo de salida

Mensaje que llega a Telegram:

```
✅ Oferta 100% remota junior

Frontend Developer (React)
🏢 Acme Remote Co.
🔎 Fuente: getonboard

✅ dice 100% remoto
✅ dice junior

Buscamos dev junior para sumarse a un equipo 100% distribuido...

https://www.getonbrd.com/jobs/frontend-developer-acme-remote
```

Fila equivalente en `data/historial.csv`:

```csv
detectada_en,fuente,veredicto,titulo,empresa,ubicacion,url,razones
"2026-07-31T14:02:10.000Z","getonboard","aprobada","Frontend Developer (React)","Acme Remote Co.","","https://www.getonbrd.com/jobs/frontend-developer-acme-remote","✅ dice 100% remoto | ✅ dice junior"
```

## Lo que aprendí

- Diseñar un clasificador basado en reglas **explicables** en vez de una
  caja negra: la heurística "solo descartar con evidencia dura" evita
  perder oportunidades por falsos negativos silenciosos
- Consumir APIs públicas mal documentadas con parseo defensivo, apoyado en
  un script de diagnóstico propio para no adivinar la forma del JSON
- Scraping resiliente a rediseños: anclar el parseo a URLs y textos
  estables del sitio en vez de clases CSS
- Modelar el dominio con un contrato común (`Oferta`) para que agregar una
  fuente nueva no obligue a tocar el resto del pipeline
- Usar el propio repositorio de Git como base de datos efímera dentro de
  GitHub Actions, sin levantar infraestructura
- Testing dirigido por casos reales: cada falso positivo o negativo que
  aparece en producción se vuelve un caso de test permanente

## Próximos pasos

- Integrar **Claude Haiku** para clasificar automáticamente los casos
  ambiguos que hoy quedan marcados como "revisar"
- Conectar con **Google Sheets**: subir automáticamente las ofertas
  aprobadas a una planilla
- Agregar una hoja de **descartadas** en esa misma planilla, con la razón
  de descarte de cada una, para auditar el filtro sin abrir el CSV
- Kit de postulación (análisis de fit + borrador de mensaje) a partir de un
  `perfil.json`
- Dashboard web para visualizar histórico

## Cómo contribuir

Issues y PRs son bienvenidos. Si detectas un falso positivo o negativo del
clasificador:

1. Agrégalo como caso nuevo en `src/scripts/test-classifier.ts`
2. Ajusta la regla en `src/classifier/rules.ts` hasta que el test pase
3. Corre `npm test` antes de abrir el PR

## Licencia

MIT — ver [LICENSE](LICENSE).
