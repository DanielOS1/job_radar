# Datos de los portales

Todo lo de este archivo está **verificado contra las fuentes reales**, no
supuesto. Fue caro de obtener; no lo re-deduzcas ni lo cambies sin volver a
comprobarlo con `audit.ts` o `probe-chiletrabajos.ts`.

---

## GetOnBoard (getonbrd.com)

API pública v0, **sin autenticación ni API key**.

```
GET https://www.getonbrd.com/api/v0/categories/programming/jobs?per_page=50&page=1&expand[]=company
```

Categorías: `programming` funciona. `data-science` devuelve **404** — el slug
no es ese. Para descubrir los válidos: `GET /api/v0/categories`.

### Forma de la respuesta

JSON:API-ish: `{ data: [ { id, type, attributes: {...} } ] }`. Los campos
relacionados vienen como `{ data: { id: 2, type: "seniority" } }` — **con id
numérico**, no string. El parser debe aceptar ambos.

Campos de `attributes`:

```
applications_count, benefits, benefits_headline, category_name, company,
countries, description, description_headline, desirable, desirable_headline,
functions, functions_headline, lang, location_cities, location_regions,
location_tenants, max_salary, min_salary, modality, perks, projects,
published_at, rejected_reasons, remote, remote_modality, response_time_in_days,
seniority, tags, title
```

### Valores confirmados

**`seniority`** (id numérico), deducido cruzando con los títulos:

| id | significado | evidencia |
|---|---|---|
| 1 | sin experiencia | (no apareció en la muestra) |
| 2 | junior | "AI Engineering Intern", "Junior Back-end Engineer", "Early Career" |
| 3 | semi senior | "Semi Senior", "Middle" |
| 4 | senior | múltiples títulos "Senior" |
| 5 | expert | "SAP OTC & Pricing Consultant" |

**`remote_modality`** (string):

| valor | significado |
|---|---|
| `fully_remote` | 100% remoto |
| `remote_local` | 100% remoto, pero exige residir en cierta zona |
| `hybrid` | híbrido |
| `no_remote` | presencial |
| `temporarily_remote` | remoto temporal (se trata como no remoto) |

⚠️ `no_remote` **contiene** la subcadena `remote`. Comparar por igualdad
exacta, nunca con `includes`.

**`remote_zone`**: existe pero venía `null` en las 50 ofertas de la muestra.
La restricción geográfica parece vivir en `location_tenants` (ids numéricos,
requeriría expandirlos). Pendiente si alguna vez importa.

### Distribución observada (muestra de 50, julio 2026)

- modalidad: `hybrid` 28 · `remote_local` 9 · `fully_remote` 8 · `no_remote` 5
- seniority: `4` 28 · `3` 17 · `2` 4 · `5` 1
- **intersección remoto + junior: 1 oferta**

Conclusión que importa: GetOnBoard casi no publica junior 100% remoto, y las
tres ofertas junior de la muestra eran **híbridas**. No es un defecto del
filtro; es el mercado.

---

## Chiletrabajos (chiletrabajos.cl)

**Sin API.** Server-rendered, no requiere login para leer (el login es sólo
para postular). Basta `fetch` + parseo: **no se necesita Puppeteer**.

### URLs

| Qué | Formato |
|---|---|
| Listado | `https://www.chiletrabajos.cl/trabajos/informatica` |
| Paginación | `/trabajos/informatica/30`, `/60`, … (offset de 30) |
| Detalle | `/trabajo/<slug>-<id>` — el ID va **al final del slug** |
| RSS | `/rss/informatica` (existe, sin explorar) |

⚠️ El slug puede contener números (`...-angular-17-3850427`, o empezar con
ellos: `82026-desarrollador-...`). El regex de extracción usa cuantificador
lazy y lookahead para no partir el ID.

### Modalidad: los tooltips del portal

Lo más valioso del sitio. Son textos **estandarizados por Chiletrabajos**, no
redactados por el anunciante, y aparecen **en el listado** (no hay que entrar
al detalle para conocer la modalidad):

| Texto del tooltip | Se traduce a |
|---|---|
| "No es necesario ir a la oficina, puedes trabajar completamente desde tu casa." | `fully_remote` |
| "Se trabaja en modalidad híbrida, puedes trabajar desde tu casa y en oficina." | `hybrid` |
| "Organiza tu tiempo y trabaja algunos días en tu hogar." | `hybrid` |

⚠️ **Sólo ~7 de cada 30 ofertas traen tooltip de modalidad.** En el resto, la
modalidad sólo existe en el texto del aviso. Este es el argumento más fuerte
para la capa de IA.

Si aparecen tooltips contradictorios en un mismo aviso, gana `fully_remote`
(es el más específico); si el texto lo desmiente, el clasificador lo detecta
igual por D4.

### Extracción del detalle

| Dato | Cómo se saca |
|---|---|
| Título | `<h1>` |
| Empresa | enlace `encuentra-un-empleo?8=Nombre+Empresa` |
| Ciudad | enlace `/ciudad/<slug>.html` |
| Fecha | patrón `YYYY-MM-DD HH:MM:SS` |
| Descripción | entre "Descripción oferta de trabajo" y "Comparte por redes sociales" |

Al inicio de la descripción queda pegado un encabezado del portal ("hoy
Full-time Sueldo base $…") que se limpia aparte.

### Ruido de la categoría

"Informática" en Chiletrabajos incluye mucho soporte en terreno, mesa de
ayuda, telecomunicaciones y roles no técnicos. Se filtran por título en
`FUERA_DE_PERFIL` (`rules.ts`). Esa lista es la que más se ajusta con el uso.

---

## LinkedIn

Fuera de alcance a propósito. Ver D10 en `DECISIONES.md`.
