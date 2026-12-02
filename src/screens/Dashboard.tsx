import { useEffect } from 'react';
import { motion } from 'motion/react';
import { AlertTriangle, Download, FileText, MonitorPlay, CircleCheck, CircleX, Play } from 'lucide-react';
import { AppBar, exportSession } from '../components/AppBar';
import { AnimatedNumber, Status } from '../components/ui';
import { useComputed } from '../state/computed';
import { useSession } from '../state/store';
import { navigate } from '../lib/router';
import { CATEGORY_TEXT } from '../engine/scoring';
import { ScoreRuler, Quadrant, quadPoints, CoverageBars } from '../visuals/Charts';
import { outcomeLabel, outcomeTone } from './Execution';
import { setPendingRun } from './runIntent';
import { pts } from '../lib/format';

export const FINAL_QUESTIONS = [
  { k: 'q1' as const, q: '¿Qué habría ocurrido si Gestión Documental no hubiera participado en el diseño?' },
  { k: 'q2' as const, q: '¿Qué información permite demostrar que el proceso se ejecutó correctamente o incorrectamente?' },
  { k: 'q3' as const, q: '¿Qué requisitos adicionales exigirían antes de llevar esta solución a producción?' },
];

export function Dashboard() {
  const c = useComputed();
  const s = useSession();
  useEffect(() => {
    if (s.incident.started) s.setStage('social');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.incident.started]);

  if (!c) return null;
  const { sc } = c;
  if (!c.run1 || !c.report1) {
    return (
      <div className="screen dash">
        <AppBar current="social" />
        <div className="dash-gate">
          <h1>Aún no hay resultados</h1>
          <p>Ejecuta los casos de prueba para generar el diagnóstico.</p>
          <button className="btn btn-primary btn-lg" onClick={() => { setPendingRun({ all: true }); navigate('/ejecucion'); }}><Play size={16} /> Ejecutar la simulación</button>
        </div>
      </div>
    );
  }
  const r1 = c.report1;
  const r2 = c.report2;
  const run1 = c.run1;
  const cat = CATEGORY_TEXT[r1.category];
  const view = c.incident;
  const qOk = view ? view.questions.filter((q) => s.incident.answers.questions[q.id] === q.correctId).length : 0;
  const exceptionsHandled = run1.items.filter((r) => sc.items.find((i) => i.id === r.itemId)!.expected.exception && r.status === 'ok' && r.correct).length;
  const exceptionsTotal = sc.items.filter((i) => i.expected.exception).length;

  return (
    <div className="screen dash">
      <AppBar current="social" />
      <main className="dash-main">
        <section className={`dash-hero cat-${r1.category}`}>
          <div className="dash-hero-id">
            <p className="dash-group">{s.group?.name}</p>
            <p className="dash-case"><span className="mono">Caso {sc.id}</span> {sc.area} · {sc.title}</p>
            {s.group?.members.length ? <p className="dash-members">{s.group.members.join(', ')}</p> : null}
          </div>
          <div className="dash-hero-score">
            <span className="dash-total mono"><AnimatedNumber value={r1.total} decimals={1} duration={1200} /></span>
            <span className="dash-total-of">{s.incident.submitted ? 'de 100 puntos' : 'de 90 puntos calificados · incidente pendiente'}</span>
          </div>
          <div className="dash-hero-cat">
            <motion.h1 initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4, duration: 0.6 }}>{cat.label}</motion.h1>
            <p>{r1.diagnosis}</p>
          </div>
          <div className="dash-ruler">
            <ScoreRuler dims={r1.dimensions} />
          </div>
          <div className="dash-actions">
            <button className="btn btn-primary" onClick={() => navigate('/presentacion')}><MonitorPlay size={16} /> Vista de presentación</button>
            <button className="btn" onClick={() => navigate('/informe')}><FileText size={16} /> Informe en PDF</button>
            <button className="btn" onClick={exportSession}><Download size={16} /> Exportar sesión (JSON)</button>
          </div>
        </section>

        {!s.incident.submitted && (
          <div className="dash-pending" role="status">
            <AlertTriangle size={18} />
            <p><b>El incidente aún no se ha respondido.</b> La dimensión 6, «Respuesta al incidente crítico» (10 puntos), está pendiente: todavía no es un cero. La capacidad probatoria se calcula por ahora solo con las evidencias.</p>
            <button className="btn btn-primary" onClick={() => navigate('/incidente')}>Resolver el incidente</button>
          </div>
        )}

        <div className="dash-grid">
          <section className="dcard d-quad">
            <h2>Eficiencia operativa vs. capacidad probatoria</h2>
            <p className="muted">Eficiencia: solución, eficiencia y calidad de decisiones (50 puntos). Capacidad probatoria: evidencias e incidente (35 puntos).</p>
            <Quadrant points={quadPoints(r1, r2)} />
            {!r2 && s.incident.submitted && <p className="field-help">Ejecuten la versión 2 para ver su posición proyectada.</p>}
          </section>

          <section className="dcard d-dims">
            <h2>Puntuación por dimensión</h2>
            <p className="muted">Reglas transparentes y reproducibles. La puntuación oficial corresponde a la versión 1, que estuvo en producción.</p>
            <ol className="dims">
              {r1.dimensions.map((d, i) => (
                <li key={d.id}>
                  <header>
                    <span className="mono dims-n">{i + 1}</span>
                    <b>{d.label}</b>
                    {d.pending ? <span className="dims-s dims-pending">Pendiente</span> : <span className="mono dims-s">{pts(d.score)}<small>/{d.max}</small></span>}
                    {r2 && d.id !== 'incident' && <span className={`mono dims-v2 ${r2.dimensions[i].score > d.score ? 'up' : ''}`} title="Versión 2 (proyección)">v2 {pts(r2.dimensions[i].score)}</span>}
                  </header>
                  <span className="dims-bar"><i style={{ width: `${(d.score / d.max) * 100}%` }} /></span>
                  <ul>
                    {d.lines.map((l, j) => (
                      <li key={j} className={`tone-${l.tone ?? 'neutral'}`}>
                        <span>{l.label}{l.detail && <em> · {l.detail}</em>}</span>
                        {(l.max > 0 || l.points !== 0) && <span className="mono">{l.points > 0 && l.max === 0 ? '+' : ''}{pts(l.points)}{l.max > 0 && `/${pts(l.max)}`}</span>}
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ol>
          </section>

          <section className="dcard d-results">
            <h2>Resultados de ejecución</h2>
            <table className="res-table">
              <thead><tr><th scope="col">Caso</th><th scope="col">Situación</th><th scope="col">Obtenido</th><th scope="col">Esperado</th><th scope="col"><span className="sr-only">Coincide</span></th></tr></thead>
              <tbody>
                {run1.items.map((r) => {
                  const it = sc.items.find((i) => i.id === r.itemId)!;
                  const ok = r.correct && r.detailCorrect;
                  return (
                    <tr key={r.itemId}>
                      <th scope="row" className="mono">{r.itemId}</th>
                      <td>{it.situation}</td>
                      <td><Status tone={outcomeTone(r)}>{outcomeLabel(sc, r)}</Status></td>
                      <td className="muted">{it.expected.decision === 'approved' ? sc.outcomeLabels.approved : sc.outcomeLabels.rejected}</td>
                      <td>{ok ? <CircleCheck size={16} className="ok" aria-label="Coincide" /> : <CircleX size={16} className="ko" aria-label="No coincide" />}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <dl className="mini-kpis">
              <div><dt>Resultados esperados</dt><dd className="mono">{run1.totals.correct}/{run1.items.length}</dd></div>
              <div><dt>Excepciones gestionadas</dt><dd className="mono">{exceptionsHandled}/{exceptionsTotal}</dd></div>
              <div><dt>Intervenciones humanas</dt><dd className="mono">{run1.totals.human}</dd></div>
              <div><dt>Errores no gestionados</dt><dd className="mono">{run1.totals.errors}</dd></div>
            </dl>
          </section>

          <section className="dcard d-cov">
            <h2>Cobertura de evidencias</h2>
            <p className="muted">Proporción de casos con cada requisito documental capturado y gestionado.</p>
            <CoverageBars a={r1.coverage} b={r2?.coverage} />
          </section>

          <section className="dcard d-risks">
            <h2>Riesgos identificados</h2>
            <ul className="risks">
              {r1.risks.map((rk) => (
                <li key={rk.id} className={rk.controlled ? 'is-ok' : 'is-ko'}>
                  {rk.controlled ? <CircleCheck size={15} /> : <CircleX size={15} />}
                  <div><b>{rk.text}</b><span>{rk.how}</span></div>
                </li>
              ))}
            </ul>
          </section>

          <section className="dcard d-inc">
            <h2>Capacidad de reconstrucción del incidente</h2>
            {view && s.incident.submitted ? (
              <>
                <div className="recon">
                  <div className="recon-meter" role="img" aria-label={`${qOk} de ${view.questions.length} respuestas sustentadas`}>
                    {view.questions.map((q) => (
                      <span key={q.id} className={s.incident.answers.questions[q.id] === q.correctId ? 'on' : ''} />
                    ))}
                  </div>
                  <p><b className="mono">{qOk}/{view.questions.length}</b> respuestas sustentadas en registros conservados.</p>
                </div>
                <p className="muted">{view.actualGaps.length ? `Faltaban: ${view.actualGaps.map((g) => r1.coverage.find((x) => x.req === g)?.label.toLowerCase()).join(', ')}.` : 'La versión 1 conservó todas las evidencias exigidas.'}</p>
                <ul className="dims-lines">
                  {c.incidentScore.lines.map((l, i) => <li key={i} className={`tone-${l.tone ?? 'neutral'}`}><span>{l.label}</span>{l.max > 0 && <span className="mono">{pts(l.points)}/{pts(l.max)}</span>}</li>)}
                </ul>
              </>
            ) : (
              <p className="muted">El incidente aún no se ha respondido.</p>
            )}
          </section>

          <section className="dcard d-final">
            <h2>Preguntas finales para la socialización</h2>
            {FINAL_QUESTIONS.map((f, i) => (
              <label key={f.k} className="field">
                <span><span className="mono">{i + 1}</span> {f.q}</span>
                <textarea className="textarea" rows={3} value={s.finalAnswers[f.k]} onChange={(e) => s.setFinalAnswer(f.k, e.target.value)} />
              </label>
            ))}
            <p className="field-help">Las respuestas abiertas se incluyen en el informe para revisión del docente. No se califican automáticamente.</p>
          </section>
        </div>
      </main>
    </div>
  );
}
