# CLAUDE.md

Contexto del proyecto para Claude Code. Léelo antes de tocar código.

## Qué es esto

Radar de ofertas laborales para **Daniel**, desarrollador full stack chileno
(~1.5 años de experiencia, base Coquimbo/La Serena, perfil frontend-first:
React, TypeScript, Angular, NestJS).

Busca trabajo **100% remoto** para perfil **junior (≤ 2 años)**. El problema
que resuelve: las alertas nativas de los portales filtran por la *metadata*
que marcó el anunciante, y esa metadata miente — un aviso marcado "remoto"
dice en la descripción "2 días presenciales". Esta herramienta **lee la
descripción completa** y clasifica en base al texto.

Corre solo en GitHub Actions cada 3 horas y notifica por Telegram.

## Estado actual

| Iteración | Qué | Estado |
|---|---|---|
| 1 | GetOnBoard (API) + reglas + Telegram + CSV | ✅ funcionando |
| 2 | Capa de IA (Claude Haiku) para ambiguas | ⏸️ construida, **apagada** |
| 3 | Scraper de Chiletrabajos | ✅ funcionando |
| 4 | Kit de postulación (análisis de fit + borrador) | ⬜ pendiente |

La iteración 2 está completa y probada offline, pero **sin API key por
decisión de Daniel** (no quiere gastar en tokens por ahora). Sin
`ANTHROPIC_API_KEY` el pipeline la salta y lo informa por consola. **No la
actives ni la conviertas en obligatoria.**

Nunca se ha desplegado en GitHub Actions todavía: sólo corridas locales en
Windows/PowerShell.

## Comandos

```bash
npm install
npx tsx src/index.ts --dry      # corrida completa SIN notificar ni persistir
npm start                        # corrida real
npx tsx src/scripts/test-classifier.ts    # 24 casos
npx tsx src/scripts/test-chiletrabajos.ts # 16 verificaciones
npx tsx src/scripts/test-ai.ts            # 10 offline + 4 con API key
npx tsx src/scripts/audit.ts              # veredicto de las 50 de GetOnBoard
npx tsx src/scripts/probe-chiletrabajos.ts # scraper contra el sitio real
npx tsc --noEmit                 # typecheck
```

Daniel usa **Windows + PowerShell**. La sintaxis `VAR=valor comando` no
funciona ahí: usa flags (`--dry`) o `$env:VAR="valor"`.

## Reglas del proyecto

**No rompas estas sin avisarle primero:**

1. **Tres veredictos, no dos.** `aprobada` / `ambigua` / `descartada`. Las
   ambiguas **se notifican igual**, marcadas 🟡. Un falso positivo cuesta 30
   segundos de lectura; un falso negativo cuesta una oferta. Nunca conviertas
   una duda en descarte "para limpiar el ruido".

2. **El texto le gana a la metadata.** Si el portal declara `fully_remote`
   pero la descripción dice "2 días presencial", se descarta. Esta es la
   premisa entera del proyecto.

3. **Sólo se descarta con evidencia dura.** Híbrido explícito, seniority alto
   declarado, años de experiencia > 2, senior en el título, rol fuera de
   perfil. Todo lo demás es duda.

4. **Cada bug encontrado se convierte en caso de prueba.** Los sets de prueba
   crecieron así, con casos reales. No borres casos existentes.

5. **Corre las suites antes de dar algo por terminado.** Son rápidas y no
   necesitan red (excepto `probe:ct` y `audit`).

6. **Sé cortés con los sitios que scrapeas.** Pausa de 1.5s entre requests,
   User-Agent identificable, y sólo se entra al detalle de ofertas **nuevas**
   (por eso `cargarVistos()` ocurre *antes* de consultar las fuentes).

## Estructura

```
src/
├── index.ts              orquestador: obtener → dedupe → clasificar → notificar → guardar
├── types.ts              interfaz Oferta: el contrato entre fuentes y clasificador
├── config.ts             único punto que lee process.env
├── sources/
│   ├── getonboard.ts     API pública, sin auth
│   └── chiletrabajos.ts  scraping (cheerio + regex)
├── classifier/
│   ├── rules.ts          capa 1: regex, barata, resuelve la mayoría
│   └── ai.ts             capa 2: Claude Haiku, sólo ambiguas (apagada)
├── notify/telegram.ts    un POST a la Bot API
├── storage/seen.ts       seen.json (dedupe) + historial.csv
├── utils/texto.ts        limpieza de HTML, normalización
└── scripts/              tests, auditoría y diagnósticos
data/                     seen.json e historial.csv (los commitea el workflow)
docs/                     arquitectura, decisiones y datos de los portales
```

**Agregar un portal nuevo = un archivo en `sources/`** que devuelva `Oferta[]`.
El clasificador y el notificador no se tocan. Ese es todo el punto del diseño.

## Al escribir código aquí

- TypeScript estricto, ESM (`import ... from './x.js'` — la extensión `.js`
  es obligatoria aunque el archivo sea `.ts`).
- Sin framework. Es un script batch, no un servidor. **No introduzcas NestJS,
  Express ni un ORM.** Daniel viene de NestJS y parte del valor del proyecto
  es que vea Node plano.
- Dependencias mínimas (hoy: sólo `cheerio` en runtime). Justifica cualquier
  agregado.
- Comentarios en español, explicando **por qué**, no qué.
- El parseo de fuentes externas siempre defensivo: todos los campos
  opcionales, `try/catch` por fuente, una fuente caída no bota la corrida
  (`Promise.allSettled`).

## Cómo trabajar con Daniel

Viene de NestJS y frontend; Node plano, scraping y GitHub Actions son nuevos
para él. Explica el **porqué** de las decisiones, no sólo el cómo. Prefiere
comunicación directa y concisa, y que le digas cuando algo es un supuesto no
verificado en vez de afirmarlo con seguridad. Ha ido corriendo cada cambio y
pegando el output — ese ciclo funciona: propón, que él verifique, ajusten.

## Lectura adicional

- `docs/ARQUITECTURA.md` — el pipeline en detalle
- `docs/DECISIONES.md` — por qué cada cosa es como es (y los bugs que lo formaron)
- `docs/PORTALES.md` — datos reales de las APIs y del HTML (ids, valores, selectores)
- `docs/ROADMAP.md` — lo que falta y por qué está en ese orden
