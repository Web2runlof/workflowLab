import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import {
  ReactFlow, ReactFlowProvider, Background, BackgroundVariant, useReactFlow, applyNodeChanges, type Connection, type NodeChange, type EdgeChange,
} from '@xyflow/react';
import { AlertCircle, CircleAlert, LayoutGrid, Maximize, Play, Redo2, RotateCcw, Trash2, Undo2, ZoomIn, ZoomOut, Info, CheckCircle2, ChevronDown } from 'lucide-react';
import { AppBar } from '../components/AppBar';
import { KindIcon, Segmented, Toggle } from '../components/ui';
import { CATEGORY_LABEL, CATEGORY_ORDER, KINDS, configFields, defaultConfig, outputsOf, type FieldDef } from '../engine/catalog';
import { blocking, nodeTitle } from '../engine/validate';
import type { Flow, FlowIssue, FlowNode, NodeKind, Scenario } from '../engine/types';
import { useActiveFlow, useIssues, useScenario } from '../state/computed';
import { useSession } from '../state/store';
import { navigate } from '../lib/router';
import { ScenarioCtx, PlayCtx, edgeTypes, flowToRF, nodeTypes, autoLayout, type FNode, type PlayState } from '../components/flow/FlowParts';
import { KIND_HELP } from '../components/flow/help';
import { setPendingRun } from './runIntent';

const uid = (p: string) => `${p}${Math.random().toString(36).slice(2, 8)}`;

export function Editor() {
  return (
    <ReactFlowProvider>
      <EditorInner />
    </ReactFlowProvider>
  );
}

