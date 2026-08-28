import type { Clasificacion, Oferta } from '../types.js';
import { normalizar } from '../utils/texto.js';

/**
 * Clasificador por reglas (capa 1 del embudo de decisión).
 *
 * Qué hace: decide si una oferta es aprobada, ambigua o descartada,
 * cruzando el texto completo del aviso con la metadata que entrega el portal.
 *
 * Notas clave:
 * - Solo descarta con evidencia dura (híbrido explícito, días presenciales,
 *   "senior" en el título, más de 2 años de experiencia). Ante la duda, el
 *   veredicto es "ambigua", nunca "descartada".
 * - Las ambiguas se notifican igual, marcadas como "revisar": un falso
 *   positivo cuesta 30 segundos de lectura; un falso negativo cuesta una
 *   oportunidad de trabajo.
 * - El texto del aviso manda sobre la metadata del portal (un portal puede
 *   marcar "fully_remote" una oferta que en el texto pide días presenciales).
 * - Próximo paso: resolver las ambiguas con Claude Haiku en vez de dejarlas
 *   a criterio manual.
 */

/** Evidencia dura de híbrido/presencial: descarta de inmediato. */
const HIBRIDO_DURO: Array<[string, RegExp]> = [
  ['modalidad híbrida', /\bhibrid[oa]s?\b/],
  ['modalidad mixta', /\bmodalidad (mixta|combinada)\b/],
  ['días presenciales', /\d\s*(dias?|veces?)\s*(a la semana|por semana|semanales)?\s*(de forma\s*)?(presencial|en (la )?oficina)/],
  ['días en oficina', /(presencial|en (la )?oficina)\s*\d\s*(dias?|veces?)/],
  // El lookbehind evita falsos positivos con negaciones:
  // "NO es necesario asistir a oficina" no debe leerse como híbrido.
  [
    'asistencia a oficina',
    /(?<!\b(?:no|sin|nunca|jamas)\b[^.]{0,40})(asistir|acudir|concurrir)\s+(a\s+)?(la\s+)?oficina/,
  ],
  ['trabajo presencial', /(trabajo|modalidad|puesto|cargo)\s+(100%\s*)?presencial/],
  ['semipresencial', /\bsemi[-\s]?presencial\b/],
];

/** Señales suaves: no descartan, pero encienden la alerta de ambigüedad. */
const HIBRIDO_SUAVE: Array<[string, RegExp]> = [
  ['menciona "presencial"', /\bpresencial(es|mente)?\b/],
  ['menciona oficina', /\boficina\b/],
  ['menciona on-site', /\bon[-\s]?site\b/],
  ['pide residir en una ciudad', /(residir|vivir|radicad[oa])\s+en\s+(santiago|la ciudad|region metropolitana)/],
];

/** Evidencia fuerte de 100% remoto. */
const REMOTO_FUERTE: Array<[string, RegExp]> = [
  ['dice 100% remoto', /\b(100\s*%|100)\s*(de\s*)?remot[oa]/],
  ['dice totalmente remoto', /\b(totalmente|completamente|full|fully|enteramente)\s*remot[eo]/],
  ['dice full remote', /\bfull[-\s]?remote\b/],
  ['dice remote first', /\bremote[-\s]?first\b/],
  ['remoto desde cualquier lugar', /remot[oa][^.]{0,40}(desde cualquier|cualquier parte|cualquier lugar|cualquier region|anywhere)/],
  ['teletrabajo permanente', /teletrabajo\s+(permanente|total|100)/],
  ['sin asistencia a oficina', /(sin|no)\s+(necesidad de\s+)?(asistir|ir)\s+a\s+(la\s+)?oficina/],
];

/** Señales de seniority alto. */
const SENIOR: Array<[string, RegExp]> = [
  // El lookbehind evita que "Semi Senior" caiga como "senior".
  ['título dice senior', /(?<!semi[-\s])\bsenior\b|\bsr\.?\b/],
  ['rol de liderazgo', /\b(lead|líder|lider|jefe|arquitect[oa]|head of|manager)\b/],
  ['nivel experto', /\bexpert[oa]?\b|\bstaff engineer\b|\bprincipal\b/],
];

