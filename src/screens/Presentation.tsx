import { useEffect, useState } from 'react';
import { X, Timer, RotateCcw } from 'lucide-react';
import { useComputed } from '../state/computed';
import { useSession } from '../state/store';
import { navigate } from '../lib/router';
import { CATEGORY_TEXT } from '../engine/scoring';
import { REQ_LABEL } from '../engine/evidence';
import { Quadrant, quadPoints, ScoreRuler } from '../visuals/Charts';
import { Logo } from '../components/ui';
import { clock, pts } from '../lib/format';

/** Vista para compartir pantalla y sustentar la solución en un minuto. */
export function Presentation() {
  const c = useComputed();
  const s = useSession();
  const [left, setLeft] = useState(60000);
  const [running, setRunning] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') navigate('/resultados');
      if (e.key === ' ') {
        e.preventDefault();
        setRunning((r) => !r);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setLeft((l) => l - 1000), 1000);
    return () => clearInterval(t);
  }, [running]);
  if (!c || !c.report1 || !c.run1) {
    return (
      <div className="pres fl-dark"><p>No hay resultados todavía.</p><button className="btn" onClick={() => navigate('/resultados')}>Volver</button></div>
    );
  }
  const r1 = c.report1;
  const r2 = c.report2;
  const cat = CATEGORY_TEXT[r1.category];
  const weakest = [...r1.coverage].filter((x) => x.weight > 0).sort((a, b) => a.value - b.value)[0];
  const view = c.incident;
  const qOk = view ? view.questions.filter((q) => s.incident.answers.questions[q.id] === q.correctId).length : 0;
  const v2Gain = r2 ? Math.round((r2.total - r1.total) * 10) / 10 : null;
  return (
    <div className={`pres fl-dark cat-${r1.category}`}>
      <header className="pres-top">
        <Logo tone="light" />
        <div className="pres-timer">
          <Timer size={16} />
          <span className={`mono ${left < 0 ? 'is-over' : left < 15000 ? 'is-low' : ''}`}>{clock(left)}</span>
          <button className="btn btn-sm" onClick={() => setRunning((r) => !r)}>{running ? 'Pausar' : 'Iniciar minuto'}</button>
          <button className="btn btn-sm btn-ghost" onClick={() => { setLeft(60000); setRunning(false); }} aria-label="Reiniciar minuto"><RotateCcw size={14} /></button>
        </div>
        <button className="btn btn-ghost btn-icon" onClick={() => navigate('/resultados')} aria-label="Cerrar presentación"><X size={18} /></button>
      </header>
      <main className="pres-grid">
        <section className="pres-id">
          <p className="pres-group">{s.group?.name}</p>
          <p className="pres-case"><span className="mono">Caso {c.sc.id}</span> {c.sc.area}</p>
          <h1>{cat.label}</h1>
          <p className="pres-sum">{cat.summary}</p>
          <p className="pres-tag">{cat.tagline}</p>
          <div className="pres-score"><span className="mono">{pts(r1.total)}</span><small>/{s.incident.submitted ? 100 : 90}</small></div>
          {!s.incident.submitted && (
            <p className="pres-pending">
              Incidente pendiente: la dimensión 6 aún no se califica.
              <button className="btn btn-sm" onClick={() => navigate('/incidente')}>Resolver el incidente</button>
            </p>
          )}
        </section>
        <section className="pres-quad">
          <Quadrant points={quadPoints(r1, r2)} dark />
        </section>
        <section className="pres-ruler">
          <ScoreRuler dims={r1.dimensions} compact />
        </section>
        <section className="pres-points">
          <div>
            <b>Mayor brecha documental</b>
            <p>{weakest ? `${weakest.label}: ${Math.round(weakest.value * 100)} % de cobertura` : 'Sin brechas'}</p>
          </div>
          <div>
            <b>Reconstrucción del incidente</b>
            <p>{view && s.incident.submitted ? `${qOk} de ${view.questions.length} respuestas sustentadas. ${view.actualGaps.length ? `Faltaba: ${view.actualGaps.map((g) => REQ_LABEL[g].toLowerCase()).join(', ')}.` : 'Sin brechas.'}` : 'Pendiente: el grupo aún no ha respondido la auditoría.'}</p>
          </div>
          <div>
            <b>Versión 2</b>
            <p>{v2Gain === null ? 'No ejecutada' : `${v2Gain >= 0 ? '+' : ''}${pts(v2Gain)} puntos proyectados frente a la versión 1`}</p>
          </div>
        </section>
      </main>
      <p className="pres-hint mono">Espacio: iniciar o pausar el minuto · Esc: salir</p>
    </div>
  );
}
