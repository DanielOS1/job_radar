import { config } from '../config.js';
import type { OfertaClasificada } from '../types.js';
import { escaparHtml, recortar } from '../utils/texto.js';

/**
 * Notificador vía Telegram Bot API.
 *
 * Qué hace: arma y envía el mensaje de cada oferta clasificada. No usa SDK:
 * un POST directo a `api.telegram.org` alcanza.
 *
 * Notas clave:
 * - En DRY_RUN no envía nada: imprime el mensaje en consola (sin las
 *   etiquetas HTML) para poder revisarlo antes de activar el bot real.
 * - El llamador (`index.ts`) es responsable de espaciar los envíos para
 *   respetar el rate limit de Telegram.
 */

const API = 'https://api.telegram.org';

export async function notificar(item: OfertaClasificada): Promise<void> {
  const mensaje = construirMensaje(item);

  if (config.dryRun) {
    console.log('\n--- DRY RUN (no se envía a Telegram) ---');
    console.log(mensaje.replace(/<[^>]+>/g, ''));
    return;
  }

  const res = await fetch(`${API}/bot${config.telegram.botToken}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: config.telegram.chatId,
      text: mensaje,
      parse_mode: 'HTML',
      disable_web_page_preview: false,
    }),
  });

  if (!res.ok) {
    const detalle = await res.text();
    throw new Error(`Telegram respondió ${res.status}: ${detalle}`);
  }
}

export async function notificarResumen(texto: string): Promise<void> {
  if (config.dryRun) {
    console.log(`\n[resumen] ${texto}`);
    return;
  }
  await fetch(`${API}/bot${config.telegram.botToken}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: config.telegram.chatId,
      text: texto,
      parse_mode: 'HTML',
      disable_web_page_preview: true,
    }),
  });
}

function construirMensaje({ oferta, clasificacion }: OfertaClasificada): string {
  const encabezado =
    clasificacion.veredicto === 'aprobada'
      ? '✅ <b>Oferta 100% remota junior</b>'
      : '🟡 <b>Posible match — revisar</b>';

  const lineas = [
    encabezado,
    '',
    `<b>${escaparHtml(oferta.titulo)}</b>`,
    `🏢 ${escaparHtml(oferta.empresa)}`,
    oferta.ubicacion ? `📍 ${escaparHtml(oferta.ubicacion)}` : '',
    `🔎 Fuente: ${oferta.fuente}`,
    '',
    ...clasificacion.razones.map((r) => escaparHtml(r)),
    '',
    `<i>${escaparHtml(recortar(oferta.descripcion, 300))}</i>`,
    '',
    oferta.url,
  ];

  return lineas.filter((l) => l !== '').join('\n');
}
