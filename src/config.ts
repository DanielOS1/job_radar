import 'dotenv/config';

/**
 * Punto único de lectura de variables de entorno.
 *
 * Qué hace: centraliza configuración y valores por defecto; valida que
 * existan las credenciales de Telegram antes de correr (salvo en DRY_RUN).
 *
 * Notas clave:
 * - En local viene de `.env`; en GitHub Actions, de los Secrets del repo.
 * - Ningún otro archivo debería leer `process.env` directamente.
 */

export const config = {
  telegram: {
    botToken: process.env.TELEGRAM_BOT_TOKEN ?? '',
    chatId: process.env.TELEGRAM_CHAT_ID ?? '',
  },
  /** Si es true, no envía nada a Telegram: solo imprime en consola. */
  dryRun: process.env.DRY_RUN === 'true',
  /** Cuántas ofertas pedir por página a GetOnBoard */
  gobPerPage: Number(process.env.GOB_PER_PAGE ?? 50),
  /** En la primera corrida el seen.json está vacío: evita 200 mensajes de golpe. */
  maxNotificacionesPorCorrida: Number(process.env.MAX_NOTIFICACIONES ?? 10),
  rutas: {
    seen: 'data/seen.json',
    historial: 'data/historial.csv',
  },
} as const;

export function validarConfig(): void {
  if (config.dryRun) return;
  const faltantes: string[] = [];
  if (!config.telegram.botToken) faltantes.push('TELEGRAM_BOT_TOKEN');
  if (!config.telegram.chatId) faltantes.push('TELEGRAM_CHAT_ID');
  if (faltantes.length > 0) {
    throw new Error(
      `Faltan variables de entorno: ${faltantes.join(', ')}. ` +
        'Créalas en .env (local) o en Settings → Secrets (GitHub Actions), ' +
        'o corre con DRY_RUN=true para probar sin notificar.',
    );
  }
}
