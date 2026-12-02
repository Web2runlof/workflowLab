import { ArrowLeft, Printer } from 'lucide-react';
import { useComputed } from '../state/computed';
import { useSession } from '../state/store';
import { navigate } from '../lib/router';
import { KINDS } from '../engine/catalog';
import { CATEGORY_TEXT } from '../engine/scoring';
import { REQ_LABEL } from '../engine/evidence';
import { fmtDate } from '../engine/incident';
import { FlowSvg } from '../visuals/FlowSvg';
import { CategoryScale } from '../visuals/Charts';
import { nodeSummary } from '../components/flow/FlowParts';
import { CoverageMatrix } from './Evidence';
import { FINAL_QUESTIONS } from './Dashboard';
import { outcomeLabel } from './Execution';
import { Logo, LaSalleSlot } from '../components/ui';
import type { Flow, Scenario } from '../engine/types';
import { pts } from '../lib/format';

function diff(a: Flow, b: Flow, sc: Scenario) {
  const ida = new Map(a.nodes.map((n) => [n.id, n]));
  const idb = new Map(b.nodes.map((n) => [n.id, n]));
  const added = b.nodes.filter((n) => !ida.has(n.id)).map((n) => `Se agregó «${n.label || KINDS[n.kind].label}» (${nodeSummary(n, sc).text}).`);
  const removed = a.nodes.filter((n) => !idb.has(n.id)).map((n) => `Se eliminó «${n.label || KINDS[n.kind].label}».`);
  const changed = b.nodes
    .filter((n) => ida.has(n.id) && JSON.stringify(ida.get(n.id)!.config) !== JSON.stringify(n.config))
    .map((n) => `Se reconfiguró «${n.label || KINDS[n.kind].label}»: ${nodeSummary(ida.get(n.id)!, sc).text} → ${nodeSummary(n, sc).text}.`);
  const ea = new Set(a.edges.map((e) => `${e.source}|${e.target}|${e.sourceHandle}`));
  const eb = new Set(b.edges.map((e) => `${e.source}|${e.target}|${e.sourceHandle}`));
  const rewired = [...eb].filter((x) => !ea.has(x)).length + [...ea].filter((x) => !eb.has(x)).length;
  return { added, removed, changed, rewired, newIds: new Set(b.nodes.filter((n) => !ida.has(n.id)).map((n) => n.id)) };
}

