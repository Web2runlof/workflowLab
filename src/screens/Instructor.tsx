import { useMemo, useState } from 'react';
import { Check, Copy, FileUp, Play, RotateCcw, Trash2, ExternalLink } from 'lucide-react';
import { Logo, Status } from '../components/ui';
import { SCENARIOS } from '../data/scenarios';
import { assignmentLink, baseUrl } from '../lib/router';
import { lockInstructor } from '../lib/instructorKey';
import { simulate, flowHash } from '../engine/simulate';
import { scoreAll, CATEGORY_TEXT, DIMENSION_META } from '../engine/scoring';
import { REQ_LABEL } from '../engine/evidence';
import { buildIncident, incidentVariants } from '../engine/incident';
import type { IncidentVariant } from '../engine/types';
import { FlowSvg, wrapFlow } from '../visuals/FlowSvg';
import { Quadrant } from '../visuals/Charts';
import { emptySession, isValidSession, useSession, type SessionData } from '../state/store';
import { computeSession } from '../state/computed';
import { FINAL_QUESTIONS } from './Dashboard';
import { downloadText, pts } from '../lib/format';
import type { CaseId, ScoreReport } from '../engine/types';

const VARIANT_NAME: Record<IncidentVariant, string> = {
  critical: 'Aprobación indebida.',
  wrong: 'Resultado equivocado.',
  wrongDetail: 'Destino equivocado.',
  open: 'Sin resultado.',
  error: 'Error no gestionado.',
  exposure: 'Exposición de datos.',
  success: 'Acierto.',
};

type Tab = 'cases' | 'rules' | 'results' | 'discussion' | 'demo';

function CopyLink({ id }: { id: string }) {
  const [ok, setOk] = useState(false);
  const [manual, setManual] = useState(false);
  const link = assignmentLink(id);
  if (manual) return <input className="input input-sm" readOnly value={link} onFocus={(e) => e.target.select()} aria-label="Enlace de asignación para copiar" autoFocus />;
  return (
    <button
      className="btn btn-sm"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(link);
        } catch {
          setManual(true);
        }
        setOk(true);
        setTimeout(() => setOk(false), 1600);
      }}
    >
      {ok ? <Check size={14} /> : <Copy size={14} />} {ok ? 'Enlace copiado' : 'Copiar enlace de asignación'}
    </button>
  );
}

interface Imported {
  file: string;
  session: SessionData;
  report: ScoreReport | null;
}

