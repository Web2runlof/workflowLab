import { useMemo } from 'react';
import { getScenario } from '../data/scenarios';
import { simulate, flowHash } from '../engine/simulate';
import { scoreAll } from '../engine/scoring';
import { buildIncident, scoreIncident } from '../engine/incident';
import { validateFlow } from '../engine/validate';
import type { Flow, RunResult, Scenario, ScoreReport } from '../engine/types';
import type { SessionData } from './store';
import { useSession } from './store';

export interface Computed {
  sc: Scenario;
  flow: Flow;
  version: 1 | 2;
  hash: string;
  ran: boolean;
  run1: RunResult | null;
  run2: RunResult | null;
  report1: ScoreReport | null;
  report2: ScoreReport | null;
  incident: ReturnType<typeof buildIncident>;
  incidentScore: ReturnType<typeof scoreIncident>;
}

/** Calcula, de forma determinista, todo lo derivado de una sesión. */
export function computeSession(s: SessionData): Computed | null {
  const sc = getScenario(s.caseId ?? undefined);
  if (!sc || !s.flowV1) return null;
  const version: 1 | 2 = s.v1Frozen ? 2 : 1;
  const flow = (version === 2 ? s.flowV2 : s.flowV1) ?? s.flowV1;
  const hash = flowHash(flow);
  const h1 = flowHash(s.flowV1);
  const ran1 = s.ranV1Hash === h1;
  const run1 = ran1 || s.v1Frozen ? simulate(s.flowV1, sc) : null;
  const h2 = s.flowV2 ? flowHash(s.flowV2) : null;
  const run2 = s.flowV2 && s.ranV2Hash && s.ranV2Hash === h2 ? simulate(s.flowV2, sc) : null;
  const incident = run1 && s.v1Frozen ? buildIncident(sc, run1) : null;
  const incidentScore = scoreIncident(incident, s.incident.submitted ? s.incident.answers : undefined, run2 ?? undefined, sc);
  const report1 = run1 ? scoreAll(sc, s.flowV1, run1, s.incident.submitted ? incidentScore : undefined) : null;
  const report2 = run2 && s.flowV2 ? scoreAll(sc, s.flowV2, run2, s.incident.submitted ? incidentScore : undefined) : null;
  return { sc, flow, version, hash, ran: version === 1 ? ran1 : !!run2, run1, run2, report1, report2, incident, incidentScore };
}

export function useComputed(): Computed | null {
  const s = useSession();
  return useMemo(
    () => computeSession(s),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [s.caseId, s.flowV1, s.flowV2, s.v1Frozen, s.ranV1Hash, s.ranV2Hash, s.incident],
  );
}

export function useScenario() {
  const caseId = useSession((s) => s.caseId);
  return getScenario(caseId ?? undefined);
}

export function useActiveFlow(): { flow: Flow | null; version: 1 | 2 } {
  const v1 = useSession((s) => s.flowV1);
  const v2 = useSession((s) => s.flowV2);
  const frozen = useSession((s) => s.v1Frozen);
  return { flow: frozen ? v2 : v1, version: frozen ? 2 : 1 };
}

export function useIssues(flow: Flow | null, sc: Scenario | undefined) {
  return useMemo(() => (flow && sc ? validateFlow(flow, sc) : []), [flow, sc]);
}
