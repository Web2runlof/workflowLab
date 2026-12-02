import { useEffect, useMemo, useState } from 'react';
import { CircleCheck, CircleDashed, CircleX, Minus, Play, ArrowRight, Link2, Unlink, Hourglass } from 'lucide-react';
import { AppBar } from '../components/AppBar';
import { Status, VersionSwitch } from '../components/ui';
import { useActiveFlow, useScenario } from '../state/computed';
import { useSession } from '../state/store';
import { simulate, flowHash } from '../engine/simulate';
import { REQ_LABEL, REQ_ORDER, STATUS_LABEL, CUSTODY_LABEL, evidenceStatus, missingEvidence, reqCoverage, type EvidenceStatus } from '../engine/evidence';
import type { EvidenceObj, ItemResult, Phase, ReqId, Scenario, TestItem } from '../engine/types';
import { navigate } from '../lib/router';
import { setPendingRun } from './runIntent';
import { outcomeLabel, outcomeTone } from './Execution';

const PHASES: Array<{ id: Phase; label: string; desc: string }> = [
  { id: 'antes', label: 'Antes', desc: 'Documentos y datos utilizados' },
  { id: 'durante', label: 'Durante', desc: 'Evidencias de actuaciones y decisiones' },
  { id: 'despues', label: 'Después', desc: 'Documentos y registros resultantes' },
];

const REQ_PHASE: Record<ReqId, Phase> = {
  original: 'antes', metadata: 'durante', events: 'durante', decisions: 'durante', exceptions: 'durante', integrity: 'durante', access: 'durante', expediente: 'despues', sgdea: 'despues',
};

const TYPE_LABEL: Record<EvidenceObj['type'], string> = {
  original: 'Documento original', derived: 'Representación derivada', metadata: 'Metadatos', event_log: 'Bitácora', decision: 'Registro de decisión', exception: 'Registro de excepción',
  integrity: 'Evidencia de integridad', access: 'Control de acceso', transfer: 'Registro de transferencia', business: 'Registro de sistema de negocio', technical: 'Registro técnico',
};

export function StatusGlyph({ s }: { s: EvidenceStatus | 'na' }) {
  if (s === 'managed') return <CircleCheck size={14} aria-hidden />;
  if (s === 'pending') return <Hourglass size={14} aria-hidden />;
  if (s === 'missing') return <CircleX size={14} aria-hidden />;
  if (s === 'generated') return <CircleDashed size={14} aria-hidden />;
  return <Minus size={14} aria-hidden />;
}

