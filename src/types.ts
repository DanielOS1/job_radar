/**
 * Contrato central del proyecto.
 *
 * Qué hace: define las interfaces que usan todos los módulos (`Oferta`,
 * `Clasificacion`, `OfertaClasificada`). El resto del pipeline (dedupe,
 * clasificador, notificador) no sabe ni le importa de dónde vino la oferta.
 *
 * Notas clave:
 * - Una fuente nueva (LinkedIn, Indeed, etc.) solo necesita devolver
 *   `Oferta[]`; no hay que tocar el resto del pipeline.
 * - `decididoPor: 'reglas' | 'ia'` ya anticipa la capa de IA (Claude Haiku)
 *   planeada para resolver los casos ambiguos.
 */

export type Fuente = 'getonboard' | 'chiletrabajos' | 'manual';

export interface Oferta {
  /** ID único global, con prefijo de fuente: "gob-12345", "ct-8543210" */
  id: string;
  fuente: Fuente;
  titulo: string;
  empresa: string;
  url: string;
  /** Descripción completa en texto plano (sin HTML). Es lo que clasificamos. */
  descripcion: string;
  /** ISO string si la fuente la entrega */
  publicadaEn?: string;
  /** Modalidad declarada por el anunciante (metadata, puede mentir) */
  modalidadDeclarada?: string;
  /** Seniority declarado por el anunciante (metadata, puede mentir) */
  seniorityDeclarado?: string;
  /** Zona geográfica exigida (relevante en modalidad remote_local) */
  zonaRemota?: string;
  ubicacion?: string;
}

export type Veredicto = 'aprobada' | 'descartada' | 'ambigua';

export interface Clasificacion {
  veredicto: Veredicto;
  /** Explicación legible: qué disparó el veredicto */
  razones: string[];
  /** Quién decidió: reglas o IA (la IA llega en la iteración 2) */
  decididoPor: 'reglas' | 'ia';
}

export interface OfertaClasificada {
  oferta: Oferta;
  clasificacion: Clasificacion;
}