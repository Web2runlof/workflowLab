import { KINDS, accessRank } from './catalog';
import { buildGraph, entryNodes, topoOrder, nodeTitle } from './validate';
import { outcomeEffect } from './outcome';
import type {
  CheckDef, Decision, EvidenceObj, Flow, FlowNode, ItemResult, NodeKind, RunResult, Scenario, SimEvent, TestItem,
} from './types';

// ── Utilidades deterministas ────────────────────────────────

export function fnv(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function pseudoHash(seed: string, len = 64): string {
  let out = '';
  let h = fnv(seed);
  while (out.length < len) {
    h = fnv(out + seed + h);
    out += h.toString(16).padStart(8, '0');
  }
  return out.slice(0, len);
}

export function flowHash(flow: Flow): string {
  const norm = {
    n: [...flow.nodes].sort((a, b) => a.id.localeCompare(b.id)).map((n) => [n.id, n.kind, JSON.stringify(n.config, Object.keys(n.config).sort())]),
    e: [...flow.edges].sort((a, b) => a.id.localeCompare(b.id)).map((e) => [e.source, e.target, e.sourceHandle]),
  };
  return pseudoHash(JSON.stringify(norm), 12);
}

/** Fecha ISO con zona horaria de Bogotá (UTC−05:00). */
export function isoBogota(ms: number): string {
  const d = new Date(ms - 5 * 3600 * 1000);
  const p = (x: number) => String(x).padStart(2, '0');
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}T${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())}-05:00`;
}

// ── Estado de un caso durante la ejecución ──────────────────

interface DecisionRec {
  evId: string;
  nodeId: string;
  kind: NodeKind;
  label: string;
  outcome: string;
  rule?: { id: string; version: string; title: string };
  actor: string;
  at: string;
  reason: string;
}

interface St {
  extracted: boolean;
  classified: boolean;
  verified: boolean;
  normalized: boolean;
  refs: Set<string>;
  decision: Decision | null;
  detail?: string;
  decidedBy?: ItemResult['decidedBy'];
  decisive?: ItemResult['decisive'];
  humanReviewed: boolean;
  humanRoles: string[];
  effect: boolean;
  notified: boolean;
  access?: { level: string; logged: boolean };
  linked: boolean;
  expediente?: string;
  transfer: boolean;
  captureDerived: boolean;
  eventsCaptured: boolean;
  eventDetail: 'process' | 'full';
  evidence: EvidenceObj[];
  decisions: DecisionRec[];
  exceptions: ItemResult['exceptions'];
  failedChecks: ItemResult['failedChecks'];
  unnecessary: ItemResult['unnecessary'];
  violations: ItemResult['violations'];
  metadata: Set<string>;
  decFlags: { version: boolean; actor: boolean; justification: boolean };
  evaluatedChecks: Set<string>;
  t: number;
  cost: number;
  seq: number;
  events: SimEvent[];
  evCounter: number;
}

class Halt extends Error {
  constructor(public msg: string) {
    super(msg);
  }
}
class Raise extends Error {
  constructor(public msg: string) {
    super(msg);
  }
}

const DECISION_KINDS: NodeKind[] = ['validate', 'dedupe', 'rule', 'condition', 'route', 'human'];

export function checkValue(item: TestItem, checkId: string): { truth: boolean; machine: boolean } {
  const v = item.checks[checkId];
  if (v === undefined) return { truth: true, machine: true };
  if (typeof v === 'boolean') return { truth: v, machine: v };
  return v;
}

function ruleRef(sc: Scenario, ruleId?: string) {
  const r = sc.rules.find((x) => x.id === ruleId);
  return r ? { id: r.id, version: r.version, title: r.title } : undefined;
}

function metadataValues(sc: Scenario, item: TestItem, st: St, elements: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  const main = item.documents[0];
  for (const el of elements) {
    const def = sc.metadataElements.find((m) => m.id === el);
    if (!def) continue;
    let v = '';
    switch (el) {
      case 'id': v = `${sc.code}-${item.id}-${pseudoHash(item.id + sc.id, 6).toUpperCase()}`; break;
      case 'date': v = isoBogota(Date.parse(sc.baseTime)); break;
      case 'type': v = main?.type ?? 'Documento'; break;
      case 'producer': v = item.summary[1]?.value ?? item.summary[0]?.value ?? 'Remitente'; break;
      case 'series': v = sc.expedientes[0]?.label ?? 'Serie documental'; break;
      case 'access': v = st.access?.level ?? (item.sensitive ? 'Sin clasificar' : 'Pública'); break;
      case 'expediente': v = st.expediente ? `${st.expediente}-${item.id}` : 'Sin expediente'; break;
      case 'deadline': v = String(item.attrs?.deadline ?? '15 días (plazo interno ficticio)'); break;
      case 'channel': v = item.channel; break;
      case 'format': v = main?.format ?? item.format; break;
      default: v = def.overCapture ? 'Contenido completo copiado en el registro' : '—';
    }
    out[def.label] = v;
  }
  return out;
}

// ── Ejecución de un caso ────────────────────────────────────

export function simulateItem(flow: Flow, sc: Scenario, item: TestItem, index: number): ItemResult {
  const g = buildGraph(flow);
  const order = topoOrder(flow, g) ?? [];
  const entry = entryNodes(flow)[0];
  const base = Date.parse(sc.baseTime) + index * 11 * 60 * 1000 + (fnv(item.id) % 50) * 1000;
  const st: St = {
    extracted: false, classified: false, verified: false, normalized: false, refs: new Set(), decision: null,
    humanReviewed: false, humanRoles: [], effect: false, notified: false, linked: false, transfer: false,
    captureDerived: false, eventsCaptured: false, eventDetail: 'process', evidence: [], decisions: [], exceptions: [],
    failedChecks: [], unnecessary: [], violations: [], metadata: new Set(), decFlags: { version: false, actor: false, justification: false },
    evaluatedChecks: new Set(), t: base, cost: 0, seq: 0, events: [], evCounter: 0,
  };
  const now = () => isoBogota(st.t);
  const newEv = (e: Omit<EvidenceObj, 'id' | 'itemId' | 'linked' | 'at'> & { at?: string }): EvidenceObj => {
    st.evCounter += 1;
    const ev: EvidenceObj = { id: `${item.id}·EV-${String(st.evCounter).padStart(2, '0')}`, itemId: item.id, linked: false, at: e.at ?? now(), ...e };
    st.evidence.push(ev);
    return ev;
  };

  const path: string[] = [];
  const edgesTaken: string[] = [];
  const active = new Map<string, string | undefined>(); // nodeId → edge que lo activó
  let status: 'ok' | 'error' = 'ok';

  if (!entry) {
    return finalize();
  }
  active.set(entry.id, undefined);

  const readable = () => item.format === 'structured' || !!item.textReadable || st.extracted || st.verified;
  const classifiedNow = () => st.classified || st.verified || !item.classification;

  function evalCheck(n: FlowNode, check: CheckDef): { ok: boolean; basis: string } {
    for (const req of check.requires) {
      if (req === 'readable' && !readable()) {
        throw new Halt(item.format === 'image'
          ? `«${check.label}» no pudo evaluarse: el documento es una imagen y ningún paso anterior lo convirtió en datos (OCR o extracción).`
          : `«${check.label}» no pudo evaluarse: el documento no está estructurado y ningún paso anterior extrajo sus datos (extracción de información).`);
      }
      if (req === 'classified' && !classifiedNow()) {
        throw new Halt(`«${check.label}» no pudo evaluarse: los documentos no fueron clasificados antes de este paso.`);
      }
      if (req.startsWith('ref:') && !st.refs.has(req.slice(4))) {
        const op = sc.operations.find((o) => o.provides === req.slice(4));
        throw new Halt(`«${check.label}» no pudo evaluarse: faltan datos de referencia (${op?.label ?? req.slice(4)}).`);
      }
    }
    if (st.evaluatedChecks.has(check.id)) st.unnecessary.push({ nodeId: n.id, reason: `«${check.label}» ya se había evaluado en un paso anterior.` });
    st.evaluatedChecks.add(check.id);
    const v = checkValue(item, check.id);
    const machineBased =
      !st.verified &&
      ((check.requires.includes('readable') && item.format !== 'structured' && !item.textReadable) || (check.requires.includes('classified') && !!item.classification));
    let ok = machineBased ? v.machine : v.truth;
    let basis = machineBased ? 'Datos extraídos o clasificados automáticamente' : st.verified ? 'Datos verificados por una persona' : 'Datos estructurados de origen';
    if (check.formatSensitive && item.formatNoise && !st.normalized && !st.verified) {
      ok = false;
      basis = 'Formatos distintos sin normalizar (por ejemplo, puntos en el número de documento)';
    }
    return { ok, basis };
  }

  function recordDecision(n: FlowNode, outcome: string, actor: string, reason: string, rule?: DecisionRec['rule']) {
    const ev = newEv({
      type: 'decision', title: `Decisión · ${nodeTitle(n)}`, phase: 'durante', custody: 'process',
      data: { paso: nodeTitle(n), resultado: outcome, actor, regla: rule ? `${rule.id} v${rule.version}` : '—', motivo: reason, fecha: now() },
    });
    st.decisions.push({ evId: ev.id, nodeId: n.id, kind: n.kind, label: nodeTitle(n), outcome, rule, actor, at: now(), reason });
    if (DECISION_KINDS.includes(n.kind)) {
      const checkId = (n.config.check as string) || sc.checks.find((c) => c.ruleId === n.config.rule)?.id || sc.conditions.find((c) => c.id === n.config.cond)?.checkId;
      st.decisive = { nodeId: n.id, kind: n.kind, checkId, rule };
    }
    return ev;
  }

  function setDecision(n: FlowNode, d: Decision, actor: string, authorized: boolean, detail?: string) {
    st.decision = d;
    if (detail !== undefined) st.detail = detail;
    st.decidedBy = { nodeId: n.id, kind: n.kind, actor, authorized, at: now() };
  }

  type Exec = { handles: string[]; result: SimEvent['result']; resultLabel: string; action: string; actor?: string; rule?: SimEvent['rule']; decision?: Decision; input?: Record<string, unknown>; output?: Record<string, unknown>; evIds?: string[]; note?: string };

  function exec(n: FlowNode): Exec {
    const c = n.config;
    const sys = 'Plataforma de automatización';
    switch (n.kind) {
      case 'in_email':
      case 'in_form':
      case 'in_document':
      case 'in_structured': {
        const evs = item.documents.map((d) =>
          newEv({ type: 'original', title: d.name, phase: 'antes', custody: 'process', data: { documento: d.name, tipo: d.type, formato: d.format, canal: item.channel, recibido: now(), reservado: !!d.sensitive } }),
        );
        return { handles: ['out'], result: 'ok', resultLabel: `${item.documents.length} documento(s) recibidos`, action: 'Recepción del caso', input: { canal: item.channel }, output: Object.fromEntries(item.summary.map((s) => [s.label, s.value])), evIds: evs.map((e) => e.id) };
      }
      case 'in_query':
      case 'api':
      case 'rpa':
      case 'erp':
      case 'crm':
      case 'sis': {
        const op = sc.operations.find((o) => o.id === c.op);
        if (!op) throw new Halt('Integración sin operación configurada.');
        const fail = item.failures?.find((f) => f.opId === op.id);
        const system = sc.systems.find((s) => s.id === op.system)?.name ?? op.system;
        if (fail) throw new Raise(`${system}: ${fail.message}`);
        if (op.requires?.includes('readable') && !readable()) throw new Raise(`${system} rechazó la operación «${op.label}»: los datos del documento no fueron leídos (falta ${item.format === 'image' ? 'OCR' : 'extracción de información'}).`);
        if (op.requires?.includes('classified') && !classifiedNow()) throw new Raise(`${system} rechazó la operación «${op.label}»: el caso no fue clasificado.`);
        if (op.effect === 'ref' && op.provides) {
          st.refs.add(op.provides);
          const ev = newEv({ type: 'business', title: `${op.label}`, phase: 'antes', custody: 'business', data: { sistema: system, consulta: op.label, resultado: op.businessRecord ?? 'Datos de referencia obtenidos', fecha: now() } });
          return { handles: ['out'], result: 'ok', resultLabel: 'Datos de referencia obtenidos', action: op.label, actor: system, input: { operación: op.label }, output: { sistema: system, datos: op.businessRecord ?? 'Referencia' }, evIds: [ev.id] };
        }
        if (outcomeEffect(n, sc) === 'approved') {
          if (st.decision === 'rejected') {
            st.violations.push({ nodeId: n.id, code: 'effect-on-rejected', message: `Se ejecutó «${op.label}» sobre un caso rechazado.` });
          }
          if (st.decision === null) setDecision(n, 'approved', `${system} (sin aprobación explícita)`, false);
          st.effect = true;
          const ev = newEv({ type: 'business', title: op.businessRecord ?? op.label, phase: 'despues', custody: 'business', data: { sistema: system, operación: op.label, transacción: `${sc.code}-TX-${pseudoHash(item.id + op.id, 6).toUpperCase()}`, fecha: now() } });
          return { handles: ['out'], result: 'ok', resultLabel: op.label, action: op.label, actor: system, input: { 'decisión previa': st.decision === 'approved' ? 'Aprobado' : st.decision === 'rejected' ? 'Rechazado' : 'Ninguna (aprobación implícita)' }, output: { registro: ev.data.transacción }, evIds: [ev.id] };
        }
        if (op.effect === 'notify') {
          st.notified = true;
          return { handles: ['out'], result: 'ok', resultLabel: 'Notificado', action: op.label, actor: system };
        }
        const ev = newEv({ type: 'business', title: op.businessRecord ?? op.label, phase: 'durante', custody: 'business', data: { sistema: system, operación: op.label, fecha: now() } });
        return { handles: ['out'], result: 'ok', resultLabel: 'Registrado', action: op.label, actor: system, evIds: [ev.id] };
      }
      case 'ocr':
      case 'extract': {
        if (item.format === 'structured') {
          st.unnecessary.push({ nodeId: n.id, reason: `${KINDS[n.kind].label} aplicado a datos que ya venían estructurados.` });
          return { handles: ['out'], result: 'skip', resultLabel: 'No era necesario', action: KINDS[n.kind].label, actor: sys, note: 'Los datos ya estaban estructurados.' };
        }
        if (st.extracted) {
          st.unnecessary.push({ nodeId: n.id, reason: 'Extracción repetida sobre el mismo documento.' });
          return { handles: ['out'], result: 'skip', resultLabel: 'Repetido', action: KINDS[n.kind].label, actor: sys };
        }
        const x = item.extraction;
        if (x?.corrupt) throw new Raise('El archivo está dañado y no pudo leerse.');
        if (n.kind === 'ocr' && item.format === 'digital') {
          st.unnecessary.push({ nodeId: n.id, reason: 'OCR sobre un documento digital: bastaba la extracción de información.' });
        }
        st.extracted = true;
        const fields = Object.fromEntries((x?.fields ?? []).map((f) => [f.label, f.value]));
        const ev = newEv({ type: 'derived', title: `Representación derivada (${KINDS[n.kind].label})`, phase: 'durante', custody: 'process', data: { motor: `${KINDS[n.kind].label} — simulado con fines pedagógicos`, confianza_simulada: x ? `${Math.round(x.confidence * 100)} %` : 'n/d', campos: fields } });
        return { handles: ['out'], result: 'ok', resultLabel: x ? `Confianza simulada ${Math.round(x.confidence * 100)} %` : 'Texto reconocido', action: KINDS[n.kind].label, actor: `${KINDS[n.kind].label} (simulado)`, output: { ...fields, 'Confianza simulada': x ? `${Math.round(x.confidence * 100)} %` : 'n/d' }, evIds: [ev.id], note: 'La confianza del modelo no garantiza que el dato sea correcto.' };
      }
      case 'classify_ai': {
        const cl = item.classification;
        if (!cl) {
          st.unnecessary.push({ nodeId: n.id, reason: 'Clasificación aplicada a un caso que no la requería.' });
          return { handles: ['out'], result: 'skip', resultLabel: 'No era necesaria', action: 'Clasificación mediante IA', actor: 'Modelo de clasificación (simulado)' };
        }
        if (item.format === 'image' && !st.extracted) {
          throw new Halt('La clasificación necesita texto: el documento es una imagen y no pasó por OCR.');
        }
        st.classified = true;
        const ev = newEv({ type: 'derived', title: 'Resultado de clasificación', phase: 'durante', custody: 'process', data: { categoría: cl.label, confianza_simulada: `${Math.round(cl.confidence * 100)} %`, modelo: 'Clasificador simulado v3 (pedagógico)' } });
        return { handles: ['out'], result: 'ok', resultLabel: `${cl.label} · ${Math.round(cl.confidence * 100)} %`, action: 'Clasificación', actor: 'Modelo de clasificación (simulado)', output: { categoría: cl.label, 'confianza simulada': `${Math.round(cl.confidence * 100)} %` }, evIds: [ev.id], note: 'Una confianza alta no garantiza una clasificación correcta.' };
      }
      case 'normalize': {
        st.normalized = true;
        return { handles: ['out'], result: 'ok', resultLabel: item.formatNoise ? 'Formatos unificados' : 'Sin cambios', action: 'Normalización', actor: sys };
      }
      case 'validate':
      case 'dedupe':
      case 'rule': {
        const check = n.kind === 'rule' ? sc.checks.find((x) => x.ruleId === c.rule && x.hosts.includes('rule')) : sc.checks.find((x) => x.id === c.check);
        if (!check) throw new Halt('Decisión sin configurar.');
        const { ok, basis } = evalCheck(n, check);
        const rule = ruleRef(sc, n.kind === 'rule' ? (c.rule as string) : check.ruleId);
        const label = ok ? check.passLabel : check.failLabel;
        if (!ok) st.failedChecks.push({ nodeId: n.id, checkId: check.id, label: check.label });
        const ev = recordDecision(n, label, 'Sistema (regla automática)', `${check.question} → ${label}. Base: ${basis}.`, rule);
        return { handles: [ok ? 'pass' : 'fail'], result: ok ? 'pass' : 'fail', resultLabel: label, action: check.label, actor: 'Sistema (regla automática)', rule, input: { pregunta: check.question, base: basis }, output: { resultado: label }, evIds: [ev.id] };
      }
      case 'condition': {
        const cd = sc.conditions.find((x) => x.id === c.cond);
        if (!cd) throw new Halt('Condición sin configurar.');
        let ok = true;
        let basis = '';
        if (cd.kind === 'confidence') {
          const thr = Number(c.threshold ?? 80) / 100;
          if (cd.source === 'classification') {
            if (!item.classification || st.verified) { ok = true; basis = 'Sin clasificación automática pendiente'; }
            else if (!st.classified) throw new Halt('La condición pregunta por la confianza de clasificación, pero el caso no fue clasificado antes.');
            else { ok = item.classification.confidence >= thr; basis = `Confianza simulada ${Math.round(item.classification.confidence * 100)} % frente a umbral ${Math.round(thr * 100)} %`; }
          } else {
            if (item.format === 'structured' || st.verified) { ok = true; basis = 'Datos estructurados: no hubo extracción'; }
            else if (!st.extracted) throw new Halt('La condición pregunta por la confianza de extracción, pero el documento no pasó por OCR o extracción.');
            else { const conf = item.extraction?.confidence ?? 1; ok = conf >= thr; basis = `Confianza simulada ${Math.round(conf * 100)} % frente a umbral ${Math.round(thr * 100)} %`; }
          }
        } else if (cd.kind === 'attr') {
          const val = cd.attr === 'format' ? item.format : cd.attr === 'sensitive' ? !!item.sensitive : item.attrs?.[cd.attr ?? ''];
          ok = val === cd.equals;
          basis = `${cd.label}: ${String(val)}`;
        } else if (cd.kind === 'check' && cd.checkId) {
          const check = sc.checks.find((x) => x.id === cd.checkId)!;
          const r = evalCheck(n, check);
          ok = r.ok;
          basis = r.basis;
        }
        const label = ok ? cd.passLabel : cd.failLabel;
        const rule = ruleRef(sc, cd.ruleId ?? sc.checks.find((x) => x.id === cd.checkId)?.ruleId);
        if (!ok && (cd.kind === 'check' || cd.kind === 'confidence')) st.failedChecks.push({ nodeId: n.id, checkId: cd.checkId, label: cd.label });
        const ev = recordDecision(n, label, 'Sistema (condición)', `${cd.label} → ${label}. ${basis}.`, rule);
        return { handles: [ok ? 'pass' : 'fail'], result: ok ? 'pass' : 'fail', resultLabel: label, action: cd.label, actor: 'Sistema (condición)', rule, input: { base: basis }, output: { resultado: label }, evIds: [ev.id] };
      }
      case 'route': {
        const rd = sc.routes.find((x) => x.id === c.route);
        if (!rd) throw new Halt('Enrutamiento sin configurar.');
        let value: string;
        if (rd.source === 'classification') {
          if (!item.classification) value = String(item.attrs?.[rd.attr ?? 'category'] ?? '');
          else if (st.verified) value = item.classification.truth;
          else if (st.classified) value = item.classification.label;
          else throw new Halt('El enrutamiento depende de la clasificación, pero el caso no fue clasificado antes.');
        } else {
          value = rd.attr === 'format' ? item.format : String(item.attrs?.[rd.attr ?? ''] ?? '');
        }
        const opt = rd.options.find((o) => o.value === value) ?? rd.options[rd.options.length - 1];
        st.detail = opt.value;
        const rule = ruleRef(sc, rd.ruleId);
        const ev = recordDecision(n, opt.label, 'Sistema (enrutamiento)', `${rd.label}: ${opt.label}.`, rule);
        return { handles: [`opt:${opt.id}`], result: 'route', resultLabel: opt.label, action: rd.label, actor: 'Sistema (enrutamiento)', rule, output: { ruta: opt.label }, evIds: [ev.id] };
      }
      case 'human': {
        const role = sc.roles.find((r) => r.id === c.role);
        const actor = role?.label ?? 'Revisor';
        if (item.sensitive && sc.requiredAccessLevel && !role?.restrictedAccess) {
          st.violations.push({ nodeId: n.id, code: 'unauthorized-review', message: `${actor} revisó información de acceso restringido sin estar autorizado.` });
        }
        st.humanReviewed = true;
        st.humanRoles.push(actor);
        const d: Decision = item.humanDecision && !st.failedChecks.length ? item.humanDecision : item.expected.decision;
        st.verified = true;
        const reason = d === item.expected.decision ? item.expected.rationale : item.humanNote ?? 'El revisor no tenía la información necesaria para detectar el problema.';
        const ev = recordDecision(n, d === 'approved' ? sc.humanLabels.pass : sc.humanLabels.fail, actor, c.justify ? reason : 'Sin justificación registrada', undefined);
        setDecision(n, d, actor, !!role?.authorized, item.expected.detail && d === 'approved' ? item.expected.detail : undefined);
        return { handles: [d === 'approved' ? 'pass' : 'fail'], result: d === 'approved' ? 'pass' : 'fail', resultLabel: d === 'approved' ? sc.humanLabels.pass : sc.humanLabels.fail, action: 'Revisión humana (simulada)', actor, decision: d, output: { decisión: d === 'approved' ? sc.humanLabels.pass : sc.humanLabels.fail, justificación: c.justify ? reason : '—' }, evIds: [ev.id], note: 'Intervención humana simulada: 30 minutos en cola de revisión.' };
      }
      case 'approve': {
        const isSystem = c.role === 'system';
        const role = sc.roles.find((r) => r.id === c.role);
        const actor = isSystem ? 'Sistema (aprobación automática)' : role?.label ?? 'Aprobador';
        const authorized = !isSystem && !!role?.authorized;
        if (!isSystem) st.t += 15 * 60 * 1000;
        if (st.decision === 'rejected') st.violations.push({ nodeId: n.id, code: 'approve-after-reject', message: 'Se aprobó un caso que ya había sido rechazado en un paso anterior.' });
        setDecision(n, 'approved', actor, authorized);
        const ev = recordDecision(n, 'Aprobado', actor, 'Aprobación registrada en el flujo.', undefined);
        return { handles: ['out'], result: 'pass', resultLabel: `Aprobado por ${actor}`, action: 'Aprobación', actor, decision: 'approved', evIds: [ev.id] };
      }
      case 'reject': {
        const cl = sc.closures.find((x) => x.id === c.closure);
        setDecision(n, 'rejected', 'Sistema (cierre del flujo)', false, cl?.id);
        const ev = recordDecision(n, cl?.label ?? 'Rechazado', 'Sistema (cierre del flujo)', st.failedChecks.map((f) => f.label).join('; ') || 'Rechazo sin validación previa', undefined);
        return { handles: ['out'], result: 'fail', resultLabel: cl?.label ?? 'Rechazado', action: 'Rechazo', actor: 'Sistema', decision: 'rejected', evIds: [ev.id] };
      }
      case 'notify': {
        const op = sc.operations.find((o) => o.id === c.op);
        st.notified = true;
        if (c.attach && item.sensitive) st.violations.push({ nodeId: n.id, code: 'sensitive-mail', message: 'Se enviaron por correo documentos con información de acceso restringido.' });
        const ev = newEv({ type: 'business', title: `Comunicación enviada: ${op?.label ?? 'Notificación'}`, phase: 'despues', custody: 'process', data: { destinatario: op?.label ?? '—', adjuntos: c.attach ? item.documents.map((d) => d.name) : 'Sin adjuntos', resultado: st.decision ?? 'sin decisión', fecha: now() } });
        return { handles: ['out'], result: 'ok', resultLabel: 'Comunicación enviada', action: op?.label ?? 'Notificación', actor: 'Servicio de notificaciones', evIds: [ev.id] };
      }
      case 'ev_original': {
        const evs = st.evidence.filter((e) => e.type === 'original');
        evs.forEach((e) => { if (e.custody === 'process') { e.custody = 'platform'; e.capturedBy = n.id; } });
        if (c.derived) st.captureDerived = true;
        return { handles: ['out'], result: 'ok', resultLabel: `${evs.length} original(es) capturados`, action: 'Captura del documento original', actor: sys, evIds: evs.map((e) => e.id) };
      }
      case 'ev_metadata': {
        const els = (c.elements as string[]) ?? [];
        els.forEach((e) => st.metadata.add(e));
        const over = sc.metadataElements.filter((m) => m.overCapture && els.includes(m.id));
        if (over.length) st.violations.push({ nodeId: n.id, code: 'over-capture', message: `Captura indiscriminada: ${over.map((o) => o.label).join(', ')}.` });
        const ev = newEv({ type: 'metadata', title: 'Registro de metadatos', phase: 'durante', custody: 'platform', capturedBy: n.id, data: {} });
        return { handles: ['out'], result: 'ok', resultLabel: `${els.length} elemento(s)`, action: 'Generación de metadatos', actor: sys, evIds: [ev.id] };
      }
      case 'ev_event': {
        st.eventsCaptured = true;
        if (c.detail === 'full') st.eventDetail = 'full';
        return { handles: ['out'], result: 'ok', resultLabel: c.detail === 'full' ? 'Volcado técnico completo' : 'Bitácora del proceso activa', action: 'Registro de eventos', actor: sys };
      }
      case 'ev_decision': {
        const evs = st.evidence.filter((e) => e.type === 'decision' && e.custody === 'process');
        evs.forEach((e) => {
          e.custody = 'platform';
          e.capturedBy = n.id;
          const d = e.data as Record<string, unknown>;
          if (!c.version) d.regla = d.regla === '—' ? '—' : String(d.regla).split(' ')[0] + ' (versión no registrada)';
          if (!c.actor) d.actor = 'No registrado';
          if (!c.justification) d.motivo = 'No registrado';
        });
        st.decFlags = { version: st.decFlags.version || !!c.version, actor: st.decFlags.actor || !!c.actor, justification: st.decFlags.justification || !!c.justification };
        return { handles: ['out'], result: 'ok', resultLabel: evs.length ? `${evs.length} decisión(es) registradas` : 'No había decisiones previas', action: 'Registro de decisiones', actor: sys, evIds: evs.map((e) => e.id), note: evs.length ? undefined : 'Este paso solo registra decisiones tomadas antes de él.' };
      }
      case 'ev_exception': {
        const evs = st.evidence.filter((e) => e.type === 'exception' && e.custody === 'process');
        evs.forEach((e) => { e.custody = 'platform'; e.capturedBy = n.id; });
        const fails = st.failedChecks.filter((f) => !st.evidence.some((e) => e.type === 'exception' && e.data.paso === f.label));
        const created = fails.map((f) => newEv({ type: 'exception', title: `Validación fallida · ${f.label}`, phase: 'durante', custody: 'platform', capturedBy: n.id, data: { paso: f.label, tipo: 'Excepción de negocio', fecha: now() } }));
        const total = evs.length + created.length;
        return { handles: ['out'], result: 'ok', resultLabel: total ? `${total} excepción(es) registradas` : 'Sin excepciones previas', action: 'Registro de excepciones', actor: sys, evIds: [...evs, ...created].map((e) => e.id) };
      }
      case 'ev_expediente': {
        st.linked = true;
        st.expediente = String(c.expediente ?? sc.expedientes[0]?.id);
        const exp = sc.expedientes.find((e) => e.id === c.expediente);
        return { handles: ['out'], result: 'ok', resultLabel: `Vinculado a ${exp?.label ?? 'expediente'}`, action: 'Vinculación con expediente', actor: sys, output: { expediente: `${st.expediente}-${item.id}` } };
      }
      case 'ev_sgdea': {
        st.transfer = true;
        return { handles: ['out'], result: 'ok', resultLabel: 'Transferencia programada', action: 'Transferencia al SGDEA', actor: 'SGDEA' };
      }
      case 'ev_integrity': {
        const origs = st.evidence.filter((e) => e.type === 'original' && e.custody !== 'process');
        if (!origs.length) return { handles: ['out'], result: 'skip', resultLabel: 'Nada que verificar', action: 'Verificación de integridad', actor: sys, note: 'No había originales capturados antes de este paso.' };
        const ev = newEv({ type: 'integrity', title: `Huella ${c.algorithm ?? 'SHA-256'} de ${origs.length} original(es)`, phase: 'durante', custody: 'platform', capturedBy: n.id, data: Object.fromEntries(origs.map((o) => [o.title, `${c.algorithm ?? 'SHA-256'}:${pseudoHash(o.id + o.title, c.algorithm === 'SHA-512' ? 96 : 64)} (simulada)`])) });
        return { handles: ['out'], result: 'ok', resultLabel: 'Huella calculada', action: 'Verificación de integridad', actor: sys, evIds: [ev.id] };
      }
      case 'ev_access': {
        const level = String(c.level ?? 'clasificada');
        st.access = { level, logged: !!c.log || !!st.access?.logged };
        const ev = newEv({ type: 'access', title: `Control de acceso · ${level}`, phase: 'durante', custody: 'platform', capturedBy: n.id, data: { nivel: level, registro_de_accesos: c.log ? 'Activo' : 'Inactivo', aplicado: now() } });
        return { handles: ['out'], result: 'ok', resultLabel: `Nivel ${level}`, action: 'Control de acceso', actor: sys, evIds: [ev.id] };
      }
    }
    return { handles: ['out'], result: 'ok', resultLabel: '', action: '' };
  }

  for (const id of order) {
    if (!active.has(id)) continue;
    const n = g.byId.get(id)!;
    const def = KINDS[n.kind];
    const viaEdge = active.get(id);
    path.push(id);
    st.cost += def.cost;
    const outs = g.out.get(id)!;
    let x: Exec;
    let exception: SimEvent['exception'];
    const failsBefore = st.failedChecks.length;
    try {
      x = exec(n);
    } catch (err) {
      const msg = err instanceof Halt || err instanceof Raise ? err.msg : String(err);
      const excEdge = err instanceof Raise ? outs.find((o) => o.handle === 'exc') : undefined;
      const handled = !!excEdge;
      st.exceptions.push({ nodeId: id, message: msg, handled });
      const ev = newEv({ type: 'exception', title: `Excepción · ${nodeTitle(n)}`, phase: 'durante', custody: 'process', data: { paso: nodeTitle(n), mensaje: msg, gestionada: handled ? 'Sí, por ruta de excepción' : 'No: el caso se detuvo', fecha: now() } });
      exception = { message: msg, handled };
      x = { handles: handled ? ['exc'] : [], result: handled ? 'exception' : 'error', resultLabel: handled ? 'Excepción gestionada' : 'Error no gestionado', action: def.label, actor: 'Plataforma de automatización', evIds: [ev.id] };
      if (!handled) status = 'error';
    }
    const taken = outs.filter((o) => x.handles.includes(o.handle));
    const event: SimEvent = {
      seq: ++st.seq, itemId: item.id, nodeId: id, kind: n.kind, title: nodeTitle(n), at: now(), actor: x.actor ?? 'Plataforma de automatización',
      action: x.action, result: x.result, resultLabel: x.resultLabel, viaEdge, outEdges: taken.map((t) => t.edgeId), rule: x.rule, decision: x.decision,
      input: x.input ?? {}, output: x.output ?? {}, evidenceIds: x.evIds ?? [], exception, note: x.note,
      flagged: st.failedChecks.length > failsBefore,
    };
    st.events.push(event);
    st.t += def.seconds * 1000;
    for (const t of taken) {
      edgesTaken.push(t.edgeId);
      if (!active.has(t.target)) active.set(t.target, t.edgeId);
    }
    if (status === 'error') break;
  }

  return finalize();

  function finalize(): ItemResult {
    // Bitácora de ejecución: generada siempre; capturada solo si hubo un paso de registro.
    const log = newEv({
      type: 'event_log', title: 'Bitácora de ejecución', phase: 'durante', custody: st.eventsCaptured ? 'platform' : 'process',
      data: { eventos: st.events.map((e) => `${e.at.slice(11, 19)} · ${e.title} · ${e.resultLabel} · ${e.actor}`) },
    });
    if (st.eventsCaptured && st.eventDetail === 'full') {
      newEv({ type: 'technical', title: 'Volcado técnico completo (payloads, cabeceras, reintentos)', phase: 'durante', custody: 'platform', data: { registros: st.events.length * 37, tamaño: `${(st.events.length * 1.8).toFixed(1)} MB`, contenido: 'Payloads completos, cabeceras HTTP, tokens enmascarados, trazas de depuración' } });
      st.violations.push({ code: 'over-capture-log', message: 'Captura indiscriminada: se conserva todo el tráfico técnico sin valoración documental.' });
    }
    if (st.captureDerived) st.evidence.filter((e) => e.type === 'derived' && e.custody === 'process').forEach((e) => (e.custody = 'platform'));
    // Metadatos
    st.evidence.filter((e) => e.type === 'metadata').forEach((e) => (e.data = metadataValues(sc, item, st, [...st.metadata])));
    // Vinculación y transferencia
    for (const e of st.evidence) {
      if (e.custody === 'platform' || e.custody === 'sgdea') e.linked = st.linked;
      if (st.transfer && e.custody === 'platform' && status === 'ok') e.custody = 'sgdea';
    }
    if (st.transfer && status === 'ok') {
      const moved = st.evidence.filter((e) => e.custody === 'sgdea');
      newEv({ type: 'transfer', title: 'Registro de transferencia al SGDEA', phase: 'despues', custody: 'sgdea', data: { objetos: moved.length, expediente: st.expediente ? `${st.expediente}-${item.id}` : 'Sin expediente', fecha: now() } }).linked = st.linked;
    }
    if (item.sensitive && sc.requiredAccessLevel && (!st.access || accessRank(st.access.level) < accessRank(sc.requiredAccessLevel))) {
      st.violations.push({ code: 'access-missing', message: `Documentos de acceso restringido sin control de acceso de nivel ${sc.requiredAccessLevel}.` });
    }
    void log;

    const decision = status === 'error' ? null : st.decision;
    const badDataEffect = st.effect && item.format !== 'structured' && st.extracted && !st.verified && !!item.extraction && !item.extraction.accurate;
    const correct = status === 'ok' && decision === item.expected.decision && !badDataEffect;
    const detailCorrect = !item.expected.detail || (decision === 'approved' ? st.detail === item.expected.detail : decision === 'rejected' ? st.detail === item.expected.detail || !item.expected.detail : false);
    let critical: string | undefined;
    if (decision === 'approved' && item.expected.decision === 'rejected' && item.expected.critical) critical = item.expected.critical;
    if (badDataEffect) critical = critical ?? 'Un dato extraído incorrectamente llegó al sistema de negocio.';

    const decisionEvs = st.evidence.filter((e) => e.type === 'decision');
    return {
      itemId: item.id, status, decision, detail: st.detail, decidedBy: st.decidedBy, decisive: st.decisive,
      humanReviewed: st.humanReviewed, humanRoles: st.humanRoles, effectExecuted: st.effect, notified: st.notified,
      accessApplied: st.access, linked: st.linked, expediente: st.linked && st.expediente ? `${st.expediente}-${item.id}` : undefined, transferred: st.transfer && status === 'ok', path, edges: edgesTaken, events: st.events,
      evidence: st.evidence, exceptions: st.exceptions, failedChecks: st.failedChecks, unnecessary: st.unnecessary, violations: st.violations,
      badDataEffect, critical, correct, detailCorrect, simSeconds: Math.round((st.t - base) / 1000), cost: st.cost,
      metadataElements: [...st.metadata],
      checksEvaluated: [...st.evaluatedChecks],
      decisionCapture: { captured: decisionEvs.filter((e) => e.custody !== 'process').length, total: decisionEvs.length, ...st.decFlags },
    };
  }
}

export function simulate(flow: Flow, sc: Scenario, onlyItem?: string): RunResult {
  const items = sc.items
    .map((it, i) => ({ it, i }))
    .filter(({ it }) => !onlyItem || it.id === onlyItem)
    .map(({ it, i }) => simulateItem(flow, sc, it, i));
  const totals = {
    processed: items.length,
    activities: items.reduce((a, r) => a + r.events.length, 0),
    decisions: items.reduce((a, r) => a + r.events.filter((e) => ['pass', 'fail', 'route'].includes(e.result)).length, 0),
    approved: items.filter((r) => r.decision === 'approved').length,
    rejected: items.filter((r) => r.decision === 'rejected').length,
    exceptions: items.reduce((a, r) => a + r.exceptions.length + r.failedChecks.length, 0),
    human: items.filter((r) => r.humanReviewed).length,
    errors: items.filter((r) => r.status === 'error').length,
    evidenceCaptured: items.reduce((a, r) => a + r.evidence.filter((e) => e.custody === 'platform' || e.custody === 'sgdea').length, 0),
    correct: items.filter((r) => r.correct).length,
    simSeconds: items.reduce((a, r) => a + r.simSeconds, 0),
    cost: items.reduce((a, r) => a + r.cost, 0),
  };
  return { caseId: sc.id, flowHash: flowHash(flow), items, totals };
}
