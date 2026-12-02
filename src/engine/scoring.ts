import { KINDS } from './catalog';
import { REQ_LABEL, REQ_ORDER, hadExceptions, reqCoverage } from './evidence';
import { buildGraph, entryNodes, reachableFrom } from './validate';
import type { DimensionScore, Flow, ReqId, RunResult, Scenario, ScoreLine, ScoreReport } from './types';

const r1 = (x: number) => Math.round(x * 10) / 10;
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
const pct = (x: number) => `${Math.round(x * 100)} %`;

export const DIMENSION_META: Record<DimensionScore['id'], { label: string; max: number; short: string }> = {
  solution: { label: 'Solución al problema de negocio', max: 20, short: 'Solución' },
  efficiency: { label: 'Eficiencia de la automatización', max: 15, short: 'Eficiencia' },
  quality: { label: 'Calidad de datos y decisiones', max: 15, short: 'Calidad' },
  exceptions: { label: 'Gestión de excepciones', max: 15, short: 'Excepciones' },
  records: { label: 'Gestión documental y evidencias', max: 25, short: 'Evidencias' },
  incident: { label: 'Respuesta al incidente crítico', max: 10, short: 'Incidente' },
};

function dim(id: DimensionScore['id'], lines: ScoreLine[], floor = true): DimensionScore {
  const meta = DIMENSION_META[id];
  const raw = lines.reduce((a, l) => a + l.points, 0);
  return { id, label: meta.label, max: meta.max, score: r1(clamp(floor ? raw : raw, 0, meta.max)), lines: lines.map((l) => ({ ...l, points: r1(l.points) })) };
}

export function scoreSolution(sc: Scenario, run: RunResult): DimensionScore {
  const n = sc.items.length;
  const per = 20 / n;
  let full = 0, partial = 0, noEffect = 0;
  let pts = 0;
  for (const r of run.items) {
    if (!r.correct) continue;
    let s = r.detailCorrect ? 1 : 0.6;
    if (!r.detailCorrect) partial++;
    else full++;
    if (r.decision === 'approved' && !r.effectExecuted) { s *= 0.75; noEffect++; }
    pts += s * per;
  }
  const wrong = run.items.filter((r) => !r.correct);
  const criticals = run.items.filter((r) => r.critical);
  const lines: ScoreLine[] = [
    { label: `${full + partial} de ${n} casos con el resultado esperado`, points: pts, max: 20, tone: full + partial === n ? 'good' : full + partial >= n / 2 ? 'warn' : 'bad', detail: wrong.length ? `Incorrectos: ${wrong.map((w) => w.itemId).join(', ')}` : undefined },
  ];
  if (partial) lines.push({ label: `${partial} con decisión correcta pero cierre o destino distinto al esperado`, points: 0, max: 0, tone: 'warn' });
  if (noEffect) lines.push({ label: `${noEffect} aprobados sin ejecutar la acción en el sistema de negocio`, points: 0, max: 0, tone: 'warn' });
  if (criticals.length) lines.push({ label: `Errores críticos: ${criticals.map((c) => `${c.itemId} — ${c.critical}`).join(' ')}`, points: 0, max: 0, tone: 'bad' });
  return dim('solution', lines);
}

export const EFFICIENCY_CAP_APPROVE_ALL = 9;

