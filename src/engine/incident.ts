import { accessRank } from './catalog';
import { REQ_LABEL, REQ_ORDER, reqCoverage, type ReqCell } from './evidence';
import { DIMENSION_META } from './scoring';
import { fnv, isoBogota } from './simulate';
import type { DimensionScore, EvidenceObj, IncidentDef, ItemResult, ReqId, RunResult, Scenario, ScoreLine, TestItem } from './types';

export const UNKNOWN = 'No puede determinarse con los registros conservados';

export interface IncidentQuestion {
  id: string;
  kind: string;
  prompt: string;
  options: Array<{ id: string; label: string }>;
  correctId: string;
  explanation: string;
  needs: string;
}

export interface IncidentView {
  def: IncidentDef;
  item: TestItem;
  result: ItemResult;
  failure: boolean;
  framing: string;
  incidentDate: string;
  conserved: EvidenceObj[];
  lost: Array<{ title: string; reason: string; type: string }>;
  coverage: Record<ReqId, ReqCell>;
  questions: IncidentQuestion[];
  gapOptions: Array<{ id: ReqId; label: string }>;
  actualGaps: ReqId[];
}

export interface IncidentAnswers {
  questions: Record<string, string>;
  gaps: ReqId[];
  explanation?: string;
}

function fmtDate(iso?: string) {
  if (!iso) return '—';
  const d = new Date(iso);
  const months = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const b = new Date(d.getTime() - 5 * 3600 * 1000);
  const p = (x: number) => String(x).padStart(2, '0');
  return `${b.getUTCDate()} ${months[b.getUTCMonth()]} ${b.getUTCFullYear()}, ${p(b.getUTCHours())}:${p(b.getUTCMinutes())}`;
}

export { fmtDate };

function shuffle<T extends { id: string }>(list: T[], seed: string): T[] {
  return [...list].sort((a, b) => fnv(seed + a.id) - fnv(seed + b.id));
}

function uniq(list: Array<{ id: string; label: string }>) {
  const seen = new Set<string>();
  return list.filter((o) => (seen.has(o.label) ? false : (seen.add(o.label), true)));
}

export function buildIncident(sc: Scenario, run: RunResult): IncidentView | null {
  const def = sc.incident;
  const item = sc.items.find((i) => i.id === def.targetItem);
  const result = run.items.find((r) => r.itemId === def.targetItem);
  if (!item || !result) return null;
  const failure =
    !result.correct || !result.detailCorrect || !!result.critical || result.status === 'error' ||
    result.violations.some((v) => ['access-missing', 'sensitive-mail', 'unauthorized-review'].includes(v.code));
  const cov = reqCoverage(sc, item, result, 'incident');
  const conserved = result.evidence.filter((e) => e.custody === 'sgdea' || e.custody === 'business');
  const lost = result.evidence
    .filter((e) => e.custody === 'platform' || e.custody === 'process')
    .map((e) => ({ title: e.title, type: e.type, reason: e.custody === 'platform' ? 'Depurado por la política de retención de 30 días de la plataforma' : 'Solo existió durante la ejecución; nunca se capturó' }));
  const incidentDate = isoBogota(Date.parse(sc.baseTime) + def.daysLater * 86400000);

  const decEvs = conserved.filter((e) => e.type === 'decision');
  const logKept = conserved.some((e) => e.type === 'event_log');
  const decKept = decEvs.length > 0;
  const actorKept = (decKept && result.decisionCapture.actor) || logKept;
  const versionKept = decKept && result.decisionCapture.version;
  const origKept = cov.original.value >= 1;

  const questions: IncidentQuestion[] = [];
  for (const q of def.questions) {
    let fact = '';
    let distractors: string[] = [];
    let known = false;
    let needs = '';
    switch (q.kind) {
      case 'info':
        fact = def.facts.info;
        distractors = def.facts.infoDistractors;
        known = origKept;
        needs = 'Documento original conservado en el SGDEA';
        break;
      case 'rule': {
        const ds = result.decisive;
        const rule = ds?.rule;
        const current = (id: string, v: string) => (def.ruleChange?.ruleId === id ? def.ruleChange.to : v);
        if (rule) fact = `${rule.id} v${rule.version} · ${rule.title}`;
        else if (ds?.kind === 'human') fact = 'Ninguna regla automática: decidió el revisor humano';
        else if (ds) fact = 'Una condición técnica del flujo, sin regla de negocio asociada';
        else fact = 'Ninguna: el caso avanzó sin evaluar reglas';
        const others = sc.rules.filter((r) => r.id !== rule?.id);
        if (rule && def.ruleChange?.ruleId === rule.id) distractors.push(`${rule.id} v${current(rule.id, rule.version)} · ${rule.title}`);
        distractors.push(...others.slice(0, 2).map((r) => `${r.id} v${current(r.id, r.version)} · ${r.title}`));
        if (!rule) distractors.unshift(def.ruleChange ? `${def.ruleChange.ruleId} v${def.ruleChange.to} · ${sc.rules.find((r) => r.id === def.ruleChange!.ruleId)?.title}` : 'R-01 v1.0');
        known = rule ? versionKept : decKept;
        needs = 'Registro de decisión con versión de la regla, conservado en el SGDEA';
        break;
      }
      case 'actor':
        fact = result.decidedBy?.actor ?? 'Nadie: el caso no llegó a una decisión';
        distractors = def.facts.actorDistractors.filter((a) => a !== fact);
        known = actorKept;
        needs = 'Registro de decisión con actor, o bitácora conservada';
        break;
      case 'time': {
        const at = result.decidedBy?.at ?? result.events[result.events.length - 1]?.at;
        fact = fmtDate(at);
        const t = at ? Date.parse(at) : Date.parse(sc.baseTime);
        distractors = [fmtDate(new Date(t + 86400000 + 2 * 3600000).toISOString()), fmtDate(new Date(t - 3 * 3600000 - 17 * 60000).toISOString())];
        known = decKept || logKept;
        needs = 'Registro de decisión o bitácora conservada';
        break;
      }
      case 'access': {
        const a = def.facts.access!;
        const protectedOk = !!result.accessApplied && result.accessApplied.logged && accessRank(result.accessApplied.level) >= accessRank(sc.requiredAccessLevel ?? 'reservada') && conserved.some((e) => e.type === 'access');
        fact = protectedOk ? a.protected : a.unprotected;
        distractors = a.distractors;
        known = protectedOk;
        needs = 'Control de acceso con registro de accesos, conservado en el SGDEA';
        break;
      }
      case 'sufficiency':
        break;
    }
    if (q.kind === 'sufficiency') continue;
    const opts = uniq([{ id: 'fact', label: fact }, ...distractors.slice(0, 2).map((d, i) => ({ id: `d${i}`, label: d }))]);
    const options = [...shuffle(opts, sc.id + q.id), { id: 'unknown', label: UNKNOWN }];
    questions.push({
      id: q.id, kind: q.kind, prompt: q.prompt, options,
      correctId: known ? 'fact' : 'unknown',
      explanation: known ? `Los registros conservados lo demuestran: ${fact}.` : `Ese dato existió durante la ejecución, pero no se conservó. Se necesitaba: ${needs.toLowerCase()}.`,
      needs,
    });
  }

  const actualGaps = def.requiredEvidence.filter((r) => cov[r].applicable && cov[r].value < 0.99);
  const suff = def.questions.find((q) => q.kind === 'sufficiency');
  if (suff) {
    questions.push({
      id: suff.id, kind: 'sufficiency', prompt: suff.prompt,
      options: [
        { id: 'yes', label: 'Sí: lo conservado permite justificar el resultado' },
        { id: 'no', label: 'No: faltan evidencias para justificar el resultado' },
      ],
      correctId: actualGaps.length ? 'no' : 'yes',
      explanation: actualGaps.length ? `Faltan: ${actualGaps.map((g) => REQ_LABEL[g].toLowerCase()).join(', ')}.` : 'Todas las evidencias exigidas por la auditoría se conservaron.',
      needs: 'Todas las evidencias exigidas',
    });
  }
  const gapIds = REQ_ORDER.filter((r) => def.requiredEvidence.includes(r) || def.decoyEvidence.includes(r));
  return {
    def, item, result, failure, framing: result.status === 'error' && def.framingError ? def.framingError : failure ? def.framingFailure : def.framingSuccess, incidentDate,
    conserved, lost, coverage: cov, questions,
    gapOptions: gapIds.map((id) => ({ id, label: REQ_LABEL[id] })),
    actualGaps,
  };
}