function EditorInner() {
  const sc = useScenario();
  const { flow, version } = useActiveFlow();
  const setFlow = useSession((s) => s.setFlow);
  const undo = useSession((s) => s.undo);
  const redo = useSession((s) => s.redo);
  const canUndo = useSession((s) => s.history.past.length > 0);
  const canRedo = useSession((s) => s.history.future.length > 0);
  const resetFlow = useSession((s) => s.resetFlowToStarter);
  const setStage = useSession((s) => s.setStage);
  const v1Frozen = useSession((s) => s.v1Frozen);
  const rf = useReactFlow();
  const wrapRef = useRef<HTMLDivElement>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [selectedEdge, setSelectedEdge] = useState<string | null>(null);
  const [removing, setRemoving] = useState<Set<string>>(new Set());
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const [layouting, setLayouting] = useState(false);
  const [showIssues, setShowIssues] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const issues = useIssues(flow, sc);

  useEffect(() => {
    setStage(v1Frozen ? 'incident' : 'design');
  }, [setStage, v1Frozen]);

  const issueMap = useMemo(() => {
    const m = new Map<string, { e: number; w: number }>();
    issues.forEach((i) => {
      if (!i.nodeId) return;
      const x = m.get(i.nodeId) ?? { e: 0, w: 0 };
      if (i.severity === 'error') x.e++;
      else x.w++;
      m.set(i.nodeId, x);
    });
    return m;
  }, [issues]);

  const rfData = useMemo(() => (flow ? flowToRF(flow, { issues: issueMap, selected, removing, fresh }) : { nodes: [], edges: [] }), [flow, issueMap, selected, removing, fresh]);
  const [nodes, setNodes] = useState<FNode[]>(rfData.nodes);
  useEffect(() => setNodes(rfData.nodes), [rfData.nodes]);
  const edges = useMemo(() => rfData.edges.map((e) => ({ ...e, selected: e.id === selectedEdge })), [rfData.edges, selectedEdge]);

  const commit = useCallback((f: Flow) => setFlow(f), [setFlow]);

  const removeNodes = useCallback(
    (ids: string[]) => {
      if (!flow || !ids.length) return;
      setRemoving(new Set(ids));
      setTimeout(() => {
        const cur = useSession.getState();
        const f = (cur.v1Frozen ? cur.flowV2 : cur.flowV1)!;
        commit({ nodes: f.nodes.filter((n) => !ids.includes(n.id)), edges: f.edges.filter((e) => !ids.includes(e.source) && !ids.includes(e.target)) });
        setRemoving(new Set());
        setSelected((s) => (s && ids.includes(s) ? null : s));
      }, 170);
    },
    [flow, commit],
  );

  const removeEdge = useCallback(
    (id: string) => {
      if (!flow) return;
      commit({ ...flow, edges: flow.edges.filter((e) => e.id !== id) });
      setSelectedEdge(null);
    },
    [flow, commit],
  );

  const onNodesChange = useCallback(
    (changes: NodeChange<FNode>[]) => {
      const rem = changes.filter((c) => c.type === 'remove').map((c) => (c as { id: string }).id);
      if (rem.length) removeNodes(rem);
      const rest = changes.filter((c) => c.type !== 'remove');
      setNodes((ns) => applyNodeChanges(rest, ns));
      const sel = rest.find((c) => c.type === 'select' && (c as { selected: boolean }).selected) as { id: string } | undefined;
      if (sel) {
        setSelected(sel.id);
        setSelectedEdge(null);
      }
    },
    [removeNodes],
  );

  const onEdgesChange = useCallback(
    (changes: EdgeChange[]) => {
      changes.forEach((c) => {
        if (c.type === 'remove') removeEdge(c.id);
        if (c.type === 'select') setSelectedEdge(c.selected ? c.id : null);
      });
    },
    [removeEdge],
  );

  const onNodeDragStop = useCallback(() => {
    if (!flow) return;
    const pos = new Map(rf.getNodes().map((n) => [n.id, n.position]));
    const moved = flow.nodes.some((n) => {
      const p = pos.get(n.id);
      return p && (Math.round(p.x) !== Math.round(n.x) || Math.round(p.y) !== Math.round(n.y));
    });
    if (moved) commit({ ...flow, nodes: flow.nodes.map((n) => ({ ...n, x: Math.round(pos.get(n.id)?.x ?? n.x), y: Math.round(pos.get(n.id)?.y ?? n.y) })) });
  }, [flow, rf, commit]);

  const onConnect = useCallback(
    (c: Connection) => {
      if (!flow || !c.source || !c.target || c.source === c.target) return;
      const handle = c.sourceHandle ?? 'out';
      if (flow.edges.some((e) => e.source === c.source && e.target === c.target && e.sourceHandle === handle)) return;
      commit({ ...flow, edges: [...flow.edges, { id: uid('c'), source: c.source, target: c.target, sourceHandle: handle }] });
    },
    [flow, commit],
  );

  const addNode = useCallback(
    (kind: NodeKind, at?: { x: number; y: number }) => {
      if (!flow || !sc) return;
      let pos = at;
      if (!pos) {
        const r = wrapRef.current?.getBoundingClientRect();
        const c = r ? rf.screenToFlowPosition({ x: r.left + r.width / 2, y: r.top + r.height * 0.62 }) : { x: 0, y: 0 };
        const W = 240;
        const H = 110;
        const hits = (x: number, y: number) => flow.nodes.some((n) => x < n.x + W && x + W > n.x && y < n.y + H && y + H > n.y);
        let x = Math.round((c.x - 110) / 10) * 10;
        let y = Math.round((c.y - 30) / 10) * 10;
        // Busca el espacio libre más cercano: primero hacia abajo, luego a los lados
        const tries: Array<[number, number]> = [];
        for (let i = 0; i < 6; i++) for (const dx of [0, 250, -250, 500, -500]) tries.push([dx, i * 120]);
        const free = tries.find(([dx, dy]) => !hits(x + dx, y + dy));
        if (free) {
          x += free[0];
          y += free[1];
        } else y += 720;
        pos = { x, y };
        setTimeout(() => {
          const vp = wrapRef.current?.getBoundingClientRect();
          if (!vp) return;
          const tl = rf.flowToScreenPosition({ x, y });
          const br = rf.flowToScreenPosition({ x: x + 220, y: y + 90 });
          if (tl.x < vp.left || tl.y < vp.top || br.x > vp.right || br.y > vp.bottom) rf.setCenter(x + 110, y + 45, { zoom: rf.getZoom(), duration: 350 });
        }, 40);
      }
      const n: FlowNode = { id: uid('n'), kind, x: Math.round(pos.x), y: Math.round(pos.y), config: defaultConfig(kind, sc) };
      commit({ ...flow, nodes: [...flow.nodes, n] });
      setSelected(n.id);
      setSelectedEdge(null);
      setFresh(new Set([n.id]));
      setTimeout(() => setFresh(new Set()), 450);
      setToast(`«${KINDS[kind].label}» agregado. Conéctalo arrastrando desde sus puntos de salida.`);
    },
    [flow, sc, rf, commit],
  );

  const onDrop = useCallback(
    (e: DragEvent) => {
      e.preventDefault();
      const kind = e.dataTransfer.getData('application/flowlab') as NodeKind;
      if (!kind || !KINDS[kind]) return;
      const p = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY });
      addNode(kind, { x: p.x - 110, y: p.y - 30 });
    },
    [rf, addNode],
  );

  const doLayout = useCallback(() => {
    if (!flow) return;
    setLayouting(true);
    commit(autoLayout(flow));
    setTimeout(() => rf.fitView({ padding: 0.18, duration: 380 }), 60);
    setTimeout(() => setLayouting(false), 460);
  }, [flow, commit, rf]);

  useEffect(() => {
    const t = setTimeout(() => rf.fitView({ padding: 0.2, maxZoom: 1 }), 50);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if (mod && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) {
        e.preventDefault();
        redo();
      } else if (e.key === 'Escape') {
        setSelected(null);
        setSelectedEdge(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, redo]);

  const errors = blocking(issues);
  const warnings = issues.filter((i) => i.severity === 'warning');

  const run = () => {
    if (errors.length) {
      setSelected(null);
      setShowIssues(true);
      setToast(`Corrige ${errors.length} error(es) antes de ejecutar.`);
      return;
    }
    setPendingRun({ all: true });
    navigate('/ejecucion');
  };

  const focusNode = (id?: string) => {
    if (!id) return;
    setSelected(id);
    const n = rf.getNode(id);
    if (n) rf.setCenter(n.position.x + 110, n.position.y + 40, { zoom: Math.max(rf.getZoom(), 0.9), duration: 400 });
  };

  const play: PlayState = useMemo(() => ({ nodeStates: {}, visitedEdges: new Set(), activeEdge: null, packetKey: '', packetMs: 400, packetTone: 'data', readOnly: false, onDeleteEdge: removeEdge }), [removeEdge]);

  if (!sc || !flow) return null;
  const selNode = flow.nodes.find((n) => n.id === selected) ?? null;

  return (
    <div className="screen editor fl-dark">
      <AppBar tone="dark" current={v1Frozen ? 'incident' : 'design'} />
      <div className="ed-grid">
        <Palette sc={sc} onAdd={addNode} />
        <section className={`ed-canvas ${layouting ? 'is-layouting' : ''}`} ref={wrapRef} onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; }} onDrop={onDrop} aria-label="Lienzo del flujo">
          {version === 2 && (
            <div className="ed-v2-banner" role="note">
              <b>Versión 2.</b> Las mejoras aplican hacia adelante: no recuperan evidencias que la versión 1 no conservó.
              <button className="btn btn-sm" onClick={() => navigate('/incidente')}>Volver al incidente</button>
            </div>
          )}
          <div className="ed-toolbar" role="toolbar" aria-label="Herramientas del lienzo">
            <button className="btn btn-icon" onClick={undo} disabled={!canUndo} aria-label="Deshacer" title="Deshacer (Ctrl+Z)"><Undo2 size={16} /></button>
            <button className="btn btn-icon" onClick={redo} disabled={!canRedo} aria-label="Rehacer" title="Rehacer (Ctrl+Shift+Z)"><Redo2 size={16} /></button>
            <span className="ed-sep" />
            <button className="btn btn-icon" onClick={() => rf.zoomIn({ duration: 200 })} aria-label="Acercar" title="Acercar"><ZoomIn size={16} /></button>
            <button className="btn btn-icon" onClick={() => rf.zoomOut({ duration: 200 })} aria-label="Alejar" title="Alejar"><ZoomOut size={16} /></button>
            <button className="btn btn-icon" onClick={() => rf.fitView({ padding: 0.18, duration: 350 })} aria-label="Ajustar a la pantalla" title="Ajustar a la pantalla"><Maximize size={16} /></button>
            <button className="btn btn-icon" onClick={doLayout} aria-label="Ordenar el flujo" title="Ordenar el flujo automáticamente"><LayoutGrid size={16} /></button>
            <span className="ed-sep" />
            {!confirmReset ? (
              <button className="btn btn-icon" onClick={() => setConfirmReset(true)} aria-label="Restablecer flujo" title={version === 2 ? 'Restablecer a la versión 1' : 'Restablecer el flujo inicial'}><RotateCcw size={16} /></button>
            ) : (
              <span className="ed-confirm" role="alert">
                {version === 2 ? '¿Volver la versión 2 al estado de la versión 1?' : '¿Restablecer el flujo inicial? Podrás deshacerlo.'}
                <button className="btn btn-sm" onClick={() => setConfirmReset(false)}>Cancelar</button>
                <button className="btn btn-sm btn-primary" onClick={() => { resetFlow(); setConfirmReset(false); }}>Restablecer</button>
              </span>
            )}
          </div>
          <div className="ed-runbar">
            <button className={`ed-issues ${errors.length ? 'has-err' : warnings.length ? 'has-warn' : 'is-ok'}`} onClick={() => { setSelected(null); setShowIssues(true); }}>
              {errors.length ? <CircleAlert size={15} /> : warnings.length ? <AlertCircle size={15} /> : <CheckCircle2 size={15} />}
              {errors.length ? `${errors.length} error${errors.length > 1 ? 'es' : ''}` : warnings.length ? `${warnings.length} advertencia${warnings.length > 1 ? 's' : ''}` : 'Flujo válido'}
            </button>
            <button className="btn btn-primary" onClick={run}><Play size={15} /> Ejecutar {version === 2 ? 'versión 2' : 'simulación'}</button>
          </div>
          <ScenarioCtx.Provider value={sc}>
            <PlayCtx.Provider value={play}>
              <ReactFlow
                nodes={nodes}
                edges={edges}
                nodeTypes={nodeTypes}
                edgeTypes={edgeTypes}
                onNodesChange={onNodesChange}
                onEdgesChange={onEdgesChange}
                onConnect={onConnect}
                onNodeDragStop={onNodeDragStop}
                onPaneClick={() => { setSelected(null); setSelectedEdge(null); }}
                isValidConnection={(c) => c.source !== c.target}
                deleteKeyCode={['Backspace', 'Delete']}
                minZoom={0.25}
                maxZoom={1.75}
                snapToGrid
                snapGrid={[10, 10]}
                proOptions={{ hideAttribution: true }}
                fitView
                fitViewOptions={{ padding: 0.2, maxZoom: 1 }}
                connectionLineStyle={{ stroke: '#8fb0ff', strokeWidth: 1.6 }}
                defaultEdgeOptions={{ type: 'flow' }}
              >
                <Background variant={BackgroundVariant.Dots} gap={20} size={1.1} color="#2f3a47" />
              </ReactFlow>
            </PlayCtx.Provider>
          </ScenarioCtx.Provider>
          {toast && <div className="ed-toast" role="status">{toast}</div>}
          {flow.nodes.length <= sc.starter.nodes.length && version === 1 && (
            <div className="ed-hint">
              <Info size={15} />
              <span>Este es el flujo inicial: funciona, pero no controla nada. Agrega componentes desde la izquierda (clic o arrastre) y conéctalos.</span>
            </div>
          )}
        </section>
        <Inspector
          sc={sc}
          flow={flow}
          node={selNode}
          issues={issues}
          showIssues={showIssues || !selNode}
          onClose={() => setSelected(null)}
          onFocus={focusNode}
          onChange={(n) => commit({ ...flow, nodes: flow.nodes.map((x) => (x.id === n.id ? n : x)) })}
          onDelete={(id) => removeNodes([id])}
        />
      </div>
    </div>
  );
}

