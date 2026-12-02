import { accessRank } from './catalog';
import type { Custody, EvidenceObj, ItemResult, ReqId, Scenario, TestItem } from './types';

export const REQ_LABEL: Record<ReqId, string> = {
  original: 'Documento original',
  metadata: 'Metadatos mínimos',
  events: 'Bitácora de ejecución',
  decisions: 'Registro de decisiones',
  exceptions: 'Registro de excepciones',
  expediente: 'Vínculo con expediente',
  sgdea: 'Transferencia al SGDEA',
  integrity: 'Evidencia de integridad',
  access: 'Control de acceso',
};

export const REQ_ORDER: ReqId[] = ['original', 'metadata', 'events', 'decisions', 'exceptions', 'expediente', 'sgdea', 'integrity', 'access'];

export type EvidenceStatus = 'generated' | 'managed' | 'missing' | 'pending';

export const STATUS_LABEL: Record<EvidenceStatus, string> = {
  generated: 'Generada por el proceso',
  managed: 'Capturada y gestionada',
  missing: 'Necesaria, no capturada',
  pending: 'Registro técnico pendiente de valoración',
};

export function evidenceStatus(e: EvidenceObj): EvidenceStatus {
  if (e.type === 'technical') return 'pending';
  if (e.custody === 'sgdea') return 'managed';
  if (e.custody === 'platform') return 'pending';
  return 'generated';
}

export const CUSTODY_LABEL: Record<Custody, string> = {
  process: 'Solo en la ejecución (temporal)',
  platform: 'Bitácora de la plataforma (retención 30 días)',
  sgdea: 'SGDEA (gestionado)',
  business: 'Sistema de negocio',
};

/** Factor de custodia. En modo incidente solo sobrevive lo gestionado en el SGDEA. */
export function custodyFactor(c: Custody, mode: 'run' | 'incident'): number {
  if (mode === 'incident') return c === 'sgdea' ? 1 : 0;
  if (c === 'sgdea') return 1;
  if (c === 'platform') return 0.5;
  return 0;
}

export interface ReqCell {
  value: number; // 0..1
  applicable: boolean;
  status: EvidenceStatus | 'na';
  note: string;
}

export function hadExceptions(r: ItemResult) {
  return r.exceptions.length > 0 || r.failedChecks.length > 0;
}

