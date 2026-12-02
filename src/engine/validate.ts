import { KINDS, outputsOf, opsFor } from './catalog';
import { fixesOutcome } from './outcome';
import type { Flow, FlowIssue, FlowNode, Scenario } from './types';

export function nodeTitle(n: FlowNode) {
  return n.label || KINDS[n.kind].label;
}

export interface Graph {
  byId: Map<string, FlowNode>;
  out: Map<string, Array<{ edgeId: string; target: string; handle: string }>>;
  inc: Map<string, Array<{ edgeId: string; source: string; handle: string }>>;
}

export function buildGraph(flow: Flow): Graph {
  const byId = new Map(flow.nodes.map((n) => [n.id, n]));
  const out = new Map<string, Array<{ edgeId: string; target: string; handle: string }>>();
  const inc = new Map<string, Array<{ edgeId: string; source: string; handle: string }>>();
  for (const n of flow.nodes) {
    out.set(n.id, []);
    inc.set(n.id, []);
  }
  for (const e of flow.edges) {
    if (!byId.has(e.source) || !byId.has(e.target)) continue;
    out.get(e.source)!.push({ edgeId: e.id, target: e.target, handle: e.sourceHandle || 'out' });
    inc.get(e.target)!.push({ edgeId: e.id, source: e.source, handle: e.sourceHandle || 'out' });
  }
  return { byId, out, inc };
}

export function entryNodes(flow: Flow) {
  return flow.nodes.filter((n) => KINDS[n.kind].entry);
}

/** Orden topológico (Kahn). Devuelve null si hay ciclos. */
export function topoOrder(flow: Flow, g = buildGraph(flow)): string[] | null {
  const indeg = new Map<string, number>();
  flow.nodes.forEach((n) => indeg.set(n.id, g.inc.get(n.id)!.length));
  // Orden estable: por posición (izquierda→derecha, arriba→abajo)
  const pos = (id: string) => {
    const n = g.byId.get(id)!;
    return n.x * 10000 + n.y;
  };
  const queue = flow.nodes.filter((n) => indeg.get(n.id) === 0).map((n) => n.id).sort((a, b) => pos(a) - pos(b));
  const order: string[] = [];
  while (queue.length) {
    const id = queue.shift()!;
    order.push(id);
    for (const o of g.out.get(id)!) {
      indeg.set(o.target, indeg.get(o.target)! - 1);
      if (indeg.get(o.target) === 0) {
        queue.push(o.target);
        queue.sort((a, b) => pos(a) - pos(b));
      }
    }
  }
  return order.length === flow.nodes.length ? order : null;
}

export function reachableFrom(startId: string, g: Graph): Set<string> {
  const seen = new Set<string>([startId]);
  const stack = [startId];
  while (stack.length) {
    const id = stack.pop()!;
    for (const o of g.out.get(id) ?? []) {
      if (!seen.has(o.target)) {
        seen.add(o.target);
        stack.push(o.target);
      }
    }
  }
  return seen;
}

/** Lo que cada nodo aporta a los pasos posteriores (para el análisis de compatibilidad). */
export function provides(n: FlowNode, sc: Scenario): string[] {
  const p: string[] = [`kind:${n.kind}`];
  const op = sc.operations.find((o) => o.id === n.config.op);
  if (op?.effect === 'ref' && op.provides) p.push(`ref:${op.provides}`);
  return p;
}

/** Conjuntos "puede existir antes" y "existe siempre antes" para cada nodo. */
export function upstreamSets(flow: Flow, sc: Scenario, g = buildGraph(flow)) {
  const order = topoOrder(flow, g);
  const may = new Map<string, Set<string>>();
  const must = new Map<string, Set<string>>();
  if (!order) return { may, must };
  for (const id of order) {
    const preds = g.inc.get(id)!;
    if (!preds.length) {
      may.set(id, new Set());
      must.set(id, new Set());
      continue;
    }
    const mayS = new Set<string>();
    let mustS: Set<string> | undefined;
    for (const p of preds) {
      const pn = g.byId.get(p.source)!;
      const pp = provides(pn, sc);
      const pm = may.get(p.source) ?? new Set();
      const pM = must.get(p.source) ?? new Set();
      pm.forEach((x) => mayS.add(x));
      pp.forEach((x) => mayS.add(x));
      const thisMust = new Set([...pM, ...pp]);
      const prevMust: Set<string> | undefined = mustS;
      mustS = prevMust ? new Set<string>([...prevMust].filter((x: string) => thisMust.has(x))) : thisMust;
    }
    may.set(id, mayS);
    must.set(id, mustS ?? new Set());
  }
  return { may, must };
}

