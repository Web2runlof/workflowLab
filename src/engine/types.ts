// ─────────────────────────────────────────────────────────────
// FLOWLAB · Tipos del dominio
// Los escenarios se definen en JSON (src/data/scenarios) y se
// interpretan con estos tipos. El motor no depende de la interfaz.
// ─────────────────────────────────────────────────────────────

export type CaseId = '01' | '02' | '03' | '04' | '05';

export type Category = 'input' | 'process' | 'decision' | 'integration' | 'evidence';

export type NodeKind =
  // Entradas
  | 'in_email' | 'in_form' | 'in_document' | 'in_structured' | 'in_query'
  // Procesamiento
  | 'ocr' | 'extract' | 'classify_ai' | 'validate' | 'normalize' | 'dedupe'
  // Decisiones
  | 'rule' | 'condition' | 'route' | 'human' | 'approve' | 'reject'
  // Integración
  | 'api' | 'rpa' | 'erp' | 'crm' | 'sis' | 'notify'
  // Gestión de evidencias
  | 'ev_original' | 'ev_metadata' | 'ev_event' | 'ev_decision' | 'ev_exception'
  | 'ev_expediente' | 'ev_sgdea' | 'ev_integrity' | 'ev_access';

export type NodeConfig = Record<string, string | number | boolean | string[] | undefined>;

export interface FlowNode {
  id: string;
  kind: NodeKind;
  x: number;
  y: number;
  config: NodeConfig;
  /** Nombre personalizado opcional. */
  label?: string;
  /** Marca nodos del flujo inicial (solo informativo). */
  starter?: boolean;
}

export interface FlowEdge {
  id: string;
  source: string;
  target: string;
  /** 'out' | 'pass' | 'fail' | 'exc' | 'opt:<id>' */
  sourceHandle: string;
}

export interface Flow {
  nodes: FlowNode[];
  edges: FlowEdge[];
}

// ── Escenario ───────────────────────────────────────────────

export type Requirement = 'readable' | 'classified' | `ref:${string}`;

export interface CheckDef {
  id: string;
  label: string;
  question: string;
  hosts: Array<'validate' | 'rule' | 'condition' | 'dedupe'>;
  requires: Requirement[];
  ruleId?: string;
  formatSensitive?: boolean;
  passLabel: string;
  failLabel: string;
}

export interface ConditionDef {
  id: string;
  label: string;
  kind: 'confidence' | 'attr' | 'check';
  source?: 'extraction' | 'classification';
  attr?: string;
  equals?: string | number | boolean;
  checkId?: string;
  ruleId?: string;
  passLabel: string;
  failLabel: string;
}

export interface RouteDef {
  id: string;
  label: string;
  ruleId?: string;
  source: 'classification' | 'attr';
  attr?: string;
  options: Array<{ id: string; label: string; value: string }>;
}

export type OperationEffect = 'ref' | 'approve' | 'record' | 'notify';

export interface OperationDef {
  id: string;
  label: string;
  nodeKinds: NodeKind[];
  system: string;
  effect: OperationEffect;
  provides?: string;
  /** Datos que deben existir para ejecutar la operación. */
  requires?: Requirement[];
  /** Texto del registro de negocio que queda en el sistema de destino. */
  businessRecord?: string;
}

export interface SystemDef {
  id: string;
  name: string;
  kind: 'mail' | 'portal' | 'erp' | 'crm' | 'sis' | 'platform' | 'sgdea' | 'api' | 'finance' | 'records' | 'other';
  description: string;
}

export interface RuleDef {
  id: string;
  version: string;
  title: string;
  text: string;
}

export interface RoleDef {
  id: string;
  label: string;
  /** Puede aprobar en nombre de la organización. */
  authorized?: boolean;
  /** Puede consultar información reservada. */
  restrictedAccess?: boolean;
}

export interface MetadataElementDef {
  id: string;
  label: string;
  required?: boolean;
  /** Elementos que constituyen captura indiscriminada en este caso. */
  overCapture?: boolean;
}

export type ReqId =
  | 'original' | 'metadata' | 'events' | 'decisions' | 'exceptions'
  | 'expediente' | 'sgdea' | 'integrity' | 'access';

export interface RiskDef {
  id: string;
  text: string;
  control:
    | { type: 'check'; id: string }
    | { type: 'req'; id: ReqId }
    | { type: 'human' }
    | { type: 'authorized' }
    | { type: 'exceptions' };
}

