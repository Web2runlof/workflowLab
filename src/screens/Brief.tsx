import { useEffect } from 'react';
import { ArrowRight, FileText, Boxes, Contact, FileStack, GraduationCap, Landmark, Mail, MonitorSmartphone, Plug, Server, TriangleAlert, Archive } from 'lucide-react';
import { AppBar } from '../components/AppBar';
import { useScenario } from '../state/computed';
import { useSession } from '../state/store';
import { navigate } from '../lib/router';
import type { SystemDef } from '../engine/types';

const SYS_ICON: Record<SystemDef['kind'], typeof Mail> = {
  mail: Mail, portal: MonitorSmartphone, erp: Boxes, crm: Contact, sis: GraduationCap, platform: Server, sgdea: Archive, api: Plug, finance: Landmark, records: FileStack, other: Server,
};

export function Brief() {
  const sc = useScenario();
  const setStage = useSession((s) => s.setStage);
  const v1Frozen = useSession((s) => s.v1Frozen);
  useEffect(() => {
    if (!v1Frozen) setStage('brief');
  }, [setStage, v1Frozen]);
  if (!sc) return null;
  const business = sc.systems.filter((s) => s.kind !== 'platform' && s.kind !== 'sgdea');
  const platform = sc.systems.find((s) => s.kind === 'platform');
  const sgdea = sc.systems.find((s) => s.kind === 'sgdea');
  return (
    <div className="screen brief">
      <AppBar current="brief" />
      <main className="brief-main">
        <header className="brief-head">
          <div className="brief-code">
            <span className="mono">Caso {sc.id}</span>
            <span className="brief-code-n" aria-hidden>{sc.id}</span>
          </div>
          <div className="brief-title">
            <p className="brief-area">{sc.area}</p>
            <h1>{sc.title}</h1>
            <p className="brief-tagline">{sc.tagline}</p>
          </div>
          <dl className="brief-org">
            <div><dt>Organización</dt><dd>{sc.organization.name}</dd></div>
            <div><dt>Sector</dt><dd>{sc.organization.sector}</dd></div>
            <div><dt>Escala</dt><dd>{sc.organization.size}</dd></div>
          </dl>
        </header>

        <div className="brief-grid">
          <section className="brief-sec brief-problem" aria-labelledby="b-prob">
            <h2 id="b-prob">Contexto y problema de negocio</h2>
            <p>{sc.context}</p>
            <p className="brief-pain">{sc.problem}</p>
            <div className="brief-objective">
              <h3>Objetivo de automatización</h3>
              <p>{sc.objective}</p>
            </div>
          </section>

          <section className="brief-sec brief-systems" aria-labelledby="b-sys">
            <h2 id="b-sys">Sistemas disponibles</h2>
            <div className="sys-arch">
              <div className="sys-row">
                {business.map((s) => {
                  const I = SYS_ICON[s.kind];
                  return (
                    <div key={s.id} className="sys-tile">
                      <I size={18} strokeWidth={1.7} />
                      <b>{s.name}</b>
                      <span>{s.description}</span>
                    </div>
                  );
                })}
              </div>
              <div className="sys-bus" aria-hidden><span /></div>
              {platform && (
                <div className="sys-tile sys-platform">
                  <Server size={18} strokeWidth={1.7} />
                  <b>{platform.name}</b>
                  <span>{platform.description}</span>
                </div>
              )}
              <div className="sys-bus" aria-hidden><span /></div>
              {sgdea && (
                <div className="sys-tile sys-sgdea">
                  <Archive size={18} strokeWidth={1.7} />
                  <b>{sgdea.name}</b>
                  <span>{sgdea.description}</span>
                </div>
              )}
            </div>
          </section>

          <section className="brief-sec brief-process" aria-labelledby="b-proc">
            <h2 id="b-proc">Proceso actual</h2>
            <ol className="proc-strip">
              {sc.currentProcess.map((p, i) => (
                <li key={i} className={p.pain ? 'has-pain' : ''}>
                  <span className="proc-n mono">{i + 1}</span>
                  <b>{p.step}</b>
                  <span className="proc-actor">{p.actor}</span>
                  {p.pain && (
                    <span className="proc-pain">
                      <TriangleAlert size={13} aria-hidden /> {p.pain}
                    </span>
                  )}
                </li>
              ))}
            </ol>
          </section>

          <section className="brief-sec brief-docs" aria-labelledby="b-docs">
            <h2 id="b-docs">Documentos de entrada</h2>
            <ul className="doc-list">
              {sc.inputDocuments.map((d) => (
                <li key={d.id}>
                  <FileText size={20} strokeWidth={1.6} aria-hidden className="doc-glyph" />
                  <div>
                    <b>{d.name}</b>
                    <span className="mono">{d.format}</span>
                    <p>{d.description}</p>
                  </div>
                  {d.sensitive && <span className="status status-bad">Reservado</span>}
                </li>
              ))}
            </ul>
          </section>

          <section className="brief-sec brief-rules" aria-labelledby="b-rules">
            <h2 id="b-rules">Reglas y restricciones de negocio</h2>
            <table className="rules-table">
              <thead>
                <tr><th scope="col">Regla</th><th scope="col">Versión</th><th scope="col">Enunciado</th></tr>
              </thead>
              <tbody>
                {sc.rules.map((r) => (
                  <tr key={r.id}>
                    <th scope="row" className="mono">{r.id}</th>
                    <td className="mono">v{r.version}</td>
                    <td><b>{r.title}.</b> {r.text}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <ul className="restrictions">
              {sc.restrictions.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          </section>

          <section className="brief-sec brief-risks" aria-labelledby="b-risk">
            <h2 id="b-risk">Riesgos identificables</h2>
            <ul className="risk-list">
              {sc.risks.map((r) => (
                <li key={r.id}>{r.text}</li>
              ))}
            </ul>
          </section>

          <section className="brief-sec brief-data" aria-labelledby="b-data">
            <h2 id="b-data">Datos de prueba</h2>
            <p className="muted">Seis casos ficticios y reproducibles. El simulador comparará el comportamiento de su flujo con el resultado esperado de cada uno.</p>
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Caso</th>
                    <th scope="col">Situación</th>
                    <th scope="col">Canal</th>
                    {sc.items[0].summary.map((s) => (
                      <th key={s.label} scope="col">{s.label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {sc.items.map((it) => (
                    <tr key={it.id}>
                      <th scope="row" className="mono">{it.id}</th>
                      <td>{it.situation}</td>
                      <td className="muted">{it.channel}</td>
                      {it.summary.map((s, i) => (
                        <td key={i}>{s.value}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        <footer className="brief-foot">
          <p className="muted">Empiezan con un flujo inicial de {sc.starter.nodes.length} componentes. Deberán completarlo, corregirlo y enriquecerlo.</p>
          <button className="btn btn-primary btn-lg" onClick={() => navigate('/editor')}>
            Diseñar la automatización <ArrowRight size={17} />
          </button>
        </footer>
      </main>
    </div>
  );
}
