import type { Decision, FlowNode, ItemResult, Scenario } from './types';

/**
 * Qué resultado del caso fija un paso del flujo. Es la ÚNICA definición:
 * la usan la simulación (para asignar la decisión del caso) y la validación
 * (para exigir que toda ruta pase por un cierre).
 *
 * - Aprobación → aprueba.  Rechazo → rechaza.
 * - Validación humana → decide (aprueba o rechaza según el revisor).
 * - Integración cuya operación ejecuta la acción de negocio (programar pago,
 *   registrar matrícula, asignar dependencia, crear trabajador, generar orden
 *   de pago) → aprueba, aunque nadie lo haya aprobado antes de forma explícita.
 */
export type OutcomeEffect = Decision | 'decides';

export function outcomeEffect(n: FlowNode, sc: Scenario): OutcomeEffect | null {
  switch (n.kind) {
    case 'approve':
      return 'approved';
    case 'reject':
      return 'rejected';
    case 'human':
      return 'decides';
    case 'in_query':
    case 'api':
    case 'rpa':
    case 'erp':
    case 'crm':
    case 'sis': {
      const op = sc.operations.find((o) => o.id === n.config.op);
      return op?.effect === 'approve' ? 'approved' : null;
    }
    default:
      return null;
  }
}

export const fixesOutcome = (n: FlowNode, sc: Scenario) => outcomeEffect(n, sc) !== null;

/** El caso terminó sin error, pero ningún paso aprobó, rechazó ni ejecutó la acción de negocio. */
export const isOpenCase = (r: Pick<ItemResult, 'status' | 'decision'>) => r.status === 'ok' && r.decision === null;

export const OPEN_CASE_LABEL = 'Sin resultado · caso abierto';
