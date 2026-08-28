import { clasificarConReglas } from '../classifier/rules.js';
import type { Oferta, Veredicto } from '../types.js';

/**
 * Set de pruebas del clasificador. Corre `npm run test:classifier`.
 *
 * Cada vez que ajustes una regla, corre esto antes de commitear.
 * Agrega casos reales que te encuentres: si una oferta se cuela o se descarta
 * mal, pégala aquí como caso nuevo y ajusta las reglas hasta que pase.
 */

interface Caso {
  nombre: string;
  esperado: Veredicto;
  oferta: Partial<Oferta> & { titulo: string; descripcion: string };
}

const casos: Caso[] = [
  {
    nombre: 'Remoto explícito + junior explícito',
    esperado: 'aprobada',
    oferta: {
      titulo: 'Desarrollador Frontend Junior',
      descripcion:
        'Buscamos un desarrollador junior para sumarse al equipo. Trabajo 100% remoto ' +
        'desde cualquier región de Chile. Requerimos 1 año de experiencia con React.',
    },
  },
  {
    nombre: 'Híbrido camuflado (portal dice remoto, descripción dice 2 días presencial)',
    esperado: 'descartada',
    oferta: {
      titulo: 'Desarrollador Frontend',
      descripcion:
        'Modalidad híbrida: 3 días remoto y 2 días presencial en nuestras oficinas de ' +
        'Las Condes. Buscamos perfil junior con 1 año de experiencia.',
      modalidadDeclarada: 'fully_remote',
    },
  },
  {
    nombre: 'Senior en título',
    esperado: 'descartada',
    oferta: {
      titulo: 'Senior Backend Engineer',
      descripcion: 'Trabajo 100% remoto. Buscamos alguien con sólida trayectoria.',
    },
  },
  {
    nombre: 'Pide 5 años de experiencia',
    esperado: 'descartada',
    oferta: {
      titulo: 'Desarrollador Full Stack',
      descripcion: 'Trabajo full remote. Se requieren 5 años de experiencia en Node y React.',
    },
  },
  {
    nombre: 'Rango 1 a 2 años, remoto total',
    esperado: 'aprobada',
    oferta: {
      titulo: 'Desarrollador React',
      descripcion:
        'Puesto totalmente remoto. Buscamos entre 1 a 2 años de experiencia profesional. ' +
        'No es necesario asistir a oficina.',
    },
  },
  {
    nombre: 'Empresa con 20 años en el mercado (no debe confundirse con experiencia pedida)',
    esperado: 'aprobada',
    oferta: {
      titulo: 'Programador Junior',
      descripcion:
        'Somos una empresa con 20 años en el mercado. Ofrecemos trabajo 100% remoto ' +
        'para perfiles junior. Se valora 1 año de experiencia.',
    },
  },
  {
    nombre: 'Sin señales claras de modalidad',
    esperado: 'ambigua',
    oferta: {
      titulo: 'Desarrollador Web Junior',
      descripcion: 'Buscamos un junior con ganas de aprender. Stack React y Node.',
    },
  },
  {
    nombre: 'Contradicción: dice 100% remoto y también híbrido',
    esperado: 'ambigua',
    oferta: {
      titulo: 'Desarrollador Junior',
      descripcion:
        'Trabajo 100% remoto. Modalidad híbrida opcional para quienes vivan en Santiago.',
    },
  },
  {
    nombre: 'Portal declara seniority senior',
    esperado: 'descartada',
    oferta: {
      titulo: 'Ingeniero de Software',
      descripcion: 'Full remote desde cualquier lugar. Excelente equipo.',
      seniorityDeclarado: 'senior',
    },
  },
  {
    nombre: 'Menciona oficina pero es 100% remoto',
    esperado: 'aprobada',
    oferta: {
      titulo: 'Frontend Junior',
      descripcion:
        'Trabajo 100% remoto desde cualquier parte de LATAM. Nuestra oficina central ' +
        'está en Bogotá pero el equipo es remote first. Pedimos 2 años de experiencia.',
    },
  },
  {
    nombre: 'Portal declara fully_remote y el texto no lo contradice',
    esperado: 'aprobada',
    oferta: {
      titulo: 'Desarrollador Frontend Junior',
      descripcion: 'Buscamos alguien con 1 año de experiencia en React para sumarse al equipo.',
      modalidadDeclarada: 'fully_remote',
    },
  },
  {
    nombre: 'Portal declara fully_remote pero el texto pide 2 días en oficina',
    esperado: 'descartada',
    oferta: {
      titulo: 'Desarrollador Junior',
      descripcion: 'Trabajarás 2 días presencial en nuestras oficinas.',
      modalidadDeclarada: 'fully_remote',
    },
  },
  {
    nombre: 'Seniority numérico del portal (junior = 2)',
    esperado: 'aprobada',
    oferta: {
      titulo: 'Software Developer',
      descripcion: 'Únete a nuestro equipo de producto.',
      modalidadDeclarada: 'fully_remote',
      seniorityDeclarado: '2',
    },
  },
  {
    nombre: 'Rol fuera de perfil: consultor SAP',
    esperado: 'descartada',
    oferta: {
      titulo: 'SAP OTC & Pricing Consultant',
      descripcion: 'Trabajo 100% remoto. Buscamos junior.',
      modalidadDeclarada: 'fully_remote',
    },
  },
  {
    nombre: 'Rol fuera de perfil: GTM / growth',
    esperado: 'descartada',
    oferta: {
      titulo: 'GTM Engineer',
      descripcion: 'Totalmente remoto, perfil junior bienvenido.',
    },
  },
  {
    nombre: 'remote_local con zona Chile',
    esperado: 'aprobada',
    oferta: {
      titulo: 'Desarrollador Junior',
      descripcion: 'Buscamos un perfil junior para el equipo de producto.',
      modalidadDeclarada: 'remote_local',
      zonaRemota: 'Chile',
    },
  },
  {
    nombre: 'remote_local con zona que no te incluye',
    esperado: 'ambigua',
    oferta: {
      titulo: 'Desarrollador Junior',
      descripcion: 'Buscamos un perfil junior.',
      modalidadDeclarada: 'remote_local',
      zonaRemota: 'Spain',
    },
  },
  {
    nombre: 'remote_local sin zona informada',
    esperado: 'aprobada',
    oferta: {
      titulo: 'Desarrollador Junior',
      descripcion: 'Buscamos un perfil junior.',
      modalidadDeclarada: 'remote_local',
    },
  },
  {
    nombre: 'Semi Senior en título no debe leerse como senior',
    esperado: 'ambigua',
    oferta: {
      titulo: 'Desarrollador Back-end Semi Senior',
      descripcion: 'Trabajo remoto para el equipo de plataforma.',
      modalidadDeclarada: 'remote_local',
      seniorityDeclarado: '3',
    },
  },
  {
    nombre: 'no_remote no debe leerse como remota',
    esperado: 'descartada',
    oferta: {
      titulo: 'Desarrollador Junior',
      descripcion: 'Únete a nuestro equipo.',
      modalidadDeclarada: 'no_remote',
      seniorityDeclarado: '2',
    },
  },
  {
    nombre: 'remote_local sin zona + junior = aprobada',
    esperado: 'aprobada',
    oferta: {
      titulo: 'Desarrollador Front-end',
      descripcion: 'Buscamos sumar a alguien al equipo de producto.',
      modalidadDeclarada: 'remote_local',
      seniorityDeclarado: '2',
    },
  },
  {
    nombre: 'remote_local con restricción de país en el texto',
    esperado: 'ambigua',
    oferta: {
      titulo: 'Desarrollador Front-end',
      descripcion: 'Es requisito residir en Mexico para esta posición.',
      modalidadDeclarada: 'remote_local',
      seniorityDeclarado: '2',
    },
  },
  {
    nombre: 'Seniority 4 (senior) del portal descarta',
    esperado: 'descartada',
    oferta: {
      titulo: 'Back-end Engineer',
      descripcion: 'Totalmente remoto.',
      modalidadDeclarada: 'fully_remote',
      seniorityDeclarado: '4',
    },
  },
  {
    nombre: 'Rol fuera de perfil: mesa de ayuda / soporte nivel 1',
    esperado: 'descartada',
    oferta: {
      titulo: 'Ejecutiva Soporte Técnico Mesa de Ayuda Nivel 1',
      descripcion: 'Trabajo 100% remoto, no requiere experiencia previa.',
      modalidadDeclarada: 'fully_remote',
      seniorityDeclarado: '2',
    },
  },
];

let ok = 0;
let fallos = 0;

for (const caso of casos) {
  const oferta: Oferta = {
    id: 'test',
    fuente: 'manual',
    empresa: 'Test',
    url: 'https://example.com',
    ...caso.oferta,
  };

  const resultado = clasificarConReglas(oferta);
  const paso = resultado.veredicto === caso.esperado;
  paso ? ok++ : fallos++;

  console.log(
    `${paso ? '✅' : '❌'} ${caso.nombre}\n   esperado: ${caso.esperado} · obtenido: ${resultado.veredicto}`,
  );
  if (!paso) console.log(`   razones: ${resultado.razones.join(' | ')}`);
}

console.log(`\n${ok}/${casos.length} casos correctos${fallos > 0 ? ` — ${fallos} fallando` : ''}`);
process.exit(fallos > 0 ? 1 : 0);