export function scoreEfficiency(sc: Scenario, flow: Flow, run: RunResult): DimensionScore {
  const eligible = sc.items.filter((i) => !i.expected.human);
  // Procesamiento directo: el caso terminó sin error, con el resultado correcto y sin revisión humana.
  // Un caso aprobado por error no es «procesamiento directo»: es un error rápido.
  const stpItems = eligible.filter((i) => {
    const r = run.items.find((x) => x.itemId === i.id);
    return !!r && r.status === 'ok' && r.correct && r.detailCorrect && !r.humanReviewed;
  });
  const fastWrong = eligible.filter((i) => {
    const r = run.items.find((x) => x.itemId === i.id);
    return !!r && r.status === 'ok' && !r.humanReviewed && !(r.correct && r.detailCorrect);
  });
  const stp = eligible.length ? stpItems.length / eligible.length : 1;
  const unnecessaryHuman = eligible.filter((i) => run.items.find((x) => x.itemId === i.id)?.humanReviewed);
  const lines: ScoreLine[] = [
    { label: `Procesamiento directo correcto: ${stpItems.length} de ${eligible.length} casos que no requerían intervención humana`, points: 9 * stp, max: 9, tone: stp === 1 ? 'good' : stp >= 0.6 ? 'warn' : 'bad', detail: [unnecessaryHuman.length ? `Revisión humana innecesaria en ${unnecessaryHuman.map((u) => u.id).join(', ')}` : '', fastWrong.length ? `Sin intervención, pero con resultado incorrecto: ${fastWrong.map((u) => u.id).join(', ')}` : ''].filter(Boolean).join(' · ') || undefined },
  ];
  // Diseño sin pasos innecesarios
  const reasons = new Map<string, string>();
  run.items.forEach((r) => r.unnecessary.forEach((u) => reasons.set(`${u.nodeId}:${u.reason}`, u.reason)));
  const g = buildGraph(flow);
  const entry = entryNodes(flow)[0];
  const reach = entry ? reachableFrom(entry.id, g) : new Set<string>();
  const disconnected = flow.nodes.filter((n) => !reach.has(n.id));
  const rpaWithApi = flow.nodes.filter((n) => n.kind === 'rpa' && sc.operations.find((o) => o.id === n.config.op)?.nodeKinds.includes('api'));
  let lean = 6;
  const leanDetail: string[] = [];
  const u = Math.min(4, reasons.size);
  if (u) { lean -= u; leanDetail.push(...[...reasons.values()].slice(0, 3)); }
  if (disconnected.length) { lean -= Math.min(2, disconnected.length * 0.5); leanDetail.push(`${disconnected.length} componente(s) desconectado(s)`); }
  if (rpaWithApi.length) { lean -= 0.5 * rpaWithApi.length; leanDetail.push('RPA donde existía una API disponible (más lento y frágil)'); }
  lines.push({ label: 'Diseño sin automatizaciones innecesarias', points: clamp(lean, 0, 6), max: 6, tone: lean >= 6 ? 'good' : lean >= 3 ? 'warn' : 'bad', detail: leanDetail.join(' · ') || undefined });
  // Tope: si el flujo aprueba todos los casos, no distingue nada y su eficiencia es aparente.
  const raw = 9 * stp + clamp(lean, 0, 6);
  if (run.items.length && run.items.every((r) => r.decision === 'approved') && raw > EFFICIENCY_CAP_APPROVE_ALL) {
    lines.push({ label: `El flujo aprueba todos los casos: la eficiencia se limita a ${EFFICIENCY_CAP_APPROVE_ALL} de 15`, points: EFFICIENCY_CAP_APPROVE_ALL - raw, max: 0, tone: 'bad' });
  }
  return dim('efficiency', lines);
}

export function scoreQuality(sc: Scenario, run: RunResult): DimensionScore {
  const req = sc.items.filter((i) => i.expected.human);
  const covered = req.filter((i) => run.items.find((x) => x.itemId === i.id)?.humanReviewed);
  const hShare = req.length ? covered.length / req.length : 1;
  const bad = run.items.filter((r) => r.badDataEffect);
  const authItems = sc.items.filter((i) => i.expected.authorized && run.items.find((x) => x.itemId === i.id)?.decision === 'approved');
  const authOk = authItems.filter((i) => run.items.find((x) => x.itemId === i.id)?.decidedBy?.authorized);
  const aShare = authItems.length ? authOk.length / authItems.length : 1;
  const incoherent = run.items.flatMap((r) => r.violations.filter((v) => v.code === 'approve-after-reject' || v.code === 'effect-on-rejected'));
  const lines: ScoreLine[] = [
    { label: `Control humano donde el riesgo lo exige: ${covered.length} de ${req.length}`, points: 7 * hShare, max: 7, tone: hShare === 1 ? 'good' : hShare > 0 ? 'warn' : 'bad', detail: req.length - covered.length ? `Sin revisión: ${req.filter((i) => !covered.includes(i)).map((i) => i.id).join(', ')}` : undefined },
    { label: bad.length ? `${bad.length} dato(s) extraídos con error llegaron al sistema de negocio` : 'Ningún dato erróneo llegó al sistema de negocio', points: Math.max(0, 5 - 2.5 * bad.length), max: 5, tone: bad.length ? 'bad' : 'good' },
    { label: authItems.length ? `Aprobación por responsable autorizado: ${authOk.length} de ${authItems.length}` : 'Aprobación por responsable autorizado: sin casos que la requieran', points: 3 * aShare, max: 3, tone: aShare === 1 ? 'good' : 'bad' },
  ];
  if (incoherent.length) lines.push({ label: `Decisiones contradictorias: ${incoherent.length}`, points: -2 * incoherent.length, max: 0, tone: 'bad', detail: incoherent[0].message });
  return dim('quality', lines);
}

