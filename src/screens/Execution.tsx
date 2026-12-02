import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ReactFlow, ReactFlowProvider, Background, BackgroundVariant, useReactFlow } from '@xyflow/react';
import { AlertOctagon, ArrowRight, FileSearch, Pause, Pencil, Play, SkipForward, CircleCheck, CircleX, CircleDashed, Loader2 } from 'lucide-react';
import { AppBar } from '../components/AppBar';
import { AnimatedNumber, KindIcon, Segmented, Status, VersionSwitch } from '../components/ui';
import { ScenarioCtx, PlayCtx, edgeTypes, flowToRF, nodeTypes, type NodeRunState, type PlayState } from '../components/flow/FlowParts';
import { useActiveFlow, useIssues, useScenario } from '../state/computed';
import { useSession } from '../state/store';
import { simulate, flowHash } from '../engine/simulate';
import { blocking } from '../engine/validate';
import { navigate } from '../lib/router';
import { duration, money, timeOf } from '../lib/format';
import { CUSTODY_LABEL, STATUS_LABEL, evidenceStatus } from '../engine/evidence';
import type { ItemResult, RunResult, Scenario, SimEvent } from '../engine/types';
import { takePendingRun } from './runIntent';
import { OPEN_CASE_LABEL, isOpenCase } from '../engine/outcome';

const SPEEDS = { '1': 620, '2': 320, '4': 140 } as const;
type Speed = keyof typeof SPEEDS;

function stateOf(e: SimEvent): NodeRunState {
  switch (e.result) {
    case 'pass': return 'pass';
    case 'fail': return 'fail';
    case 'exception': return 'exc';
    case 'error': return 'error';
    case 'skip': return 'skip';
    default: return 'ok';
  }
}

export function outcomeTone(r: ItemResult): 'good' | 'bad' | 'warn' | 'neutral' {
  if (r.status === 'error') return 'bad';
  if (r.decision === 'approved') return 'good';
  if (r.decision === 'rejected') return 'warn';
  // Terminó sin error, pero nadie aprobó ni rechazó: el caso quedó abierto.
  return isOpenCase(r) ? 'bad' : 'neutral';
}

export function outcomeLabel(sc: Scenario, r: ItemResult): string {
  if (r.status === 'error') return 'Error no gestionado';
  if (r.decision === 'approved') return sc.outcomeLabels.approved;
  if (r.decision === 'rejected') return sc.outcomeLabels.rejected;
  return isOpenCase(r) ? OPEN_CASE_LABEL : 'Sin resultado';
}

export function Execution() {
  return (
    <ReactFlowProvider>
      <ExecutionInner />
    </ReactFlowProvider>
  );
}

