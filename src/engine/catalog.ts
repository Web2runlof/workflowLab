import type { Category, NodeKind, Scenario, NodeConfig } from './types';

export interface KindDef {
  kind: NodeKind;
  category: Category;
  label: string;
  short: string;
  code: string;
  /** single: una salida · binary: cumple/no cumple · route: varias salidas */
  outputs: 'single' | 'binary' | 'route';
  /** Puede generar excepciones técnicas (salida de excepción opcional). */
  exc?: boolean;
  /** Puede ser el último paso de una ruta. */
  leafOk: boolean;
  /** Es punto de entrada del flujo. */
  entry?: boolean;
  /** Duración simulada en segundos. */
  seconds: number;
  /** Costo operativo simulado (COP). */
  cost: number;
}

export const CATEGORY_LABEL: Record<Category, string> = {
  input: 'Entradas',
  process: 'Procesamiento',
  decision: 'Decisiones',
  integration: 'Integración',
  evidence: 'Gestión de evidencias',
};

export const CATEGORY_ORDER: Category[] = ['input', 'process', 'decision', 'integration', 'evidence'];

const k = (d: KindDef) => d;

export const KINDS: Record<NodeKind, KindDef> = {
  in_email: k({ kind: 'in_email', category: 'input', label: 'Recibir correo electrónico', short: 'Toma los mensajes y adjuntos que llegan a un buzón.', code: 'IN·MAIL', outputs: 'single', leafOk: false, entry: true, seconds: 2, cost: 40 }),
  in_form: k({ kind: 'in_form', category: 'input', label: 'Recibir formulario', short: 'Recibe lo que una persona diligencia en un portal.', code: 'IN·FORM', outputs: 'single', leafOk: false, entry: true, seconds: 2, cost: 40 }),
  in_document: k({ kind: 'in_document', category: 'input', label: 'Recibir documento', short: 'Recibe archivos cargados o radicados en ventanilla.', code: 'IN·DOC', outputs: 'single', leafOk: false, entry: true, seconds: 2, cost: 40 }),
  in_structured: k({ kind: 'in_structured', category: 'input', label: 'Recibir datos estructurados', short: 'Recibe datos con estructura conocida, como un XML.', code: 'IN·DATA', outputs: 'single', leafOk: false, entry: true, seconds: 1, cost: 30 }),
  in_query: k({ kind: 'in_query', category: 'input', label: 'Consultar sistema externo', short: 'Trae datos de referencia de otro sistema para compararlos.', code: 'IN·QUERY', outputs: 'single', exc: true, leafOk: false, seconds: 3, cost: 60 }),

  ocr: k({ kind: 'ocr', category: 'process', label: 'OCR', short: 'Convierte la imagen de un documento escaneado en texto y campos.', code: 'PRC·OCR', outputs: 'single', exc: true, leafOk: false, seconds: 6, cost: 180 }),
  extract: k({ kind: 'extract', category: 'process', label: 'Extracción de información', short: 'Identifica campos en documentos digitales no estructurados (IDP).', code: 'PRC·IDP', outputs: 'single', exc: true, leafOk: false, seconds: 4, cost: 160 }),
  classify_ai: k({ kind: 'classify_ai', category: 'process', label: 'Clasificación mediante IA', short: 'Asigna una categoría con un nivel de confianza. Simulado.', code: 'PRC·AI', outputs: 'single', leafOk: false, seconds: 3, cost: 220 }),
  validate: k({ kind: 'validate', category: 'process', label: 'Validación de campos', short: 'Comprueba un dato y separa lo que cumple de lo que no.', code: 'PRC·VAL', outputs: 'binary', leafOk: false, seconds: 1, cost: 20 }),
  normalize: k({ kind: 'normalize', category: 'process', label: 'Normalización de datos', short: 'Unifica formatos: números de documento, fechas, nombres.', code: 'PRC·NORM', outputs: 'single', leafOk: false, seconds: 1, cost: 20 }),
  dedupe: k({ kind: 'dedupe', category: 'process', label: 'Identificación de duplicados', short: 'Busca si el caso ya se había recibido o tramitado.', code: 'PRC·DUP', outputs: 'binary', leafOk: false, seconds: 2, cost: 40 }),

  rule: k({ kind: 'rule', category: 'decision', label: 'Regla de negocio', short: 'Aplica una regla versionada de la organización.', code: 'DEC·RULE', outputs: 'binary', leafOk: false, seconds: 1, cost: 20 }),
  condition: k({ kind: 'condition', category: 'decision', label: 'Condición', short: 'Pregunta sí/no sobre el caso: formato, confianza, monto…', code: 'DEC·IF', outputs: 'binary', leafOk: false, seconds: 1, cost: 10 }),
  route: k({ kind: 'route', category: 'decision', label: 'Enrutamiento', short: 'Envía el caso por una de varias rutas.', code: 'DEC·ROUTE', outputs: 'route', leafOk: false, seconds: 1, cost: 10 }),
  human: k({ kind: 'human', category: 'decision', label: 'Validación humana', short: 'Una persona revisa el caso y decide. Simulada.', code: 'DEC·HITL', outputs: 'binary', leafOk: false, seconds: 1800, cost: 18000 }),
  approve: k({ kind: 'approve', category: 'decision', label: 'Aprobación', short: 'Registra la aprobación del caso y quién la otorga.', code: 'DEC·OK', outputs: 'single', leafOk: true, seconds: 2, cost: 30 }),
  reject: k({ kind: 'reject', category: 'decision', label: 'Rechazo', short: 'Cierra o devuelve el caso con un motivo.', code: 'DEC·NO', outputs: 'single', leafOk: true, seconds: 1, cost: 20 }),

  api: k({ kind: 'api', category: 'integration', label: 'API', short: 'Intercambia datos con otro sistema mediante una interfaz.', code: 'INT·API', outputs: 'single', exc: true, leafOk: true, seconds: 2, cost: 50 }),
  rpa: k({ kind: 'rpa', category: 'integration', label: 'RPA', short: 'Un robot de software opera la pantalla de otro sistema.', code: 'INT·RPA', outputs: 'single', exc: true, leafOk: true, seconds: 12, cost: 260 }),
  erp: k({ kind: 'erp', category: 'integration', label: 'ERP', short: 'Consulta o registra operaciones en el sistema financiero.', code: 'INT·ERP', outputs: 'single', exc: true, leafOk: true, seconds: 3, cost: 60 }),
  crm: k({ kind: 'crm', category: 'integration', label: 'CRM', short: 'Consulta o registra la relación con el solicitante.', code: 'INT·CRM', outputs: 'single', exc: true, leafOk: true, seconds: 3, cost: 60 }),
  sis: k({ kind: 'sis', category: 'integration', label: 'Sistema académico', short: 'Consulta o registra información académica.', code: 'INT·SIS', outputs: 'single', exc: true, leafOk: true, seconds: 3, cost: 60 }),
  notify: k({ kind: 'notify', category: 'integration', label: 'Notificación', short: 'Comunica el resultado a una persona o dependencia.', code: 'INT·MSG', outputs: 'single', leafOk: true, seconds: 2, cost: 30 }),

  ev_original: k({ kind: 'ev_original', category: 'evidence', label: 'Capturar documento original', short: 'Conserva el documento tal como se recibió.', code: 'EVD·ORIG', outputs: 'single', leafOk: true, seconds: 1, cost: 15 }),
  ev_metadata: k({ kind: 'ev_metadata', category: 'evidence', label: 'Generar metadatos', short: 'Describe el documento para poder encontrarlo y entenderlo.', code: 'EVD·META', outputs: 'single', leafOk: true, seconds: 1, cost: 15 }),
  ev_event: k({ kind: 'ev_event', category: 'evidence', label: 'Registrar evento de ejecución', short: 'Guarda la bitácora de lo que hizo la automatización con el caso.', code: 'EVD·LOG', outputs: 'single', leafOk: true, seconds: 1, cost: 10 }),
  ev_decision: k({ kind: 'ev_decision', category: 'evidence', label: 'Registrar decisión', short: 'Deja constancia de las decisiones tomadas antes de este paso.', code: 'EVD·DEC', outputs: 'single', leafOk: true, seconds: 1, cost: 10 }),
  ev_exception: k({ kind: 'ev_exception', category: 'evidence', label: 'Registrar excepción', short: 'Deja constancia de errores, alertas y validaciones fallidas.', code: 'EVD·EXC', outputs: 'single', leafOk: true, seconds: 1, cost: 10 }),
  ev_expediente: k({ kind: 'ev_expediente', category: 'evidence', label: 'Vincular con expediente', short: 'Relaciona las evidencias con el expediente del trámite.', code: 'EVD·EXP', outputs: 'single', leafOk: true, seconds: 1, cost: 15 }),
  ev_sgdea: k({ kind: 'ev_sgdea', category: 'evidence', label: 'Transferir al SGDEA', short: 'Entrega lo capturado al sistema de gestión documental.', code: 'EVD·SGDEA', outputs: 'single', leafOk: true, seconds: 2, cost: 30 }),
  ev_integrity: k({ kind: 'ev_integrity', category: 'evidence', label: 'Verificar integridad', short: 'Calcula una huella digital para demostrar que no hubo cambios.', code: 'EVD·HASH', outputs: 'single', leafOk: true, seconds: 1, cost: 10 }),
  ev_access: k({ kind: 'ev_access', category: 'evidence', label: 'Aplicar controles de acceso', short: 'Define quién puede ver el documento y registra los accesos.', code: 'EVD·ACL', outputs: 'single', leafOk: true, seconds: 1, cost: 10 }),
};