export type Decision = 'approved' | 'rejected';

export interface TestItem {
  id: string;
  label: string;
  situation: string;
  channel: string;
  /** structured: datos estructurados · digital: documento digital no estructurado · image: imagen escaneada */
  format: 'structured' | 'digital' | 'image';
  /** Texto libre legible sin OCR ni extracción (chat, correo, formulario web). */
  textReadable?: boolean;
  summary: Array<{ label: string; value: string }>;
  documents: Array<{ id: string; name: string; type: string; format: string; sensitive?: boolean }>;
  extraction?: {
    confidence: number;
    accurate: boolean;
    corrupt?: boolean;
    fields: Array<{ label: string; value: string; truth?: string }>;
  };
  classification?: { label: string; truth: string; confidence: number };
  checks: Record<string, boolean | { truth: boolean; machine: boolean }>;
  attrs?: Record<string, string | number | boolean>;
  sensitive?: boolean;
  formatNoise?: boolean;
  duplicateOf?: string;
  failures?: Array<{ opId: string; message: string }>;
  humanDecision?: Decision;
  humanNote?: string;
  expected: {
    decision: Decision;
    detail?: string;
    human: boolean;
    authorized?: boolean;
    exception?: boolean;
    rationale: string;
    critical?: string;
  };
}

export interface IncidentQuestionDef {
  id: string;
  kind: 'info' | 'rule' | 'actor' | 'time' | 'effect' | 'access' | 'sufficiency';
  prompt: string;
}

/**
 * critical: aprobación indebida · wrong: rechazo, destino o cierre equivocado ·
 * wrongDetail: misma decisión, destino o cierre distinto (opcional; si falta se usa wrong) ·
 * open: sin resultado · error: error no gestionado · exposure: resultado correcto con el
 * documento reservado sin protección (opcional) · success: resultado esperado.
 */
export type IncidentVariant = 'critical' | 'wrong' | 'wrongDetail' | 'open' | 'error' | 'exposure' | 'success';

export interface IncidentDef {
  code: string;
  type: string;
  title: string;
  targetItem: string;
  daysLater: number;
  /**
   * Relato del incidente según lo que hizo la versión 1 con el caso objetivo.
   * Ver incidentVariant() en incident.ts para la condición que activa cada uno.
   */
  framing: Partial<Record<IncidentVariant, string>> & { wrong: string; open: string; error: string; success: string };
  request: string;
  requester: string;
  ruleChange?: { ruleId: string; from: string; to: string; date: string; description: string };
  requiredEvidence: ReqId[];
  decoyEvidence: ReqId[];
  questions: IncidentQuestionDef[];
  facts: {
    /** Descripción del documento objetivo. La respuesta de «información usada» se construye con lo que la ejecución realmente usó. */
    info: string;
    infoDistractors: string[];
    actorDistractors: string[];
    access?: { protected: string; unprotected: string; distractors: string[]; unknownExplanation?: string };
  };
}

export interface Scenario {
  id: CaseId;
  code: string;
  area: string;
  title: string;
  tagline: string;
  organization: { name: string; sector: string; size: string; description: string };
  context: string;
  problem: string;
  currentProcess: Array<{ step: string; actor: string; pain?: string }>;
  objective: string;
  systems: SystemDef[];
  inputDocuments: Array<{ id: string; name: string; format: string; description: string; sensitive?: boolean }>;
  rules: RuleDef[];
  restrictions: string[];
  risks: RiskDef[];
  roles: RoleDef[];
  palette: NodeKind[];
  checks: CheckDef[];
  conditions: ConditionDef[];
  routes: RouteDef[];
  operations: OperationDef[];
  closures: Array<{ id: string; label: string }>;
  expedientes: Array<{ id: string; label: string }>;
  metadataElements: MetadataElementDef[];
  requiredAccessLevel?: 'clasificada' | 'reservada';
  notifyOnReject: boolean;
  evidenceWeights: Record<ReqId, number>;
  outcomeLabels: { approved: string; rejected: string };
  humanLabels: { pass: string; fail: string };
  baseTime: string;
  items: TestItem[];
  starter: Flow;
  solution: Flow;
  incident: IncidentDef;
  discussion: string[];
}

// ── Validación estática ─────────────────────────────────────

