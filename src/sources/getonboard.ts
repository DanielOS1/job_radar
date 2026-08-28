import type { Oferta } from '../types.js';
import { aTextoPlano } from '../utils/texto.js';
import { config } from '../config.js';

/**
 * Adaptador de fuente: GetOnBoard (getonbrd.com).
 *
 * Qué hace: consulta la API pública v0 (sin autenticación) y traduce cada
 * resultado al contrato `Oferta`.
 *
 * Notas clave:
 * - El parseo es defensivo: todos los campos crudos se tratan como
 *   opcionales, porque el JSON de la API puede cambiar sin aviso.
 * - `npm run dump:gob` sirve para inspeccionar la respuesta cruda cuando
 *   algo no calce (nombres de campos, categorías nuevas).
 * - Doc oficial de la API: https://www.getonbrd.com/api-doc.html
 */

const BASE = 'https://www.getonbrd.com/api/v0';

/**
 * Categorías que nos interesan.
 * Corre `npm run dump:gob` para ver la lista real de slugs disponibles
 * antes de agregar más (los slugs no siempre son los obvios).
 */
const CATEGORIAS = ['programming'];

const USER_AGENT = 'job-radar/1.0 (proyecto personal de búsqueda de empleo)';

interface RespuestaGob {
  data?: unknown[];
}

export async function obtenerOfertasGetOnBoard(): Promise<Oferta[]> {
  const ofertas: Oferta[] = [];

  for (const categoria of CATEGORIAS) {
    const url =
      `${BASE}/categories/${categoria}/jobs` +
      `?per_page=${config.gobPerPage}&page=1&expand[]=company`;

    try {
      const res = await fetch(url, {
        headers: { Accept: 'application/json', 'User-Agent': USER_AGENT },
      });

      if (!res.ok) {
        console.warn(`  ⚠️  GetOnBoard ${categoria}: HTTP ${res.status}`);
        continue;
      }

      const json = (await res.json()) as RespuestaGob;
      const items = Array.isArray(json.data) ? json.data : [];

      for (const item of items) {
        const oferta = normalizarOferta(item);
        if (oferta) ofertas.push(oferta);
      }

      console.log(`  · GetOnBoard/${categoria}: ${items.length} ofertas obtenidas`);
    } catch (error) {
      console.warn(`  ⚠️  Error consultando GetOnBoard/${categoria}:`, error);
    }

    // Cortesía con el servidor entre categorías.
    await esperar(1000);
  }

  return deduplicarPorId(ofertas);
}

/** Traduce un item crudo de la API al contrato `Oferta`. */
function normalizarOferta(item: unknown): Oferta | null {
  if (!esObjeto(item)) return null;

  const id = str(item.id);
  const attrs = esObjeto(item.attributes) ? item.attributes : {};
  if (!id) return null;

  const titulo = str(attrs.title) ?? 'Sin título';

  // La descripción viene repartida en varios campos; los concatenamos todos.
  const descripcion = aTextoPlano(
    [attrs.description, attrs.functions, attrs.desirable, attrs.benefits]
      .map((c) => str(c) ?? '')
      .filter(Boolean)
      .join('\n\n'),
  );

  return {
    id: `gob-${id}`,
    fuente: 'getonboard',
    titulo,
    empresa: extraerEmpresa(attrs) ?? 'Empresa no informada',
    url: str(attrs.url) ?? `https://www.getonbrd.com/jobs/${id}`,
    descripcion,
    publicadaEn: fechaIso(attrs.published_at),
    modalidadDeclarada: extraerRelacion(attrs.remote_modality) ?? str(attrs.modality),
    seniorityDeclarado: extraerRelacion(attrs.seniority),
    zonaRemota: extraerRelacion(attrs.remote_zone) ?? extraerRelacion(attrs.remote_zone_name),
    ubicacion: [str(attrs.city), str(attrs.country)].filter(Boolean).join(', ') || undefined,
  };
}

/** La empresa puede venir expandida, colapsada o como string suelto. */
function extraerEmpresa(attrs: Record<string, unknown>): string | undefined {
  const company = attrs.company;
  if (typeof company === 'string') return company;
  if (esObjeto(company)) {
    const data = esObjeto(company.data) ? company.data : company;
    const compAttrs = esObjeto(data.attributes) ? data.attributes : data;
    const nombre = str(compAttrs.name);
    if (nombre) return nombre;
  }
  return str(attrs.company_name);
}

/**
 * Campos como `seniority` o `remote_modality` pueden venir como string
 * ("junior"), como número (2) o como relación ({ data: { id: 2 } }).
 * Cubrimos todos los casos: si el id es numérico, lo pasamos a string.
 */
function extraerRelacion(valor: unknown): string | undefined {
  if (typeof valor === 'string') return valor.trim() || undefined;
  if (typeof valor === 'number') return String(valor);
  if (esObjeto(valor)) {
    const data = esObjeto(valor.data) ? valor.data : valor;
    const attrs = esObjeto(data.attributes) ? data.attributes : {};
    return primitivo(data.id) ?? primitivo(data.name) ?? primitivo(attrs.name) ?? primitivo(attrs.id);
  }
  return undefined;
}

/** Acepta string o número y devuelve siempre string (o undefined). */
function primitivo(v: unknown): string | undefined {
  if (typeof v === 'string' && v.trim() !== '') return v.trim();
  if (typeof v === 'number') return String(v);
  return undefined;
}

function fechaIso(valor: unknown): string | undefined {
  if (typeof valor === 'number') return new Date(valor * 1000).toISOString();
  if (typeof valor === 'string') {
    const d = new Date(valor);
    return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
  }
  return undefined;
}

function deduplicarPorId(ofertas: Oferta[]): Oferta[] {
  const mapa = new Map<string, Oferta>();
  for (const o of ofertas) mapa.set(o.id, o);
  return [...mapa.values()];
}

function esObjeto(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function str(v: unknown): string | undefined {
  return typeof v === 'string' && v.trim() !== '' ? v : undefined;
}

function esperar(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}