function ExecutionInner() {
  const sc = useScenario();
  const { version } = useActiveFlow();
  const flowV1 = useSession((s) => s.flowV1);
  const flowV2 = useSession((s) => s.flowV2);
  const ranV1 = useSession((s) => s.ranV1Hash);
  const ranV2 = useSession((s) => s.ranV2Hash);
  // Después del incidente se puede volver a ver la versión 1 (congelada) junto a la versión 2
  const [viewVersion, setViewVersion] = useState<1 | 2>(version);
  useEffect(() => setViewVersion(version), [version]);
  const flow = viewVersion === 1 ? flowV1 : flowV2 ?? flowV1;
  const bothRan = !!flowV1 && !!flowV2 && ranV1 === flowHash(flowV1) && ranV2 === flowHash(flowV2);
  const issues = useIssues(flow, sc);
  const markRun = useSession((s) => s.markRun);
  const setStage = useSession((s) => s.setStage);
  const v1Frozen = useSession((s) => s.v1Frozen);
  const incident = useSession((s) => s.incident);
  const ranHash = viewVersion === 2 ? ranV2 : ranV1;
  const startIncident = useSession((s) => s.startIncident);
  const rf = useReactFlow();

  const [run, setRun] = useState<RunResult | null>(null);
  const [scope, setScope] = useState<string | null>(null); // null = todos
  const [step, setStep] = useState(0);
  const [arrived, setArrived] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<Speed>('2');
  const [selEvent, setSelEvent] = useState<SimEvent | null>(null);
  const [selItem, setSelItem] = useState<string | null>(null);
  const [follow, setFollow] = useState(true);
  const [confirmProd, setConfirmProd] = useState(false);
  const logRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setStage(v1Frozen ? 'incident' : 'run');
  }, [setStage, v1Frozen]);

  const hash = flow ? flowHash(flow) : '';
  const errors = blocking(issues);
  const seq = useMemo(() => (run ? run.items.flatMap((r) => r.events) : []), [run]);
  const done = !!run && step >= seq.length;

  const start = useCallback(
    (item?: string) => {
      if (!flow || !sc || errors.length) return;
      const r = simulate(flow, sc, item);
      setRun(r);
      setScope(item ?? null);
      setSelEvent(null);
      setSelItem(item ?? null);
      const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      if (reduce) {
        setStep(r.items.flatMap((x) => x.events).length);
        setPlaying(false);
      } else {
        setStep(0);
        setPlaying(true);
      }
    },
    [flow, sc, errors.length],
  );

  // Al cambiar de versión, se muestra su ejecución completa (sin animación) para comparar
  const firstView = useRef(true);
  useEffect(() => {
    if (firstView.current) { firstView.current = false; return; }
    if (!flow || !sc) return;
    const r = simulate(flow, sc);
    setRun(r);
    setScope(null);
    setSelEvent(null);
    setSelItem(null);
    setStep(r.items.flatMap((x) => x.events).length);
    setPlaying(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewVersion]);

  // Ejecución pedida desde el editor
  useEffect(() => {
    const p = takePendingRun();
    if (p) setTimeout(() => start(p.item), 250);
  }, [start]);

  // Reproducción paso a paso
  useEffect(() => {
    if (!playing || !run) return;
    if (step >= seq.length) {
      setPlaying(false);
      return;
    }
    const ms = SPEEDS[speed];
    setArrived(false);
    const t1 = setTimeout(() => setArrived(true), ms * 0.55);
    const t2 = setTimeout(() => setStep((s) => s + 1), ms);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [playing, step, run, seq.length, speed]);

  // Al terminar: registrar la ejecución
  useEffect(() => {
    // Repetir la versión 1 congelada no cambia nada: solo se registra la ejecución de la versión activa.
    if (done && run && flow && viewVersion === version) markRun(version, hash, scope === null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done]);

  useEffect(() => {
    const el = logRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [step]);

  useEffect(() => {
    const t = setTimeout(() => rf.fitView({ padding: 0.14 }), 60);
    return () => clearTimeout(t);
  }, [rf, flow]);

  // La cámara sigue al paso en ejecución en flujos grandes
  useEffect(() => {
    if (!follow || !playing || !run) return;
    const ev = seq[step];
    if (!ev) return;
    const n = rf.getNode(ev.nodeId);
    if (!n) return;
    const zoom = Math.max(rf.getZoom(), 0.78);
    rf.setCenter(n.position.x + 110, n.position.y + 40, { zoom, duration: Math.min(500, SPEEDS[speed] * 0.6) });
  }, [step, follow, playing, run, seq, rf, speed]);

  useEffect(() => {
    if (done && run) {
      const t = setTimeout(() => rf.fitView({ padding: 0.14, duration: 600 }), 200);
      return () => clearTimeout(t);
    }
  }, [done, run, rf]);

  const shown = seq.slice(0, step);
  const current: SimEvent | undefined = playing ? seq[step] : undefined;
  const focusItem = current?.itemId ?? selEvent?.itemId ?? selItem ?? (shown.length ? shown[shown.length - 1].itemId : null);

  const play: PlayState = useMemo(() => {
    const ns: Record<string, NodeRunState> = {};
    const visited = new Set<string>();
    const evs = (selEvent && !playing ? seq.slice(0, seq.indexOf(selEvent) + 1) : shown).filter((e) => e.itemId === focusItem);
    evs.forEach((e) => {
      ns[e.nodeId] = stateOf(e);
      if (e.viaEdge) visited.add(e.viaEdge);
    });
    if (current && current.itemId === focusItem) {
      if (current.viaEdge) visited.add(current.viaEdge);
      ns[current.nodeId] = arrived ? stateOf(current) : 'running';
    }
    const tone = current?.kind === 'human' ? 'human' : current?.exception ? 'exc' : 'data';
    return {
      nodeStates: ns,
      visitedEdges: visited,
      activeEdge: current && !arrived ? current.viaEdge ?? null : null,
      packetKey: current ? `${current.itemId}-${current.seq}` : '',
      packetMs: SPEEDS[speed] * 0.55,
      packetTone: tone,
      readOnly: true,
    };
  }, [shown, current, arrived, focusItem, speed, selEvent, playing, seq]);

  const rfData = useMemo(() => (flow ? flowToRF(flow) : { nodes: [], edges: [] }), [flow]);

  if (!sc || !flow) return null;

  const completed = run ? run.items.filter((r) => shown.filter((e) => e.itemId === r.itemId).length >= r.events.length) : [];
  const k = {
    processed: completed.length,
    activities: shown.length,
    decisions: shown.filter((e) => ['pass', 'fail', 'route'].includes(e.result)).length,
    ok: completed.filter((r) => r.decision === 'approved' && r.status === 'ok').length,
    rejected: completed.filter((r) => r.decision === 'rejected').length,
    exceptions: shown.filter((e) => e.exception || e.flagged).length,
    human: shown.filter((e) => e.kind === 'human').length,
    errors: shown.filter((e) => e.result === 'error').length,
    evidence: completed.reduce((a, r) => a + r.evidence.filter((e) => e.custody === 'platform' || e.custody === 'sgdea').length, 0),
  };
  const correct = completed.filter((r) => r.correct && r.detailCorrect).length;
  const stale = !playing && !!ranHash && ranHash !== hash;
  const itemResult = (id: string) => run?.items.find((r) => r.itemId === id);
  const selResult = focusItem ? itemResult(focusItem) : undefined;

  return (
    <div className="screen exec fl-dark">
      <AppBar tone="dark" current={v1Frozen ? 'incident' : 'run'} />
      <section className="ex-kpis" aria-label="Indicadores de la ejecución">
        {[
          ['Casos procesados', k.processed],
          ['Actividades ejecutadas', k.activities],
          ['Decisiones tomadas', k.decisions],
          ['Casos exitosos (aprobados)', k.ok],
          ['Casos rechazados', k.rejected],
          ['Excepciones', k.exceptions],
          ['Intervenciones humanas', k.human],
          ['Errores', k.errors],
          ['Evidencias capturadas', k.evidence],
        ].map(([label, v], i) => (
          <div key={label as string} className={`kpi kpi-${i}`}>
            <span className="kpi-v mono"><AnimatedNumber value={v as number} duration={300} /></span>
            <span className="kpi-l">{label}</span>
          </div>
        ))}
        <span className="simulated kpi-note">Tiempos, resultados y costos simulados</span>
      </section>

      <div className="ex-grid">
        <aside className="ex-queue" aria-label="Casos de prueba">
          <div className="ex-controls">
            {v1Frozen && (
              <VersionSwitch compact value={viewVersion} onChange={setViewVersion} canSwitch={bothRan} hint={bothRan ? undefined : viewVersion === 2 ? 'Ejecuten la versión 2 para poder compararla con la versión 1.' : undefined} />
            )}
            <button className="btn btn-primary" onClick={() => start()} disabled={!!errors.length || playing}>
              <Play size={15} /> {run && scope === null ? 'Ejecutar de nuevo' : 'Ejecutar todos los casos'}
            </button>
            <div className="ex-controls-row">
              <Segmented label="Velocidad" value={speed} onChange={setSpeed} options={[{ value: '1', label: '1×' }, { value: '2', label: '2×' }, { value: '4', label: '4×' }]} />
              <button className="btn btn-icon" disabled={!run || done} onClick={() => setPlaying((p) => !p)} aria-label={playing ? 'Pausar' : 'Continuar'} title={playing ? 'Pausar' : 'Continuar'}>
                {playing ? <Pause size={15} /> : <Play size={15} />}
              </button>
              <button className="btn btn-icon" disabled={!run || done} onClick={() => { setStep(seq.length); setPlaying(false); }} aria-label="Saltar al final" title="Saltar al final"><SkipForward size={15} /></button>
            </div>
            <label className="check ex-follow">
              <input type="checkbox" checked={follow} onChange={(e) => setFollow(e.target.checked)} />
              <span>Seguir el paso en ejecución</span>
            </label>
          </div>
          {errors.length > 0 && (
            <div className="ex-blocked">
              <AlertOctagon size={16} />
              <div>
                <b>El flujo tiene {errors.length} error(es)</b>
                <span>Corrígelos en el editor antes de ejecutar.</span>
                <button className="btn btn-sm" onClick={() => navigate('/editor')}>Ir al editor</button>
              </div>
            </div>
          )}
          <ol className="ex-items">
            {sc.items.map((it) => {
              const r = itemResult(it.id);
              const evs = r ? shown.filter((e) => e.itemId === it.id).length : 0;
              const state = !r ? 'idle' : evs >= r.events.length ? 'done' : current?.itemId === it.id ? 'running' : evs > 0 ? 'running' : 'queued';
              return (
                <li key={it.id} className={`ex-item is-${state} ${focusItem === it.id ? 'is-focus' : ''}`}>
                  <button className="ex-item-main" onClick={() => { setSelItem(it.id); setSelEvent(null); }}>
                    <span className="mono ex-item-id">{it.id}</span>
                    <span className="ex-item-t">
                      <b>{it.situation}</b>
                      <span>{it.channel}</span>
                    </span>
                    <span className="ex-item-st" aria-label={state}>
                      {state === 'running' && <Loader2 size={14} className="spin" />}
                      {state === 'queued' && <CircleDashed size={14} />}
                      {state === 'done' && r && (r.correct && r.detailCorrect ? <CircleCheck size={15} className="ok" /> : <CircleX size={15} className="ko" />)}
                    </span>
                  </button>
                  {state === 'done' && r && (
                    <div className="ex-item-out">
                      <Status tone={outcomeTone(r)}>{outcomeLabel(sc, r)}</Status>
                      <span className="muted">Esperado: {it.expected.decision === 'approved' ? sc.outcomeLabels.approved : sc.outcomeLabels.rejected}</span>
                    </div>
                  )}
                  <button className="ex-item-run" onClick={() => start(it.id)} disabled={!!errors.length || playing} aria-label={`Ejecutar solo ${it.id}`} title={`Ejecutar solo ${it.id}`}><Play size={12} /></button>
                </li>
              );
            })}
          </ol>
          {done && run && (
            <div className="ex-totals">
              <div><span className="muted">Tiempo simulado</span><b className="mono">{duration(run.totals.simSeconds)}</b></div>
              <div><span className="muted">Costo operativo simulado</span><b className="mono">{money(run.totals.cost)}</b></div>
            </div>
          )}
        </aside>

        <section className="ex-stage" aria-label="Flujo en ejecución">
          {!run && (
            <div className="ex-empty">
              <p>{stale ? 'El flujo cambió desde la última ejecución.' : 'Ejecuta los seis casos de prueba para ver cómo se comporta su automatización.'}</p>
              <button className="btn btn-primary btn-lg" onClick={() => start()} disabled={!!errors.length}><Play size={16} /> Ejecutar todos los casos</button>
            </div>
          )}
          {focusItem && run && (
            <div className="ex-focus">
              <span className="mono">{focusItem}</span> {sc.items.find((i) => i.id === focusItem)?.label}
            </div>
          )}
          <div className="ex-flow">
            <ScenarioCtx.Provider value={sc}>
              <PlayCtx.Provider value={play}>
                <ReactFlow
                  nodes={rfData.nodes}
                  edges={rfData.edges}
                  nodeTypes={nodeTypes}
                  edgeTypes={edgeTypes}
                  nodesDraggable={false}
                  nodesConnectable={false}
                  elementsSelectable={false}
                  proOptions={{ hideAttribution: true }}
                  fitView
                  fitViewOptions={{ padding: 0.14 }}
                  minZoom={0.2}
                  panOnScroll={false}
                >
                  <Background variant={BackgroundVariant.Dots} gap={22} size={1} color="#26303c" />
                </ReactFlow>
              </PlayCtx.Provider>
            </ScenarioCtx.Provider>
          </div>
          {done && run && (
            <div className="ex-done" role="status">
              <div className="ex-done-score">
                <span className="mono">{correct}/{run.items.length}</span>
                <span>casos con el resultado esperado</span>
              </div>
              <div className="ex-done-actions">
                <button className="btn" onClick={() => navigate('/evidencias')}><FileSearch size={15} /> Ver evidencias</button>
                <button className="btn" onClick={() => navigate('/editor')}><Pencil size={15} /> Ajustar el flujo</button>
                {version === 1 && incident.unlocked && scope === null && !confirmProd && (
                  <button className="btn btn-primary" onClick={() => setConfirmProd(true)}>
                    Pasar a producción <ArrowRight size={15} />
                  </button>
                )}
                {version === 1 && confirmProd && (
                  <div className="ex-confirm" role="alert">
                    <p>Desde ese momento la versión 1 queda congelada: el grupo enfrentará el incidente con lo que este flujo conservó.</p>
                    <div>
                      <button className="btn btn-sm" onClick={() => setConfirmProd(false)}>Seguir ajustando</button>
                      <button className="btn btn-sm btn-primary" onClick={() => { startIncident(); navigate('/incidente'); }}>Pasar a producción</button>
                    </div>
                  </div>
                )}
                {version === 2 && (
                  <button className="btn btn-primary" onClick={() => navigate('/incidente')}>Comparar con la versión 1</button>
                )}
              </div>
            </div>
          )}
          <div className="ex-log" aria-label="Línea de tiempo técnica">
            <div className="ex-log-head">
              <span>Hora simulada</span><span>Caso</span><span>Actividad</span><span>Resultado</span><span>Actor o sistema</span>
            </div>
            <div className="ex-log-body scroll-y" ref={logRef}>
              {shown.map((e) => (
                <button key={`${e.itemId}-${e.seq}`} className={`ex-row r-${e.result} ${selEvent === e ? 'is-sel' : ''}`} onClick={() => {
                  setSelEvent(e);
                  setPlaying(false);
                  const n = rf.getNode(e.nodeId);
                  if (n) rf.setCenter(n.position.x + 110, n.position.y + 40, { zoom: Math.max(rf.getZoom(), 0.78), duration: 350 });
                }}>
                  <span className="mono">{timeOf(e.at)}</span>
                  <span className="mono">{e.itemId}</span>
                  <span className="ex-row-act"><KindIcon kind={e.kind} size={13} /> {e.title}</span>
                  <span className="ex-row-res">{e.resultLabel}</span>
                  <span className="muted">{e.actor}</span>
                </button>
              ))}
              {!shown.length && <p className="ex-log-empty muted">Los eventos aparecerán aquí a medida que la automatización avance.</p>}
            </div>
          </div>
        </section>

        <aside className="ex-inspector scroll-y" aria-label="Inspección de la operación">
          {selEvent ? <EventInspector e={selEvent} run={run} /> : selResult && completed.some((x) => x.itemId === selResult.itemId) ? <ItemSummary sc={sc} r={selResult} /> : selResult ? (
            <div className="insp-panel">
              <header className="insp-head-plain">
                <span className="mono insp-code">{selResult.itemId}</span>
                <h2>{sc.items.find((i) => i.id === selResult.itemId)?.label}</h2>
                <p>{playing ? 'En ejecución. El resultado aparecerá cuando el caso termine.' : 'Este caso aún no se ha ejecutado.'}</p>
              </header>
            </div>
          ) : (
            <div className="insp-panel">
              <header className="insp-head-plain">
                <h2>Inspección</h2>
                <p>Selecciona un evento de la línea de tiempo para ver la información de entrada, la regla aplicada, el actor y la evidencia asociada.</p>
              </header>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

function KV({ obj }: { obj: Record<string, unknown> }) {
  const entries = Object.entries(obj);
  if (!entries.length) return <p className="muted kv-empty">—</p>;
  return (
    <dl className="kv">
      {entries.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd className={typeof v === 'string' && /^[A-Z]{2,}-|\d{4}-\d{2}/.test(v) ? 'mono' : ''}>{typeof v === 'object' ? JSON.stringify(v) : String(v)}</dd>
        </div>
      ))}
    </dl>
  );
}

function EventInspector({ e, run }: { e: SimEvent; run: RunResult | null }) {
  const r = run?.items.find((x) => x.itemId === e.itemId);
  const evs = (r?.evidence ?? []).filter((x) => e.evidenceIds.includes(x.id));
  return (
    <div className="insp-panel insp-enter" key={`${e.itemId}-${e.seq}`}>
      <header className="insp-head cat-event">
        <span className="insp-icon"><KindIcon kind={e.kind} size={18} /></span>
        <div>
          <span className="mono insp-code">{e.itemId} · evento {e.seq}</span>
          <h2>{e.title}</h2>
          <span className="insp-cat">{e.action}</span>
        </div>
      </header>
      <dl className="ev-facts">
        <div><dt>Resultado</dt><dd><Status tone={e.result === 'error' ? 'bad' : e.result === 'fail' || e.result === 'exception' ? 'warn' : e.result === 'skip' ? 'neutral' : 'good'}>{e.resultLabel}</Status></dd></div>
        <div><dt>Fecha y hora simuladas</dt><dd className="mono">{e.at.replace('T', ' ')}</dd></div>
        <div><dt>Actor o sistema responsable</dt><dd>{e.actor}</dd></div>
        <div><dt>Regla aplicada</dt><dd>{e.rule ? <><span className="mono">{e.rule.id}</span> {e.rule.title}</> : '—'}</dd></div>
        <div><dt>Versión de la regla</dt><dd className="mono">{e.rule ? `v${e.rule.version}` : '—'}</dd></div>
        <div><dt>Decisión</dt><dd>{e.decision ? (e.decision === 'approved' ? 'Aprobar' : 'Rechazar o devolver') : e.result === 'pass' || e.result === 'fail' || e.result === 'route' ? e.resultLabel : '—'}</dd></div>
      </dl>
      <h3 className="insp-sub">Información de entrada</h3>
      <KV obj={e.input} />
      <h3 className="insp-sub">Resultado de la actividad</h3>
      <KV obj={e.output} />
      {e.exception && (
        <div className={`ev-exc ${e.exception.handled ? 'is-handled' : ''}`}>
          <b>{e.exception.handled ? 'Excepción gestionada' : 'Error no gestionado'}</b>
          <p>{e.exception.message}</p>
        </div>
      )}
      {e.note && <p className="ev-note">{e.note}</p>}
      <h3 className="insp-sub">Evidencia asociada</h3>
      {evs.length ? (
        <ul className="ev-mini">
          {evs.map((x) => (
            <li key={x.id} className={`st-${evidenceStatus(x)}`}>
              <span className="mono">{x.id}</span>
              <span>{x.title}</span>
              <em>{STATUS_LABEL[evidenceStatus(x)]} · {CUSTODY_LABEL[x.custody]}</em>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">Este paso no produjo evidencia.</p>
      )}
    </div>
  );
}

function ItemSummary({ sc, r }: { sc: Scenario; r: ItemResult }) {
  const it = sc.items.find((i) => i.id === r.itemId)!;
  return (
    <div className="insp-panel insp-enter" key={r.itemId}>
      <header className="insp-head-plain">
        <span className="mono insp-code">{it.id}</span>
        <h2>{it.label}</h2>
        <p>{it.situation} · {it.channel}</p>
      </header>
      <div className="cmp">
        <div><span className="muted">Resultado obtenido</span><Status tone={outcomeTone(r)}>{outcomeLabel(sc, r)}</Status></div>
        <div><span className="muted">Resultado esperado</span><Status tone="neutral">{it.expected.decision === 'approved' ? sc.outcomeLabels.approved : sc.outcomeLabels.rejected}</Status></div>
      </div>
      <p className={`verdict ${r.correct && r.detailCorrect ? 'is-ok' : 'is-ko'}`}>
        {r.correct && r.detailCorrect ? 'Coincide con el comportamiento esperado.' : r.correct ? 'La decisión es correcta, pero el cierre o el destino no coincide.' : 'No coincide con el comportamiento esperado.'}
      </p>
      <p className="rationale">{it.expected.rationale}</p>
      {r.critical && <div className="ev-exc"><b>Error crítico</b><p>{r.critical}</p></div>}
      <dl className="ev-facts">
        <div><dt>Actividades ejecutadas</dt><dd className="mono">{r.events.length}</dd></div>
        <div><dt>Revisión humana</dt><dd>{r.humanReviewed ? r.humanRoles.join(', ') : 'No'}</dd></div>
        <div><dt>Decidió</dt><dd>{r.decidedBy?.actor ?? '—'}</dd></div>
        <div><dt>Excepciones</dt><dd>{r.exceptions.length ? r.exceptions.map((x) => x.message).join(' · ') : 'Ninguna'}</dd></div>
        <div><dt>Tiempo simulado</dt><dd className="mono">{duration(r.simSeconds)}</dd></div>
        <div><dt>Costo simulado</dt><dd className="mono">{money(r.cost)}</dd></div>
      </dl>
      {r.unnecessary.length > 0 && (
        <>
          <h3 className="insp-sub">Pasos innecesarios</h3>
          <ul className="plain-list">{r.unnecessary.map((u, i) => <li key={i}>{u.reason}</li>)}</ul>
        </>
      )}
      {r.violations.length > 0 && (
        <>
          <h3 className="insp-sub">Riesgos materializados</h3>
          <ul className="plain-list">{r.violations.map((v, i) => <li key={i}>{v.message}</li>)}</ul>
        </>
      )}
    </div>
  );
}