export interface FlowIssue {
  id: string;
  severity: 'error' | 'warning';
  code:
    | 'no-entry' | 'multi-entry' | 'cycle' | 'disconnected' | 'unconfigured'
    | 'open-output' | 'dead-end' | 'incompatible' | 'empty' | 'entry-incoming' | 'no-closure';
  nodeId?: string;
  title: string;
  hint: string;
}

// ── Ejecución ───────────────────────────────────────────────

export type Custody = 'process' | 'platform' | 'sgdea' | 'business';
export type Phase = 'antes' | 'durante' | 'despues';

export type EvidenceType =
  | 'original' | 'derived' | 'metadata' | 'event_log' | 'decision' | 'exception'
  | 'integrity' | 'access' | 'transfer' | 'business' | 'technical';

export interface EvidenceObj {
  id: string;
  itemId: string;
  type: EvidenceType;
  title: string;
  phase: Phase;
  custody: Custody;
  capturedBy?: string;
  at: string;
  linked: boolean;
  data: Record<string, unknown>;
}

export interface SimEvent {
  seq: number;
  itemId: string;
  nodeId: string;
  kind: NodeKind;
  title: string;
  at: string;
  actor: string;
  action: string;
  result: 'ok' | 'pass' | 'fail' | 'route' | 'exception' | 'skip' | 'error';
  resultLabel: string;
  viaEdge?: string;
  outEdges: string[];
  rule?: { id: string; version: string; title: string };
  decision?: Decision;
  input: Record<string, unknown>;
  output: Record<string, unknown>;
  evidenceIds: string[];
  exception?: { message: string; handled: boolean };
  /** El paso detectó una excepción de negocio (validación fallida, confianza baja). */
  flagged?: boolean;
  note?: string;
}

export interface ItemResult {
  itemId: string;
  status: 'ok' | 'error';
  decision: Decision | null;
  detail?: string;
  decidedBy?: { nodeId: string; kind: NodeKind; actor: string; authorized: boolean; at: string };
  decisive?: { nodeId: string; kind: NodeKind; checkId?: string; rule?: { id: string; version: string; title: string } };
  humanReviewed: boolean;
  humanRoles: string[];
  effectExecuted: boolean;
  notified: boolean;
  accessApplied?: { level: string; logged: boolean };
  linked: boolean;
  expediente?: string;
  transferred: boolean;
  path: string[];
  edges: string[];
  events: SimEvent[];
  evidence: EvidenceObj[];
  exceptions: Array<{ nodeId: string; message: string; handled: boolean }>;
  failedChecks: Array<{ nodeId: string; checkId?: string; label: string }>;
  unnecessary: Array<{ nodeId: string; reason: string }>;
  violations: Array<{ nodeId?: string; code: string; message: string }>;
  badDataEffect: boolean;
  critical?: string;
  correct: boolean;
  detailCorrect: boolean;
  simSeconds: number;
  cost: number;
  metadataElements: string[];
  checksEvaluated: string[];
  decisionCapture: { captured: number; total: number; version: boolean; actor: boolean; justification: boolean };
}

export interface RunResult {
  caseId: CaseId;
  flowHash: string;
  items: ItemResult[];
  totals: {
    processed: number;
    activities: number;
    decisions: number;
    approved: number;
    rejected: number;
    exceptions: number;
    human: number;
    errors: number;
    evidenceCaptured: number;
    correct: number;
    simSeconds: number;
    cost: number;
  };
}

// ── Puntuación ──────────────────────────────────────────────

export type DimensionId = 'solution' | 'efficiency' | 'quality' | 'exceptions' | 'records' | 'incident';

export interface ScoreLine {
  label: string;
  points: number;
  max: number;
  detail?: string;
  tone?: 'good' | 'warn' | 'bad';
}

export interface DimensionScore {
  id: DimensionId;
  label: string;
  max: number;
  score: number;
  lines: ScoreLine[];
  /** Aún no se puede calificar (por ejemplo, el incidente no se ha respondido). No es un 0 definitivo. */
  pending?: boolean;
}

export interface ScoreReport {
  dimensions: DimensionScore[];
  total: number;
  max: number;
  operational: number; // 0..100
  probative: number; // 0..100
  category: 'fragil' | 'documentada' | 'funcional' | 'controlada' | 'gobernada';
  diagnosis: string;
  coverage: Array<{ req: ReqId; label: string; value: number; weight: number }>;
  risks: Array<{ id: string; text: string; controlled: boolean; how: string }>;
}