export function Evidence() {
  const sc = useScenario();
  const { version } = useActiveFlow();
  const v1Frozen = useSession((s) => s.v1Frozen);
  const flowV1 = useSession((s) => s.flowV1);
  const flowV2 = useSession((s) => s.flowV2);
  const ranV1 = useSession((s) => s.ranV1Hash);
  const ranV2 = useSession((s) => s.ranV2Hash);
  const [viewVersion, setViewVersion] = useState<1 | 2>(version);
  useEffect(() => setViewVersion(version), [version]);
  const flow = viewVersion === 1 ? flowV1 : flowV2 ?? flowV1;
  const ranHash = viewVersion === 2 ? ranV2 : ranV1;
  const bothRan = !!flowV1 && !!flowV2 && ranV1 === flowHash(flowV1) && ranV2 === flowHash(flowV2);
  const setStage = useSession((s) => s.setStage);
  const [itemId, setItemId] = useState<string>('TC-01');
  const [sel, setSel] = useState<string | null>(null);
  useEffect(() => {
    setStage(v1Frozen ? 'incident' : 'run');
  }, [setStage, v1Frozen]);

  const run = useMemo(() => (flow && sc ? simulate(flow, sc) : null), [flow, sc]);
  if (!sc || !flow || !run) return null;
  const ran = ranHash === flowHash(flow);
  const item = sc.items.find((i) => i.id === itemId)!;
  const r = run.items.find((x) => x.itemId === itemId)!;
  const ghosts = missingEvidence(sc, item, r);
  const selected = r.evidence.find((e) => e.id === sel) ?? null;

  return (
    <div className="screen evid">
      <AppBar current={v1Frozen ? 'incident' : 'run'} />
      <main className="evid-main">
        <header className="evid-head">
          <div>
            <h1>Evidence Center</h1>
            <p>Inspector de la dimensión documental de la automatización. No es un SGDEA: muestra lo que ocurrió durante la prueba y si el flujo lo conservó.</p>
            {v1Frozen && <VersionSwitch value={viewVersion} onChange={(v) => { setViewVersion(v); setSel(null); }} canSwitch={bothRan} hint={viewVersion === 1 ? 'Es lo que estuvo en producción: no cambia con las mejoras.' : 'Proyección: muestra lo que la versión 2 conservaría hacia adelante.'} />}
          </div>
          {!ran && (
            <div className="evid-stale">
              <span>{ranHash ? 'El flujo cambió desde la última ejecución.' : 'Aún no se ha ejecutado este flujo.'} La vista corresponde al flujo actual.</span>
              <button className="btn btn-sm btn-primary" onClick={() => { setPendingRun({ all: true }); navigate('/ejecucion'); }}><Play size={13} /> Ejecutar</button>
            </div>
          )}
        </header>

        <nav className="evid-tabs" aria-label="Casos de prueba">
          {sc.items.map((it) => {
            const rr = run.items.find((x) => x.itemId === it.id)!;
            return (
              <button key={it.id} aria-pressed={it.id === itemId} onClick={() => { setItemId(it.id); setSel(null); }} className={`evid-tab tone-${outcomeTone(rr)}`}>
                <span className="mono">{it.id}</span>
                <span>{it.situation}</span>
              </button>
            );
          })}
        </nav>

        <ul className="evid-legend" aria-label="Convenciones">
          {(['generated', 'managed', 'missing', 'pending'] as EvidenceStatus[]).map((s) => (
            <li key={s} className={`st-${s}`}><span className="evid-swatch"><StatusGlyph s={s} /></span>{STATUS_LABEL[s]}</li>
          ))}
        </ul>

        <div className="evid-grid">
          <section className="evid-board" aria-label={`Evidencias del caso ${item.id}`}>
            <div className="evid-item-line">
              <b>{item.label}</b>
              <Status tone={outcomeTone(r)}>{outcomeLabel(sc, r)}</Status>
              <span className="muted">{r.linked ? <><Link2 size={13} /> Vinculado a expediente</> : <><Unlink size={13} /> Sin vínculo a expediente</>}</span>
            </div>
            <div className="evid-phases">
              {PHASES.map((ph) => {
                const list = r.evidence.filter((e) => e.phase === ph.id);
                const gh = ghosts.filter((g) => REQ_PHASE[g.req] === ph.id);
                return (
                  <div key={ph.id} className={`evid-phase ph-${ph.id}`}>
                    <h2><span>{ph.label}</span><small>{ph.desc}</small></h2>
                    <ul>
                      {list.map((e, i) => {
                        const st = evidenceStatus(e);
                        return (
                          <li key={e.id} style={{ animationDelay: `${i * 40}ms` }}>
                            <button className={`folio st-${st} ${sel === e.id ? 'is-sel' : ''}`} onClick={() => setSel(e.id)}>
                              <span className="folio-type">{TYPE_LABEL[e.type]}</span>
                              <b>{e.title}</b>
                              <span className="folio-meta">
                                <StatusGlyph s={st} />
                                <span>{STATUS_LABEL[st]}</span>
                              </span>
                              <span className="mono folio-id">{e.id}</span>
                            </button>
                          </li>
                        );
                      })}
                      {gh.map((g) => (
                        <li key={g.req}>
                          <div className="folio st-missing is-ghost">
                            <span className="folio-type">Requerida por el caso</span>
                            <b>{g.label}</b>
                            <span className="folio-meta"><StatusGlyph s="missing" /><span>{g.note}</span></span>
                          </div>
                        </li>
                      ))}
                      {!list.length && !gh.length && <li className="muted evid-none">Sin registros en esta fase.</li>}
                    </ul>
                  </div>
                );
              })}
            </div>
            <p className="evid-warning">
              El inspector técnico puede mostrar lo que ocurrió durante la prueba. Eso no significa que el flujo haya configurado su conservación: solo lo <b>capturado y gestionado</b> sobrevive cuando la plataforma depura su bitácora.
            </p>
          </section>

          <aside className="evid-viewer" aria-label="Detalle de la evidencia">
            {selected ? <Viewer sc={sc} item={item} r={r} e={selected} /> : (
              <div className="viewer-empty">
                <p>Selecciona un registro para ver el documento, su objeto JSON, sus metadatos y sus relaciones.</p>
                <Relations r={r} item={item} sc={sc} />
              </div>
            )}
          </aside>
        </div>

        <CoverageMatrix sc={sc} run={run.items} />

        <footer className="evid-foot">
          <button className="btn" onClick={() => navigate('/editor')}>Ajustar el flujo</button>
          <button className={v1Frozen ? 'btn' : 'btn btn-ink'} onClick={() => navigate('/ejecucion')}>Volver al Execution Center</button>
          {v1Frozen && <button className="btn btn-ink" onClick={() => navigate('/incidente')}>Volver al incidente <ArrowRight size={15} /></button>}
        </footer>
      </main>
    </div>
  );
}

