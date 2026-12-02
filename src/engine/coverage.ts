import { checkValue, simulate } from './simulate';
import type { Flow, Scenario } from './types';

/**
 * Análisis de cobertura de reglas de un escenario.
 *  - isolatedIn: casos de prueba en los que ese chequeo es el ÚNICO que falla (según los datos reales).
 *  - decisive: si se quita de la solución de referencia el paso que lo evalúa, al menos un caso
 *    termina con otro resultado. Una regla que nunca es decisiva no se está probando de verdad.
 */
export interface RuleCoverage {
  checkId: string;
  label: string;
  ruleId?: string;
  isolatedIn: string[];
  decisive: boolean;
  changedItems: string[];
}

function checkOfNode(sc: Scenario, flow: Flow, nodeId: string): string | undefined {
  const n = flow.nodes.find((x) => x.id === nodeId)!;
  if (n.kind === 'validate' || n.kind === 'dedupe') return n.config.check as string;
  if (n.kind === 'rule') return sc.checks.find((c) => c.ruleId === n.config.rule && c.hosts.includes('rule'))?.id;
  if (n.kind === 'condition') return sc.conditions.find((c) => c.id === n.config.cond)?.checkId;
  return undefined;
}

/** Quita un paso de decisión: lo que llegaba a él continúa por su salida «cumple». */
function bypass(flow: Flow, nodeId: string): Flow {
  const pass = flow.edges.find((e) => e.source === nodeId && e.sourceHandle === 'pass')?.target;
  return {
    nodes: flow.nodes.filter((n) => n.id !== nodeId),
    edges: flow.edges.filter((e) => e.source !== nodeId).map((e) => (e.target === nodeId && pass ? { ...e, target: pass } : e)).filter((e) => e.target !== nodeId),
  };
}

export function ruleCoverage(sc: Scenario): RuleCoverage[] {
  const base = simulate(sc.solution, sc);
  const sig = (r: (typeof base.items)[number]) => `${r.status}|${r.decision}|${r.detail ?? ''}|${r.correct && r.detailCorrect}`;
  return sc.checks.map((ch) => {
    const isolatedIn = sc.items.filter((it) => !checkValue(it, ch.id).truth && sc.checks.every((o) => o.id === ch.id || checkValue(it, o.id).truth)).map((it) => it.id);
    const nodes = sc.solution.nodes.filter((n) => checkOfNode(sc, sc.solution, n.id) === ch.id).map((n) => n.id);
    let flow = sc.solution;
    nodes.forEach((id) => (flow = bypass(flow, id)));
    const changed = nodes.length
      ? simulate(flow, sc).items.filter((r, i) => sig(r) !== sig(base.items[i])).map((r) => r.itemId)
      : [];
    return { checkId: ch.id, label: ch.label, ruleId: ch.ruleId, isolatedIn, decisive: changed.length > 0, changedItems: changed };
  });
}
