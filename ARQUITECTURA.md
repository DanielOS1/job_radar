# Arquitectura

## El pipeline

```
  ┌─────────────┐
  │ seen.json   │──────┐  (se carga PRIMERO, para que el scraper
  └─────────────┘      │   se salte el detalle de lo ya conocido)
                       ▼
  ┌──────────────────────────────┐
  │ FUENTES (adaptadores)        │
  │  · getonboard.ts   (API)     │──┐
  │  · chiletrabajos.ts (scrape) │  │  Promise.allSettled:
  └──────────────────────────────┘  │  una fuente caída no bota la corrida
                                    ▼
                            ┌──────────────┐
                            │  Oferta[]    │  ← contrato común
                            └──────────────┘
                                    ▼
                            ┌──────────────┐
                            │  dedupe      │  filtra por id contra seen.json
                            └──────────────┘
                                    ▼
              ┌─────────────────────────────────────┐
              │ CAPA 1: reglas (rules.ts)           │
              │  aprobada · descartada · ambigua    │
              └─────────────────────────────────────┘
                          │ sólo las ambiguas
                          ▼
              ┌─────────────────────────────────────┐
              │ CAPA 2: IA (ai.ts) — APAGADA        │
              │  re-clasifica con Claude Haiku      │
              └─────────────────────────────────────┘
                                    ▼
              ┌──────────────┐   ┌──────────────────┐
              │ historial.csv│   │ Telegram         │
              │ (todo, incl. │   │ (aprobadas 🟢 +  │
              │  descartadas)│   │  ambiguas 🟡)    │
              └──────────────┘   └──────────────────┘
                                    ▼
                            ┌──────────────┐
                            │ seen.json    │  se marcan TODAS las nuevas,
                            └──────────────┘  incluidas las descartadas
```

## El contrato: `Oferta`

Todo adaptador traduce su fuente a esta forma (`src/types.ts`). Es lo que
permite que agregar un portal no toque el clasificador.

```ts
{
  id: string              // con prefijo de fuente: "gob-12345", "ct-3870670"
  fuente: Fuente
  titulo: string
  empresa: string
  url: string
  descripcion: string     // texto plano, sin HTML — es lo que se clasifica
  publicadaEn?: string
  modalidadDeclarada?: string   // metadata del portal (puede mentir)
  seniorityDeclarado?: string   // metadata del portal (puede mentir)
  zonaRemota?: string
  ubicacion?: string
}
```

**Los valores de `modalidadDeclarada` se normalizan al vocabulario de
GetOnBoard** (`fully_remote`, `hybrid`, `remote_local`, `no_remote`). Por eso
Chiletrabajos traduce sus tooltips a esos mismos valores, y el clasificador no
necesita ni una rama por fuente.

## Las dos capas del clasificador

Es un embudo, no una elección entre dos enfoques.

**Capa 1 — reglas (`rules.ts`).** Regex sobre texto normalizado (minúsculas,
sin tildes). Resuelve la mayoría. Estructura interna:

- Eje 0: ¿es un rol de desarrollo? (`FUERA_DE_PERFIL` → descarte inmediato)
- Eje 1: modalidad (`HIBRIDO_DURO`, `HIBRIDO_SUAVE`, `REMOTO_FUERTE`, metadata)
- Eje 2: seniority (metadata del portal, título, años de experiencia en texto)

Acumula `descartar` (booleano) y `dudas` (contador). Veredicto final:
descartada si hay evidencia dura; aprobada si no hay dudas; ambigua si quedan
dudas. **Cada señal deja una razón legible**, y esas razones viajan hasta el
mensaje de Telegram — no son sólo debug.

**Capa 2 — IA (`ai.ts`).** Ve sólo las ambiguas. Devuelve JSON estricto
(`esRemoto100`, `esJunior`, `confianza`, `razon`) con `null` permitido cuando
el aviso no aclara. `null` → ambigua, nunca descartada. Tiene tope de llamadas
por corrida, interruptor de apagado, y reporta el costo estimado.

## Persistencia

No hay base de datos. `data/seen.json` (IDs vistos, últimos 5.000) y
`data/historial.csv` (todo lo analizado, con veredicto y razones). El workflow
de GitHub Actions los commitea de vuelta al repo al terminar, porque la VM es
efímera. **El repositorio es la base de datos.**

Es poco ortodoxo pero correcto a esta escala: el volumen es de decenas de
registros por día y no hay concurrencia. Si algún día molesta, migrar a
Postgres (Neon) toca sólo `storage/seen.ts`.

En modo dry run **no se persiste nada** — una prueba no debe consumir alertas
reales.

## Ejecución

GitHub Actions, cron cada 3 horas (`.github/workflows/radar.yml`), más botón
manual (`workflow_dispatch`). Secrets: `TELEGRAM_BOT_TOKEN`,
`TELEGRAM_CHAT_ID`, opcionalmente `ANTHROPIC_API_KEY`. El workflow necesita
permisos de escritura para commitear `data/`.
