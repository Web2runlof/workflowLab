import { createContext, memo, useContext, useEffect, useRef } from 'react';
import { BaseEdge, EdgeLabelRenderer, Handle, Position, getSmoothStepPath, type Edge, type EdgeProps, type Node, type NodeProps } from '@xyflow/react';
import { X } from 'lucide-react';
import { KINDS, outputsOf, opsFor } from '../../engine/catalog';
import type { Flow, FlowNode, NodeConfig, NodeKind, Scenario } from '../../engine/types';
import { KindIcon } from '../ui';

export interface NodeData extends Record<string, unknown> {
  kind: NodeKind;
  config: NodeConfig;
  label?: string;
  starter?: boolean;
  errors: number;
  warnings: number;
  removing?: boolean;
  fresh?: boolean;
}

export type FNode = Node<NodeData, 'flow'>;
export type FEdge = Edge<{ tone: 'neutral' | 'pass' | 'fail' | 'exc' }, 'flow'>;

export const ScenarioCtx = createContext<Scenario | null>(null);

export type NodeRunState = 'running' | 'pass' | 'fail' | 'exc' | 'error' | 'ok' | 'skip';

export interface PlayState {
  nodeStates: Record<string, NodeRunState>;
  visitedEdges: Set<string>;
  activeEdge: string | null;
  packetKey: string;
  packetMs: number;
  packetTone: 'data' | 'human' | 'exc';
  onDeleteEdge?: (id: string) => void;
  readOnly: boolean;
}

export const PlayCtx = createContext<PlayState>({ nodeStates: {}, visitedEdges: new Set(), activeEdge: null, packetKey: '', packetMs: 400, packetTone: 'data', readOnly: false });

export function nodeSummary(n: { kind: NodeKind; config: NodeConfig }, sc: Scenario): { text: string; missing: boolean } {
  const c = n.config;
  const roles = (id: unknown) => (id === 'system' ? 'Sistema (automática)' : sc.roles.find((r) => r.id === id)?.label);
  const miss = (t?: string) => (t ? { text: t, missing: false } : { text: 'Sin configurar', missing: true });
  switch (n.kind) {
    case 'in_email': return { text: 'Buzón de correo', missing: false };
    case 'in_form': return { text: 'Formulario del portal', missing: false };
    case 'in_document': return { text: 'Todos los canales', missing: false };
    case 'in_structured': return { text: 'Datos con estructura conocida', missing: false };
    case 'in_query': case 'api': case 'rpa': case 'erp': case 'crm': case 'sis': case 'notify':
      return miss(opsFor(n.kind, sc).find((o) => o.id === c.op)?.label);
    case 'ocr': return { text: 'Imagen → texto y campos', missing: false };
    case 'extract': return { text: 'Documento → campos', missing: false };
    case 'classify_ai': return { text: 'Categoría y confianza', missing: false };
    case 'normalize': return { text: 'Formatos unificados', missing: false };
    case 'validate': case 'dedupe': return miss(sc.checks.find((x) => x.id === c.check)?.label);
    case 'rule': { const r = sc.rules.find((x) => x.id === c.rule); return miss(r ? `${r.id} v${r.version} · ${r.title}` : undefined); }
    case 'condition': {
      const cd = sc.conditions.find((x) => x.id === c.cond);
      return miss(cd ? (cd.kind === 'confidence' ? `${cd.label.replace('¿', '').replace('?', '')} · ${c.threshold ?? 80} %` : cd.label) : undefined);
    }
    case 'route': return miss(sc.routes.find((x) => x.id === c.route)?.label);
    case 'human': return miss(roles(c.role));
    case 'approve': return miss(roles(c.role));
    case 'reject': return miss(sc.closures.find((x) => x.id === c.closure)?.label);
    case 'ev_original': return { text: c.derived ? 'Original y derivadas' : 'Solo el original', missing: false };
    case 'ev_metadata': return { text: `${((c.elements as string[]) ?? []).length} elementos`, missing: false };
    case 'ev_event': return { text: c.detail === 'full' ? 'Todo el tráfico técnico' : 'Eventos del proceso', missing: false };
    case 'ev_decision': {
      const parts = [c.actor && 'actor', c.version && 'versión', c.justification && 'motivo'].filter(Boolean);
      return { text: parts.length ? `Con ${parts.join(', ')}` : 'Solo el resultado', missing: false };
    }
    case 'ev_exception': return { text: 'Errores y validaciones fallidas', missing: false };
    case 'ev_expediente': return miss(sc.expedientes.find((x) => x.id === c.expediente)?.label);
    case 'ev_sgdea': return { text: 'Entrega lo capturado', missing: false };
    case 'ev_integrity': return { text: String(c.algorithm ?? 'SHA-256'), missing: false };
    case 'ev_access': return { text: `Nivel ${c.level ?? 'clasificada'}${c.log ? ' · registra accesos' : ''}`, missing: false };
  }
}

