import { config, validarConfig } from './config.js';
import { obtenerOfertasGetOnBoard } from './sources/getonboard.js';
import { obtenerOfertasChiletrabajos } from './sources/chiletrabajos.js';
import { clasificarConReglas } from './classifier/rules.js';
import { cargarVistos, guardarVistos, registrarEnHistorial } from './storage/seen.js';
import { notificar, notificarResumen } from './notify/telegram.js';
import type { Oferta, OfertaClasificada } from './types.js';

/**
 * Punto de entrada del proyecto.
 *
 * Qué hace: orquesta el flujo completo en un solo paso — obtener ofertas,
 * deduplicar contra lo ya visto, clasificar, registrar en el histórico y
 * notificar por Telegram.
 *
 * Notas clave:
 * - No hay servidor ni proceso persistente: corre una vez y termina
 *   (pensado para cron / GitHub Actions).
 * - En DRY_RUN no se escribe seen.json ni historial.csv, para que una
 *   corrida de prueba no ensucie el estado real.
 * - La primera corrida (seen.json vacío) no notifica todo de golpe: solo
 *   avisa que el radar quedó activo.
 */
async function main(): Promise<void> {
  const inicio = Date.now();
  validarConfig();

  console.log(`\n🛰️  Job Radar — ${new Date().toLocaleString('es-CL')}`);
  if (config.dryRun) console.log('   (modo DRY_RUN: no se envía nada a Telegram)\n');

  // 1. Cargar lo ya visto ANTES de consultar: así el scraper de
  //    Chiletrabajos se salta el detalle de las ofertas que ya conoce.
  const vistos = await cargarVistos();

  // 2. Obtener ofertas de todas las fuentes.
  console.log('📥 Obteniendo ofertas...');
  const fuentes = [obtenerOfertasGetOnBoard(), obtenerOfertasChiletrabajos(vistos)];
  const resultados = await Promise.allSettled(fuentes);

  const ofertas: Oferta[] = [];
  for (const r of resultados) {
    if (r.status === 'fulfilled') ofertas.push(...r.value);
    else console.warn('  ⚠️  Una fuente falló:', r.reason);
  }
  console.log(`   Total obtenidas: ${ofertas.length}`);

  // 3. Deduplicar contra lo ya visto.
  const esPrimeraCorrida = vistos.size === 0;
  const nuevas = ofertas.filter((o) => !vistos.has(o.id));
  console.log(`   Nuevas (no vistas antes): ${nuevas.length}`);

  if (nuevas.length === 0) {
    console.log('\n✨ Nada nuevo. Fin.\n');
    return;
  }

  // 3. Clasificar.
  const clasificadas: OfertaClasificada[] = nuevas.map((oferta) => ({
    oferta,
    clasificacion: clasificarConReglas(oferta),
  }));

  const aprobadas = clasificadas.filter((c) => c.clasificacion.veredicto === 'aprobada');
  const ambiguas = clasificadas.filter((c) => c.clasificacion.veredicto === 'ambigua');
  const descartadas = clasificadas.filter((c) => c.clasificacion.veredicto === 'descartada');

  console.log(
    `\n📊 Resultado: ${aprobadas.length} aprobadas · ${ambiguas.length} ambiguas · ${descartadas.length} descartadas`,
  );

  // 4. Registrar TODO en el histórico (incluso lo descartado, para auditar el filtro).
  if (!config.dryRun) await registrarEnHistorial(clasificadas);

  // 5. Notificar. Aprobadas primero, luego ambiguas, con tope por corrida.
  const aNotificar = [...aprobadas, ...ambiguas].slice(0, config.maxNotificacionesPorCorrida);
  const omitidas = aprobadas.length + ambiguas.length - aNotificar.length;

  if (esPrimeraCorrida) {
    await notificarResumen(
      `🛰️ <b>Job Radar activado</b>\nPrimera corrida: ${ofertas.length} ofertas analizadas. ` +
        `Desde ahora sólo avisaré de las nuevas.`,
    );
  }

  for (const item of aNotificar) {
    try {
      await notificar(item);
      await esperar(400); // Telegram limita ~30 mensajes/segundo; vamos con calma.
    } catch (error) {
      console.warn(`  ⚠️  No se pudo notificar "${item.oferta.titulo}":`, error);
    }
  }

  if (omitidas > 0) {
    await notificarResumen(
      `ℹ️ Había ${omitidas} coincidencias más en esta corrida. Revisa data/historial.csv.`,
    );
  }

  // 6. Marcar todas las nuevas como vistas (incluidas las descartadas: no
  //    queremos volver a procesarlas nunca).
  //    En dry run NO persistimos: una corrida de prueba no debe consumir
  //    alertas reales ni ensuciar el histórico.
  if (config.dryRun) {
    console.log('\n💤 Dry run: no se guarda seen.json ni historial.csv.');
  } else {
    for (const o of nuevas) vistos.add(o.id);
    await guardarVistos(vistos);
  }

  console.log(
    `\n✅ Listo en ${((Date.now() - inicio) / 1000).toFixed(1)}s. ` +
      `Notificadas: ${aNotificar.length}\n`,
  );
}

function esperar(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

main().catch((error) => {
  console.error('\n💥 Error fatal:', error);
  process.exit(1);
});