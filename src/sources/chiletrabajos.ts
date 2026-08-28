import * as cheerio from 'cheerio';
import type { Oferta } from '../types.js';
import { aTextoPlano } from '../utils/texto.js';

/**
 * Adaptador de fuente: Chiletrabajos (chiletrabajos.cl), vía scraping.
 *
 * Qué hace: lee los listados de la categoría "informática", identifica
 * ofertas nuevas y entra solo a esas para extraer el detalle completo.
 *
 * Notas clave:
 * - El sitio es server-rendered (no requiere headless browser) y no exige
 *   login para leer; cada oferta trae su ID al final de la URL.
 * - Estrategia en dos etapas para ser buen ciudadano con el servidor:
 *   listado (barato, todo el mundo) primero, detalle solo de lo que no
 *   está en `seen.json`.
 * - El parseo depende de la forma de las URLs y de textos de tooltips, no
 *   de clases CSS, porque esas cambian con cualquier rediseño.
 * - `npm run probe:ct` valida contra el sitio real; `npm run test:ct`
 *   valida contra un fixture HTML fijo.
 */

const BASE = 'https://www.chiletrabajos.cl';

/** Páginas de listado a revisar (offset de 30 en 30). */
const LISTADOS = ['/trabajos/informatica', '/trabajos/informatica/30'];

const USER_AGENT =
  'job-radar/1.0 (proyecto personal de búsqueda de empleo; contacto vía GitHub)';

/** Pausa entre requests: no queremos molestar al servidor. */
const PAUSA_MS = 1500;

/**
 * Tooltips estandarizados de Chiletrabajos → modalidad normalizada.
 * Usamos los mismos valores que GetOnBoard para que el clasificador
 * funcione igual con ambas fuentes, sin ramas especiales.
 */
const PERKS_MODALIDAD: Array<[RegExp, string]> = [
  [/no es necesario ir a la oficina/i, 'fully_remote'],
  [/modalidad h[ií]brida/i, 'hybrid'],
  [/trabaja algunos d[ií]as en tu hogar/i, 'hybrid'],
];

export async function obtenerOfertasChiletrabajos(
  vistos: Set<string> = new Set(),
): Promise<Oferta[]> {
  const resumenes = new Map<string, ResumenListado>();

  // ── Etapa 1: listados ──────────────────────────────────────────────
  for (const ruta of LISTADOS) {
    try {
      const html = await descargar(`${BASE}${ruta}`);
      for (const r of extraerDelListado(html)) {
        if (!resumenes.has(r.id)) resumenes.set(r.id, r);
      }
      console.log(`  · Chiletrabajos${ruta}: ${resumenes.size} ofertas acumuladas`);
    } catch (error) {
      console.warn(`  ⚠️  Error en listado ${ruta}:`, error);
    }
    await esperar(PAUSA_MS);
  }

  // ── Etapa 2: detalle ───────────────────────────────────────────────
  // Sólo entramos a las ofertas que NO conocemos. Esto es lo que hace
  // sostenible el scraper: tras la primera corrida son 2 o 3 requests, no 60.
  const nuevas = [...resumenes.values()].filter((r) => !vistos.has(r.id));
  const omitidas = resumenes.size - nuevas.length;
  if (omitidas > 0) {
    console.log(`  · Chiletrabajos: ${omitidas} ya conocidas, se omiten`);
  }
  console.log(`  · Chiletrabajos: leyendo detalle de ${nuevas.length} ofertas nuevas`);

  const ofertas: Oferta[] = [];
  for (const resumen of nuevas) {
    try {
      const html = await descargar(resumen.url);
      ofertas.push(construirOferta(resumen, html));
    } catch (error) {
      console.warn(`  ⚠️  No se pudo leer ${resumen.url}:`, error);
    }
    await esperar(PAUSA_MS);
  }

  return ofertas;
}

interface ResumenListado {
  id: string;
  url: string;
  modalidad?: string;
}

/**
 * Extrae del HTML del listado los IDs y la modalidad de cada aviso.
 *
 * No dependemos de clases CSS (que cambian con cualquier rediseño), sino de
 * la forma de las URLs y de los textos de los tooltips, que son mucho más
 * estables. A cambio, trabajamos con el HTML crudo por regex.
 */
export function extraerDelListado(html: string): ResumenListado[] {
  // El cuantificador lazy en el slug es deliberado: con uno goloso, una URL
  // como "...-angular-17-3850427" se partía mal y el ID salía truncado.
  const regex = /\/trabajo\/([a-z0-9-]+?)-(\d{4,})(?![\d])/gi;
  const apariciones: Array<{ id: string; slug: string; indice: number }> = [];

  let m: RegExpExecArray | null;
  while ((m = regex.exec(html)) !== null) {
    apariciones.push({ id: m[2]!, slug: m[1]!, indice: m.index });
  }

  // Cada aviso repite su propio enlace (título, "Guardar", "Compartir"),
  // así que agrupamos por ID y nos quedamos con el primer y último índice.
  const porId = new Map<string, { slug: string; desde: number; hasta: number }>();
  for (const a of apariciones) {
    const previo = porId.get(a.id);
    if (previo) previo.hasta = a.indice;
    else porId.set(a.id, { slug: a.slug, desde: a.indice, hasta: a.indice });
  }

  const ids = [...porId.keys()];
  return ids.map((id, i) => {
    const actual = porId.get(id)!;
    const siguiente = i + 1 < ids.length ? porId.get(ids[i + 1]!)! : undefined;
    // Segmento de HTML que corresponde a este aviso.
    const segmento = html.slice(actual.desde, siguiente ? siguiente.desde : actual.hasta + 2000);

    return {
      id: `ct-${id}`,
      url: `${BASE}/trabajo/${actual.slug}-${id}`,
      modalidad: detectarModalidad(segmento),
    };
  });
}