function FlowNodeView({ id, data, selected }: NodeProps<FNode>) {
  const sc = useContext(ScenarioCtx)!;
  const play = useContext(PlayCtx);
  const def = KINDS[data.kind];
  const outs = outputsOf(data.kind, data.config, sc);
  const main = outs.filter((o) => o.tone !== 'exc');
  const exc = outs.find((o) => o.tone === 'exc');
  const sum = nodeSummary(data, sc);
  const st = play.nodeStates[id];
  const multi = def.outputs !== 'single';
  return (
    <div
      className={[
        'fl-node', `cat-${def.category}`, `kind-${data.kind}`, selected ? 'is-selected' : '', st ? `st-${st}` : '', data.removing ? 'is-removing' : '', data.fresh ? 'is-fresh' : '',
        multi ? 'has-outs' : '',
      ].join(' ')}
      aria-label={`${data.label || def.label}. ${sum.text}`}
    >
      {!def.entry && <Handle type="target" position={Position.Left} id="in" className="fl-h fl-h-in" isConnectable={!play.readOnly} />}
      <div className="fl-node-main">
        <span className="fl-node-icon" aria-hidden>
          <KindIcon kind={data.kind} size={15} />
        </span>
        <span className="fl-node-text">
          <span className="fl-node-code mono">{def.code}</span>
          <b className="fl-node-title" title={data.label || def.label}>{data.label || def.label}</b>
          <span className={`fl-node-sub ${sum.missing ? 'is-missing' : ''}`} title={sum.text}>{sum.text}</span>
        </span>
        {(data.errors > 0 || data.warnings > 0) && !play.readOnly && (
          <span className={`fl-node-badge ${data.errors ? 'is-err' : 'is-warn'}`} title={`${data.errors} error(es), ${data.warnings} advertencia(s)`}>
            {data.errors || data.warnings}
          </span>
        )}
      </div>
      {multi ? (
        <div className="fl-node-outs">
          {main.map((o) => (
            <div key={o.id} className={`fl-out tone-${o.tone}`}>
              <span title={o.label}>{o.label}</span>
              <Handle type="source" position={Position.Right} id={o.id} className={`fl-h fl-h-out tone-${o.tone}`} isConnectable={!play.readOnly} />
            </div>
          ))}
          {!main.length && <div className="fl-out is-empty"><span>Configura el criterio</span></div>}
        </div>
      ) : (
        <Handle type="source" position={Position.Right} id="out" className="fl-h fl-h-out" isConnectable={!play.readOnly} />
      )}
      {exc && <Handle type="source" position={Position.Bottom} id="exc" className="fl-h fl-h-exc" title="Salida de excepción (opcional)" isConnectable={!play.readOnly} />}
    </div>
  );
}

export const FlowNodeMemo = memo(FlowNodeView);

/** Paquete (dato o documento) que recorre una conexión durante la simulación. */
function Packet({ d, ms, tone }: { d: string; ms: number; tone: string }) {
  const pathRef = useRef<SVGPathElement>(null);
  const gRef = useRef<SVGGElement>(null);
  useEffect(() => {
    const p = pathRef.current;
    const g = gRef.current;
    if (!p || !g) return;
    const len = p.getTotalLength();
    const start = performance.now();
    let raf = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / ms);
      const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      const pt = p.getPointAtLength(e * len);
      g.setAttribute('transform', `translate(${pt.x} ${pt.y})`);
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [d, ms]);
  return (
    <g className={`fl-packet tone-${tone}`}>
      <path ref={pathRef} d={d} fill="none" stroke="none" />
      <g ref={gRef}>
        <rect x={-6} y={-7.5} width={12} height={15} rx={2} className="fl-packet-doc" />
        <line x1={-3} x2={3} y1={-2.5} y2={-2.5} className="fl-packet-line" />
        <line x1={-3} x2={2} y1={1} y2={1} className="fl-packet-line" />
      </g>
    </g>
  );
}

