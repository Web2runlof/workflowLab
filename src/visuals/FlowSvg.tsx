import { KINDS, outputsOf } from '../engine/catalog';
import type { Flow, Scenario } from '../engine/types';
import { nodeSummary, autoLayout } from '../components/flow/FlowParts';

/** Reorganiza un flujo largo en filas (para imprimir en una página vertical). */
export function wrapFlow(flow: Flow, perRow = 5): Flow {
  const laid = autoLayout(flow);
  const layer = (x: number) => Math.round(x / 290);
  const layers = laid.nodes.map((n) => layer(n.x));
  const maxLayer = Math.max(0, ...layers);
  if (maxLayer < perRow) return laid;
  const rowOf = (x: number) => Math.floor(layer(x) / perRow);
  const rows = new Map<number, { min: number; max: number }>();
  laid.nodes.forEach((n) => {
    const r = rowOf(n.x);
    const cur = rows.get(r) ?? { min: Infinity, max: -Infinity };
    rows.set(r, { min: Math.min(cur.min, n.y), max: Math.max(cur.max, n.y + 120) });
  });
  const offset = new Map<number, number>();
  let acc = 0;
  [...rows.keys()].sort((a, b) => a - b).forEach((r) => {
    offset.set(r, acc - rows.get(r)!.min);
    acc += rows.get(r)!.max - rows.get(r)!.min + 90;
  });
  return {
    ...laid,
    nodes: laid.nodes.map((n) => ({ ...n, x: (layer(n.x) % perRow) * 270, y: n.y + offset.get(rowOf(n.x))! })),
  };
}

const W = 216;
const HEAD = 58;
const ROW = 22;

const CAT_COLOR: Record<string, string> = {
  input: '#1358ed', process: '#7d8ea6', decision: '#e08a00', integration: '#7a67e0', evidence: '#00a092',
};

function nodeHeight(kind: Flow['nodes'][number]['kind'], cfg: Flow['nodes'][number]['config'], sc: Scenario) {
  const def = KINDS[kind];
  if (def.outputs === 'single') return HEAD;
  const n = outputsOf(kind, cfg, sc).filter((o) => o.tone !== 'exc').length;
  return HEAD + Math.max(1, n) * ROW + 6;
}

/** Diagrama estático del flujo (para el informe y el modo docente). */
export function FlowSvg({ flow: input, sc, highlight, maxHeight, wrap }: { flow: Flow; sc: Scenario; highlight?: Set<string>; maxHeight?: number; wrap?: number }) {
  if (!input.nodes.length) return <p className="muted">Flujo vacío.</p>;
  const flow = wrap ? wrapFlow(input, wrap) : input;
  const geo = new Map(flow.nodes.map((n) => [n.id, { x: n.x, y: n.y, h: nodeHeight(n.kind, n.config, sc) }]));
  const xs = flow.nodes.map((n) => n.x);
  const ys = flow.nodes.map((n) => n.y);
  const minX = Math.min(...xs) - 30;
  const minY = Math.min(...ys) - 30;
  const maxX = Math.max(...xs) + W + 30;
  const maxY = Math.max(...flow.nodes.map((n) => n.y + geo.get(n.id)!.h)) + 40;
  const handleY = (nid: string, handle: string) => {
    const n = flow.nodes.find((x) => x.id === nid)!;
    const g = geo.get(nid)!;
    if (handle === 'out') return g.y + 25;
    const outs = outputsOf(n.kind, n.config, sc).filter((o) => o.tone !== 'exc');
    const i = Math.max(0, outs.findIndex((o) => o.id === handle));
    return g.y + HEAD + i * ROW + ROW / 2;
  };
  return (
    <svg className="flow-svg" viewBox={`${minX} ${minY} ${maxX - minX} ${maxY - minY}`} style={maxHeight ? { maxHeight } : undefined} role="img" aria-label={`Diagrama del flujo con ${flow.nodes.length} componentes`}>
      {flow.edges.map((e) => {
        const s = geo.get(e.source);
        const t = geo.get(e.target);
        if (!s || !t) return null;
        let d: string;
        if (e.sourceHandle === 'exc') {
          const sx = s.x + W / 2;
          const sy = s.y + s.h;
          const ty = t.y + 25;
          d = `M${sx} ${sy} V${Math.max(sy + 16, ty)} H${t.x - 14} V${ty} H${t.x}`;
        } else {
          const sx = s.x + W;
          const sy = handleY(e.source, e.sourceHandle);
          const tx = t.x;
          const ty = t.y + 25;
          const mx = tx > sx + 30 ? sx + Math.max(18, (tx - sx) / 2) : sx + 18;
          d = tx > sx + 30 ? `M${sx} ${sy} H${mx} V${ty} H${tx}` : `M${sx} ${sy} H${mx} V${Math.max(s.y + s.h, t.y + t.h) + 20} H${tx - 18} V${ty} H${tx}`;
        }
        const tone = e.sourceHandle === 'pass' ? 'pass' : e.sourceHandle === 'fail' ? 'fail' : e.sourceHandle === 'exc' ? 'exc' : 'n';
        return <path key={e.id} d={d} className={`fs-edge t-${tone}`} markerEnd="url(#fs-arr)" />;
      })}
      <defs>
        <marker id="fs-arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto">
          <path d="M0 1 L9 5 L0 9 z" fill="#8a95a3" />
        </marker>
      </defs>
      {flow.nodes.map((n) => {
        const g = geo.get(n.id)!;
        const def = KINDS[n.kind];
        const outs = def.outputs === 'single' ? [] : outputsOf(n.kind, n.config, sc).filter((o) => o.tone !== 'exc');
        const sum = nodeSummary(n, sc);
        const hl = highlight?.has(n.id);
        return (
          <g key={n.id} transform={`translate(${n.x} ${n.y})`} className={`fs-node ${hl ? 'is-new' : ''}`}>
            <rect width={W} height={g.h} rx={def.category === 'evidence' ? 3 : 7} className="fs-box" />
            <rect width={4} height={g.h} rx={2} fill={CAT_COLOR[def.category]} />
            <text x={14} y={17} className="fs-code">{def.code}</text>
            <text x={14} y={34} className="fs-title">{(n.label || def.label).slice(0, 30)}</text>
            <text x={14} y={50} className={`fs-sub ${sum.missing ? 'is-missing' : ''}`}>{sum.text.slice(0, 36)}</text>
            {outs.map((o, i) => (
              <g key={o.id} transform={`translate(0 ${HEAD + i * ROW})`}>
                <line x1={10} x2={W - 10} y1={0} y2={0} className="fs-sep" />
                <text x={W - 14} y={15} textAnchor="end" className={`fs-out t-${o.tone}`}>{o.label.slice(0, 28)}</text>
              </g>
            ))}
            {hl && <text x={W - 10} y={17} textAnchor="end" className="fs-new">v2</text>}
          </g>
        );
      })}
    </svg>
  );
}