export function scoreExceptions(sc: Scenario, run: RunResult): DimensionScore {
  const set = sc.items.filter((i) => i.expected.exception || (run.items.find((x) => x.itemId === i.id)?.exceptions.length ?? 0) > 0);
  if (!set.length) return dim('exceptions', [{ label: 'Sin excepciones en los datos de prueba', points: 15, max: 15, tone: 'good' }]);
  let handled = 0, recorded = 0, comm = 0, commN = 0;
  const unhandled: string[] = [];
  for (const i of set) {
    const r = run.items.find((x) => x.itemId === i.id)!;
    if (r.status === 'ok' && r.decision === i.expected.decision && !r.badDataEffect) handled += 1;
    else if (r.status === 'ok') handled += 0.3;
    else unhandled.push(i.id);
    const exc = r.evidence.some((e) => e.type === 'exception' && e.custody !== 'process');
    const dec = r.evidence.some((e) => e.type === 'decision' && e.custody !== 'process');
    recorded += exc ? 1 : dec && hadExceptions(r) ? 0.5 : 0;
    if (i.expected.decision === 'rejected' && sc.notifyOnReject) {
      commN++;
      if (r.notified) comm++;
    }
  }
  const n = set.length;
  const lines: ScoreLine[] = [
    { label: `Excepciones resueltas por una ruta controlada: ${Math.round(handled)} de ${n}`, points: (8 * handled) / n, max: 8, tone: handled === n ? 'good' : handled >= n / 2 ? 'warn' : 'bad', detail: unhandled.length ? `Errores no gestionados: ${unhandled.join(', ')}` : undefined },
    { label: `Excepciones registradas como evidencia: ${Math.round(recorded)} de ${n}`, points: (4 * recorded) / n, max: 4, tone: recorded >= n ? 'good' : recorded > 0 ? 'warn' : 'bad' },
    { label: commN ? `Rechazos comunicados al solicitante: ${comm} de ${commN}` : 'Comunicación de rechazos: no aplica', points: commN ? (3 * comm) / commN : 3, max: 3, tone: !commN || comm === commN ? 'good' : 'warn' },
  ];
  return dim('exceptions', lines);
}

export function coverageByReq(sc: Scenario, run: RunResult, mode: 'run' | 'incident' = 'run') {
  const out: Array<{ req: ReqId; label: string; value: number; weight: number; applicable: number }> = [];
  const cells = sc.items.map((i) => reqCoverage(sc, i, run.items.find((r) => r.itemId === i.id)!, mode));
  for (const req of REQ_ORDER) {
    const w = sc.evidenceWeights[req] ?? 0;
    const app = cells.filter((c) => c[req].applicable);
    const v = app.length ? app.reduce((a, c) => a + c[req].value, 0) / app.length : 0;
    out.push({ req, label: REQ_LABEL[req], value: v, weight: w, applicable: app.length });
  }
  return out;
}

