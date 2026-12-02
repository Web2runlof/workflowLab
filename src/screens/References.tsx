import { ArrowLeft } from 'lucide-react';
import { Logo } from '../components/ui';
import { STAGES, useSession } from '../state/store';
import { navigate } from '../lib/router';

const GLOSSARY: Array<{ family: string; items: Array<[string, string]> }> = [
  {
    family: 'Gestión de procesos',
    items: [
      ['BPM', 'Disciplina de gestión que diseña, ejecuta, mide y mejora los procesos de negocio de una organización.'],
      ['BPMN', 'Notación estándar del Object Management Group para modelar procesos de negocio con diagramas comprensibles por negocio y tecnología.'],
      ['Workflow', 'Secuencia de actividades, personas y reglas por la que fluye un trabajo hasta producir un resultado.'],
      ['BPMS', 'Plataforma de software para modelar, ejecutar y monitorear procesos de negocio.'],
      ['Regla de negocio', 'Criterio de la organización que determina una decisión. Debe ser explícito y estar versionado.'],
    ],
  },
  {
    family: 'Automatización e inteligencia artificial',
    items: [
      ['BPA', 'Automatización de procesos de negocio: uso de tecnología para ejecutar actividades con menos intervención manual.'],
      ['RPA', 'Robots de software que operan las interfaces de otras aplicaciones como lo haría una persona.'],
      ['API', 'Interfaz que permite a dos sistemas intercambiar datos de manera controlada.'],
      ['OCR', 'Reconocimiento óptico de caracteres: convierte la imagen de un texto en texto procesable.'],
      ['IDP', 'Procesamiento inteligente de documentos: identifica y extrae campos de documentos no estructurados.'],
      ['Inteligencia artificial', 'Modelos que clasifican, predicen o generan resultados con un nivel de confianza que no equivale a exactitud.'],
      ['Human-in-the-loop', 'Diseño en el que una persona revisa, corrige o decide en los puntos donde el riesgo lo exige.'],
    ],
  },
  {
    family: 'Gestión documental',
    items: [
      ['Documento electrónico de archivo', 'Información registrada que la organización produce o recibe en sus actuaciones y conserva como evidencia. No todo registro técnico lo es.'],
      ['Metadatos', 'Datos que describen el contexto, el contenido, la estructura y la gestión de los documentos a lo largo del tiempo.'],
      ['Trazabilidad', 'Capacidad de reconstruir qué ocurrió, cuándo, con qué información y por decisión de quién.'],
      ['SGDEA', 'Sistema de gestión de documentos electrónicos de archivo: gestiona expedientes, metadatos, acceso, retención y preservación.'],
      ['Preservación digital por diseño', 'Incorporar desde el diseño de los sistemas y procesos los requisitos para que los documentos sigan siendo auténticos, íntegros, fiables y disponibles.'],
    ],
  },
];

const REFS = [
  { t: 'Archivo General de la Nación (Colombia). Hoja de ruta para la gestión de documentos electrónicos en el marco de la automatización.', u: 'https://www.archivogeneral.gov.co/hoja-de-ruta-para-la-gestion-de-documentos-electronicos-en-el-marco-de-la-automatizacion' },
  { t: 'Object Management Group. Business Process Model and Notation (BPMN), versión 2.0.2.', u: 'https://www.omg.org/spec/BPMN/2.0.2/' },
  { t: 'Object Management Group. Decision Model and Notation (DMN).', u: 'https://www.omg.org/dmn/' },
  { t: 'International Organization for Standardization. ISO 15489 · Información y documentación. Gestión de documentos.', u: 'https://www.iso.org/search.html?q=ISO%2015489' },
  { t: 'International Organization for Standardization. ISO/TR 26122 · Análisis de los procesos de trabajo para la gestión de documentos.', u: 'https://www.iso.org/search.html?q=ISO%2FTR%2026122' },
  { t: 'International Organization for Standardization. ISO 16175 · Procesos y requisitos funcionales para software de gestión de documentos.', u: 'https://www.iso.org/search.html?q=ISO%2016175' },
  { t: 'International Organization for Standardization. ISO 30301 · Sistemas de gestión para los documentos. Requisitos.', u: 'https://www.iso.org/search.html?q=ISO%2030301' },
];

export function References() {
  const hasSession = useSession((s) => !!s.group && !!s.caseId && !!s.flowV1);
  const stage = useSession((s) => s.stage);
  // «Volver» lleva a la etapa actual de la sesión (o a la portada si no hay sesión), no al historial del navegador.
  const back = hasSession ? STAGES.find((x) => x.id === stage)?.route ?? '/caso' : '/';
  const backLabel = hasSession ? `Volver a «${STAGES.find((x) => x.id === stage)?.label ?? 'la actividad'}»` : 'Volver al inicio';
  return (
    <div className="refs">
      <header className="refs-top wrap">
        <Logo />
        <button className="btn btn-ghost" onClick={() => navigate(back)}><ArrowLeft size={15} /> {backLabel}</button>
      </header>
      <main className="wrap refs-main">
        <h1>Fundamentos y referencias</h1>
        <p className="refs-lede">Conceptos que usa la actividad, en lenguaje sencillo. Las normas se mencionan como referentes conceptuales: FLOWLAB no cita textualmente sus numerales ni deriva de ellas obligaciones específicas.</p>
        <div className="refs-grid">
          {GLOSSARY.map((g) => (
            <section key={g.family}>
              <h2>{g.family}</h2>
              <dl>
                {g.items.map(([k, v]) => (
                  <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
                ))}
              </dl>
            </section>
          ))}
        </div>
        <section className="refs-list">
          <h2>Referencias</h2>
          <ul>
            {REFS.map((r) => (
              <li key={r.u}><span>{r.t}</span> <a href={r.u} target="_blank" rel="noreferrer">{r.u.replace('https://', '')}</a></li>
            ))}
          </ul>
          <p className="muted">Las capacidades de OCR, IDP y clasificación del simulador son simuladas con datos de prueba y reglas reproducibles; no se conecta a servicios externos de inteligencia artificial.</p>
        </section>
      </main>
    </div>
  );
}
