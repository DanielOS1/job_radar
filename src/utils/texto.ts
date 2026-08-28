/**
 * Utilidades de texto compartidas por fuentes, clasificador y notificador.
 *
 * Qué hace: convierte HTML a texto plano, normaliza para comparar con
 * regex (sin tildes, minúsculas), recorta para mensajes de Telegram y
 * escapa HTML para el parse_mode de la Bot API.
 *
 * Notas clave:
 * - `normalizar()` es la que usa el clasificador: por eso las regex en
 *   `rules.ts` nunca necesitan lidiar con tildes o mayúsculas.
 */

/** Convierte HTML/markdown a texto plano legible (suficiente para clasificar). */
export function aTextoPlano(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6])>/gi, '\n')
    .replace(/<li[^>]*>/gi, '- ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Normaliza para comparar con reglas: minúsculas, sin tildes, sin puntuación rara.
 * Así "Híbrido", "HIBRIDO" y "hibrido" son la misma cosa.
 */
export function normalizar(texto: string): string {
  return texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

/** Corta un texto para mostrarlo en el mensaje de Telegram. */
export function recortar(texto: string, largo: number): string {
  const limpio = texto.replace(/\s+/g, ' ').trim();
  return limpio.length <= largo ? limpio : `${limpio.slice(0, largo - 1)}…`;
}

/** Escapa caracteres reservados de HTML para el parse_mode de Telegram. */
export function escaparHtml(texto: string): string {
  return texto.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