export function reqCoverage(sc: Scenario, item: TestItem, r: ItemResult, mode: 'run' | 'incident' = 'run'): Record<ReqId, ReqCell> {
  const ev = r.evidence;
  const f = (e?: EvidenceObj) => (e ? custodyFactor(e.custody, mode) : 0);
  const best = (list: EvidenceObj[]) => list.reduce((m, e) => Math.max(m, f(e)), 0);
  const statusOf = (v: number, list: EvidenceObj[]): EvidenceStatus => {
    if (v >= 1) return 'managed';
    if (list.some((e) => e.custody === 'platform')) return 'pending';
    return 'missing';
  };
  const out = {} as Record<ReqId, ReqCell>;

  const origs = ev.filter((e) => e.type === 'original');
  const vOrig = origs.length ? Math.min(...origs.map(f)) : 0;
  out.original = { value: vOrig, applicable: true, status: statusOf(vOrig, origs), note: vOrig >= 1 ? 'Originales conservados en el SGDEA' : origs.some((o) => o.custody === 'platform') ? 'Capturados, pero no transferidos' : 'El original solo existió durante la ejecución' };

  const required = sc.metadataElements.filter((m) => m.required).map((m) => m.id);
  const meta = ev.filter((e) => e.type === 'metadata');
  const share = required.length ? required.filter((x) => r.metadataElements.includes(x)).length / required.length : 1;
  const vMeta = best(meta) * share;
  out.metadata = { value: vMeta, applicable: true, status: !meta.length ? 'missing' : vMeta >= 0.99 ? 'managed' : meta.some((m) => m.custody !== 'process') ? 'pending' : 'missing', note: meta.length ? `${Math.round(share * 100)} % de los elementos mínimos` : 'Sin metadatos' };

  const logs = ev.filter((e) => e.type === 'event_log');
  const vLog = best(logs);
  out.events = { value: vLog, applicable: true, status: statusOf(vLog, logs), note: vLog >= 1 ? 'Bitácora conservada' : logs.some((l) => l.custody === 'platform') ? 'En la plataforma: se depura a los 30 días' : 'La bitácora no se conservó' };

  const decs = ev.filter((e) => e.type === 'decision');
  const dc = r.decisionCapture;
  const quality = 0.5 + (dc.version ? 0.25 : 0) + (dc.actor ? 0.25 : 0);
  const capturedShare = decs.length ? decs.reduce((a, e) => a + f(e), 0) / decs.length : 0;
  const vDec = capturedShare * quality;
  out.decisions = { value: vDec, applicable: decs.length > 0, status: decs.length ? (vDec >= 0.99 ? 'managed' : decs.some((d) => d.custody !== 'process') ? (capturedShare >= 1 ? 'managed' : 'pending') : 'missing') : 'na', note: decs.length ? `${dc.captured}/${dc.total} decisiones registradas${dc.captured && !dc.version ? ' · sin versión de regla' : ''}${dc.captured && !dc.actor ? ' · sin actor' : ''}` : 'Sin decisiones' };

  const exApplicable = hadExceptions(r);
  const excs = ev.filter((e) => e.type === 'exception');
  const vExc = exApplicable ? (excs.length ? excs.reduce((a, e) => a + f(e), 0) / Math.max(excs.length, 1) : 0) : 0;
  out.exceptions = { value: vExc, applicable: exApplicable, status: exApplicable ? statusOf(vExc, excs) : 'na', note: exApplicable ? (vExc >= 1 ? 'Excepciones conservadas' : 'Excepciones sin conservar') : 'No hubo excepciones' };

  const anyCaptured = ev.some((e) => e.custody === 'platform' || e.custody === 'sgdea');
  const vExp = r.linked && anyCaptured ? 1 : 0;
  out.expediente = { value: vExp, applicable: true, status: vExp ? 'managed' : 'missing', note: vExp ? 'Evidencias vinculadas al expediente' : 'Evidencias desvinculadas de su contexto' };

  const vSg = r.transferred ? 1 : 0;
  out.sgdea = { value: vSg, applicable: true, status: vSg ? 'managed' : anyCaptured ? 'pending' : 'missing', note: vSg ? 'Transferido al SGDEA' : 'Nada se transfirió al SGDEA' };

  const integ = ev.filter((e) => e.type === 'integrity');
  const vInt = best(integ);
  out.integrity = { value: vInt, applicable: true, status: statusOf(vInt, integ), note: vInt >= 1 ? 'Huella conservada' : 'Sin evidencia de integridad' };

  const accApplicable = !!item.sensitive && !!sc.requiredAccessLevel;
  const acc = ev.filter((e) => e.type === 'access');
  const okLevel = r.accessApplied && accessRank(r.accessApplied.level) >= accessRank(sc.requiredAccessLevel);
  const vAcc = accApplicable ? (okLevel ? (r.accessApplied!.logged ? 1 : 0.7) * Math.max(best(acc), mode === 'run' ? 0.5 : 0) : 0) : 0;
  out.access = { value: vAcc, applicable: accApplicable, status: accApplicable ? (vAcc >= 1 ? 'managed' : okLevel ? 'pending' : 'missing') : 'na', note: accApplicable ? (okLevel ? (r.accessApplied!.logged ? 'Acceso restringido y registrado' : 'Acceso restringido, sin registro de accesos') : 'Sin control de acceso suficiente') : 'No aplica' };

  return out;
}

/** Evidencias que el caso necesitaba y que no existen como objeto (para mostrarlas como "fantasma"). */
export function missingEvidence(sc: Scenario, item: TestItem, r: ItemResult): Array<{ req: ReqId; label: string; note: string }> {
  const cov = reqCoverage(sc, item, r, 'run');
  return (Object.keys(cov) as ReqId[])
    .filter((k) => cov[k].applicable && cov[k].status === 'missing' && (sc.evidenceWeights[k] ?? 0) > 0)
    .map((k) => ({ req: k, label: REQ_LABEL[k], note: cov[k].note }));
}