/** Señales de perfil junior. */
const JUNIOR: Array<[string, RegExp]> = [
  ['dice junior', /\bjunior\b|\bjr\.?\b/],
  ['dice trainee', /\btrainee\b/],
  ['sin experiencia previa', /(sin|no requiere|no se requiere)\s+experiencia/],
  ['recién egresado', /(recien|reci\u00e9n)\s+(egresad|titulad|graduad)/],
  ['primer empleo', /(primer|primera)\s+(empleo|trabajo|experiencia laboral)/],
  ['entry level', /\bentry[-\s]?level\b/],
  ['abierto a estudiantes', /\b(estudiante|practicante|egresad[oa])\b/],
];

/**
 * Modalidades declaradas por el portal.
 *
 * FUERTE = el portal distingue explícitamente remoto total de híbrido
 * (GetOnBoard lo hace bien), así que vale como evidencia por sí sola.
 *
 * remote_local también es 100% remoto: la diferencia es que exige residir en
 * cierta zona (ver `zonaRemota`). No es híbrido, así que cuenta como fuerte,
 * pero revisamos que la zona te incluya.
 *
 * DÉBIL = ambiguo ("remote" a secas puede terminar siendo híbrido).
 */
// Valores reales confirmados en la API de GetOnBoard.
// Se comparan por IGUALDAD EXACTA: 'no_remote' contiene 'remote' y con
// includes() se leía como remota. Ese fue un bug real.
const MODALIDAD_REMOTA_FUERTE = ['fully_remote', 'full_remote', 'fully remote'];
const MODALIDAD_REMOTA_LOCAL = ['remote_local', 'remote local'];
const MODALIDAD_REMOTA_DEBIL = ['remote', 'remoto'];
const MODALIDAD_NO_REMOTA = ['hybrid', 'no_remote', 'hibrido', 'presencial', 'temporarily_remote'];

/**
 * Restricción de país detectada en el TEXTO del aviso.
 * `remote_zone` viene null en la API, así que la única pista está en la
 * descripción ("must reside in Mexico", "solo residentes en Argentina").
 */
const RESTRICCION_PAIS =
  /(residir|residencia|residentes?|vivir|ubicad[oa]s?|located|based|reside)\s+(en|in)\s+([a-z ]{3,20})/;

/** Zonas desde las que sí puedes trabajar. Ajusta si cambia tu situación. */
const ZONAS_COMPATIBLES = [
  'chile',
  'latam',
  'latinoamerica',
  'latin america',
  'south america',
  'sudamerica',
  'america',
  'anywhere',
  'worldwide',
  'global',
  'cualquier',
];

/**
 * Ids reales de seniority en GetOnBoard, confirmados cruzando títulos:
 *   1 = sin experiencia · 2 = junior · 3 = semi senior · 4 = senior · 5 = expert
 */
const SENIORITY_OK = ['no-experience', 'no_experience', 'junior', 'intern', 'trainee', '1', '2'];
const SENIORITY_MEDIO = ['semi-senior', 'semi_senior', 'semi senior', 'middle', '3'];
const SENIORITY_ALTO = ['senior', 'expert', 'lead', '4', '5'];

/**
 * Roles que no son de desarrollo de software. Ajusta esta lista a tu perfil:
 * es lo que evita que lleguen consultores SAP, growth marketers o reclutadores.
 */
const FUERA_DE_PERFIL: Array<[string, RegExp]> = [
  ['rol de consultoría ERP/CRM', /\b(sap|salesforce|oracle ebs|dynamics)\b.*\b(consultant|consultor|specialist)\b|\bconsultor\b.*\b(sap|salesforce)\b/],
  ['rol comercial/marketing', /\b(gtm|growth|marketer|marketing|sales|ventas|seo|sdr|account executive|community manager)\b/],
  ['rol de reclutamiento/RRHH', /\b(recruiter|reclutador|talent acquisition|rrhh)\b/],
  ['rol no técnico', /\b(contador|abogad[oa]|asistente administrativ|cajero|reponedor)/],
  // Ruido típico de la categoría "Informática" de Chiletrabajos: mucho
  // soporte en terreno y telecomunicaciones, que no es desarrollo.
  ['soporte/terreno, no desarrollo', /\b(tecnic[oa]|operador|instalador)\b.*\b(soporte|terreno|redes|telecomunicaciones|computacion)\b|\bsoporte (tecnico|informatico) en terreno\b/],
  ['rol de soporte / mesa de ayuda', /mesa de ayuda|help ?desk|soporte (tecnico|nivel \d)|ejecutiv[ao] (de )?soporte/],
  ['telecomunicaciones/infraestructura física', /\btecnico en telecomunicaciones\b|\bcanalizaciones\b/],
];

