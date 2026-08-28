import { extraerDelListado, construirOferta } from '../sources/chiletrabajos.js';
import { clasificarConReglas } from '../classifier/rules.js';
import { recortar } from '../utils/texto.js';

/**
 * Verificación contra el sitio REAL. Corre `npm run probe:ct`.
 *
 * Los tests con fixture prueban que el parseo es correcto sobre el HTML que
 * esperamos. Esto prueba que el HTML que esperamos es el que el sitio manda
 * hoy — que es una pregunta distinta y la que rompe los scrapers.
 *
 * Sólo entra a 3 ofertas para no molestar al servidor.
 */
export {};

const BASE = 'https://www.chiletrabajos.cl';
const UA = 'job-radar/1.0 (proyecto personal de búsqueda de empleo)';
const CUANTAS = 3;

console.log('\n═══ 1. LISTADO ═══\n');

const resListado = await fetch(`${BASE}/trabajos/informatica`, {
  headers: { 'User-Agent': UA, 'Accept-Language': 'es-CL,es;q=0.9' },
});
console.log(`HTTP ${resListado.status} · ${resListado.headers.get('content-type')}`);

const htmlListado = await resListado.text();
console.log(`HTML recibido: ${htmlListado.length} caracteres`);

const resumenes = extraerDelListado(htmlListado);
console.log(`Ofertas detectadas: ${resumenes.length}\n`);

const conModalidad = resumenes.filter((r) => r.modalidad).length;
console.log(`Con modalidad detectada por tooltip: ${conModalidad}/${resumenes.length}`);
console.log(`  · fully_remote: ${resumenes.filter((r) => r.modalidad === 'fully_remote').length}`);
console.log(`  · hybrid      : ${resumenes.filter((r) => r.modalidad === 'hybrid').length}`);
console.log(`  · sin dato    : ${resumenes.filter((r) => !r.modalidad).length}`);

console.log('\nPrimeras 5 URLs detectadas:');
for (const r of resumenes.slice(0, 5)) {
  console.log(`  ${r.id.padEnd(12)} ${r.modalidad ?? '-'}\n    ${r.url}`);
}

if (resumenes.length === 0) {
  console.log('\n💥 No se detectó ninguna oferta: el formato de las URLs cambió.');
  process.exit(1);
}

console.log(`\n\n═══ 2. DETALLE DE ${CUANTAS} OFERTAS ═══`);

for (const resumen of resumenes.slice(0, CUANTAS)) {
  await esperar(1500);
  const res = await fetch(resumen.url, {
    headers: { 'User-Agent': UA, 'Accept-Language': 'es-CL,es;q=0.9' },
  });
  const html = await res.text();
  const oferta = construirOferta(resumen, html);
  const clasificacion = clasificarConReglas(oferta);

  console.log(`\n▸ ${oferta.titulo}`);
  console.log(`   empresa    : ${oferta.empresa}`);
  console.log(`   ubicación  : ${oferta.ubicacion ?? '(no detectada)'}`);
  console.log(`   fecha      : ${oferta.publicadaEn ?? '(no detectada)'}`);
  console.log(`   modalidad  : ${oferta.modalidadDeclarada ?? '(no detectada)'}`);
  console.log(`   descripción: ${oferta.descripcion.length} caracteres`);
  console.log(`   → ${recortar(oferta.descripcion, 200)}`);
  console.log(`   VEREDICTO  : ${clasificacion.veredicto}`);
  console.log(`   ${clasificacion.razones.join(' | ')}`);
}

console.log(
  '\n\n💡 Revisa que empresa, ubicación, fecha y descripción se vean bien.' +
    '\n   Si alguno sale vacío o con basura, ese extractor necesita ajuste.\n',
);

function esperar(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}