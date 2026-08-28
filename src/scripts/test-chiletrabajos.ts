import { extraerDelListado, detectarModalidad, construirOferta } from '../sources/chiletrabajos.js';

/**
 * Pruebas del parser de Chiletrabajos. Corre `npx tsx src/scripts/test-chiletrabajos.ts`.
 *
 * El HTML de abajo replica la estructura real del sitio (URLs, tooltips,
 * enlaces de empresa y ciudad, formato de fecha). Así podemos verificar el
 * parseo sin depender de la red ni de que el sitio esté arriba.
 */

const HTML_LISTADO = `
<div class="job">
  <h2><a href="https://www.chiletrabajos.cl/trabajo/desarrollador-fullstack-3842827">DESARROLLADOR FULLSTACK</a></h2>
  <a href="javascript:void(0);" title="La empresa paga o copaga una cobertura de salud adicional."></a>
  <a href="javascript:void(0);" title="No es necesario ir a la oficina, puedes trabajar completamente desde tu casa."></a>
  <a href="https://www.chiletrabajos.cl/trabajo/desarrollador-fullstack-3842827" title="Guardar"></a>
</div>
<div class="job">
  <h2><a href="/trabajo/ingeniero-a-de-datos-aws-sap-3851313">Ingeniero de Datos</a></h2>
  <a href="javascript:void(0);" title="Se trabaja en modalidad híbrida, puedes trabajar desde tu casa y en oficina."></a>
</div>
<div class="job">
  <h2><a href="/trabajo/full-stack-java-angularjs-angular-17-3850427">Full Stack Java Angular 17</a></h2>
</div>
<div class="job">
  <h2><a href="/trabajo/82026-desarrollador-fullstack-aws-3850837">Desarrollador Fullstack AWS</a></h2>
  <a href="javascript:void(0);" title="Organiza tu tiempo y trabaja algunos días en tu hogar."></a>
</div>
`;

const HTML_DETALLE = `
<html><head>
<meta property="og:title" content="Programador Junior Fullstack | Chiletrabajos">
</head><body>
<h1>Programador Junior Fullstack</h1>
<ul>
  <li>Buscado <a href="https://www.chiletrabajos.cl/encuentra-un-empleo?8=Consistor+Chile">Consistor Chile</a></li>
  <li>Fecha 2026-06-24 09:15:00</li>
  <li>Ubicación <a href="https://www.chiletrabajos.cl/ciudad/la-serena.html">La Serena</a> CL</li>
</ul>
<h3>Descripción oferta de trabajo</h3>
<p>Tienes al menos 1 año de experiencia desarrollando soluciones web.
Trabajo 100% remoto desde cualquier región de Chile.</p>
<h3>Comparte por redes sociales</h3>
<script>var x = 1;</script>
</body></html>
`;

let ok = 0;
let fallos = 0;

function verificar(nombre: string, condicion: boolean, detalle = ''): void {
  condicion ? ok++ : fallos++;
  console.log(`${condicion ? '✅' : '❌'} ${nombre}${condicion ? '' : ` → ${detalle}`}`);
}

// ── Listado ────────────────────────────────────────────────────────
const resumenes = extraerDelListado(HTML_LISTADO);

verificar('encuentra las 4 ofertas', resumenes.length === 4, `encontró ${resumenes.length}`);

verificar(
  'no duplica una oferta que aparece 2 veces',
  resumenes.filter((r) => r.id === 'ct-3842827').length === 1,
);

verificar(
  'extrae bien el ID con números dentro del slug (angular-17)',
  resumenes.some((r) => r.id === 'ct-3850427'),
  resumenes.map((r) => r.id).join(', '),
);

verificar(
  'extrae bien el ID cuando el slug empieza con números (82026)',
  resumenes.some((r) => r.id === 'ct-3850837'),
  resumenes.map((r) => r.id).join(', '),
);

verificar(
  'detecta 100% remoto por el tooltip del portal',
  resumenes.find((r) => r.id === 'ct-3842827')?.modalidad === 'fully_remote',
  resumenes.find((r) => r.id === 'ct-3842827')?.modalidad ?? 'undefined',
);

verificar(
  'detecta híbrido por el tooltip del portal',
  resumenes.find((r) => r.id === 'ct-3851313')?.modalidad === 'hybrid',
  resumenes.find((r) => r.id === 'ct-3851313')?.modalidad ?? 'undefined',
);

verificar(
  '"algunos días en tu hogar" cuenta como híbrido',
  resumenes.find((r) => r.id === 'ct-3850837')?.modalidad === 'hybrid',
  resumenes.find((r) => r.id === 'ct-3850837')?.modalidad ?? 'undefined',
);

verificar(
  'sin tooltip de modalidad queda indefinida',
  resumenes.find((r) => r.id === 'ct-3850427')?.modalidad === undefined,
);

verificar(
  'arma la URL completa',
  resumenes[0]?.url === 'https://www.chiletrabajos.cl/trabajo/desarrollador-fullstack-3842827',
  resumenes[0]?.url ?? '',
);

// ── Detalle ────────────────────────────────────────────────────────
const oferta = construirOferta(
  { id: 'ct-3610115', url: 'https://www.chiletrabajos.cl/trabajo/x-3610115', modalidad: 'fully_remote' },
  HTML_DETALLE,
);

verificar('lee el título', oferta.titulo === 'Programador Junior Fullstack', oferta.titulo);
verificar('lee la empresa', oferta.empresa === 'Consistor Chile', oferta.empresa);
verificar('lee la ciudad', oferta.ubicacion === 'La Serena', oferta.ubicacion ?? '');
verificar('lee la fecha', oferta.publicadaEn?.startsWith('2026-06-24') === true, oferta.publicadaEn ?? '');
verificar(
  'acota la descripción entre los marcadores',
  oferta.descripcion.includes('1 año de experiencia') &&
    !oferta.descripcion.includes('Comparte por redes'),
  oferta.descripcion.slice(0, 120),
);
verificar('elimina los scripts', !oferta.descripcion.includes('var x'), '');

// ── Modalidad aislada ──────────────────────────────────────────────
verificar(
  'ante tooltips contradictorios gana fully_remote',
  detectarModalidad(
    'title="Se trabaja en modalidad híbrida" title="No es necesario ir a la oficina"',
  ) === 'fully_remote',
);

console.log(`\n${ok}/${ok + fallos} verificaciones correctas${fallos > 0 ? ` — ${fallos} fallando` : ''}`);
process.exit(fallos > 0 ? 1 : 0);