export function Report() {
  const c = useComputed();
  const s = useSession();
  if (!c || !c.report1 || !c.run1 || !s.flowV1) {
    return (
      <div className="report"><p>No hay resultados para el informe.</p><button className="btn" onClick={() => navigate('/resultados')}>Volver</button></div>
    );
  }
  const { sc } = c;
  const r1 = c.report1;
  const d = s.flowV2 ? diff(s.flowV1, s.flowV2, sc) : null;
  const decisions = s.flowV1.nodes.filter((n) => ['decision', 'evidence'].includes(KINDS[n.kind].category) || ['validate', 'dedupe', 'ocr', 'extract', 'classify_ai'].includes(n.kind));
  const view = c.incident;
  const incidentPending = !s.incident.submitted;
  return (
    <div className="report">
      <div className="report-bar no-print">
        <button className="btn" onClick={() => navigate('/resultados')}><ArrowLeft size={15} /> Volver a resultados</button>
        <p className="muted">Usa «Imprimir» y elige «Guardar como PDF» para descargar el informe.</p>
        <button className="btn btn-primary" onClick={() => window.print()}><Printer size={15} /> Imprimir o guardar como PDF</button>
      </div>
      <article className="report-doc">
        <header className="rp-head">
          <div className="rp-brand"><Logo /><LaSalleSlot /></div>
          <p className="rp-meta">Diplomado · Universidad de La Salle · Sesión 04 · Automatización inteligente · Prof. Sergio Gómez Flórez</p>
          <h1>Informe de resultados</h1>
          <dl className="rp-id">
            <div><dt>Grupo</dt><dd>{s.group?.name}</dd></div>
            <div><dt>Integrantes</dt><dd>{s.group?.members.length ? s.group.members.join(', ') : 'No registrados'}</dd></div>
            <div><dt>Caso</dt><dd><span className="mono">{sc.id}</span> {sc.area} · {sc.title}</dd></div>
            <div><dt>Fecha</dt><dd>{new Date().toLocaleString('es-CO', { dateStyle: 'long', timeStyle: 'short' })}</dd></div>
          </dl>
          <div className="rp-score">
            <span className="mono">{pts(r1.total)}</span>
            <div><b>{CATEGORY_TEXT[r1.category].label}</b><p>{r1.diagnosis}</p>{incidentPending && <p className="rp-pending">Incidente pendiente: la dimensión 6 (10 puntos) aún no se califica. Puntuación sobre 90.</p>}</div>
          </div>
        </header>

        <section className="rp-sec">
          <h2><span className="mono">1</span> Descripción del caso</h2>
          <p><b>{sc.organization.name}.</b> {sc.context}</p>
          <p>{sc.problem}</p>
          <p><b>Objetivo:</b> {sc.objective}</p>
        </section>

        <section className="rp-sec rp-break">
          <h2><span className="mono">2</span> Diagrama de la automatización</h2>
          <h3>Versión 1 (en producción)</h3>
          <div className="rp-diagram"><FlowSvg flow={s.flowV1} sc={sc} wrap={5} /></div>
          {s.flowV2 && d && (d.added.length || d.changed.length || d.removed.length || d.rewired) ? (
            <>
              <h3>Versión 2 (mejorada después del incidente)</h3>
              <div className="rp-diagram"><FlowSvg flow={s.flowV2} sc={sc} highlight={d.newIds} wrap={5} /></div>
            </>
          ) : null}
        </section>

        <section className="rp-sec">
          <h2><span className="mono">3</span> Principales decisiones de diseño</h2>
          <table className="rp-table">
            <thead><tr><th>Componente</th><th>Configuración</th></tr></thead>
            <tbody>
              {decisions.map((n) => (
                <tr key={n.id}><td>{n.label || KINDS[n.kind].label}</td><td>{nodeSummary(n, sc).text}</td></tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="rp-sec">
          <h2><span className="mono">4</span> Resultados de las pruebas</h2>
          <table className="rp-table">
            <thead><tr><th>Caso</th><th>Situación</th><th>Obtenido</th><th>Esperado</th><th>¿Coincide?</th></tr></thead>
            <tbody>
              {c.run1.items.map((r) => {
                const it = sc.items.find((i) => i.id === r.itemId)!;
                return (
                  <tr key={r.itemId}>
                    <td className="mono">{r.itemId}</td><td>{it.situation}</td><td>{outcomeLabel(sc, r)}</td>
                    <td>{it.expected.decision === 'approved' ? sc.outcomeLabels.approved : sc.outcomeLabels.rejected}</td>
                    <td>{r.correct && r.detailCorrect ? 'Sí' : 'No'}{r.critical ? ` · ${r.critical}` : ''}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>

        <section className="rp-sec rp-break">
          <h2><span className="mono">5</span> Incidente crítico</h2>
          {view ? (
            <>
              <p><b>{view.def.code} · {view.def.type}.</b> {view.framing}</p>
              <p className="rp-quote">{view.def.request}</p>
              {s.incident.submitted ? (
                <table className="rp-table">
                  <thead><tr><th>Pregunta</th><th>Respuesta del grupo</th><th>Sustentada</th></tr></thead>
                  <tbody>
                    {view.questions.map((q) => {
                      const a = q.options.find((o) => o.id === s.incident.answers.questions[q.id]);
                      return <tr key={q.id}><td>{q.prompt}</td><td>{a?.label ?? '—'}</td><td>{a?.id === q.correctId ? 'Sí' : `No · ${q.explanation}`}</td></tr>;
                    })}
                  </tbody>
                </table>
              ) : <p className="rp-pending">Pendiente: el grupo aún no registró la respuesta a la auditoría. La dimensión 6 no se ha calificado.</p>}
              {s.incident.answers.explanation && <p><b>Explicación del grupo (para revisión del docente):</b> {s.incident.answers.explanation}</p>}
              <p className="muted">Fecha simulada del incidente: {fmtDate(view.incidentDate)}.</p>
            </>
          ) : <p className="rp-pending">Pendiente: el grupo no llegó a la etapa del incidente. La dimensión 6 no se ha calificado.</p>}
        </section>

        <section className="rp-sec">
          <h2><span className="mono">6</span> Evidencias conservadas y faltantes</h2>
          <CoverageMatrix sc={sc} run={c.run1.items} title="Cobertura documental de la versión 1" />
          {view && (
            <p>
              <b>Para la operación auditada se conservaron:</b> {view.conserved.length ? view.conserved.map((e) => e.title).join('; ') : 'ningún registro'}.{' '}
              <b>Faltaron:</b> {view.actualGaps.length ? view.actualGaps.map((g) => REQ_LABEL[g].toLowerCase()).join(', ') : 'ninguna evidencia exigida'}.
            </p>
          )}
        </section>

        <section className="rp-sec rp-break">
          <h2><span className="mono">7</span> Puntuación</h2>
          <table className="rp-table">
            <thead><tr><th>Dimensión</th><th>Puntos</th><th>Sustento</th></tr></thead>
            <tbody>
              {r1.dimensions.map((dm) => (
                <tr key={dm.id}>
                  <td>{dm.label}</td>
                  <td className="mono">{dm.pending ? 'Pendiente' : `${pts(dm.score)}/${dm.max}`}</td>
                  <td>{dm.lines.map((l) => `${l.label}${l.detail ? ` (${l.detail})` : ''}`).join(' · ')}</td>
                </tr>
              ))}
              <tr className="rp-total"><td>Total</td><td className="mono">{pts(r1.total)}/{incidentPending ? 90 : 100}</td><td>{CATEGORY_TEXT[r1.category].label} · eficiencia operativa {r1.operational}, capacidad probatoria {r1.probative}{incidentPending ? ' · sin incluir el incidente, que está pendiente' : ''}</td></tr>
            </tbody>
          </table>
          <h3>Categorías del diagnóstico</h3>
          <CategoryScale current={r1.category} />
        </section>

        <section className="rp-sec">
          <h2><span className="mono">8</span> Mejoras realizadas (versión 2)</h2>
          {d && (d.added.length || d.changed.length || d.removed.length) ? (
            <>
              <ul>{[...d.added, ...d.changed, ...d.removed].map((x) => <li key={x}>{x}</li>)}</ul>
              {c.report2 && <p>Puntuación proyectada de la versión 2: <b className="mono">{pts(c.report2.total)}</b> ({CATEGORY_TEXT[c.report2.category].label}).</p>}
            </>
          ) : <p className="muted">No se registraron cambios en una versión 2.</p>}
        </section>

        <section className="rp-sec">
          <h2><span className="mono">9</span> Respuestas a las preguntas finales</h2>
          {FINAL_QUESTIONS.map((f) => (
            <div key={f.k} className="rp-answer">
              <b>{f.q}</b>
              <p>{s.finalAnswers[f.k] || <span className="muted">Sin respuesta.</span>}</p>
            </div>
          ))}
        </section>
        <footer className="rp-foot">FLOWLAB · Simulador pedagógico. Datos, organizaciones, tiempos, costos y capacidades de IA simulados.</footer>
      </article>
    </div>
  );
}
