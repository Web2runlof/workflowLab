import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type { CaseId, Flow, ReqId } from '../engine/types';
import { getScenario } from '../data/scenarios';
import { flowHash } from '../engine/simulate';

export type StageId = 'brief' | 'design' | 'run' | 'incident' | 'social';

export const STAGES: Array<{ id: StageId; short: string; label: string; minutes: number; route: string; produces: string }> = [
  { id: 'brief', short: 'Caso', label: 'Comprender el caso', minutes: 3, route: '/caso', produces: 'Lectura del contexto, reglas, sistemas y riesgos' },
  { id: 'design', short: 'Diseño', label: 'Diseñar la automatización', minutes: 9, route: '/editor', produces: 'Un flujo completo a partir del flujo inicial' },
  { id: 'run', short: 'Ejecución', label: 'Ejecutar y analizar', minutes: 6, route: '/ejecucion', produces: 'Resultados de seis casos de prueba y sus evidencias' },
  { id: 'incident', short: 'Incidente', label: 'Resolver el incidente', minutes: 7, route: '/incidente', produces: 'Una reconstrucción auditada y la versión 2 del flujo' },
  { id: 'social', short: 'Socializar', label: 'Socializar', minutes: 5, route: '/resultados', produces: 'Diagnóstico, informe y presentación de un minuto' },
];

export interface IncidentState {
  unlocked: boolean;
  started: boolean;
  submitted: boolean;
  answers: { questions: Record<string, string>; gaps: ReqId[]; explanation: string };
}

export interface SessionData {
  schema: 1;
  id: string;
  createdAt: string;
  updatedAt: string;
  group: { name: string; members: string[] } | null;
  caseId: CaseId | null;
  caseLocked: boolean;
  stage: StageId;
  stageStarted: Partial<Record<StageId, number>>;
  startedAt: number | null;
  pausedAt: number | null;
  pausedMs: number;
  flowV1: Flow | null;
  flowV2: Flow | null;
  v1Frozen: boolean;
  ranV1Hash: string | null;
  ranV2Hash: string | null;
  runsV1: number;
  incident: IncidentState;
  finalAnswers: { q1: string; q2: string; q3: string };
}

interface HistoryState {
  past: Flow[];
  future: Flow[];
}

interface Actions {
  startSession: (group: { name: string; members: string[] }, caseId: CaseId, locked: boolean) => void;
  reset: () => void;
  setStage: (s: StageId) => void;
  togglePause: () => void;
  /** Cambia el flujo activo (v1 o v2) registrando historial para deshacer. */
  setFlow: (f: Flow, opts?: { history?: boolean }) => void;
  undo: () => void;
  redo: () => void;
  resetFlowToStarter: () => void;
  markRun: (version: 1 | 2, hash: string, full: boolean) => void;
  startIncident: () => void;
  setIncidentAnswer: (qid: string, optionId: string) => void;
  toggleGap: (req: ReqId) => void;
  setIncidentExplanation: (t: string) => void;
  submitIncident: () => void;
  setFinalAnswer: (k: 'q1' | 'q2' | 'q3', v: string) => void;
  importSession: (s: SessionData) => void;
}

const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));

export const emptySession = (): SessionData => ({
  schema: 1,
  id: uid(),
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  group: null,
  caseId: null,
  caseLocked: false,
  stage: 'brief',
  stageStarted: {},
  startedAt: null,
  pausedAt: null,
  pausedMs: 0,
  flowV1: null,
  flowV2: null,
  v1Frozen: false,
  ranV1Hash: null,
  ranV2Hash: null,
  runsV1: 0,
  incident: { unlocked: false, started: false, submitted: false, answers: { questions: {}, gaps: [], explanation: '' } },
  finalAnswers: { q1: '', q2: '', q3: '' },
});

export type Store = SessionData & { history: HistoryState } & Actions;

