import { accessRank } from './catalog';
import { REQ_LABEL, REQ_ORDER, reqCoverage, type ReqCell } from './evidence';
import { DIMENSION_META, emptyIncident } from './scoring';
import { fnv, isoBogota } from './simulate';
import { isOpenCase } from './outcome';
import type { DimensionScore, EvidenceObj, IncidentDef, IncidentVariant, ItemResult, ReqId, RunResult, Scenario, ScoreLine, TestItem } from './types';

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
  variant: IncidentVariant;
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

// ── Variante del relato ─────────────────────────────────────

const PROTECTION_CODES = ['access-missing', 'sensitive-mail', 'unauthorized-review'];

/** Qué ocurrió con el caso objetivo en la versión 1, en el vocabulario del relato. */
export function incidentVariant(sc: Scenario, item: TestItem, r: ItemResult): IncidentVariant {
  const f = sc.incident.framing;
  if (r.status === 'error') return 'error';
  if (isOpenCase(r)) return 'open';
  if (r.decision === 'approved' && (item.expected.decision === 'rejected' || r.badDataEffect)) return f.critical ? 'critical' : 'wrong';
  if (!(r.correct && r.detailCorrect)) return r.decision === item.expected.decision && f.wrongDetail ? 'wrongDetail' : 'wrong';
  if (f.exposure && r.violations.some((v) => PROTECTION_CODES.includes(v.code))) return 'exposure';
  return 'success';
}

function detailLabel(sc: Scenario, detail?: string) {
  if (!detail) return 'otra dependencia';
  for (const rd of sc.routes) {
    const o = rd.options.find((x) => x.value === detail);
    if (o) return o.label;
  }
  return sc.closures.find((c) => c.id === detail)?.label.toLowerCase() ?? detail;
}

/** Todas las variantes del relato de un escenario, con la condición que activa cada una (modo docente). */
export function incidentVariants(sc: Scenario): Array<{ id: IncidentVariant; condition: string; text: string }> {
  const def = sc.incident;
  const item = sc.items.find((i) => i.id === def.targetItem)!;
  const exp = item.expected;
  const expLabel = exp.decision === 'approved' ? sc.outcomeLabels.approved : sc.outcomeLabels.rejected;
  const expDetail = exp.detail ? detailLabel(sc, exp.detail) : '';
  const t = item.id;
  const cond: Record<IncidentVariant, string> = {
    critical: `La versión 1 aprueba ${t}, que debía terminar en «${expLabel}${expDetail ? ` · ${expDetail}` : ''}».`,
    wrong: exp.decision === 'approved'
      ? `La versión 1 rechaza o devuelve ${t}, que debía terminar en «${expLabel}»${exp.detail && !def.framing.wrongDetail ? ', o lo envía a un destino distinto' : ''}.`
      : `La versión 1 rechaza ${t}, pero con un cierre distinto de «${expDetail || expLabel}».`,
    wrongDetail: `La versión 1 aprueba ${t}, pero lo asigna a un destino distinto de «${expDetail}».`,
    open: `La versión 1 termina ${t} sin aprobarlo ni rechazarlo (sin resultado · caso abierto).`,
    error: `La versión 1 se detiene en ${t} por un error no gestionado.`,
    exposure: `La versión 1 da el resultado esperado en ${t}, pero el documento reservado queda sin el control de acceso exigido.`,
    success: `La versión 1 da el resultado esperado en ${t}: la auditoría pide demostrarlo.`,
  };
  const order: IncidentVariant[] = ['critical', 'wrong', 'wrongDetail', 'open', 'error', 'exposure', 'success'];
  return order.filter((v) => def.framing[v]).map((v) => ({ id: v, condition: cond[v], text: def.framing[v]! }));
}

// ── Respuesta de «información usada», según lo que la ejecución realmente usó ──