function isConfigured(n: FlowNode, sc: Scenario): { ok: boolean; what?: string } {
  const c = n.config;
  switch (n.kind) {
    case 'validate':
    case 'dedupe':
      return { ok: !!c.check && sc.checks.some((x) => x.id === c.check), what: 'qué se valida' };
    case 'rule':
      return { ok: !!c.rule && sc.rules.some((x) => x.id === c.rule), what: 'qué regla aplica' };
    case 'condition':
      return { ok: !!c.cond && sc.conditions.some((x) => x.id === c.cond), what: 'qué pregunta hace' };
    case 'route':
      return { ok: !!c.route && sc.routes.some((x) => x.id === c.route), what: 'el criterio de enrutamiento' };
    case 'human':
      return { ok: !!c.role && sc.roles.some((r) => r.id === c.role), what: 'quién revisa' };
    case 'approve':
      return { ok: c.role === 'system' || sc.roles.some((r) => r.id === c.role), what: 'quién aprueba' };
    case 'reject':
      return { ok: !!c.closure, what: 'el tipo de cierre' };
    case 'in_query':
    case 'api':
    case 'rpa':
    case 'erp':
    case 'crm':
    case 'sis':
    case 'notify':
      return { ok: !!c.op && opsFor(n.kind, sc).some((o) => o.id === c.op), what: 'la operación' };
    case 'ev_expediente':
      return { ok: !!c.expediente, what: 'el expediente' };
    default:
      return { ok: true };
  }
}