const MAX_ANIOS_EXPERIENCIA = 2;

export function clasificarConReglas(oferta: Oferta): Clasificacion {
  const texto = normalizar(
    `${oferta.titulo}\n${oferta.descripcion}\n${oferta.ubicacion ?? ''}`,
  );
  const titulo = normalizar(oferta.titulo);
  const modalidad = normalizar(oferta.modalidadDeclarada ?? '');
  const seniority = normalizar(oferta.seniorityDeclarado ?? '');

  const razones: string[] = [];
  let descartar = false;
  let dudas = 0;

  // ── Eje 0: ¿es siquiera un rol de desarrollo? ─────────────────────
  const fueraDePerfil = coincidencias(FUERA_DE_PERFIL, titulo);
  if (fueraDePerfil.length > 0) {
    return {
      veredicto: 'descartada',
      razones: [`❌ ${fueraDePerfil[0]}`],
      decididoPor: 'reglas',
    };
  }

  // ── Eje 1: modalidad ──────────────────────────────────────────────
  const hibridoDuro = coincidencias(HIBRIDO_DURO, texto);
  const remotoFuerte = coincidencias(REMOTO_FUERTE, texto);
  const hibridoSuave = coincidencias(HIBRIDO_SUAVE, texto);

  const portalDiceRemotoTotal = MODALIDAD_REMOTA_FUERTE.includes(modalidad);
  const portalDiceRemotoLocal = MODALIDAD_REMOTA_LOCAL.includes(modalidad);
  const portalDiceRemotoVago = MODALIDAD_REMOTA_DEBIL.includes(modalidad);

  if (MODALIDAD_NO_REMOTA.includes(modalidad)) {
    descartar = true;
    razones.push(`❌ El portal declara modalidad "${oferta.modalidadDeclarada}"`);
  }

  if (hibridoDuro.length > 0) {
    // El TEXTO manda sobre la metadata: si el aviso dice "2 días presencial",
    // da igual que el portal lo haya marcado como fully_remote.
    // Sólo hay contradicción real cuando el propio texto afirma ambas cosas.
    if (remotoFuerte.length > 0) {
      dudas++;
      razones.push(
        `⚠️ Contradicción en el texto: ${remotoFuerte[0]} pero también ${hibridoDuro[0]} → leer`,
      );
    } else {
      descartar = true;
      razones.push(`❌ ${hibridoDuro.join(', ')}`);
      if (portalDiceRemotoTotal) {
        razones.push('   (el portal la marcaba como remota — híbrido camuflado)');
      }
    }
  } else if (remotoFuerte.length > 0) {
    razones.push(`✅ ${remotoFuerte.slice(0, 2).join(', ')}`);
  } else if (portalDiceRemotoTotal) {
    // El portal distingue remoto total de híbrido y el texto no lo contradice.
    razones.push(`✅ El portal la declara ${oferta.modalidadDeclarada} y nada en el texto lo contradice`);
  } else if (portalDiceRemotoLocal) {
    // remote_local ES 100% remoto: sólo exige residir en cierta zona.
    // La API no entrega la zona (remote_zone viene null), así que la
    // buscamos en el texto y, si no aparece, aprobamos igual con nota.
    const zonaTexto = RESTRICCION_PAIS.exec(texto)?.[3]?.trim();
    const zonaDeclarada = normalizar(oferta.zonaRemota ?? '');
    const zona = zonaDeclarada || zonaTexto || '';

    if (zona === '') {
      razones.push('✅ Remoto total (remote_local) — verifica la zona en el aviso');
    } else if (ZONAS_COMPATIBLES.some((z) => zona.includes(z))) {
      razones.push(`✅ Remoto total, zona "${zona}" te incluye`);
    } else {
      dudas++;
      razones.push(`⚠️ Remoto pero parece exigir residir en "${zona}" → verificar`);
    }
  } else if (portalDiceRemotoVago) {
    dudas++;
    razones.push(`⚠️ El portal dice "${oferta.modalidadDeclarada}", que no distingue híbrido`);
  } else {
    dudas++;
    razones.push('⚠️ No hay evidencia explícita de 100% remoto');
  }

  const hayEvidenciaRemota = remotoFuerte.length > 0 || portalDiceRemotoTotal || portalDiceRemotoLocal;
  if (!descartar && hibridoSuave.length > 0 && !hayEvidenciaRemota) {
    dudas++;
    razones.push(`⚠️ ${hibridoSuave.slice(0, 2).join(', ')}`);
  }

  // ── Eje 2: seniority ──────────────────────────────────────────────
  const aniosPedidos = extraerAniosExperiencia(texto);
  const seniorEnTitulo = coincidencias(SENIOR, titulo);
  const juniorEnTexto = coincidencias(JUNIOR, texto);

  if (SENIORITY_ALTO.includes(seniority)) {
    descartar = true;
    razones.push(`❌ El portal la declara ${etiquetaSeniority(seniority)}`);
  } else if (SENIORITY_MEDIO.includes(seniority)) {
    // Semi senior suele pedir 2-4 años: sobre tu rango, pero no siempre fuera
    // de alcance. Va a revisión en vez de descarte.
    dudas++;
    razones.push('⚠️ El portal la declara semi senior (sobre tu rango, pero a veces aceptan 2 años)');
  }

  if (aniosPedidos !== null && aniosPedidos > MAX_ANIOS_EXPERIENCIA) {
    descartar = true;
    razones.push(`❌ Pide ${aniosPedidos} años de experiencia`);
  }

  if (seniorEnTitulo.length > 0 && juniorEnTexto.length === 0) {
    descartar = true;
    razones.push(`❌ ${seniorEnTitulo[0]}`);
  }

  if (!descartar) {
    if (juniorEnTexto.length > 0) {
      razones.push(`✅ ${juniorEnTexto.slice(0, 2).join(', ')}`);
    } else if (SENIORITY_OK.includes(seniority)) {
      razones.push(`✅ El portal la declara ${etiquetaSeniority(seniority)}`);
    } else if (SENIORITY_MEDIO.includes(seniority)) {
      // Ya se contó la duda más arriba; no repetimos el mensaje.
    } else if (aniosPedidos !== null) {
      razones.push(`✅ Pide ${aniosPedidos} año(s) de experiencia`);
    } else {
      dudas++;
      razones.push('⚠️ No declara nivel de experiencia');
    }
  }

  const veredicto = descartar ? 'descartada' : dudas > 0 ? 'ambigua' : 'aprobada';
  return { veredicto, razones, decididoPor: 'reglas' };
}

