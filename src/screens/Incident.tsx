import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArchiveX, ArrowRight, CircleCheck, CircleX, FileWarning, Lock, Pencil, Play, ShieldAlert } from 'lucide-react';
import { AppBar } from '../components/AppBar';
import { Status } from '../components/ui';
import { useComputed } from '../state/computed';
import { useSession } from '../state/store';
import { navigate } from '../lib/router';
import { fmtDate, UNKNOWN } from '../engine/incident';
import { REQ_LABEL, reqCoverage } from '../engine/evidence';
import { DIMENSION_META } from '../engine/scoring';
import type { EvidenceObj } from '../engine/types';
import { setPendingRun } from './runIntent';
import { flowHash } from '../engine/simulate';
import { pts } from '../lib/format';

const TYPE_TITLE: Partial<Record<EvidenceObj['type'], string>> = {
  original: 'Documento original', derived: 'Representación derivada', metadata: 'Metadatos', event_log: 'Bitácora de ejecución', decision: 'Registro de decisión',
  exception: 'Registro de excepción', integrity: 'Integridad', access: 'Control de acceso', transfer: 'Transferencia', business: 'Sistema de negocio',
};

function groupRecords(records: EvidenceObj[]): Array<[string, EvidenceObj[]]> {
  const order: EvidenceObj['type'][] = ['original', 'derived', 'metadata', 'decision', 'exception', 'event_log', 'access', 'integrity', 'transfer', 'business'];
  const groups = new Map<string, EvidenceObj[]>();
  for (const t of order) {
    const list = records.filter((e) => e.type === t);
    if (!list.length) continue;
    const title = t === 'business' ? 'Registros de sistemas de negocio' : TYPE_TITLE[t] ?? t;
    groups.set(title, list);
  }
  return [...groups.entries()];
}

function Intro({ days, code, onDone }: { days: number; code: string; onDone: () => void }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce) {
      setN(days);
      const t = setTimeout(onDone, 900);
      return () => clearTimeout(t);
    }
    const start = performance.now();
    let raf = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / 1500);
      setN(Math.round(days * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const t = setTimeout(onDone, 3300);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(t);
    };
  }, [days, onDone]);
  return (
    <motion.div className="inc-intro" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.5 }} onClick={onDone} role="dialog" aria-label="Incidente en producción">
      <motion.span className="inc-intro-line" initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1], delay: 0.2 }} />
      <motion.p className="inc-intro-days mono" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35 }}>
        +{n} días en producción
      </motion.p>
      <motion.h1 initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.2, duration: 0.6 }}>
        Production Incident
      </motion.h1>
      <motion.p className="inc-intro-code mono" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.8 }}>
        {code} · La organización necesita reconstruir lo sucedido
      </motion.p>
      <motion.button className="btn" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 2.3 }} onClick={onDone}>
        Abrir la solicitud de auditoría
      </motion.button>
    </motion.div>
  );
}