export function validateFlow(flow: Flow, sc: Scenario): FlowIssue[] {
  const issues: FlowIssue[] = [];
  const add = (i: Omit<FlowIssue, 'id'>) => issues.push({ ...i, id: `${i.code}:${i.nodeId ?? 'flow'}:${issues.length}` });

  if (!flow.nodes.length) {
    add({ severity: 'error', code: 'empty', title: 'El lienzo está vacío', hint: 'Agrega componentes desde el panel izquierdo.' });
    return issues;
  }
  const g = buildGraph(flow);
  const entries = entryNodes(flow);
  if (!entries.length) {
    add({ severity: 'error', code: 'no-entry', title: 'El flujo no tiene punto de entrada', hint: 'Agrega un componente del grupo «Entradas» (correo, formulario, documento o datos estructurados).' });
  }
  if (entries.length > 1) {
    entries.slice(1).forEach((n) =>
      add({ severity: 'error', code: 'multi-entry', nodeId: n.id, title: `Hay ${entries.length} puntos de entrada`, hint: `El simulador admite una sola entrada. Elimina «${nodeTitle(n)}» o usa «Enrutamiento» para separar canales.` }),
    );
  }
  entries.forEach((n) => {
    if (g.inc.get(n.id)!.length) add({ severity: 'error', code: 'entry-incoming', nodeId: n.id, title: `«${nodeTitle(n)}» recibe conexiones`, hint: 'Un punto de entrada inicia el flujo: no debe tener flechas que lleguen a él.' });
  });

  const order = topoOrder(flow, g);
  if (!order) {
    add({ severity: 'error', code: 'cycle', title: 'El flujo tiene un bucle', hint: 'Una ruta vuelve a un paso anterior. Este simulador solo admite flujos que avanzan; elimina la conexión que regresa.' });
  }

  const reach = entries[0] ? reachableFrom(entries[0].id, g) : new Set<string>();
  for (const n of flow.nodes) {
    const def = KINDS[n.kind];
    const title = nodeTitle(n);
    if (entries[0] && !reach.has(n.id) && !def.entry) {
      add({ severity: 'warning', code: 'disconnected', nodeId: n.id, title: `«${title}» está desconectado`, hint: 'Ningún caso llegará a este paso. Conéctalo al flujo o elimínalo.' });
    }
    const conf = isConfigured(n, sc);
    if (!conf.ok) {
      add({ severity: 'error', code: 'unconfigured', nodeId: n.id, title: `«${title}» no está configurado`, hint: `Selecciona el paso y define ${conf.what}.` });
    }
    const outs = g.out.get(n.id)!;
    const handles = outputsOf(n.kind, n.config, sc);
    if (def.outputs === 'binary' || def.outputs === 'route') {
      for (const h of handles.filter((x) => x.tone !== 'exc')) {
        if (!outs.some((o) => o.handle === h.id)) {
          add({ severity: 'error', code: 'open-output', nodeId: n.id, title: `La salida «${h.label}» de «${title}» no lleva a ningún paso`, hint: 'Toda decisión debe indicar qué ocurre en cada caso. Conecta esa salida.' });
        }
      }
    } else if (!outs.filter((o) => o.handle !== 'exc').length && !def.leafOk && reach.has(n.id)) {
      add({ severity: 'error', code: 'dead-end', nodeId: n.id, title: `La ruta termina en «${title}»`, hint: 'Este paso no produce un resultado. Continúa hacia una decisión, una integración o un registro.' });
    }
  }

  // Cierre: toda ruta desde la entrada hasta un paso final debe pasar por un paso que fije el
  // resultado del caso (Aprobación, Rechazo, Validación humana o la acción en el sistema de negocio).
  if (order && entries.length === 1) {
    // Solo pasos que pueden ser finales: las salidas abiertas y los callejones ya se reportan aparte.
    for (const leaf of openRouteEnds(flow, sc, g, entries[0].id).filter((x) => KINDS[x.kind].leafOk)) {
      add({ severity: 'error', code: 'no-closure', nodeId: leaf.id, title: `La ruta termina en «${nodeTitle(leaf)}» sin aprobar ni rechazar el caso`, hint: 'Agrega una Aprobación, un Rechazo o la acción en el sistema de negocio antes de los pasos de evidencia.' });
    }
  }

  // Compatibilidad: datos de referencia y orden de los controles documentales
  if (order) {
    const { may, must } = upstreamSets(flow, sc, g);
    for (const n of flow.nodes) {
      if (!reach.has(n.id)) continue;
      const title = nodeTitle(n);
      const checkId =
        n.kind === 'validate' || n.kind === 'dedupe'
          ? (n.config.check as string)
          : n.kind === 'rule'
            ? sc.checks.find((c) => c.ruleId === n.config.rule && c.hosts.includes('rule'))?.id
            : n.kind === 'condition'
              ? sc.conditions.find((c) => c.id === n.config.cond)?.checkId
              : undefined;
      const check = sc.checks.find((c) => c.id === checkId);
      if (check) {
        for (const req of check.requires.filter((r) => r.startsWith('ref:'))) {
          const sys = sc.operations.find((o) => o.provides === req.slice(4));
          const sysName = sc.systems.find((s) => s.id === sys?.system)?.name ?? 'el sistema de referencia';
          if (!may.get(n.id)?.has(req)) {
            add({ severity: 'error', code: 'incompatible', nodeId: n.id, title: `«${title}» necesita datos de ${sysName}`, hint: `Antes de este paso agrega una consulta: «${sys?.label ?? 'Consultar sistema externo'}».` });
          } else if (!must.get(n.id)?.has(req)) {
            add({ severity: 'warning', code: 'incompatible', nodeId: n.id, title: `Algunas rutas llegan a «${title}» sin consultar ${sysName}`, hint: 'En esas rutas la validación no podrá evaluarse y generará una excepción.' });
          }
        }
      }
      if (n.kind === 'ev_integrity' && !may.get(n.id)?.has('kind:ev_original')) {
        add({ severity: 'warning', code: 'incompatible', nodeId: n.id, title: '«Verificar integridad» no tiene qué verificar', hint: 'La huella se calcula sobre el documento original capturado. Ubica antes «Capturar documento original».' });
      }
      if (n.kind === 'ev_sgdea' && !may.get(n.id)?.has('kind:ev_metadata')) {
        add({ severity: 'warning', code: 'incompatible', nodeId: n.id, title: 'Se transfiere al SGDEA sin metadatos', hint: 'Sin metadatos, lo transferido será difícil de localizar y valorar.' });
      }
      if (n.kind === 'ev_decision' && !['validate', 'dedupe', 'rule', 'condition', 'route', 'human', 'approve', 'reject'].some((k) => may.get(n.id)?.has(`kind:${k}`))) {
        add({ severity: 'warning', code: 'incompatible', nodeId: n.id, title: '«Registrar decisión» está antes de cualquier decisión', hint: 'Este paso registra las decisiones tomadas antes de él. Muévelo después de las decisiones.' });
      }
    }
  }
  return issues;
}

/**
 * Pasos finales a los que se llega desde la entrada por una ruta que nunca pasó por un cierre.
 * Se recorren todas las conexiones, incluidas las salidas de excepción.
 */
export function openRouteEnds(flow: Flow, sc: Scenario, g = buildGraph(flow), entryId = entryNodes(flow)[0]?.id): FlowNode[] {
  if (!entryId) return [];
  const seen = new Set<string>();
  const ends: FlowNode[] = [];
  const stack = [entryId];
  while (stack.length) {
    const id = stack.pop()!;
    if (seen.has(id)) continue;
    seen.add(id);
    const n = g.byId.get(id)!;
    if (fixesOutcome(n, sc)) continue; // desde aquí la ruta ya tiene resultado
    const outs = g.out.get(id)!;
    if (!outs.length) ends.push(n);
    outs.forEach((o) => stack.push(o.target));
  }
  return ends.sort((a, b) => a.x - b.x || a.y - b.y);
}

export const blocking = (issues: FlowIssue[]) => issues.filter((i) => i.severity === 'error');