export function Instructor() {
  const [tab, setTab] = useState<Tab>('cases');
  const [openCase, setOpenCase] = useState<CaseId | null>('01');
  const [imported, setImported] = useState<Imported[]>([]);
  const [msg, setMsg] = useState('');
  const [confirmWipe, setConfirmWipe] = useState(false);
  const importSession = useSession((s) => s.importSession);
  const reset = useSession((s) => s.reset);

  const refScores = useMemo(() => Object.fromEntries(SCENARIOS.map((sc) => [sc.id, scoreAll(sc, sc.solution, simulate(sc.solution, sc))])), []);
  const starterVariant = useMemo(() => Object.fromEntries(SCENARIOS.map((sc) => [sc.id, buildIncident(sc, simulate(sc.starter, sc))?.variant])), []);
  const refVariant = useMemo(() => Object.fromEntries(SCENARIOS.map((sc) => [sc.id, buildIncident(sc, simulate(sc.solution, sc))?.variant])), []);
  const starterScores = useMemo(() => Object.fromEntries(SCENARIOS.map((sc) => [sc.id, scoreAll(sc, sc.starter, simulate(sc.starter, sc))])), []);

  const onFiles = async (files: FileList | null) => {
    if (!files) return;
    const out: Imported[] = [];
    const bad: string[] = [];
    for (const f of Array.from(files)) {
      try {
        const parsed = JSON.parse(await f.text());
        const s = parsed.session ?? parsed;
        if (!isValidSession(s)) throw new Error();
        const c = computeSession(s);
        out.push({ file: f.name, session: s, report: c?.report1 ?? null });
      } catch {
        bad.push(f.name);
      }
    }
    setImported((prev) => {
      const map = new Map(prev.map((p) => [p.session.id, p]));
      out.forEach((o) => map.set(o.session.id, o));
      return [...map.values()];
    });
    setMsg(`${out.length} resultado(s) importado(s).${bad.length ? ` No se pudieron leer: ${bad.join(', ')}.` : ''}`);
  };

  const ranking = [...imported].sort((a, b) => (b.report?.total ?? -1) - (a.report?.total ?? -1));

  const loadDemo = (id: CaseId) => {
    const sc = SCENARIOS.find((x) => x.id === id)!;
    const now = Date.now();
    const s: SessionData = {
      ...emptySession(),
      group: { name: 'Demostración docente', members: [] },
      caseId: id,
      flowV1: wrapFlow(JSON.parse(JSON.stringify(sc.solution)), 8),
      ranV1Hash: flowHash(wrapFlow(JSON.parse(JSON.stringify(sc.solution)), 8)),
      runsV1: 1,
      startedAt: now,
      stage: 'design',
      stageStarted: { brief: now, design: now },
      incident: { unlocked: true, started: false, submitted: false, answers: { questions: {}, gaps: [], explanation: '' } },
    };
    importSession(s);
    window.location.href = `${baseUrl()}#/editor`;
  };

  return (
    <div className="instr">
      <header className="instr-top">
        <Logo />
        <span className="instr-mode">Modo docente</span>
        <a className="btn btn-sm btn-ghost" href={baseUrl()}><ExternalLink size={14} /> Abrir la vista de estudiantes</a>
        <button className="btn btn-sm btn-ghost" onClick={() => { lockInstructor(); window.location.href = baseUrl(); }}>Cerrar el modo docente</button>
      </header>
      <nav className="instr-tabs" role="tablist" aria-label="Secciones del modo docente">
        {([['cases', 'Escenarios y asignación'], ['rules', 'Reglas de evaluación'], ['results', 'Resultados de los grupos'], ['discussion', 'Preguntas de discusión'], ['demo', 'Demostración']] as const).map(([id, l]) => (
          <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>{l}</button>
        ))}
      </nav>
      <main className="instr-main">
        {tab === 'cases' && (
          <section>
            <p className="instr-note">
              Asigne un caso a cada grupo con su enlace. GitHub Pages no tiene servidor: la asignación no es exclusiva entre dispositivos; coordínela usted. Cada grupo guarda su avance en su propio navegador.
            </p>
            <ul className="instr-cases">
              {SCENARIOS.map((sc) => {
                const isOpen = openCase === sc.id;
                return (
                  <li key={sc.id} className={isOpen ? 'is-open' : ''}>
                    <div className="ic-row">
                      <span className="ic-n mono">{sc.id}</span>
                      <div className="ic-t"><b>{sc.area}</b><span>{sc.title} · {sc.organization.name}</span></div>
                      <span className="mono ic-link">?case={sc.id}</span>
                      <CopyLink id={sc.id} />
                      <button className="btn btn-sm" onClick={() => setOpenCase(isOpen ? null : sc.id)} aria-expanded={isOpen}>{isOpen ? 'Ocultar' : 'Ver detalle'}</button>
                    </div>
                    {isOpen && (
                      <div className="ic-detail">
                        <div className="ic-cols">
                          <div>
                            <h3>Resultados esperados</h3>
                            <table className="rp-table">
                              <thead><tr><th>Caso</th><th>Situación</th><th>Resultado</th><th>Humano</th><th>Justificación</th></tr></thead>
                              <tbody>
                                {sc.items.map((it) => (
                                  <tr key={it.id}>
                                    <td className="mono">{it.id}</td><td>{it.situation}</td>
                                    <td>{it.expected.decision === 'approved' ? sc.outcomeLabels.approved : sc.outcomeLabels.rejected}{it.expected.detail ? ` (${sc.closures.find((c) => c.id === it.expected.detail)?.label ?? it.expected.detail})` : ''}</td>
                                    <td>{it.expected.human ? 'Sí' : 'No'}</td><td>{it.expected.rationale}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                          <div>
                            <h3>Incidente</h3>
                            <p><b>{sc.incident.type}</b> sobre <span className="mono">{sc.incident.targetItem}</span>, {sc.incident.daysLater} días después. El relato depende de lo que la versión 1 del grupo hizo con ese caso:</p>
                            <ul className="ic-variants">
                              {incidentVariants(sc).map((v) => (
                                <li key={v.id}>
                                  <p className="ic-v-cond"><b>{VARIANT_NAME[v.id]}</b> {v.condition}
                                    {starterVariant[sc.id] === v.id && <Status tone="warn">Flujo inicial</Status>}
                                    {refVariant[sc.id] === v.id && <Status tone="good">Solución de referencia</Status>}
                                  </p>
                                  <p className="ic-v-text">{v.text}</p>
                                </li>
                              ))}
                            </ul>
                            <p className="muted">Descripción del documento objetivo: {sc.incident.facts.info}. La respuesta a «¿qué información se usó?» se arma con lo que la ejecución realmente usó.</p>
                            <p className="muted">Evidencias exigidas: {sc.incident.requiredEvidence.map((r) => REQ_LABEL[r].toLowerCase()).join(', ')}.</p>
                            {sc.incident.ruleChange && <p className="muted">Cambio de regla: {sc.incident.ruleChange.ruleId} v{sc.incident.ruleChange.from} → v{sc.incident.ruleChange.to}. {sc.incident.ruleChange.description}</p>}
                            <h3>Puntuaciones de referencia</h3>
                            <p>Flujo inicial: <b className="mono">{pts(starterScores[sc.id].total)}</b> ({CATEGORY_TEXT[starterScores[sc.id].category].label}) · Solución de referencia: <b className="mono">{pts(refScores[sc.id].total)}</b>/90 antes del incidente ({CATEGORY_TEXT[refScores[sc.id].category].label}).</p>
                            <button className="btn btn-sm btn-primary" onClick={() => loadDemo(sc.id)}><Play size={14} /> Abrir la solución en una demostración</button>
                          </div>
                        </div>
                        <h3>Posible solución</h3>
                        <div className="ic-diagram"><FlowSvg flow={sc.solution} sc={sc} wrap={7} /></div>
                        <p className="muted">Es una de varias soluciones válidas. El motor evalúa comportamiento, no la forma del diagrama.</p>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {tab === 'rules' && (
          <section className="instr-rules">
            <h2>Reglas de evaluación (100 puntos)</h2>
            <p>Las dimensiones 1 a 5 se calculan con la versión 1 del flujo, la que estuvo «en producción». La versión 2 se informa como proyección y aporta puntos solo dentro de la respuesta al incidente.</p>
            <table className="rp-table">
              <thead><tr><th>Dimensión</th><th>Puntos</th><th>Cómo se calcula</th></tr></thead>
              <tbody>
                <tr><td>{DIMENSION_META.solution.label}</td><td className="mono">20</td><td>Proporción de casos con el resultado esperado. Decisión correcta con cierre o destino distinto: 60 %. Aprobado sin ejecutar la acción en el sistema de negocio: 75 %. Un dato extraído con error que llega al sistema de negocio anula el acierto.</td></tr>
                <tr><td>{DIMENSION_META.efficiency.label}</td><td className="mono">15</td><td>9 puntos por procesamiento directo de los casos que no requerían intervención humana. 6 puntos por diseño sin pasos innecesarios: OCR o extracción sobre datos estructurados, validaciones repetidas, componentes desconectados o RPA donde había API.</td></tr>
                <tr><td>{DIMENSION_META.quality.label}</td><td className="mono">15</td><td>7 puntos por revisión humana donde el riesgo la exige, 5 por evitar que datos extraídos con error lleguen al sistema de negocio y 3 por aprobaciones del responsable autorizado. Decisiones contradictorias restan.</td></tr>
                <tr><td>{DIMENSION_META.exceptions.label}</td><td className="mono">15</td><td>Sobre los casos con excepciones: 8 puntos por resolverlas por una ruta controlada, 4 por registrarlas como evidencia y 3 por comunicar los rechazos al solicitante.</td></tr>
                <tr><td>{DIMENSION_META.records.label}</td><td className="mono">25</td><td>Cobertura ponderada de nueve requisitos (original, metadatos mínimos, bitácora, decisiones con versión y actor, excepciones, expediente, SGDEA, integridad y acceso), con pesos propios de cada caso. Lo capturado sin transferir al SGDEA vale la mitad. Restan la captura indiscriminada, el envío de información reservada por correo y la revisión por roles no autorizados.</td></tr>
                <tr><td>{DIMENSION_META.incident.label}</td><td className="mono">10</td><td>5 puntos por respuestas sustentadas en los registros conservados (la respuesta correcta puede ser «no puede determinarse»), 2 por identificar las brechas y 3 si la versión 2 conservaría las evidencias exigidas. La explicación escrita queda para su revisión.</td></tr>
              </tbody>
            </table>
            <h3>Diagnóstico</h3>
            <p>Eficiencia operativa = (solución + eficiencia + calidad) / 50. Capacidad probatoria = (evidencias + incidente) / 35. Gobernada: ambas ≥ 75. Controlada: ambas ≥ 50. Funcional: eficiencia ≥ 50 y capacidad probatoria &lt; 50. Frágil: eficiencia &lt; 50.</p>
            <p className="muted">No se penaliza la ausencia de una tecnología específica: se evalúa si el flujo cumple el objetivo y controla los riesgos del caso.</p>
          </section>
        )}

        {tab === 'results' && (
          <section className="instr-results">
            <div className="ir-head">
              <div>
                <h2>Resultados de los grupos</h2>
                <p className="muted">Importe los archivos JSON exportados por cada grupo. La clasificación se calcula solo con los resultados importados aquí y se recalcula con el motor, no con valores del archivo.</p>
              </div>
              <label className="btn btn-primary">
                <FileUp size={15} /> Importar resultados (JSON)
                <input type="file" accept="application/json,.json" multiple hidden onChange={(e) => { onFiles(e.target.files); e.target.value = ''; }} />
              </label>
            </div>
            {msg && <p className="instr-msg" role="status">{msg}</p>}
            {ranking.length ? (
              <>
                <div className="ir-grid">
                  <table className="rp-table ir-table">
                    <thead><tr><th>#</th><th>Grupo</th><th>Caso</th>{(['solution', 'efficiency', 'quality', 'exceptions', 'records', 'incident'] as const).map((d) => <th key={d}>{DIMENSION_META[d].short}</th>)}<th>Total</th><th>Diagnóstico</th><th /></tr></thead>
                    <tbody>
                      {ranking.map((g, i) => (
                        <tr key={g.session.id}>
                          <td className="mono">{i + 1}</td>
                          <td><b>{g.session.group?.name}</b><span className="muted ir-file">{g.file}</span></td>
                          <td className="mono">{g.session.caseId}</td>
                          {(g.report?.dimensions ?? []).map((d) => <td key={d.id} className="mono">{pts(d.score)}</td>)}
                          {!g.report && <td colSpan={6} className="muted">Sin ejecución</td>}
                          <td className="mono"><b>{pts(g.report?.total)}</b></td>
                          <td>{g.report ? <Status tone={g.report.category === 'gobernada' ? 'good' : g.report.category === 'controlada' ? 'info' : g.report.category === 'funcional' ? 'warn' : 'bad'}>{CATEGORY_TEXT[g.report.category].label}</Status> : '—'}</td>
                          <td><button className="btn btn-sm btn-ghost btn-icon" aria-label={`Quitar ${g.session.group?.name}`} onClick={() => setImported(imported.filter((x) => x !== g))}><Trash2 size={14} /></button></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <div className="ir-quad">
                    <Quadrant points={ranking.filter((g) => g.report).map((g) => ({ id: g.session.id, label: `${g.session.group?.name} · caso ${g.session.caseId}`, x: g.report!.operational, y: g.report!.probative, tone: 'g' as const }))} />
                  </div>
                </div>
                <div className="ir-actions">
                  <button className="btn btn-sm" onClick={() => downloadText('flowlab-clasificacion.csv', ['posicion,grupo,caso,total,diagnostico', ...ranking.map((g, i) => `${i + 1},"${g.session.group?.name}",${g.session.caseId},${g.report?.total ?? ''},${g.report ? CATEGORY_TEXT[g.report.category].label : ''}`)].join('\n'), 'text/csv')}>Exportar clasificación (CSV)</button>
                </div>
                <h3>Respuestas abiertas para revisión</h3>
                <div className="ir-open">
                  {ranking.map((g) => (
                    <details key={g.session.id}>
                      <summary><b>{g.session.group?.name}</b> · caso {g.session.caseId}</summary>
                      <p><b>Incidente:</b> {g.session.incident.answers.explanation || <span className="muted">Sin respuesta</span>}</p>
                      {FINAL_QUESTIONS.map((f) => <p key={f.k}><b>{f.q}</b> {g.session.finalAnswers[f.k] || <span className="muted">Sin respuesta</span>}</p>)}
                    </details>
                  ))}
                </div>
              </>
            ) : <div className="ir-empty">Aún no hay resultados importados.</div>}
          </section>
        )}

        {tab === 'discussion' && (
          <section className="instr-disc">
            <h2>Preguntas para la socialización</h2>
            <ol>{FINAL_QUESTIONS.map((f) => <li key={f.k}>{f.q}</li>)}</ol>
            {SCENARIOS.map((sc) => (
              <div key={sc.id} className="disc-case">
                <h3><span className="mono">{sc.id}</span> {sc.area}</h3>
                <ul>{sc.discussion.map((q) => <li key={q}>{q}</li>)}</ul>
              </div>
            ))}
          </section>
        )}

        {tab === 'demo' && (
          <section className="instr-demo">
            <h2>Demostración</h2>
            <p>Abre la solución de referencia de un caso como si fuera un grupo, para mostrar el recorrido completo. Reemplaza la sesión guardada en este navegador.</p>
            <div className="demo-grid">
              {SCENARIOS.map((sc) => (
                <button key={sc.id} className="demo-card" onClick={() => loadDemo(sc.id)}>
                  <span className="mono">{sc.id}</span><b>{sc.area}</b><span>{sc.title}</span>
                </button>
              ))}
            </div>
            {!confirmWipe ? (
              <button className="btn btn-danger" onClick={() => setConfirmWipe(true)}><RotateCcw size={15} /> Reiniciar la demostración</button>
            ) : (
              <span className="ed-confirm" role="alert">Se borrará la sesión guardada en este navegador.
                <button className="btn btn-sm" onClick={() => setConfirmWipe(false)}>Cancelar</button>
                <button className="btn btn-sm btn-danger" onClick={() => { reset(); setConfirmWipe(false); setMsg('Sesión local reiniciada.'); setTab('results'); }}>Borrar</button>
              </span>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