function usedInformation(sc: Scenario, item: TestItem, r: ItemResult) {
  const docs = item.documents.map((d) => `${d.name} (${d.format})`).join(', ');
  const parts: string[] = [`${item.documents.length > 1 ? 'Los documentos recibidos' : 'El documento recibido'}: ${docs}`];
  let processed = false;
  const queries: string[] = [];
  const unusedQueries: string[] = [];
  for (const e of r.events) {
    if ((e.kind === 'ocr' || e.kind === 'extract') && e.result === 'ok') {
      const conf = e.output['Confianza simulada'];
      parts.push(`los datos que obtuvo ${e.kind === 'ocr' ? 'el OCR' : 'la extracción de información'}${conf && conf !== 'n/d' ? ` (confianza simulada del ${conf})` : ''}`);
      processed = true;
    }
    if (e.kind === 'classify_ai' && e.result === 'ok') {
      parts.push(`la clasificación automática «${e.output['categoría']}» (confianza simulada del ${e.output['confianza simulada']})`);
      processed = true;
    }
    if (e.kind === 'human') parts.push(`la revisión de ${e.actor}`);
  }
  for (const op of sc.operations.filter((o) => o.effect === 'ref')) {
    const done = r.events.some((e) => e.result === 'ok' && e.action === op.label);
    const sys = sc.systems.find((x) => x.id === op.system)?.name ?? op.system;
    // Se nombra el sistema solo si la operación no lo menciona ya
    const first = sys.split(/[\s(]/)[0];
    const text = `${op.label.charAt(0).toLowerCase()}${op.label.slice(1)}`;
    (done ? queries : unusedQueries).push(text.includes(first) ? text : `${text} en ${sys}`);
  }
  if (queries.length) parts.push(`la consulta: ${queries.join('; ')}`);
  const join = (p: string[]) => (p.length === 1 ? p[0] : `${p.slice(0, -1).join('; ')} y ${p[p.length - 1]}`);
  const fact = `${join(parts)}.`;
  // Distractores verosímiles: lo mismo con menos, o con algo que no ocurrió.
  const cands: string[] = [];
  if (parts.length > 1) cands.push(`${parts[0]}, sin ningún otro dato.`);
  if (unusedQueries.length) cands.push(`${join([...parts, `la consulta: ${unusedQueries[0]}`])}.`);
  if (!processed && item.format !== 'structured') cands.push(`${join([parts[0], 'los datos que obtuvo el OCR (confianza simulada del 97 %)'])}.`);
  cands.push(...sc.incident.facts.infoDistractors);
  return { fact, distractors: cands.filter((c) => c !== fact), processed, queried: queries.length > 0 };
}

export function buildIncident(sc: Scenario, run: RunResult): IncidentView | null {
  const def = sc.incident;
  const item = sc.items.find((i) => i.id === def.targetItem);
  const result = run.items.find((r) => r.itemId === def.targetItem);
  if (!item || !result) return null;
  const variant = incidentVariant(sc, item, result);
  const failure = variant !== 'success';
  const framing = (def.framing[variant] ?? def.framing.wrong).replace('{detalle}', detailLabel(sc, result.detail));
  const cov = reqCoverage(sc, item, result, 'incident');
  const conserved = result.evidence.filter((e) => e.custody === 'sgdea' || e.custody === 'business');
  const lost = result.evidence
    .filter((e) => e.custody === 'platform' || e.custody === 'process')
    .map((e) => ({ title: e.title, type: e.type, reason: e.custody === 'platform' ? 'Depurado por la política de retención de 30 días de la plataforma' : 'Solo existió durante la ejecución; nunca se capturó' }));
  const incidentDate = isoBogota(Date.parse(sc.baseTime) + def.daysLater * 86400000);

  const decEvs = conserved.filter((e) => e.type === 'decision');
  const logKept = conserved.some((e) => e.type === 'event_log');
  const derivedKept = conserved.some((e) => e.type === 'derived');
  const decKept = decEvs.length > 0;
  const actorKept = (decKept && result.decisionCapture.actor) || logKept;
  const versionKept = decKept && result.decisionCapture.version;
  const origKept = cov.original.value >= 1;
  const decided = result.decision !== null;

  // Efecto en el sistema de negocio: prueba cuándo se ejecutó la acción, no quién decidió.
  const effectEvent = result.events.find((e) => e.result === 'ok' && sc.operations.some((o) => o.effect === 'approve' && o.label === e.action));
  const effectOp = effectEvent ? sc.operations.find((o) => o.label === effectEvent.action) : undefined;
  const effectSys = effectOp ? sc.systems.find((x) => x.id === effectOp.system)?.name ?? effectOp.system : '';
  const effectKept = !!effectEvent && conserved.some((e) => e.custody === 'business' && e.phase === 'despues');

  const questions: IncidentQuestion[] = [];
  const push = (q: { id: string; kind: string; prompt: string }, fact: string, distractors: string[], known: boolean, needs: string, why: { known?: string; unknown: string }) => {
    const opts = uniq([{ id: 'fact', label: fact }, ...distractors.filter((d) => d !== fact).slice(0, 2).map((d, i) => ({ id: `d${i}`, label: d }))]);
    const options = [...shuffle(opts, sc.id + q.id), { id: 'unknown', label: UNKNOWN }];
    questions.push({ id: q.id, kind: q.kind, prompt: q.prompt, options, correctId: known ? 'fact' : 'unknown', explanation: known ? why.known ?? `Los registros conservados lo demuestran: ${fact}` : why.unknown, needs });
  };

  for (const q of def.questions) {
    switch (q.kind) {
      case 'info': {
        const u = usedInformation(sc, item, result);
        const known = origKept && (!u.processed || derivedKept || logKept);
        push(q, u.fact, u.distractors, known, 'Documento original conservado en el SGDEA (y, si hubo lectura automática, la representación derivada o la bitácora)', {
          unknown: !origKept
            ? 'No se conservó el documento original en el SGDEA: no puede demostrarse qué recibió y usó la automatización.'
            : 'Se conserva el original, pero no la representación derivada ni la bitácora: no puede demostrarse qué datos leyó la automatización ni con qué confianza.',
        });
        break;
      }
      case 'rule': {
        const ds = result.decisive;
        const rule = ds?.rule;
        const current = (id: string, v: string) => (def.ruleChange?.ruleId === id ? def.ruleChange.to : v);
        let fact: string;
        if (rule) fact = `${rule.id} v${rule.version} · ${rule.title}`;
        else if (ds?.kind === 'human') fact = 'Ninguna regla automática: decidió el revisor humano';
        else if (ds) fact = 'Una condición técnica del flujo, sin regla de negocio asociada';
        else fact = 'Ninguna: el caso avanzó sin evaluar reglas';
        const distractors: string[] = [];
        const others = sc.rules.filter((r) => r.id !== rule?.id);
        if (rule && def.ruleChange?.ruleId === rule.id) distractors.push(`${rule.id} v${current(rule.id, rule.version)} · ${rule.title}`);
        distractors.push(...others.slice(0, 2).map((r) => `${r.id} v${current(r.id, r.version)} · ${r.title}`));
        if (!rule) distractors.unshift(def.ruleChange ? `${def.ruleChange.ruleId} v${def.ruleChange.to} · ${sc.rules.find((r) => r.id === def.ruleChange!.ruleId)?.title}` : 'R-01 v1.0');
        const rc = def.ruleChange;
        push(q, fact, distractors, rule ? versionKept : decKept, 'Registro de decisión con versión de la regla, conservado en el SGDEA', {
          unknown: rule && !decKept
            ? `No se conservó ningún registro de la decisión: no puede demostrarse qué regla se aplicó${rc ? `, y como ${rc.ruleId} cambió a v${rc.to} el ${rc.date}, tampoco qué versión estaba vigente para este caso` : ''}.`
            : rule
              ? `La decisión se registró sin la versión de la regla${rc ? `: como ${rc.ruleId} cambió a v${rc.to} el ${rc.date}, hoy no puede demostrarse cuál de las dos se aplicó` : ': no puede demostrarse qué versión se aplicó'}.`
              : 'No se conservó ningún registro de decisión que muestre qué evaluó el flujo.',
        });
        break;
      }
      case 'actor': {
        if (decided) {
          const fact = result.decidedBy?.actor ?? 'Nadie: el caso no llegó a una decisión';
          push(q, fact, def.facts.actorDistractors, actorKept, 'Registro de decisión con actor, o bitácora conservada', {
            unknown: `Ningún registro conservado dice quién decidió: faltan el registro de decisión con el actor y la bitácora.${effectKept ? ` El registro de ${effectSys} prueba que la acción se ejecutó, pero no quién la autorizó.` : ''}`,
          });
        } else {
          const last = result.events[result.events.length - 1];
          const step = (e: (typeof result.events)[number]) => `«${e.title}»: ${e.resultLabel.charAt(0).toLowerCase()}${e.resultLabel.slice(1)}`;
          const fact = last ? step(last) : 'Ningún paso llegó a actuar';
          const others = result.events.slice(0, -1).reverse().map(step);
          push({ ...q, prompt: '¿Qué paso fue el último en actuar sobre el caso?' }, fact, [...others, ...def.facts.actorDistractors], logKept, 'Bitácora de ejecución conservada', {
            unknown: 'Nadie decidió: el caso quedó sin resultado. Sin bitácora conservada, tampoco puede saberse qué paso actuó por última vez.',
          });
        }
        break;
      }
      case 'time': {
        const at = decided ? result.decidedBy?.at : result.events[result.events.length - 1]?.at;
        const fact = fmtDate(at);
        const t = at ? Date.parse(at) : Date.parse(sc.baseTime);
        const distractors = [fmtDate(new Date(t + 86400000 + 2 * 3600000).toISOString()), fmtDate(new Date(t - 3 * 3600000 - 17 * 60000).toISOString())];
        if (decided) {
          push(q, fact, distractors, decKept || logKept, 'Registro de decisión o bitácora conservada', {
            known: `Los registros conservados lo demuestran: ${fact}.${effectKept ? ` Es la fecha de la decisión; la acción en ${effectSys} quedó registrada aparte.` : ''}`,
            unknown: `No se conservó el registro de la decisión ni la bitácora. La fecha de recepción que figura en la solicitud indica cuándo llegó el caso${effectKept ? `, y la del registro de ${effectSys}, cuándo se ejecutó la acción` : ''}: ${effectKept ? 'ninguna de las dos dice' : 'no dice'} cuándo se decidió.`,
          });
        } else {
          push({ ...q, prompt: '¿Cuándo se detuvo o quedó sin trámite el caso?' }, fact, distractors, logKept, 'Bitácora de ejecución conservada', {
            unknown: 'No hubo decisión. Sin bitácora conservada no puede fecharse cuándo se detuvo el caso: la fecha de recepción de la solicitud solo indica cuándo llegó.',
          });
        }
        // Pregunta explícita sobre el efecto: separa «cuándo se ejecutó» de «quién y por qué decidió».
        if (effectEvent && effectOp) {
          const ef = fmtDate(effectEvent.at);
          const te = Date.parse(effectEvent.at);
          push({ id: `${q.id}_effect`, kind: 'effect', prompt: `¿Qué demuestra el registro conservado en ${effectSys}?` },
            `Que «${effectOp.label.toLowerCase()}» se ejecutó el ${ef}; no quién lo decidió ni con qué regla`,
            [`Que el pago o la acción fue autorizado por el responsable designado el ${ef}`, `Que «${effectOp.label.toLowerCase()}» se ejecutó el ${fmtDate(new Date(te + 86400000).toISOString())}, con la regla vigente`],
            effectKept, `Registro de la operación en ${effectSys}`, {
              known: `El sistema de negocio conserva su propio registro: prueba cuándo se ejecutó la acción (${ef}). Quién decidió y con qué regla solo lo prueban el registro de decisión o la bitácora.`,
              unknown: `No hay registro de la operación en ${effectSys}.`,
            });
        }
        break;
      }
      case 'access': {
        const a = def.facts.access!;
        const protectedOk = !!result.accessApplied && result.accessApplied.logged && accessRank(result.accessApplied.level) >= accessRank(sc.requiredAccessLevel ?? 'reservada') && conserved.some((e) => e.type === 'access');
        push(q, protectedOk ? a.protected : a.unprotected, a.distractors, protectedOk, 'Control de acceso con registro de accesos, conservado en el SGDEA', {
          unknown: a.unknownExplanation ?? 'No hay registro de accesos conservado: no puede demostrarse quién consultó el documento después de la ejecución.',
        });
        break;
      }
      case 'sufficiency':
        break;
    }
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
    def, item, result, failure, variant, framing, incidentDate,
    conserved, lost, coverage: cov, questions,
    gapOptions: gapIds.map((id) => ({ id, label: REQ_LABEL[id] })),
    actualGaps,
  };
}

export function scoreIncident(view: IncidentView | null, answers: IncidentAnswers | undefined, v2?: RunResult, sc?: Scenario): DimensionScore {
  const meta = DIMENSION_META.incident;
  if (!view || !answers) return emptyIncident();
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
