import type { CaseId, Scenario } from '../../engine/types';
import c01 from './case-01.json';
import c02 from './case-02.json';
import c03 from './case-03.json';
import c04 from './case-04.json';
import c05 from './case-05.json';

export const SCENARIOS: Scenario[] = [c01, c02, c03, c04, c05] as unknown as Scenario[];

export const getScenario = (id: CaseId | string | undefined): Scenario | undefined => SCENARIOS.find((s) => s.id === id);