export function scoreIncident(view: IncidentView | null, answers: IncidentAnswers | undefined, v2?: RunResult, sc?: Scenario): DimensionScore {
  const meta = DIMENSION_META.incident;
  if (!view || !answers) return { id: 'incident', label: meta.label, max: 10, score: 0, lines: [{ label: 'El incidente aún no se ha resuelto', points: 0, max: 10, tone: 'warn' }] };
  const lines: ScoreLine[] = [];
  const total = view.questions.length;
  const correct = view.questions.filter((q) => answers.questions[q.id] === q.correctId).length;
  lines.push({ label: `Reconstrucción: ${correct} de ${total} respuestas sustentadas en los registros`, points: (5 * correct) / Math.max(total, 1), max: 5, tone: correct === total ? 'good' : correct >= total / 2 ? 'warn' : 'bad' });
  const opts = view.gapOptions;
  const hits = opts.filter((o) => answers.gaps.includes(o.id) === view.actualGaps.includes(o.id)).length;
  lines.push({ label: `Brechas identificadas correctamente: ${hits} de ${opts.length}`, points: (2 * hits) / Math.max(opts.length, 1), max: 2, tone: hits === opts.length ? 'good' : 'warn' });
  if (v2 && sc) {
    const r2 = v2.items.find((r) => r.itemId === view.def.targetItem);
    if (r2) {
      const cov2 = reqCoverage(sc, view.item, r2, 'incident');
      const req = view.def.requiredEvidence.filter((x) => cov2[x].applicable);
      const ok = req.filter((x) => cov2[x].value >= 0.99).length;
      lines.push({ label: `Versión 2: conserva ${ok} de ${req.length} evidencias exigidas por la auditoría`, points: (3 * ok) / Math.max(req.length, 1), max: 3, tone: ok === req.length ? 'good' : ok ? 'warn' : 'bad', detail: 'Las mejoras aplican hacia adelante: no recuperan lo que la versión 1 no conservó.' });
    }
  } else {
    lines.push({ label: 'Versión 2 del flujo: pendiente de ejecutar', points: 0, max: 3, tone: 'warn' });
  }
  if (answers.explanation?.trim()) lines.push({ label: 'Explicación escrita: pendiente de revisión del docente', points: 0, max: 0, detail: 'Las respuestas abiertas no se califican automáticamente.' });
  const score = Math.round(Math.min(10, lines.reduce((a, l) => a + l.points, 0)) * 10) / 10;
  return { id: 'incident', label: meta.label, max: 10, score, lines: lines.map((l) => ({ ...l, points: Math.round(l.points * 10) / 10 })) };
}