export const useSession = create<Store>()(
  persist(
    (set, get) => ({
      ...emptySession(),
      history: { past: [], future: [] },

      startSession: (group, caseId, locked) => {
        const sc = getScenario(caseId)!;
        const now = Date.now();
        set({
          ...emptySession(),
          group,
          caseId,
          caseLocked: locked,
          flowV1: clone(sc.starter),
          startedAt: now,
          stage: 'brief',
          stageStarted: { brief: now },
          history: { past: [], future: [] },
        });
      },
      reset: () => set({ ...emptySession(), history: { past: [], future: [] } }),
      setStage: (s) => {
        const st = get();
        // La etapa activa solo avanza: revisitar una etapa anterior no la reabre ni reinicia su cronómetro.
        const order: StageId[] = STAGES.map((x) => x.id);
        if (order.indexOf(s) < order.indexOf(st.stage)) return;
        set({ stage: s, stageStarted: st.stageStarted[s] ? st.stageStarted : { ...st.stageStarted, [s]: Date.now() }, updatedAt: new Date().toISOString() });
      },
      togglePause: () => {
        const st = get();
        if (st.pausedAt) set({ pausedMs: st.pausedMs + (Date.now() - st.pausedAt), pausedAt: null });
        else set({ pausedAt: Date.now() });
      },
      setFlow: (f, opts) => {
        const st = get();
        const key = st.v1Frozen ? 'flowV2' : 'flowV1';
        const prev = st[key];
        const history = opts?.history === false || !prev ? st.history : { past: [...st.history.past.slice(-60), prev], future: [] };
        set({ [key]: f, history, updatedAt: new Date().toISOString() } as Partial<Store>);
      },
      undo: () => {
        const st = get();
        const key = st.v1Frozen ? 'flowV2' : 'flowV1';
        const cur = st[key];
        const past = [...st.history.past];
        const prev = past.pop();
        if (!prev || !cur) return;
        set({ [key]: prev, history: { past, future: [cur, ...st.history.future] } } as Partial<Store>);
      },
      redo: () => {
        const st = get();
        const key = st.v1Frozen ? 'flowV2' : 'flowV1';
        const cur = st[key];
        const [next, ...rest] = st.history.future;
        if (!next || !cur) return;
        set({ [key]: next, history: { past: [...st.history.past, cur], future: rest } } as Partial<Store>);
      },
      resetFlowToStarter: () => {
        const st = get();
        const sc = getScenario(st.caseId ?? undefined);
        if (!sc) return;
        if (st.v1Frozen) get().setFlow(clone(st.flowV1!));
        else get().setFlow(clone(sc.starter));
      },
      markRun: (version, hash, full) => {
        const st = get();
        if (version === 1) {
          set({ ranV1Hash: hash, runsV1: st.runsV1 + 1, incident: full ? { ...st.incident, unlocked: true } : st.incident });
        } else set({ ranV2Hash: hash });
      },
      startIncident: () => {
        const st = get();
        if (!st.flowV1) return;
        // La versión 1 pasa a producción: se congela.
        set({
          v1Frozen: true,
          ranV1Hash: st.ranV1Hash ?? flowHash(st.flowV1),
          flowV2: st.flowV2 ?? clone(st.flowV1),
          incident: { ...st.incident, started: true, unlocked: true },
          history: { past: [], future: [] },
        });
        get().setStage('incident');
      },
      setIncidentAnswer: (qid, optionId) => {
        const st = get();
        set({ incident: { ...st.incident, answers: { ...st.incident.answers, questions: { ...st.incident.answers.questions, [qid]: optionId } } } });
      },
      toggleGap: (req) => {
        const st = get();
        const gaps = st.incident.answers.gaps.includes(req) ? st.incident.answers.gaps.filter((g) => g !== req) : [...st.incident.answers.gaps, req];
        set({ incident: { ...st.incident, answers: { ...st.incident.answers, gaps } } });
      },
      setIncidentExplanation: (t) => {
        const st = get();
        set({ incident: { ...st.incident, answers: { ...st.incident.answers, explanation: t } } });
      },
      submitIncident: () => {
        const st = get();
        set({ incident: { ...st.incident, submitted: true } });
      },
      setFinalAnswer: (k, v) => set({ finalAnswers: { ...get().finalAnswers, [k]: v } }),
      importSession: (s) => set({ ...emptySession(), ...s, history: { past: [], future: [] } }),
    }),
    {
      name: 'flowlab.session.v1',
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => {
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        const { history, ...rest } = s;
        const data: Record<string, unknown> = {};
        Object.entries(rest).forEach(([k, v]) => {
          if (typeof v !== 'function') data[k] = v;
        });
        return data as unknown as Store;
      },
    },
  ),
);

export function sessionData(s: Store): SessionData {
  return {
    schema: 1, id: s.id, createdAt: s.createdAt, updatedAt: s.updatedAt, group: s.group, caseId: s.caseId, caseLocked: s.caseLocked,
    stage: s.stage, stageStarted: s.stageStarted, startedAt: s.startedAt, pausedAt: s.pausedAt, pausedMs: s.pausedMs,
    flowV1: s.flowV1, flowV2: s.flowV2, v1Frozen: s.v1Frozen, ranV1Hash: s.ranV1Hash, ranV2Hash: s.ranV2Hash, runsV1: s.runsV1,
    incident: s.incident, finalAnswers: s.finalAnswers,
  };
}

export function isValidSession(x: unknown): x is SessionData {
  const s = x as SessionData;
  return !!s && s.schema === 1 && typeof s.id === 'string' && (s.caseId === null || ['01', '02', '03', '04', '05'].includes(s.caseId));
}