export function Incident() {
  const c = useComputed();
  const s = useSession();
  const [intro, setIntro] = useState(false);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    if (s.incident.started) s.setStage('incident');
    if (s.incident.started && !sessionStorage.getItem(`flowlab.intro.${s.id}`)) {
      setIntro(true);
      sessionStorage.setItem(`flowlab.intro.${s.id}`, '1');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.incident.started, s.id]);

  const view = c?.incident ?? null;
  const v2Ran = !!(c?.run2 && s.flowV2 && s.ranV2Hash === flowHash(s.flowV2));
  const answered = useMemo(() => (view ? view.questions.filter((q) => s.incident.answers.questions[q.id]).length : 0), [view, s.incident.answers.questions]);

  if (!c) return null;
  const { sc } = c;

  if (!s.incident.started) {
    return (
      <div className="screen inc fl-dark">
        <AppBar tone="dark" current="incident" />
        <div className="inc-gate">
          <Lock size={22} />
          <h1>La etapa del incidente se habilita después de la primera ejecución completa</h1>
          <p>Ejecuten los seis casos de prueba en el Execution Center. Cuando el grupo esté de acuerdo, la versión 1 del flujo pasará a producción.</p>
          {s.incident.unlocked ? (
            <button className="btn btn-primary btn-lg" onClick={() => s.startIncident()}>Pasar la versión 1 a producción</button>
          ) : (
            <button className="btn btn-primary btn-lg" onClick={() => { setPendingRun({ all: true }); navigate('/ejecucion'); }}><Play size={16} /> Ejecutar todos los casos</button>
          )}
        </div>
      </div>
    );
  }
  if (!view) return null;

  const def = view.def;
  const submitted = s.incident.submitted;
  const score = c.incidentScore;
  const records = view.conserved;
  const accessLog = def.facts.access && view.result.accessApplied?.logged && records.some((e) => e.type === 'access');
  const cov2 = c.run2 ? reqCoverage(sc, view.item, c.run2.items.find((r) => r.itemId === def.targetItem)!, 'incident') : null;

  return (
    <div className="screen inc fl-dark">
      <AnimatePresence>{intro && <Intro days={def.daysLater} code={def.code} onDone={() => setIntro(false)} />}</AnimatePresence>
      <AppBar tone="dark" current="incident" />
      <main className="inc-main">
        <header className="inc-head">
          <span className="inc-signal" aria-hidden />
          <div>
            <p className="inc-kicker mono">{def.code} · +{def.daysLater} días · {fmtDate(view.incidentDate)}</p>
            <h1>{def.title}</h1>
          </div>
          <Status tone="bad" icon={<ShieldAlert size={13} />}>{def.type}</Status>
        </header>

        <div className="inc-grid">
          <section className="inc-memo" aria-labelledby="memo-t">
            <div className="memo-paper">
              <p className="memo-from">{def.requester}</p>
              <h2 id="memo-t">Solicitud de auditoría</h2>
              <p className="memo-framing">{view.framing}</p>
              <blockquote>{def.request}</blockquote>
              <dl className="memo-meta">
                <div><dt>Operación</dt><dd className="mono">{view.item.id} · {view.item.label}</dd></div>
                <div><dt>Recepción del caso</dt><dd title="Indica cuándo llegó el caso. No prueba cuándo ni quién decidió.">{fmtDate(view.result.events[0]?.at)}</dd></div>
                <div><dt>Flujo en producción</dt><dd>Versión 1 <span className="mono">{flowHash(s.flowV1!).slice(0, 8)}</span></dd></div>
              </dl>
            </div>
            {def.ruleChange && (
              <div className="memo-change">
                <FileWarning size={16} />
                <div>
                  <b>Cambio de regla posterior: <span className="mono">{def.ruleChange.ruleId}</span> v{def.ruleChange.from} → v{def.ruleChange.to}</b>
                  <p>{def.ruleChange.description} (vigente desde {def.ruleChange.date}).</p>
                </div>
              </div>
            )}
            <div className="memo-retention">
              <ArchiveX size={16} />
              <p>La plataforma de automatización depura su bitácora a los 30 días. Han pasado {def.daysLater}. Solo existe lo que se transfirió al SGDEA y lo que registraron los sistemas de negocio.</p>
            </div>
          </section>

          <section className="inc-archive" aria-labelledby="arch-t">
            <h2 id="arch-t">Registros conservados</h2>
            <p className="muted">Consulta del SGDEA y de los sistemas de negocio para la operación {view.item.id}.</p>
            {records.length === 0 && <div className="arch-empty">No existe ningún registro de esta operación.</div>}
            <ul className="arch-list">
              {groupRecords(records).map(([title, list]) => (
                <li key={title} className="arch-group">
                  <p className="arch-group-h"><span>{title}</span><span className="mono">{list.length}</span></p>
                  <ul>
                    {list.map((e) => (
                      <li key={e.id} className={`arch-rec src-${e.custody}`}>
                        <button onClick={() => setOpen(open === e.id ? null : e.id)} aria-expanded={open === e.id}>
                          <span className="arch-src">{e.custody === 'sgdea' ? 'SGDEA' : 'Negocio'}</span>
                          <b>{e.title}</b>
                          <span className="mono arch-id">{e.id}</span>
                        </button>
                        {open === e.id && (
                          <dl className="kv arch-kv">
                            {Object.entries(e.data).map(([k, v]) => (
                              <div key={k}><dt>{k.replace(/_/g, ' ')}</dt><dd>{Array.isArray(v) ? v.join(' · ') : typeof v === 'object' ? JSON.stringify(v) : String(v)}</dd></div>
                            ))}
                            {!e.linked && e.custody === 'sgdea' && <div className="kv-warn"><dt>Advertencia</dt><dd>Registro sin vínculo a expediente: su relación con la operación debe inferirse.</dd></div>}
                          </dl>
                        )}
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
              {accessLog && (
                <li className="arch-rec src-sgdea">
                  <button onClick={() => setOpen(open === 'acl' ? null : 'acl')} aria-expanded={open === 'acl'}>
                    <span className="arch-src">SGDEA</span>
                    <b>Registro de accesos</b>
                    <span>Consultas al documento reservado desde su captura</span>
                  </button>
                  {open === 'acl' && (
                    <ol className="arch-log mono">
                      <li>2026-11-03 09:14 · ohs.mrios (Seguridad y salud en el trabajo) · Consulta permitida</li>
                      <li>2027-02-14 10:22 · jvargas (Nómina) · Consulta denegada por nivel de acceso</li>
                      <li>2027-02-14 10:23 · jvargas (Nómina) · Consulta denegada por nivel de acceso</li>
                    </ol>
                  )}
                </li>
              )}
            </ul>
            {submitted && (
              <div className="arch-lost">
                <h3>Lo que existió, pero ya no puede recuperarse</h3>
                <ul>
                  {view.lost.slice(0, 12).map((l, i) => (
                    <li key={i}><CircleX size={13} /> <span>{l.title}</span><em>{l.reason}</em></li>
                  ))}
                  {!view.lost.length && <li className="muted">Nada: todo lo capturado se transfirió al SGDEA.</li>}
                </ul>
              </div>
            )}
          </section>

          <section className="inc-answers" aria-labelledby="ans-t">
            <h2 id="ans-t">Reconstrucción</h2>
            <p className="muted">Respondan solo con lo que demuestran los registros conservados. Si no está, elijan «{UNKNOWN.toLowerCase()}».</p>
            <ol className="inc-qs">
              {view.questions.map((q) => {
                const a = s.incident.answers.questions[q.id];
                const ok = submitted && a === q.correctId;
                return (
                  <li key={q.id} className={submitted ? (ok ? 'is-ok' : 'is-ko') : ''}>
                    <fieldset disabled={submitted}>
                      <legend>{q.prompt}</legend>
                      {q.options.map((o) => (
                        <label key={o.id} className={`opt ${a === o.id ? 'is-on' : ''} ${submitted && o.id === q.correctId ? 'is-correct' : ''}`}>
                          <input type="radio" name={q.id} checked={a === o.id} onChange={() => s.setIncidentAnswer(q.id, o.id)} />
                          <span>{o.label}</span>
                        </label>
                      ))}
                    </fieldset>
                    {submitted && (
                      <p className="q-fb">{ok ? <CircleCheck size={14} /> : <CircleX size={14} />} {q.explanation}</p>
                    )}
                  </li>
                );
              })}
            </ol>
            <fieldset className="inc-gaps" disabled={submitted}>
              <legend>¿Qué evidencias exigidas por la auditoría faltan?</legend>
              {view.gapOptions.map((g) => {
                const on = s.incident.answers.gaps.includes(g.id);
                const right = view.actualGaps.includes(g.id) === on;
                return (
                  <label key={g.id} className={`check ${submitted ? (right ? 'is-ok' : 'is-ko') : ''}`}>
                    <input type="checkbox" checked={on} onChange={() => s.toggleGap(g.id)} />
                    <span>{g.label}{submitted && view.actualGaps.includes(g.id) && <em> · faltaba</em>}</span>
                  </label>
                );
              })}
            </fieldset>
            <label className="field inc-expl">
              <span>¿Qué información ya no puede recuperarse y por qué? <em className="muted">Revisión del docente</em></span>
              <textarea className="textarea" value={s.incident.answers.explanation} onChange={(e) => s.setIncidentExplanation(e.target.value)} disabled={submitted} rows={3} />
            </label>
            {!submitted ? (
              <button className="btn btn-primary" disabled={answered < view.questions.length} onClick={() => s.submitIncident()}>
                Registrar la respuesta a la auditoría {answered < view.questions.length && <span className="mono">({answered}/{view.questions.length})</span>}
              </button>
            ) : (
              <div className="inc-score">
                <span className="mono">{pts(score.score)}</span>
                <span>de {DIMENSION_META.incident.max} puntos · {DIMENSION_META.incident.label}</span>
                <ul>{score.lines.map((l, i) => <li key={i} className={`tone-${l.tone ?? 'neutral'}`}>{l.label}{l.max > 0 && <span className="mono"> {pts(l.points)}/{pts(l.max)}</span>}</li>)}</ul>
              </div>
            )}
          </section>
        </div>

        {submitted && (
          <section className="inc-v2" aria-labelledby="v2-t">
            <div className="inc-v2-copy">
              <h2 id="v2-t">Versión 2 del flujo</h2>
              <p>Modifiquen el flujo para que una situación como esta pueda reconstruirse en el futuro. La versión 1 queda congelada: la corrección no recupera evidencias que nunca se conservaron.</p>
              <div className="inc-v2-actions">
                <button className="btn btn-primary" onClick={() => navigate('/editor')}><Pencil size={15} /> {s.flowV2 && flowHash(s.flowV2) !== flowHash(s.flowV1!) ? 'Seguir editando la versión 2' : 'Mejorar el flujo (versión 2)'}</button>
                {s.flowV2 && <button className="btn" onClick={() => { setPendingRun({ all: true }); navigate('/ejecucion'); }}><Play size={15} /> Ejecutar la versión 2</button>}
                <button className="btn btn-ink" onClick={() => { s.setStage('social'); navigate('/resultados'); }}>Ver resultados finales <ArrowRight size={15} /></button>
              </div>
            </div>
            <div className="inc-compare">
              <table>
                <thead>
                  <tr><th scope="col">Evidencia exigida</th><th scope="col">Versión 1 (conservado)</th><th scope="col">Versión 2 (proyectado)</th></tr>
                </thead>
                <tbody>
                  {def.requiredEvidence.map((r) => {
                    const a = view.coverage[r];
                    const b = cov2?.[r];
                    return (
                      <tr key={r}>
                        <th scope="row">{REQ_LABEL[r]}</th>
                        <td>{!a.applicable ? <span className="muted">No aplica</span> : a.value >= 0.99 ? <Status tone="good">Conservado</Status> : <Status tone="bad">No disponible</Status>}</td>
                        <td>{!v2Ran || !b ? <span className="muted">Ejecute la versión 2</span> : !b.applicable ? <span className="muted">No aplica</span> : b.value >= 0.99 ? <Status tone="good">Se conservaría</Status> : <Status tone="warn">Seguiría faltando</Status>}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {v2Ran && c.report1 && c.report2 && (
                <table className="inc-dims">
                  <thead><tr><th scope="col">Dimensión</th><th scope="col">v1</th><th scope="col">v2</th></tr></thead>
                  <tbody>
                    {c.report1.dimensions.filter((d) => d.id !== 'incident').map((d, i) => (
                      <tr key={d.id}>
                        <th scope="row">{d.label}</th>
                        <td className="mono">{pts(d.score)}</td>
                        <td className={`mono ${c.report2!.dimensions[i].score > d.score ? 'up' : c.report2!.dimensions[i].score < d.score ? 'down' : ''}`}>{pts(c.report2!.dimensions[i].score)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