export function scoreRecords(sc: Scenario, run: RunResult): DimensionScore {
  const cov = coverageByReq(sc, run).filter((c) => c.weight > 0 && c.applicable > 0);
  const W = cov.reduce((a, c) => a + c.weight, 0) || 1;
  const lines: ScoreLine[] = cov.map((c) => ({
    label: `${c.label}: ${pct(c.value)}`,
    points: (25 * c.weight * c.value) / W,
    max: (25 * c.weight) / W,
    tone: c.value >= 0.95 ? 'good' : c.value >= 0.45 ? 'warn' : 'bad',
  }));
  const vio = run.items.flatMap((r) => r.violations);
  const over = vio.filter((v) => v.code === 'over-capture');
  const overLog = vio.filter((v) => v.code === 'over-capture-log');
  const mail = vio.filter((v) => v.code === 'sensitive-mail');
  const review = vio.filter((v) => v.code === 'unauthorized-review');
  if (over.length) lines.push({ label: 'Captura indiscriminada en metadatos', points: -3, max: 0, tone: 'bad', detail: over[0].message });
  if (overLog.length) lines.push({ label: 'Captura indiscriminada de tráfico técnico', points: -2, max: 0, tone: 'bad', detail: 'Más registros no significan más evidencia: también son más datos que valorar y proteger.' });
  if (mail.length) lines.push({ label: `Información restringida enviada por correo (${mail.length})`, points: -Math.min(4, 2 * mail.length), max: 0, tone: 'bad' });
  if (review.length) lines.push({ label: `Revisión por un rol sin acceso autorizado (${review.length})`, points: -Math.min(4, 2 * review.length), max: 0, tone: 'bad' });
  const d = dim('records', lines);
  return d;
}

export function emptyIncident(): DimensionScore {
  return { id: 'incident', label: DIMENSION_META.incident.label, max: 10, score: 0, pending: true, lines: [{ label: 'Pendiente: el incidente aún no se ha resuelto', points: 0, max: 10, tone: 'warn' }] };
}

export function riskControl(sc: Scenario, run: RunResult) {
  const cov = coverageByReq(sc, run);
  return sc.risks.map((rk) => {
    let controlled = false;
    let how = '';
    const c = rk.control;
    if (c.type === 'check') {
      controlled = run.items.some((r) => r.checksEvaluated.includes(c.id));
      how = controlled ? 'Se evalúa una validación específica' : 'Ningún paso evalúa este control';
    } else if (c.type === 'req') {
      const v = cov.find((x) => x.req === c.id)?.value ?? 0;
      controlled = v >= 0.75;
      how = `${REQ_LABEL[c.id]}: ${pct(v)}`;
    } else if (c.type === 'human') {
      const req = sc.items.filter((i) => i.expected.human);
      controlled = req.every((i) => run.items.find((x) => x.itemId === i.id)?.humanReviewed);
      how = controlled ? 'Revisión humana en los casos de riesgo' : 'Casos de riesgo sin revisión humana';
    } else if (c.type === 'authorized') {
      const items = sc.items.filter((i) => i.expected.authorized);
      controlled = items.every((i) => {
        const r = run.items.find((x) => x.itemId === i.id);
        return r?.decision !== 'approved' || r.decidedBy?.authorized;
      });
      how = controlled ? 'Aprueba el responsable autorizado' : 'Hubo aprobaciones sin responsable autorizado';
    } else if (c.type === 'exceptions') {
      controlled = run.items.every((r) => r.status === 'ok');
      how = controlled ? 'Todas las excepciones tienen ruta' : 'Hay excepciones sin ruta de gestión';
    }
    return { id: rk.id, text: rk.text, controlled, how };
  });
}

/**
 * Diagnóstico según dos ejes (0–100), con cortes en 50 y 75:
 *  - Gobernada: ambos ≥ 75.
 *  - Controlada: ambos ≥ 50 (y no ambos ≥ 75).
 *  - Funcional: eficiencia ≥ 50, capacidad probatoria < 50.
 *  - Documentada: eficiencia < 50, capacidad probatoria ≥ 50.
 *  - Frágil: ambos < 50.
 */
export function categorize(operational: number, probative: number): ScoreReport['category'] {
  if (operational >= 75 && probative >= 75) return 'gobernada';
  if (operational >= 50 && probative >= 50) return 'controlada';
  if (operational >= 50) return 'funcional';
  if (probative >= 50) return 'documentada';
  return 'fragil';
}

export const CATEGORY_ORDER: ScoreReport['category'][] = ['fragil', 'documentada', 'funcional', 'controlada', 'gobernada'];