/**
 * Busca cuántos años de experiencia se piden, ignorando menciones que no
 * hablan de experiencia (ej. "empresa con 15 años en el mercado").
 * Si hay varias menciones, devuelve la MENOR (el mínimo real de entrada).
 */
export function extraerAniosExperiencia(textoNormalizado: string): number | null {
  const valores: number[] = [];

  // Rango: "2 a 4 años", "1-3 años" → tomamos el piso.
  const rango = /(\d{1,2})\s*(?:a|-|hasta|y)\s*(\d{1,2})\s*an[o]s?/g;
  // Simple: "3 años", "3+ años", "mínimo 3 años", "más de 3 años".
  const simple = /(\d{1,2})\s*\+?\s*an[o]s?/g;

  for (const regex of [rango, simple]) {
    let m: RegExpExecArray | null;
    while ((m = regex.exec(textoNormalizado)) !== null) {
      const contexto = textoNormalizado.slice(
        Math.max(0, m.index - 60),
        m.index + m[0].length + 60,
      );
      if (!/experienc|trayectoria|desempen|ejerciendo|trabajando/.test(contexto)) continue;
      const n = Number(m[1]);
      if (Number.isFinite(n) && n >= 0 && n <= 30) valores.push(n);
    }
  }

  return valores.length > 0 ? Math.min(...valores) : null;
}

/** Traduce el id numérico de GetOnBoard a algo legible en el mensaje. */
function etiquetaSeniority(valor: string): string {
  const mapa: Record<string, string> = {
    '1': 'sin experiencia',
    '2': 'junior',
    '3': 'semi senior',
    '4': 'senior',
    '5': 'expert',
  };
  return mapa[valor] ?? `seniority "${valor}"`;
}

function coincidencias(patrones: Array<[string, RegExp]>, texto: string): string[] {
  return patrones.filter(([, regex]) => regex.test(texto)).map(([etiqueta]) => etiqueta);
}