export const ACCESS_LEVELS = [
  { id: 'publica', label: 'Pública', rank: 0 },
  { id: 'clasificada', label: 'Clasificada', rank: 1 },
  { id: 'reservada', label: 'Reservada', rank: 2 },
] as const;

export const accessRank = (id?: string) => ACCESS_LEVELS.find((a) => a.id === id)?.rank ?? -1;

// ── Campos de configuración (panel derecho) ─────────────────

export type FieldDef =
  | { key: string; type: 'select'; label: string; options: Array<{ value: string; label: string }>; help?: string; required?: boolean }
  | { key: string; type: 'toggle'; label: string; help?: string }
  | { key: string; type: 'multi'; label: string; options: Array<{ value: string; label: string; note?: string }>; help?: string }
  | { key: string; type: 'segmented'; label: string; options: Array<{ value: string; label: string }>; help?: string };

export function opsFor(kind: NodeKind, sc: Scenario) {
  return sc.operations.filter((o) => o.nodeKinds.includes(kind));
}

export function configFields(kind: NodeKind, sc: Scenario, config: NodeConfig): FieldDef[] {
  const roles = sc.roles.map((r) => ({ value: r.id, label: r.label + (r.authorized ? ' · autorizado' : '') }));
  switch (kind) {
    case 'in_email':
    case 'in_form':
    case 'in_document':
    case 'in_structured':
      return [];
    case 'in_query':
    case 'api':
    case 'rpa':
    case 'erp':
    case 'crm':
    case 'sis': {
      const ops = opsFor(kind, sc);
      const fields: FieldDef[] = [
        { key: 'op', type: 'select', label: 'Operación', required: true, options: ops.map((o) => ({ value: o.id, label: o.label })), help: 'Qué hace este paso en el otro sistema.' },
      ];
      return fields;
    }
    case 'notify': {
      const ops = opsFor(kind, sc);
      return [
        { key: 'op', type: 'select', label: 'Destinatario y mensaje', required: true, options: ops.map((o) => ({ value: o.id, label: o.label })) },
        { key: 'attach', type: 'toggle', label: 'Adjuntar los documentos del caso', help: 'Envía copias por fuera del sistema de gestión documental.' },
      ];
    }
    case 'ocr':
    case 'extract':
    case 'classify_ai':
      return [];
    case 'normalize':
      return [];
    case 'validate':
      return [
        { key: 'check', type: 'select', label: 'Qué se valida', required: true, options: sc.checks.filter((c) => c.hosts.includes('validate')).map((c) => ({ value: c.id, label: c.label })) },
      ];
    case 'dedupe':
      return [
        { key: 'check', type: 'select', label: 'Criterio de duplicidad', required: true, options: sc.checks.filter((c) => c.hosts.includes('dedupe')).map((c) => ({ value: c.id, label: c.label })) },
      ];
    case 'rule':
      return [
        { key: 'rule', type: 'select', label: 'Regla aplicada', required: true, options: sc.rules.filter((r) => sc.checks.some((c) => c.ruleId === r.id && c.hosts.includes('rule'))).map((r) => ({ value: r.id, label: `${r.id} · ${r.title}` })) },
      ];
    case 'condition': {
      const fields: FieldDef[] = [
        { key: 'cond', type: 'select', label: 'Pregunta', required: true, options: sc.conditions.map((c) => ({ value: c.id, label: c.label })) },
      ];
      const cd = sc.conditions.find((c) => c.id === config.cond);
      if (cd?.kind === 'confidence') {
        fields.push({ key: 'threshold', type: 'segmented', label: 'Umbral de confianza', options: ['70', '80', '90', '95'].map((v) => ({ value: v, label: `${v} %` })), help: 'La confianza simulada no garantiza exactitud.' });
      }
      return fields;
    }
    case 'route':
      return [
        { key: 'route', type: 'select', label: 'Criterio de enrutamiento', required: true, options: sc.routes.map((r) => ({ value: r.id, label: r.label })) },
      ];
    case 'human':
      return [
        { key: 'role', type: 'select', label: 'Responsable de la revisión', required: true, options: roles },
        { key: 'justify', type: 'toggle', label: 'Exigir justificación escrita de la decisión' },
      ];
    case 'approve':
      return [
        { key: 'role', type: 'select', label: 'Quién aprueba', required: true, options: [{ value: 'system', label: 'El sistema (aprobación automática)' }, ...roles] },
      ];
    case 'reject':
      return [
        { key: 'closure', type: 'select', label: 'Tipo de cierre', required: true, options: sc.closures.map((c) => ({ value: c.id, label: c.label })) },
      ];
    case 'ev_original':
      return [
        { key: 'derived', type: 'toggle', label: 'Conservar también las representaciones derivadas', help: 'Texto OCR o datos extraídos, vinculados al original.' },
      ];
    case 'ev_metadata':
      return [
        { key: 'elements', type: 'multi', label: 'Elementos de metadatos', options: sc.metadataElements.map((m) => ({ value: m.id, label: m.label, note: m.overCapture ? 'Revise si es necesario' : undefined })) },
      ];
    case 'ev_event':
      return [
        { key: 'detail', type: 'segmented', label: 'Nivel de detalle', options: [{ value: 'process', label: 'Eventos del proceso' }, { value: 'full', label: 'Todo el tráfico técnico' }], help: 'Más detalle no siempre es mejor evidencia.' },
      ];
    case 'ev_decision':
      return [
        { key: 'actor', type: 'toggle', label: 'Incluir actor o sistema responsable' },
        { key: 'version', type: 'toggle', label: 'Incluir versión de la regla aplicada' },
        { key: 'justification', type: 'toggle', label: 'Incluir motivo de la decisión' },
      ];
    case 'ev_exception':
      return [];
    case 'ev_expediente':
      return [
        { key: 'expediente', type: 'select', label: 'Expediente', required: true, options: sc.expedientes.map((e) => ({ value: e.id, label: e.label })) },
      ];
    case 'ev_sgdea':
      return [];
    case 'ev_integrity':
      return [
        { key: 'algorithm', type: 'segmented', label: 'Algoritmo de huella', options: [{ value: 'SHA-256', label: 'SHA-256' }, { value: 'SHA-512', label: 'SHA-512' }] },
      ];
    case 'ev_access':
      return [
        { key: 'level', type: 'segmented', label: 'Nivel de acceso', options: [{ value: 'publica', label: 'Pública' }, { value: 'clasificada', label: 'Clasificada' }, { value: 'reservada', label: 'Reservada' }] },
        { key: 'log', type: 'toggle', label: 'Registrar cada acceso a los documentos' },
      ];
    default:
      return [];
  }
}

