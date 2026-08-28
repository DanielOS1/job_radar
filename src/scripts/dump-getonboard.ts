/**
 * Diagnóstico de la API de GetOnBoard. Corre `npm run dump:gob`.
 *
 * Hace dos cosas:
 *  1. Lista los slugs REALES de categorías (para saber cuáles agregar).
 *  2. Muestra cómo vienen los campos clave (seniority, remote_modality) en
 *     ofertas concretas, para mapear sus valores en el clasificador.
 */
export {};

const BASE = 'https://www.getonbrd.com/api/v0';
const headers = { Accept: 'application/json' };

// ── 1. Categorías disponibles ────────────────────────────────────────
console.log('\n═══ CATEGORÍAS DISPONIBLES ═══\n');
const resCat = await fetch(`${BASE}/categories?per_page=50`, { headers });
console.log('HTTP', resCat.status);
const jsonCat: any = await resCat.json();
for (const c of jsonCat.data ?? []) {
  console.log(`  ${c.id}  →  ${c.attributes?.name ?? ''}`);
}

// ── 2. Forma de los campos en ofertas reales ─────────────────────────
console.log('\n═══ CAMPOS DE 8 OFERTAS (programming) ═══\n');
const resJobs = await fetch(
  `${BASE}/categories/programming/jobs?per_page=8&page=1&expand[]=company`,
  { headers },
);
console.log('HTTP', resJobs.status);
const jsonJobs: any = await resJobs.json();

for (const job of jsonJobs.data ?? []) {
  const a = job.attributes ?? {};
  console.log(`\n▸ ${a.title}`);
  console.log(`  seniority        : ${JSON.stringify(a.seniority)}`);
  console.log(`  remote_modality  : ${JSON.stringify(a.remote_modality)}`);
  console.log(`  remote           : ${JSON.stringify(a.remote)}`);
  console.log(`  modality         : ${JSON.stringify(a.modality)}`);
  console.log(`  min_hours_per_day: ${JSON.stringify(a.min_hours_per_day)}`);
}

// ── 3. Todos los nombres de campo disponibles ────────────────────────
const primera = jsonJobs.data?.[0]?.attributes ?? {};
console.log('\n═══ TODOS LOS CAMPOS DE UNA OFERTA ═══\n');
console.log(Object.keys(primera).join(', '));