function FlowEdgeView({ id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, selected, data }: EdgeProps<FEdge>) {
  const play = useContext(PlayCtx);
  const [path, lx, ly] = getSmoothStepPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, borderRadius: 12, offset: 18 });
  const tone = data?.tone ?? 'neutral';
  const visited = play.visitedEdges.has(id);
  const active = play.activeEdge === id;
  return (
    <>
      <BaseEdge id={id} path={path} className={`fl-edge tone-${tone} ${visited ? 'is-visited' : ''} ${active ? 'is-active' : ''} ${selected ? 'is-selected' : ''}`} interactionWidth={18} />
      {active && <Packet key={play.packetKey} d={path} ms={play.packetMs} tone={play.packetTone} />}
      {selected && !play.readOnly && play.onDeleteEdge && (
        <EdgeLabelRenderer>
          <button
            className="fl-edge-del nodrag nopan"
            style={{ transform: `translate(-50%, -50%) translate(${lx}px, ${ly}px)` }}
            onClick={() => play.onDeleteEdge?.(id)}
            aria-label="Eliminar conexión"
          >
            <X size={12} />
          </button>
        </EdgeLabelRenderer>
      )}
    </>
  );
}

export const FlowEdgeMemo = memo(FlowEdgeView);

export const nodeTypes = { flow: FlowNodeMemo };
export const edgeTypes = { flow: FlowEdgeMemo };

export function toneOf(handle: string): 'neutral' | 'pass' | 'fail' | 'exc' {
  if (handle === 'pass') return 'pass';
  if (handle === 'fail') return 'fail';
  if (handle === 'exc') return 'exc';
  return 'neutral';
}

export function flowToRF(flow: Flow, opts: { issues?: Map<string, { e: number; w: number }>; selected?: string | null; removing?: Set<string>; fresh?: Set<string> } = {}): { nodes: FNode[]; edges: FEdge[] } {
  const nodes: FNode[] = flow.nodes.map((n: FlowNode) => ({
    id: n.id,
    type: 'flow',
    position: { x: n.x, y: n.y },
    selected: opts.selected === n.id,
    data: {
      kind: n.kind, config: n.config, label: n.label, starter: n.starter,
      errors: opts.issues?.get(n.id)?.e ?? 0, warnings: opts.issues?.get(n.id)?.w ?? 0,
      removing: opts.removing?.has(n.id), fresh: opts.fresh?.has(n.id),
    },
  }));
  const edges: FEdge[] = flow.edges.map((e) => ({
    id: e.id, source: e.source, target: e.target, sourceHandle: e.sourceHandle, targetHandle: 'in', type: 'flow', data: { tone: toneOf(e.sourceHandle) },
  }));
  return { nodes, edges };
}

/** Ordenación automática por capas (camino más largo desde la entrada). */
export function autoLayout(flow: Flow): Flow {
  const ids = flow.nodes.map((n) => n.id);
  const inc = new Map(ids.map((id) => [id, [] as string[]]));
  const out = new Map(ids.map((id) => [id, [] as string[]]));
  flow.edges.forEach((e) => {
    if (inc.has(e.target) && out.has(e.source)) {
      inc.get(e.target)!.push(e.source);
      out.get(e.source)!.push(e.target);
    }
  });
  const layer = new Map<string, number>();
  const visiting = new Set<string>();
  const depth = (id: string): number => {
    if (layer.has(id)) return layer.get(id)!;
    if (visiting.has(id)) return 0;
    visiting.add(id);
    const d = Math.max(-1, ...inc.get(id)!.map(depth)) + 1;
    visiting.delete(id);
    layer.set(id, d);
    return d;
  };
  ids.forEach(depth);
  const byLayer = new Map<number, string[]>();
  ids.forEach((id) => {
    const l = layer.get(id)!;
    byLayer.set(l, [...(byLayer.get(l) ?? []), id]);
  });
  const pos = new Map<string, { x: number; y: number }>();
  const old = new Map(flow.nodes.map((n) => [n.id, n]));
  [...byLayer.keys()].sort((a, b) => a - b).forEach((l) => {
    const list = byLayer.get(l)!;
    const score = (id: string) => {
      const parents = inc.get(id)!.filter((p) => pos.has(p));
      return parents.length ? parents.reduce((a, p) => a + pos.get(p)!.y, 0) / parents.length : old.get(id)!.y;
    };
    list.sort((a, b) => score(a) - score(b));
    const gap = 150;
    const total = (list.length - 1) * gap;
    list.forEach((id, i) => pos.set(id, { x: l * 290, y: 240 + i * gap - total / 2 }));
  });
  return { ...flow, nodes: flow.nodes.map((n) => ({ ...n, ...pos.get(n.id)! })) };
}