export function defaultConfig(kind: NodeKind, sc: Scenario): NodeConfig {
  switch (kind) {
    case 'human':
      return { role: sc.roles[0]?.id, justify: true };
    case 'approve':
      return { role: undefined };
    case 'reject':
      return { closure: sc.closures[0]?.id };
    case 'notify': {
      const ops = opsFor('notify', sc);
      return { op: ops[0]?.id, attach: false };
    }
    case 'condition':
      return { cond: undefined, threshold: '80' };
    case 'ev_original':
      return { derived: true };
    case 'ev_metadata':
      return { elements: sc.metadataElements.filter((m) => m.id === 'id' || m.id === 'date').map((m) => m.id) };
    case 'ev_event':
      return { detail: 'process' };
    case 'ev_decision':
      return { actor: true, version: false, justification: true };
    case 'ev_expediente':
      return { expediente: sc.expedientes[0]?.id };
    case 'ev_integrity':
      return { algorithm: 'SHA-256' };
    case 'ev_access':
      return { level: 'clasificada', log: false };
    default:
      return {};
  }
}

/** Salidas (handles) de un nodo según su tipo y configuración. */
export function outputsOf(kind: NodeKind, config: NodeConfig, sc: Scenario): Array<{ id: string; label: string; tone: 'neutral' | 'pass' | 'fail' | 'exc' }> {
  const def = KINDS[kind];
  const outs: Array<{ id: string; label: string; tone: 'neutral' | 'pass' | 'fail' | 'exc' }> = [];
  if (def.outputs === 'single') outs.push({ id: 'out', label: '', tone: 'neutral' });
  if (def.outputs === 'binary') {
    let pass = 'Cumple';
    let fail = 'No cumple';
    if (kind === 'human') {
      pass = sc.humanLabels.pass;
      fail = sc.humanLabels.fail;
    } else if (kind === 'dedupe') {
      const c = sc.checks.find((x) => x.id === config.check);
      pass = c?.passLabel ?? 'Único';
      fail = c?.failLabel ?? 'Duplicado';
    } else if (kind === 'condition') {
      const c = sc.conditions.find((x) => x.id === config.cond);
      pass = c?.passLabel ?? 'Sí';
      fail = c?.failLabel ?? 'No';
    } else if (kind === 'validate' || kind === 'rule') {
      const c = kind === 'rule' ? sc.checks.find((x) => x.ruleId === config.rule) : sc.checks.find((x) => x.id === config.check);
      pass = c?.passLabel ?? pass;
      fail = c?.failLabel ?? fail;
    }
    outs.push({ id: 'pass', label: pass, tone: 'pass' }, { id: 'fail', label: fail, tone: 'fail' });
  }
  if (def.outputs === 'route') {
    const r = sc.routes.find((x) => x.id === config.route);
    if (r) r.options.forEach((o) => outs.push({ id: `opt:${o.id}`, label: o.label, tone: 'neutral' }));
  }
  if (def.exc) outs.push({ id: 'exc', label: 'Excepción', tone: 'exc' });
  return outs;
}
