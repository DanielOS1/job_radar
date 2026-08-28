/**
 * Auditoría completa. Corre `npm run audit`.
 *
 * Responde de una sola vez:
 *  1. Qué campos trae realmente la API (para dejar de adivinar nombres).
 *  2. Qué valores de seniority / modalidad / zona existen y con qué frecuencia.
 *  3. Qué veredicto y qué razón recibió CADA oferta — en especial las
 *     descartadas, que son las que no ves y donde se esconden los falsos
 *     negativos.
 *
 * No toca seen.json ni envía nada.
 */
export {};

import { obtenerOfertasGetOnBoard } from '../sources/getonboard.js';
import { clasificarConReglas } from '../classifier/rules.js';

// ── 1. Campos crudos de la API ───────────────────────────────────────
console.log('\n═══ 1. CAMPOS DISPONIBLES EN LA API ═══\n');
const res = await fetch(
  'https://www.getonbrd.com/api/v0/categories/programming/jobs?per_page=3&page=1&expand[]=company',
  { headers: { Accept: 'application/json' } },
);
const crudo: any = await res.json();
const attrs = crudo.data?.[0]?.attributes ?? {};
console.log(Object.keys(attrs).sort().join(', '));

console.log('\n── Campos relacionados con remoto/zona en 3 ofertas ──');
for (const job of crudo.data ?? []) {
  const a = job.attributes ?? {};
  const relacionados = Object.entries(a).filter(([k]) =>
    /remote|zone|country|city|location|seniority|modality/i.test(k),
  );
  console.log(`\n▸ ${a.title}`);
  for (const [k, v] of relacionados) {
    console.log(`   ${k.padEnd(20)}: ${JSON.stringify(v)}`);
  }
}

// ── 2 y 3. Clasificación de todas las ofertas ────────────────────────
const ofertas = await obtenerOfertasGetOnBoard();
const clasificadas = ofertas.map((o) => ({ o, c: clasificarConReglas(o) }));

console.log('\n\n═══ 2. VALORES ENCONTRADOS ═══\n');
resumirValores('seniority', ofertas.map((o) => o.seniorityDeclarado));
resumirValores('modalidad', ofertas.map((o) => o.modalidadDeclarada));
resumirValores('zona', ofertas.map((o) => o.zonaRemota));

console.log('\n\n═══ 3. VEREDICTO DE CADA OFERTA ═══');

for (const estado of ['aprobada', 'ambigua', 'descartada'] as const) {
  const grupo = clasificadas.filter((x) => x.c.veredicto === estado);
  console.log(`\n──── ${estado.toUpperCase()} (${grupo.length}) ────\n`);
  for (const { o, c } of grupo) {
    console.log(`${o.titulo}  [sen:${o.seniorityDeclarado ?? '-'} mod:${o.modalidadDeclarada ?? '-'}]`);
    console.log(`   ${c.razones.join(' | ')}`);
  }
}

console.log(
  '\n💡 Revisa la lista de DESCARTADAS: si ves alguna que sí te habrías postulado,' +
    '\n   pégamela y ajustamos la regla que la mató.\n',
);

function resumirValores(nombre: string, valores: Array<string | undefined>): void {
  const conteo = new Map<string, number>();
  for (const v of valores) {
    const clave = v ?? '(vacío)';
    conteo.set(clave, (conteo.get(clave) ?? 0) + 1);
  }
  const ordenado = [...conteo.entries()].sort((a, b) => b[1] - a[1]);
  console.log(`${nombre}: ${ordenado.map(([k, n]) => `${k}=${n}`).join('  ')}`);
}