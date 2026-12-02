import { useState } from 'react';
import type { DimensionScore, ScoreReport } from '../engine/types';
import { DIMENSION_META, CATEGORY_TEXT } from '../engine/scoring';
import { pts } from '../lib/format';

/** Regla de 100 puntos: cada dimensión ocupa un ancho proporcional a su peso. */
export function ScoreRuler({ dims, compact = false }: { dims: DimensionScore[]; compact?: boolean }) {
  return (
    <div className={`score-ruler ${compact ? 'is-compact' : ''}`} role="img" aria-label={`Puntuación por dimensión: ${dims.map((d) => `${d.label} ${d.score} de ${d.max}`).join(', ')}`}>
      <div className="sr-track">
        {dims.map((d) => (
          <div key={d.id} className={`sr-seg dim-${d.id}`} style={{ flexGrow: d.max }} title={`${d.label}: ${d.score} de ${d.max}`}>
            <span className="sr-fill" style={{ width: `${(d.score / d.max) * 100}%` }} />
          </div>
        ))}
      </div>
      <div className="sr-labels">
        {dims.map((d) => (
          <div key={d.id} style={{ flexGrow: d.max }}>
            <span className="sr-name">{DIMENSION_META[d.id].short}</span>
            <span className="sr-val mono">{pts(d.score)}<small>/{d.max}</small></span>
          </div>
        ))}
      </div>
    </div>
  );
}

interface QPoint {
  id: string;
  label: string;
  x: number;
  y: number;
  tone: 'v1' | 'v2' | 'g';
}

/** Cuadrante eficiencia operativa vs. capacidad probatoria. */
export function Quadrant({ points, dark = false, size = 'md' }: { points: QPoint[]; dark?: boolean; size?: 'md' | 'lg' }) {
  const [hover, setHover] = useState<QPoint | null>(null);
  const W = size === 'lg' ? 520 : 420;
  const H = size === 'lg' ? 420 : 340;
  const m = { l: 48, r: 16, t: 16, b: 40 };
  const iw = W - m.l - m.r;
  const ih = H - m.t - m.b;
  const X = (v: number) => m.l + (v / 100) * iw;
  const Y = (v: number) => m.t + ih - (v / 100) * ih;
  const v1 = points.find((p) => p.tone === 'v1');
  const v2 = points.find((p) => p.tone === 'v2');
  return (
    <figure className={`quad ${dark ? 'is-dark' : ''}`}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Eficiencia operativa frente a capacidad probatoria. ${points.map((p) => `${p.label}: eficiencia ${p.x}, capacidad probatoria ${p.y}`).join('. ')}`}>
        <defs>
          <marker id={`arr-${dark ? 'd' : 'l'}`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0 0 L10 5 L0 10 z" className="quad-arrowhead" />
          </marker>
        </defs>
        <rect x={X(0)} y={Y(100)} width={iw} height={ih} className="quad-bg" />
        <rect x={X(75)} y={Y(100)} width={X(100) - X(75)} height={Y(75) - Y(100)} className="quad-best" />
        {[50, 75].map((v) => (
          <g key={v}>
            <line x1={X(v)} x2={X(v)} y1={Y(0)} y2={Y(100)} className="quad-th" />
            <line x1={X(0)} x2={X(100)} y1={Y(v)} y2={Y(v)} className="quad-th" />
          </g>
        ))}
        {[0, 25, 50, 75, 100].map((v) => (
          <g key={`t${v}`}>
            <text x={X(v)} y={Y(0) + 16} className="quad-tick" textAnchor="middle">{v}</text>
            <text x={X(0) - 8} y={Y(v) + 4} className="quad-tick" textAnchor="end">{v}</text>
          </g>
        ))}
        <text x={X(2)} y={Y(97)} className="quad-zone">{CATEGORY_TEXT.controlada.label.replace('Automatización ', '')}</text>
        <text x={X(98)} y={Y(97)} className="quad-zone" textAnchor="end">{CATEGORY_TEXT.gobernada.label.replace('Automatización ', '')}</text>
        <text x={X(2)} y={Y(3)} className="quad-zone">{CATEGORY_TEXT.fragil.label.replace('Automatización ', '')}</text>
        <text x={X(98)} y={Y(3)} className="quad-zone" textAnchor="end">{CATEGORY_TEXT.funcional.label.replace('Automatización ', '')}</text>
        <text x={X(50)} y={H - 4} className="quad-axis" textAnchor="middle">Eficiencia operativa</text>
        <text x={12} y={Y(50)} className="quad-axis" textAnchor="middle" transform={`rotate(-90 12 ${Y(50)})`}>Capacidad probatoria</text>
        {v1 && v2 && (Math.abs(v1.x - v2.x) + Math.abs(v1.y - v2.y) > 3) && (
          <line x1={X(v1.x)} y1={Y(v1.y)} x2={X(v2.x)} y2={Y(v2.y)} className="quad-move" markerEnd={`url(#arr-${dark ? 'd' : 'l'})`} />
        )}
        {points.map((p) => (
          <g key={p.id} className={`quad-pt pt-${p.tone}`} onMouseEnter={() => setHover(p)} onMouseLeave={() => setHover(null)} tabIndex={0} onFocus={() => setHover(p)} onBlur={() => setHover(null)}>
            <circle cx={X(p.x)} cy={Y(p.y)} r={14} className="quad-hit" />
            <circle cx={X(p.x)} cy={Y(p.y)} r={p.tone === 'g' ? 5 : 7} className="quad-dot" />
            {p.tone !== 'g' && (
              <text x={p.x > 78 ? X(p.x) - 12 : X(p.x) + 11} y={p.y > 88 ? Y(p.y) + 22 : Y(p.y) - 10} textAnchor={p.x > 78 ? 'end' : 'start'} className="quad-lab">{p.label}</text>
            )}
          </g>
        ))}
      </svg>
      {hover && (
        <div className="quad-tip" style={{ left: `${(X(hover.x) / W) * 100}%`, top: `${(Y(hover.y) / H) * 100}%` }}>
          <b>{hover.label}</b>
          <span>Eficiencia operativa <span className="mono">{hover.x}</span></span>
          <span>Capacidad probatoria <span className="mono">{hover.y}</span></span>
        </div>
      )}
    </figure>
  );
}

