# Decisiones

Por qué las cosas son como son. Si vas a cambiar algo de acá, entiende primero
qué problema resolvía.

## D1 — Un solo proyecto, un adaptador por portal

Alternativa descartada: un repo por portal. El núcleo (dedupe, clasificación,
notificación) es idéntico para todos; sólo cambia de dónde salen los datos.
Agregar un portal = un archivo en `sources/`.

## D2 — Node plano, sin framework

Daniel viene de NestJS. Aquí no hay servidor HTTP, ni endpoints, ni usuarios,
ni estado entre ejecuciones: es un script batch que arranca, procesa y muere.
Meter un framework agregaría ceremonia sin resolver nada. **Parte del valor
del proyecto es didáctico**: que vea cuánto de un backend es el framework y
cuánto es el problema real.

## D3 — Tres veredictos, y las ambiguas se notifican

El instinto es filtrar duro para no recibir ruido. Es el error. Un falso
positivo cuesta 30 segundos de lectura; un falso negativo cuesta una
oportunidad laboral que nunca supiste que existió. Por eso sólo se descarta
con evidencia dura, y la duda llega igual marcada 🟡.

## D4 — El texto le gana a la metadata del portal

Esta es la premisa del proyecto. Si el portal marca `fully_remote` pero la
descripción dice "2 días presencial en Las Condes", **se descarta**, y el
mensaje lo dice explícito ("el portal la marcaba como remota — híbrido
camuflado"). La metadata sólo vale cuando el texto no la contradice.

Excepción con matiz: cuando el texto *también* afirma remoto total y a la vez
menciona híbrido, es contradicción real → ambigua, para que la lea un humano.

## D5 — Las razones son parte del producto

El clasificador no devuelve un booleano: devuelve el veredicto **más la lista
de señales que lo produjeron**, y esas razones llegan al mensaje de Telegram y
al CSV. Sirven para tres cosas: decidir rápido si vale la pena abrir el link,
depurar el filtro cuando algo se cuela, y auditar falsos negativos en el CSV.

## D6 — Scraping sin selectores CSS

Lo estándar sería `$('.job-card .title')`. Esas clases mueren con cualquier
rediseño. En su lugar el scraper se apoya en:

- **la forma de las URLs** (`/trabajo/<slug>-<id>`) para detectar ofertas e IDs
- **marcadores de texto** ("Descripción oferta de trabajo" … "Comparte por
  redes sociales") para acotar la descripción
- **los textos estandarizados de los tooltips** para la modalidad

Un rediseño visual no rompe ninguno de los tres.

## D7 — `cargarVistos()` antes de consultar las fuentes

El scraper recibe el set de vistos y sólo entra al detalle de ofertas nuevas.
Sin esto eran ~60 requests cada 3 horas, casi todos repetidos. Con esto son 2
requests de listado más uno por oferta genuinamente nueva. Es cortesía con el
sitio y velocidad para nosotros.

Nota: GetOnBoard **no** recibe ese parámetro, porque con un request trae todo.
Las firmas de los adaptadores no tienen por qué ser idénticas.

## D8 — Dry run no persiste

Al principio `--dry` sí escribía `seen.json`, así que una prueba quemaba las
alertas reales. Ahora en dry run no se toca ni `seen.json` ni el CSV: se puede
correr las veces que haga falta mientras se afinan reglas.

## D9 — La IA sólo ve las ambiguas

Las descartadas y las aprobadas ya tienen evidencia dura; gastar tokens ahí es
tirar plata. En datos reales, de 50 ofertas de GetOnBoard sólo 3 llegaban a
esa capa. Hoy está **apagada** por decisión de Daniel (sin presupuesto para
tokens): sin `ANTHROPIC_API_KEY` el pipeline la salta y avisa.

## D10 — LinkedIn queda fuera de la automatización

Requiere sesión autenticada, bloquea scraping y lo prohíbe en sus términos.
Arriesgar la cuenta de LinkedIn en plena búsqueda laboral es exactamente el
riesgo que no se puede correr. Plan: modo manual (pegar la descripción y
recibir el veredicto). Ver ROADMAP.

## D11 — No automatizar la postulación

Se evaluó y se descartó **a propósito**, no por dificultad técnica. Postular
requiere sesión, cada portal tiene formularios distintos, y las respuestas
genéricas a preguntas abiertas se notan y se descartan. La ventaja de Daniel
ha sido la contraria: postulaciones hiperpersonalizadas. La iteración 4 apunta
a preparar el material, no a apretar el botón.

---

# Bugs reales encontrados

Cada uno vive hoy como caso de prueba. No borres esos casos.

| Bug | Síntoma | Causa |
|---|---|---|
| Regex golosa de IDs | `full-stack-java-angular-17-3850427` → ID `0427` | cuantificador goloso; se cambió a lazy con lookahead |
| `includes('remote')` | `no_remote` se leía como remota | comparación por substring; ahora es igualdad exacta |
| Seniority numérico | ninguna oferta aprobaba nunca | GetOnBoard manda `{data:{id:2}}`; el parser sólo aceptaba strings |
| "Semi Senior" | descartada como "senior" | `\bsenior\b` matchea dentro; se agregó lookbehind `(?<!semi[-\s])` |
| Negación invertida | "**no** es necesario asistir a oficina" → híbrido | faltaba lookbehind de negación |
| "empresa con 20 años" | leído como 20 años de experiencia | ahora se exige "experiencia" en el contexto cercano |
| `remote_zone` | siempre vacío | el campo existe pero viene `null` en la API; la zona vive en `location_tenants` |
| Mensaje falso | "no declara nivel" cuando el portal sí lo declaraba | faltaba mapear el id `3` (semi senior) |