/**
 * Traduce los tooltips del portal a una modalidad normalizada.
 * Si aparecen señales contradictorias, gana "fully_remote": es la más
 * específica, y si el texto del aviso la desmiente el clasificador lo
 * detectará igual (el texto siempre le gana a la metadata).
 */
export function detectarModalidad(segmentoHtml: string): string | undefined {
  const encontradas = PERKS_MODALIDAD.filter(([re]) => re.test(segmentoHtml)).map(([, v]) => v);
  if (encontradas.includes('fully_remote')) return 'fully_remote';
  if (encontradas.includes('hybrid')) return 'hybrid';
  return undefined;
}

/** Arma la Oferta a partir del HTML de la página de detalle. */
export function construirOferta(resumen: ResumenListado, html: string): Oferta {
  const $ = cheerio.load(html);

  const titulo =
    limpiar($('h1').first().text()) ||
    limpiar($('meta[property="og:title"]').attr('content') ?? '') ||
    'Sin título';

  return {
    id: resumen.id,
    fuente: 'chiletrabajos',
    titulo: titulo.replace(/\s*\|\s*Chiletrabajos.*$/i, ''),
    empresa: extraerEmpresa(html) ?? 'Empresa no informada',
    url: resumen.url,
    descripcion: extraerDescripcion($, html),
    publicadaEn: extraerFecha(html),
    modalidadDeclarada: resumen.modalidad,
    ubicacion: extraerCiudad(html),
  };
}

/**
 * La descripción se acota por MARCADORES DE TEXTO, no por selectores CSS.
 * Los encabezados del portal ("Descripción oferta de trabajo" / "Comparte por
 * redes sociales") sobreviven a los rediseños mucho mejor que un `.class`.
 */
function extraerDescripcion($: cheerio.CheerioAPI, html: string): string {
  $('script, style, nav, footer').remove();
  const textoPagina = aTextoPlano($('body').text() || html);

  const inicio = textoPagina.search(/descripci[oó]n oferta de trabajo/i);
  const fin = textoPagina.search(/comparte por redes sociales|estad[ií]sticas del anuncio/i);

  if (inicio !== -1 && fin !== -1 && fin > inicio) {
    return limpiarEncabezado(textoPagina.slice(inicio, fin));
  }

  // Fallbacks en orden de preferencia.
  const metaDesc = $('meta[property="og:description"]').attr('content');
  if (inicio !== -1) return limpiarEncabezado(textoPagina.slice(inicio, inicio + 4000));
  if (metaDesc) return `${metaDesc}\n\n${textoPagina.slice(0, 3000)}`;
  return textoPagina.slice(0, 4000);
}

/**
 * Quita el encabezado del portal que queda pegado al inicio
 * ("Descripción oferta de trabajo hoy Full-time Sueldo base ...").
 * No aporta al clasificador y ensucia el mensaje de Telegram.
 */
function limpiarEncabezado(texto: string): string {
  return texto
    .replace(/^\s*descripci[oó]n oferta de trabajo\s*/i, '')
    .replace(/^\s*(hoy|ayer|hace [^.]{0,20}|m[aá]s de \d+ d[ií]as)\s*/i, '')
    .replace(/^\s*(sueldo base[^\n]{0,60}|\$?[\d.]+\s*(imponible)?[.\s]*)/i, '')
    .replace(/^\s*(full-time|part-time|plazo fijo|indefinido)\s*/i, '')
    .trim();
}

/** La empresa aparece como enlace de búsqueda: /encuentra-un-empleo?8=Nombre+Empresa */
function extraerEmpresa(html: string): string | undefined {
  const m = /encuentra-un-empleo\?8=([^"&'\s]+)/i.exec(html);
  if (!m?.[1]) return undefined;
  try {
    return decodeURIComponent(m[1].replace(/\+/g, ' ')).trim();
  } catch {
    return m[1].replace(/\+/g, ' ');
  }
}

/** La ciudad aparece como /ciudad/la-serena.html */
function extraerCiudad(html: string): string | undefined {
  const m = /\/ciudad\/([a-z-]+)\.html/i.exec(html);
  if (!m?.[1]) return undefined;
  return m[1]
    .split('-')
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join(' ');
}

/** La fecha viene como "2026-06-10 16:07:46" en el bloque de datos. */
function extraerFecha(html: string): string | undefined {
  const m = /(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})/.exec(html);
  if (!m) return undefined;
  const d = new Date(`${m[1]}T${m[2]}`);
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
}

async function descargar(url: string): Promise<string> {
  const res = await fetch(url, {
    headers: {
      'User-Agent': USER_AGENT,
      Accept: 'text/html,application/xhtml+xml',
      'Accept-Language': 'es-CL,es;q=0.9',
    },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} en ${url}`);
  return res.text();
}

function limpiar(texto: string): string {
  return texto.replace(/\s+/g, ' ').trim();
}

function esperar(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}