function Palette({ sc, onAdd }: { sc: Scenario; onAdd: (k: NodeKind) => void }) {
  const [closed, setClosed] = useState<Record<string, boolean>>({});
  return (
    <aside className="ed-palette scroll-y" aria-label="Componentes disponibles">
      <div className="ed-palette-head">
        <h2>Componentes</h2>
        <p>Clic para agregar, o arrástralos al lienzo. Solo aparecen los pertinentes para el caso {sc.id}.</p>
      </div>
      {CATEGORY_ORDER.map((cat) => {
        const kinds = sc.palette.filter((k) => KINDS[k].category === cat);
        if (!kinds.length) return null;
        const isClosed = closed[cat];
        return (
          <section key={cat} className={`pal-group cat-${cat}`}>
            <button className="pal-group-head" aria-expanded={!isClosed} onClick={() => setClosed({ ...closed, [cat]: !isClosed })}>
              <span className="pal-swatch" aria-hidden />
              {CATEGORY_LABEL[cat]}
              <span className="mono pal-count">{kinds.length}</span>
              <ChevronDown size={14} className="pal-chev" />
            </button>
            {!isClosed && (
              <ul>
                {kinds.map((k) => (
                  <li key={k}>
                    <button
                      className="pal-item"
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData('application/flowlab', k);
                        e.dataTransfer.effectAllowed = 'copy';
                      }}
                      onClick={() => onAdd(k)}
                      title={KINDS[k].short}
                    >
                      <span className="pal-icon" aria-hidden><KindIcon kind={k} size={15} /></span>
                      <span className="pal-text">
                        <b>{KINDS[k].label}</b>
                        <span>{KINDS[k].short}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </aside>
  );
}

function FieldControl({ f, value, onChange }: { f: FieldDef; value: unknown; onChange: (v: unknown) => void }) {
  if (f.type === 'select') {
    return (
      <label className="field">
        <span>{f.label}</span>
        <select className="select" value={(value as string) ?? ''} onChange={(e) => onChange(e.target.value || undefined)}>
          <option value="">Selecciona…</option>
          {f.options.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
        {f.help && <span className="field-help">{f.help}</span>}
      </label>
    );
  }
  if (f.type === 'toggle') return <Toggle checked={!!value} onChange={onChange} label={f.label} help={f.help} />;
  if (f.type === 'segmented') {
    return (
      <div className="field">
        <span className="field-label">{f.label}</span>
        <Segmented label={f.label} value={String(value ?? f.options[0].value)} options={f.options} onChange={onChange} />
        {f.help && <span className="field-help">{f.help}</span>}
      </div>
    );
  }
  const arr = (value as string[]) ?? [];
  return (
    <fieldset className="field multi">
      <legend className="field-label">{f.label}</legend>
      {f.options.map((o) => (
        <label key={o.value} className="check">
          <input type="checkbox" checked={arr.includes(o.value)} onChange={(e) => onChange(e.target.checked ? [...arr, o.value] : arr.filter((x) => x !== o.value))} />
          <span>
            {o.label}
            {o.note && <em className="check-note"> · {o.note}</em>}
          </span>
        </label>
      ))}
    </fieldset>
  );
}

function Inspector({ sc, flow, node, issues, showIssues, onClose, onFocus, onChange, onDelete }: {
  sc: Scenario; flow: Flow; node: FlowNode | null; issues: FlowIssue[]; showIssues: boolean; onClose: () => void; onFocus: (id?: string) => void; onChange: (n: FlowNode) => void; onDelete: (id: string) => void;
}) {
  if (node) {
    const def = KINDS[node.kind];
    const fields = configFields(node.kind, sc, node.config);
    const outs = outputsOf(node.kind, node.config, sc);
    const mine = issues.filter((i) => i.nodeId === node.id);
    const connected = new Set(flow.edges.filter((e) => e.source === node.id).map((e) => e.sourceHandle));
    return (
      <aside className="ed-inspector scroll-y" aria-label="Configuración del componente">
        <div key={node.id} className="insp-panel insp-enter">
          <header className={`insp-head cat-${def.category}`}>
            <span className="insp-icon"><KindIcon kind={node.kind} size={18} /></span>
            <div>
              <span className="mono insp-code">{def.code}</span>
              <h2>{nodeTitle(node)}</h2>
              <span className="insp-cat">{CATEGORY_LABEL[def.category]}{node.starter ? ' · del flujo inicial' : ''}</span>
            </div>
            <button className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Cerrar configuración">×</button>
          </header>
          <p className="insp-help">{KIND_HELP[node.kind]}</p>
          {mine.length > 0 && (
            <ul className="insp-issues">
              {mine.map((i) => (
                <li key={i.id} className={`is-${i.severity}`}>
                  {i.severity === 'error' ? <CircleAlert size={14} /> : <AlertCircle size={14} />}
                  <div><b>{i.title}</b><span>{i.hint}</span></div>
                </li>
              ))}
            </ul>
          )}
          <div className="insp-fields">
            <label className="field">
              <span>Nombre del paso</span>
              <input className="input" value={node.label ?? ''} placeholder={def.label} onChange={(e) => onChange({ ...node, label: e.target.value || undefined })} maxLength={48} />
            </label>
            {fields.map((f) => (
              <FieldControl key={f.key} f={f} value={node.config[f.key]} onChange={(v) => onChange({ ...node, config: { ...node.config, [f.key]: v as never } })} />
            ))}
            {!fields.length && <p className="field-help">Este componente no necesita configuración.</p>}
          </div>
          {outs.length > 0 && (
            <div className="insp-outs">
              <h3>Salidas</h3>
              <ul>
                {outs.map((o) => (
                  <li key={o.id} className={`tone-${o.tone}`}>
                    <span className="dot" aria-hidden />
                    <span>{o.label || 'Continúa'}</span>
                    <span className={`mono ${connected.has(o.id) ? 'is-on' : ''}`}>{connected.has(o.id) ? 'conectada' : o.tone === 'exc' ? 'opcional' : 'sin conectar'}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <button className="btn btn-danger insp-del" onClick={() => onDelete(node.id)}><Trash2 size={15} /> Eliminar componente</button>
        </div>
      </aside>
    );
  }
  return (
    <aside className="ed-inspector scroll-y" aria-label="Revisión del flujo">
      <div className="insp-panel">
        <header className="insp-head-plain">
          <h2>Revisión del flujo</h2>
          <p>Se actualiza mientras diseñas. Los errores impiden ejecutar; las advertencias no.</p>
        </header>
        {showIssues && issues.length === 0 && (
          <div className="insp-ok"><CheckCircle2 size={16} /> Sin errores. Puedes ejecutar la simulación.</div>
        )}
        {issues.length > 0 && (
          <ul className="insp-issues">
            {issues.map((i) => (
              <li key={i.id} className={`is-${i.severity}`}>
                {i.severity === 'error' ? <CircleAlert size={14} /> : <AlertCircle size={14} />}
                <div>
                  <b>{i.title}</b>
                  <span>{i.hint}</span>
                  {i.nodeId && <button className="link" onClick={() => onFocus(i.nodeId)}>Ver en el lienzo</button>}
                </div>
              </li>
            ))}
          </ul>
        )}
        <div className="insp-guide">
          <h3>Antes de ejecutar, pregúntense</h3>
          <ul>
            <li>¿Qué casos necesitan una persona y cuáles no?</li>
            <li>¿Qué documento original deben conservar y dónde?</li>
            <li>Si mañana cambia una regla, ¿podrían explicar la decisión de hoy?</li>
          </ul>
        </div>
        <div className="insp-cases">
          <h3>Casos de prueba</h3>
          <ul>
            {sc.items.map((it) => (
              <li key={it.id}>
                <span className="mono">{it.id}</span>
                <span>{it.situation}</span>
                <span className="muted">{it.channel}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </aside>
  );
}