export function quadPoints(r1: ScoreReport | null, r2: ScoreReport | null): QPoint[] {
  const pts: QPoint[] = [];
  if (r1) pts.push({ id: 'v1', label: 'Versión 1', x: r1.operational, y: r1.probative, tone: 'v1' });
  if (r2) pts.push({ id: 'v2', label: 'Versión 2', x: r2.operational, y: r2.probative, tone: 'v2' });
  return pts;
}

/** Barras horizontales de cobertura, con dos versiones etiquetadas. */
export function CoverageBars({ a, b }: { a: ScoreReport['coverage']; b?: ScoreReport['coverage'] }) {
  const rows = a.filter((c) => c.weight > 0);
  return (
    <div className="cov-bars">
      <div className="cov-bars-legend">
        <span className="lg lg-v1">Versión 1</span>
        {b && <span className="lg lg-v2">Versión 2</span>}
      </div>
      {rows.map((c) => {
        const bv = b?.find((x) => x.req === c.req)?.value;
        return (
          <div key={c.req} className="cb-row" title={`${c.label}: v1 ${Math.round(c.value * 100)} %${bv !== undefined ? ` · v2 ${Math.round(bv * 100)} %` : ''}`}>
            <span className="cb-label">{c.label}</span>
            <span className="cb-bars">
              <span className="cb-bar v1"><i style={{ width: `${c.value * 100}%` }} /></span>
              {bv !== undefined && <span className="cb-bar v2"><i style={{ width: `${bv * 100}%` }} /></span>}
            </span>
            <span className="cb-val mono">{Math.round(c.value * 100)}{bv !== undefined && <> · {Math.round(bv * 100)}</>}</span>
          </div>
        );
      })}
    </div>
  );
}