function DocPreview({ item, e, sc }: { item: TestItem; e: EvidenceObj; sc: Scenario }) {
  if (e.type === 'original') {
    const doc = item.documents.find((d) => d.name === e.title);
    const isImage = /imagen|JPG|PNG|escane|fotograf/i.test(doc?.format ?? '') || item.format === 'image';
    return (
      <div className={`doc-paper ${isImage ? 'is-scan' : ''}`}>
        <div className="doc-paper-head">
          <span>{doc?.type ?? 'Documento'}</span>
          <span className="mono">{doc?.format}</span>
        </div>
        <h4>{sc.organization.name}</h4>
        <dl>
          {item.summary.map((s) => (
            <div key={s.label}><dt>{s.label}</dt><dd>{s.value}</dd></div>
          ))}
        </dl>
        {doc?.sensitive && <p className="doc-stamp">Información de acceso reservado</p>}
        <p className="doc-foot mono">{e.title}</p>
      </div>
    );
  }
  if (e.type === 'derived' && item.extraction) {
    return (
      <div className="doc-derived">
        <p className="simulated">Resultado simulado con fines pedagógicos</p>
        <table>
          <thead><tr><th>Campo</th><th>Valor extraído</th><th>Valor real (dato de prueba)</th></tr></thead>
          <tbody>
            {item.extraction.fields.map((f) => (
              <tr key={f.label} className={f.truth && f.truth !== f.value ? 'is-wrong' : ''}>
                <td>{f.label}</td>
                <td className="mono">{f.value}</td>
                <td className="mono">{f.truth ?? f.value}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="doc-conf">Confianza simulada: <b className="mono">{Math.round(item.extraction.confidence * 100)} %</b>. Una confianza alta no garantiza exactitud.</p>
      </div>
    );
  }
  if (e.type === 'event_log') {
    const lines = (e.data.eventos as string[]) ?? [];
    return (
      <ol className="doc-log mono">
        {lines.map((l, i) => <li key={i}>{l}</li>)}
      </ol>
    );
  }
  return (
    <dl className="doc-record">
      {Object.entries(e.data).map(([k, v]) => (
        <div key={k}><dt>{k.replace(/_/g, ' ')}</dt><dd>{typeof v === 'object' ? JSON.stringify(v) : String(v)}</dd></div>
      ))}
    </dl>
  );
}

function Viewer({ sc, item, r, e }: { sc: Scenario; item: TestItem; r: ItemResult; e: EvidenceObj }) {
  const [tab, setTab] = useState<'view' | 'json' | 'meta' | 'rel'>('view');
  const st = evidenceStatus(e);
  const meta = r.evidence.find((x) => x.type === 'metadata');
  return (
    <div className="viewer insp-enter" key={e.id}>
      <header className={`viewer-head st-${st}`}>
        <span className="folio-type">{TYPE_LABEL[e.type]}</span>
        <h2>{e.title}</h2>
        <div className="viewer-tags">
          <span className={`tag st-${st}`}><StatusGlyph s={st} /> {STATUS_LABEL[st]}</span>
          <span className="tag">{CUSTODY_LABEL[e.custody]}</span>
          <span className="tag mono">{e.at.slice(0, 16).replace('T', ' ')}</span>
        </div>
      </header>
      <div className="viewer-tabs" role="tablist">
        {([['view', 'Vista'], ['json', 'JSON'], ['meta', 'Metadatos'], ['rel', 'Relaciones']] as const).map(([id, l]) => (
          <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>{l}</button>
        ))}
      </div>
      <div className="viewer-body">
        {tab === 'view' && <DocPreview item={item} e={e} sc={sc} />}
        {tab === 'json' && (
          <pre className="json mono">{JSON.stringify({ id: e.id, caso: e.itemId, tipo: e.type, fase: e.phase, custodia: e.custody, vinculado_a_expediente: e.linked, fecha: e.at, capturado_por: e.capturedBy ?? null, datos: e.data }, null, 2)}</pre>
        )}
        {tab === 'meta' && (
          meta && meta.custody !== 'process' ? (
            <table className="meta-table">
              <tbody>
                {Object.entries(meta.data).map(([k, v]) => (
                  <tr key={k}><th scope="row">{k}</th><td className={/Identificador|radicado|expediente/i.test(k) ? 'mono' : ''}>{String(v)}</td></tr>
                ))}
                {sc.metadataElements.filter((m) => m.required && !r.metadataElements.includes(m.id)).map((m) => (
                  <tr key={m.id} className="is-missing"><th scope="row">{m.label}</th><td>No registrado</td></tr>
                ))}
              </tbody>
            </table>
          ) : <p className="muted">El flujo no generó metadatos para este caso. Sin ellos, lo conservado será difícil de localizar, interpretar y valorar.</p>
        )}
        {tab === 'rel' && <Relations r={r} item={item} sc={sc} focus={e.id} />}
      </div>
    </div>
  );
}

function Relations({ r, item, sc, focus }: { r: ItemResult; item: TestItem; sc: Scenario; focus?: string }) {
  void item;
  void sc;
  const exp = r.expediente ?? null;
  const groups: Array<[string, EvidenceObj[]]> = [
    ['Originales', r.evidence.filter((e) => e.type === 'original')],
    ['Representaciones derivadas', r.evidence.filter((e) => e.type === 'derived')],
    ['Decisiones', r.evidence.filter((e) => e.type === 'decision')],
    ['Excepciones', r.evidence.filter((e) => e.type === 'exception')],
    ['Bitácora, integridad y acceso', r.evidence.filter((e) => ['event_log', 'integrity', 'access', 'metadata', 'technical'].includes(e.type))],
    ['Resultados y transferencia', r.evidence.filter((e) => ['business', 'transfer'].includes(e.type))],
  ];
  return (
    <div className="rel">
      <div className={`rel-root ${exp ? '' : 'is-missing'}`}>
        {exp ? <Link2 size={14} /> : <Unlink size={14} />}
        <span>{exp ? <>Expediente <span className="mono">{exp}</span></> : 'Sin expediente: evidencias desvinculadas de su contexto'}</span>
      </div>
      <ul className="rel-tree">
        {groups.filter(([, l]) => l.length).map(([g, list]) => (
          <li key={g}>
            <span className="rel-g">{g}</span>
            <ul>
              {list.map((e) => (
                <li key={e.id} className={`st-${evidenceStatus(e)} ${focus === e.id ? 'is-focus' : ''}`}>
                  <StatusGlyph s={evidenceStatus(e)} />
                  <span className="mono">{e.id}</span>
                  <span>{e.title}</span>
                  {e.type === 'derived' && <em>deriva del original</em>}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function CoverageMatrix({ sc, run, mode = 'run', title = 'Matriz de cobertura documental' }: { sc: Scenario; run: ItemResult[]; mode?: 'run' | 'incident'; title?: string }) {
  const reqs = REQ_ORDER.filter((r) => (sc.evidenceWeights[r] ?? 0) > 0);
  const cells = sc.items.map((i) => reqCoverage(sc, i, run.find((x) => x.itemId === i.id)!, mode));
  return (
    <section className="cov" aria-label={title}>
      <div className="cov-head">
        <h2>{title}</h2>
        <p className="muted">Cada celda indica si el requisito documental quedó capturado y gestionado para ese caso. El peso de cada requisito en la puntuación aparece a la derecha.</p>
      </div>
      <div className="table-scroll">
        <table className="cov-table">
          <thead>
            <tr>
              <th scope="col">Requisito</th>
              {sc.items.map((i) => <th key={i.id} scope="col" className="mono">{i.id}</th>)}
              <th scope="col">Peso</th>
            </tr>
          </thead>
          <tbody>
            {reqs.map((req) => (
              <tr key={req}>
                <th scope="row">{REQ_LABEL[req]}</th>
                {cells.map((c, i) => {
                  const cell = c[req];
                  const s = cell.applicable ? cell.status : 'na';
                  return (
                    <td key={i} className={`cov-cell st-${s}`} title={`${sc.items[i].id}: ${cell.note}`}>
                      <StatusGlyph s={s} />
                      {cell.applicable && <span className="mono">{Math.round(cell.value * 100)} %</span>}
                      {!cell.applicable && <span className="sr-only">No aplica</span>}
                    </td>
                  );
                })}
                <td className="mono cov-w">{sc.evidenceWeights[req]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