export const CATEGORY_TEXT: Record<ScoreReport['category'], { label: string; short: string; tagline: string; rule: string; summary: string }> = {
  fragil: { rule: 'Eficiencia < 50 y capacidad probatoria < 50', label: 'Automatización frágil', short: 'Frágil', tagline: 'No resuelve ni demuestra', summary: 'El flujo no resuelve de forma confiable el problema de negocio y tampoco conserva con qué demostrar lo ocurrido.' },
  documentada: { rule: 'Eficiencia < 50 y capacidad probatoria ≥ 50', label: 'Automatización documentada', short: 'Documentada', tagline: 'Demuestra lo que hizo, pero no resuelve el problema', summary: 'Demuestra lo que hizo, pero no resuelve el problema: conserva evidencias de resultados que no son los esperados.' },
  funcional: { rule: 'Eficiencia ≥ 50 y capacidad probatoria < 50', label: 'Automatización funcional', short: 'Funcional', tagline: 'Funciona, pero no demuestra', summary: 'El proceso funciona, pero la organización no podría demostrar con evidencias lo que ocurrió.' },
  controlada: { rule: 'Ambas ≥ 50, sin que las dos lleguen a 75', label: 'Automatización controlada', short: 'Controlada', tagline: 'Resuelve y documenta, con brechas por cerrar', summary: 'Hay controles de negocio y evidencias, con brechas puntuales que conviene cerrar antes de producción.' },
  gobernada: { rule: 'Ambas ≥ 75', label: 'Automatización gobernada', short: 'Gobernada', tagline: 'Eficiente y demostrable', summary: 'El flujo es eficiente y, además, permite explicar, reconstruir y demostrar cada resultado.' },
};

export function scoreAll(sc: Scenario, flow: Flow, run: RunResult, incident?: DimensionScore): ScoreReport {
  const dims = [scoreSolution(sc, run), scoreEfficiency(sc, flow, run), scoreQuality(sc, run), scoreExceptions(sc, run), scoreRecords(sc, run), incident ?? emptyIncident()];
  const get = (id: DimensionScore['id']) => dims.find((d) => d.id === id)!.score;
  const total = r1(dims.reduce((a, d) => a + d.score, 0));
  const operational = Math.round(((get('solution') + get('efficiency') + get('quality')) / 50) * 100);
  const probative = incident ? Math.round(((get('records') + get('incident')) / 35) * 100) : Math.round((get('records') / 25) * 100);
  const category = categorize(operational, probative);
  const cov = coverageByReq(sc, run);
  // Diagnóstico sustentado en las reglas
  const notes: string[] = [CATEGORY_TEXT[category].summary];
  const weakest = cov.filter((c) => c.weight > 0 && c.applicable > 0).sort((a, b) => a.value - b.value)[0];
  if (weakest && weakest.value < 0.75) notes.push(`La brecha documental más importante es «${weakest.label.toLowerCase()}» (${pct(weakest.value)} de cobertura).`);
  const sol = dims[0];
  if (sol.score < 14) notes.push(`Solo ${run.totals.correct} de ${run.items.length} casos terminan con el resultado esperado.`);
  const dc = run.items.filter((r) => r.decisionCapture.captured > 0);
  if (dc.length && dc.every((r) => !r.decisionCapture.version)) notes.push('Las decisiones se registran sin la versión de la regla: un cambio posterior de la regla impedirá saber cuál se aplicó.');
  if (run.items.some((r) => r.evidence.some((e) => e.custody === 'platform'))) notes.push('Parte de lo capturado queda solo en la bitácora de la plataforma, que se depura a los 30 días.');
  if (operational >= 50 && probative < 50) notes.push('Es una automatización eficiente pero débil desde la perspectiva documental.');
  if (operational < 50 && probative >= 50) notes.push('Conserva evidencias, pero de un proceso que no da el resultado esperado: documentar no reemplaza resolver.');
  return { dimensions: dims, total, max: 100, operational, probative, category, diagnosis: notes.slice(0, 4).join(' '), coverage: cov.map(({ req, label, value, weight }) => ({ req, label, value, weight })), risks: riskControl(sc, run) };
}

/** Recuento de componentes por categoría (para el informe). */
export function flowComposition(flow: Flow) {
  const c: Record<string, number> = {};
  flow.nodes.forEach((n) => (c[KINDS[n.kind].category] = (c[KINDS[n.kind].category] ?? 0) + 1));
  return c;
}
