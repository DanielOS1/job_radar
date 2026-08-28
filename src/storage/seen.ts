import { readFile, writeFile, mkdir, appendFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname } from 'node:path';
import { config } from '../config.js';
import type { OfertaClasificada } from '../types.js';

/**
 * Persistencia en archivos planos (JSON + CSV) dentro del propio repo.
 *
 * Qué hace: guarda qué IDs ya se procesaron (`seen.json`, dedupe) y un
 * histórico completo de todo lo clasificado, incluso lo descartado
 * (`historial.csv`, para auditar el filtro).
 *
 * Notas clave:
 * - La VM de GitHub Actions es efímera: el workflow commitea `data/` de
 *   vuelta al repo al terminar. El repo ES la base de datos.
 * - `seen.json` se acota a los últimos 5.000 IDs para no crecer indefinidamente.
 * - Si el volumen crece, migrar a Postgres (Neon) es el paso natural, sin
 *   tocar el resto del pipeline.
 */

interface ArchivoSeen {
  actualizadoEn: string;
  ids: string[];
}

export async function cargarVistos(): Promise<Set<string>> {
  if (!existsSync(config.rutas.seen)) return new Set();
  try {
    const crudo = await readFile(config.rutas.seen, 'utf8');
    const json = JSON.parse(crudo) as ArchivoSeen;
    return new Set(Array.isArray(json.ids) ? json.ids : []);
  } catch (error) {
    console.warn('⚠️  No se pudo leer seen.json, se parte de cero:', error);
    return new Set();
  }
}

export async function guardarVistos(ids: Set<string>): Promise<void> {
  await asegurarCarpeta(config.rutas.seen);
  // Cota simple: nos quedamos con los últimos 5.000 IDs.
  const lista = [...ids].slice(-5000);
  const contenido: ArchivoSeen = {
    actualizadoEn: new Date().toISOString(),
    ids: lista,
  };
  await writeFile(config.rutas.seen, `${JSON.stringify(contenido, null, 2)}\n`, 'utf8');
}

/** Agrega una línea al historial CSV (abrible en Excel o Google Sheets). */
export async function registrarEnHistorial(items: OfertaClasificada[]): Promise<void> {
  if (items.length === 0) return;
  await asegurarCarpeta(config.rutas.historial);

  if (!existsSync(config.rutas.historial)) {
    await writeFile(
      config.rutas.historial,
      'detectada_en,fuente,veredicto,titulo,empresa,ubicacion,url,razones\n',
      'utf8',
    );
  }

  const filas = items.map(({ oferta, clasificacion }) =>
    [
      new Date().toISOString(),
      oferta.fuente,
      clasificacion.veredicto,
      oferta.titulo,
      oferta.empresa,
      oferta.ubicacion ?? '',
      oferta.url,
      clasificacion.razones.join(' | '),
    ]
      .map(celdaCsv)
      .join(','),
  );

  await appendFile(config.rutas.historial, `${filas.join('\n')}\n`, 'utf8');
}

function celdaCsv(valor: string): string {
  const limpio = valor.replace(/\r?\n/g, ' ').trim();
  return `"${limpio.replace(/"/g, '""')}"`;
}

async function asegurarCarpeta(ruta: string): Promise<void> {
  await mkdir(dirname(ruta), { recursive: true });
}
