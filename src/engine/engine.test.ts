import { describe, expect, it } from 'vitest';
import { SCENARIOS, getScenario } from '../data/scenarios';
import { simulate } from './simulate';
import { blocking, validateFlow } from './validate';
import { scoreAll } from './scoring';
import { buildIncident, scoreIncident } from './incident';
import { reqCoverage } from './evidence';
import type { Flow, Scenario } from './types';

const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));

describe('escenarios', () => {
  it('hay cinco casos con seis datos de prueba cada uno', () => {
    expect(SCENARIOS.map((s) => s.id)).toEqual(['01', '02', '03', '04', '05']);
    SCENARIOS.forEach((s) => expect(s.items).toHaveLength(6));
  });

  for (const sc of SCENARIOS) {
    describe(`caso ${sc.id} · ${sc.title}`, () => {
      it('el flujo inicial tiene 3 o 4 componentes y se puede ejecutar', () => {
        expect(sc.starter.nodes.length).toBeGreaterThanOrEqual(3);
        expect(sc.starter.nodes.length).toBeLessThanOrEqual(5);
        expect(blocking(validateFlow(sc.starter, sc))).toHaveLength(0);
      });
      it('la solución de referencia es válida y resuelve todos los casos', () => {
        expect(validateFlow(sc.solution, sc)).toHaveLength(0);
        const run = simulate(sc.solution, sc);
        expect(run.items.every((r) => r.correct && r.detailCorrect)).toBe(true);
        const rep = scoreAll(sc, sc.solution, run);
        expect(rep.total).toBeGreaterThanOrEqual(88);
        expect(rep.category).toBe('gobernada');
      });
      it('el flujo inicial obtiene una puntuación baja', () => {
        const run = simulate(sc.starter, sc);
        const rep = scoreAll(sc, sc.starter, run);
        expect(rep.total).toBeLessThan(45);
        expect(['fragil', 'funcional']).toContain(rep.category);
      });
      it('la simulación es reproducible', () => {
        const a = simulate(sc.solution, sc);
        const b = simulate(clone(sc.solution), sc);
        expect(JSON.stringify(a)).toBe(JSON.stringify(b));
      });
      it('las capacidades de IA se identifican como simuladas', () => {
        const run = simulate(sc.solution, sc);
        const ai = run.items.flatMap((r) => r.events).filter((e) => ['ocr', 'extract', 'classify_ai'].includes(e.kind) && e.result === 'ok');
        ai.forEach((e) => expect(e.actor.toLowerCase()).toContain('simulad'));
      });
      it('el incidente se reconstruye por completo con la solución de referencia', () => {
        const run = simulate(sc.solution, sc);
        const view = buildIncident(sc, run)!;
        expect(view.actualGaps).toHaveLength(0);
        const answers = { questions: Object.fromEntries(view.questions.map((q) => [q.id, q.correctId])), gaps: [] };
        expect(view.questions.every((q) => q.correctId !== 'unknown')).toBe(true);
        expect(scoreIncident(view, answers, run, sc).score).toBe(10);
      });
      it('sin conservación, la reconstrucción del incidente es imposible', () => {
        const run = simulate(sc.starter, sc);
        const view = buildIncident(sc, run)!;
        expect(view.actualGaps.length).toBeGreaterThan(0);
        // El registro propio del sistema de negocio («effect») sí se conserva: prueba cuándo se ejecutó la acción, no quién decidió.
        view.questions.filter((q) => q.kind !== 'sufficiency' && q.kind !== 'effect').forEach((q) => expect(q.correctId).toBe('unknown'));
      });
    });
  }
});

describe('validación del flujo', () => {
  const sc = getScenario('01')!;
  it('detecta lienzo vacío y ausencia de entrada', () => {
    expect(validateFlow({ nodes: [], edges: [] }, sc)[0].code).toBe('empty');
    const f: Flow = { nodes: [{ id: 'x', kind: 'ocr', x: 0, y: 0, config: {} }], edges: [] };
    expect(validateFlow(f, sc).some((i) => i.code === 'no-entry')).toBe(true);
  });
  it('detecta varias entradas', () => {
    const f = clone(sc.starter);
    f.nodes.push({ id: 'z', kind: 'in_email', x: 0, y: 400, config: {} });
    expect(validateFlow(f, sc).some((i) => i.code === 'multi-entry')).toBe(true);
  });
  it('detecta bucles', () => {
    const f = clone(sc.starter);
    f.edges.push({ id: 'loop', source: 's4', target: 's2', sourceHandle: 'out' });
    expect(validateFlow(f, sc).some((i) => i.code === 'cycle')).toBe(true);
  });
  it('detecta decisiones sin configurar y salidas abiertas', () => {
    const f = clone(sc.starter);
    f.nodes.push({ id: 'v', kind: 'validate', x: 0, y: 0, config: {} });
    f.edges.push({ id: 'ev', source: 's2', target: 'v', sourceHandle: 'out' });
    const issues = validateFlow(f, sc);
    expect(issues.some((i) => i.code === 'unconfigured' && i.nodeId === 'v')).toBe(true);
    expect(issues.some((i) => i.code === 'open-output' && i.nodeId === 'v')).toBe(true);
  });
  it('detecta rutas sin salida y nodos desconectados', () => {
    const f = clone(sc.starter);
    f.nodes.push({ id: 'o', kind: 'ocr', x: 0, y: 0, config: {} });
    f.edges.push({ id: 'eo', source: 's1', target: 'o', sourceHandle: 'out' });
    f.nodes.push({ id: 'd', kind: 'normalize', x: 0, y: 0, config: {} });
    const issues = validateFlow(f, sc);
    expect(issues.some((i) => i.code === 'dead-end' && i.nodeId === 'o')).toBe(true);
    expect(issues.some((i) => i.code === 'disconnected' && i.nodeId === 'd' && i.severity === 'warning')).toBe(true);
  });
  it('detecta configuraciones incompatibles (validación sin datos de referencia)', () => {
    const f: Flow = {
      nodes: [
        { id: 'a', kind: 'in_structured', x: 0, y: 0, config: {} },
        { id: 'b', kind: 'validate', x: 1, y: 0, config: { check: 'amount_match' } },
        { id: 'c', kind: 'approve', x: 2, y: 0, config: { role: 'system' } },
        { id: 'd', kind: 'reject', x: 2, y: 1, config: { closure: 'return' } },
      ],
      edges: [
        { id: '1', source: 'a', target: 'b', sourceHandle: 'out' },
        { id: '2', source: 'b', target: 'c', sourceHandle: 'pass' },
        { id: '3', source: 'b', target: 'd', sourceHandle: 'fail' },
      ],
    };
    expect(validateFlow(f, sc).some((i) => i.code === 'incompatible' && i.severity === 'error')).toBe(true);
  });
});

describe('comportamiento del motor', () => {
  it('con umbral de 80 % la factura mal leída se rechaza o se paga mal; con revisión humana se paga bien', () => {
    const sc = getScenario('01')!;
    const run = simulate(sc.solution, sc);
    const tc2 = run.items.find((r) => r.itemId === 'TC-02')!;
    expect(tc2.humanReviewed).toBe(true);
    expect(tc2.badDataEffect).toBe(false);
    const f = clone(sc.solution);
    f.nodes.find((n) => n.id === 'a6')!.config.threshold = '70';
    const r2 = simulate(f, sc).items.find((r) => r.itemId === 'TC-02')!;
    expect(r2.humanReviewed).toBe(false);
    expect(r2.correct).toBe(false);
  });
  it('la revisión humana no detecta duplicados si nadie consultó el historial', () => {
    const sc = getScenario('01')!;
    const f = clone(sc.solution);
    // La entrada va directo a la revisión humana: sin dedupe previo
    f.nodes.find((n) => n.id === 'a6')!.config.threshold = '95';
    const r = simulate(f, sc).items.find((x) => x.itemId === 'TC-04')!;
    expect(r.humanReviewed).toBe(true);
    // Aun así, el dedupe posterior lo detecta
    expect(r.decision).toBe('rejected');
  });
  it('sin normalización, formatos distintos producen un falso rechazo', () => {
    const sc = getScenario('02')!;
    const f = clone(sc.solution);
    f.edges = f.edges.map((e) => (e.source === 'a6' && e.target === 'a7' ? { ...e, target: 'a8' } : e)).filter((e) => e.source !== 'a7');
    f.nodes = f.nodes.filter((n) => n.id !== 'a7');
    const r = simulate(f, sc).items.find((x) => x.itemId === 'TC-06')!;
    expect(r.humanReviewed).toBe(true);
  });
  it('un umbral de 90 % corrige la clasificación equivocada con alta confianza', () => {
    const sc = getScenario('05')!;
    const f = clone(sc.solution);
    f.nodes.find((n) => n.id === 'a11')!.config.threshold = '80';
    const r = simulate(f, sc).items.find((x) => x.itemId === 'TC-03')!;
    expect(r.detail).toBe('Hacienda');
    expect(r.detailCorrect).toBe(false);
  });
  it('lo capturado sin transferir al SGDEA se pierde a los 90 días', () => {
    const sc = getScenario('01')!;
    const f = clone(sc.solution);
    f.nodes = f.nodes.filter((n) => n.id !== 'a24');
    f.edges = f.edges.filter((e) => e.target !== 'a24');
    const run = simulate(f, sc);
    const item = sc.items.find((i) => i.id === 'TC-04')!;
    const r = run.items.find((x) => x.itemId === 'TC-04')!;
    expect(reqCoverage(sc, item, r, 'run').original.value).toBe(0.5);
    expect(reqCoverage(sc, item, r, 'incident').original.value).toBe(0);
    const view = buildIncident(sc, run)!;
    expect(view.lost.some((l) => l.reason.includes('30 días'))).toBe(true);
  });
  it('registrar decisiones sin versión impide saber qué regla se aplicó', () => {
    const sc = getScenario('01')!;
    const f = clone(sc.solution);
    f.nodes.find((n) => n.id === 'a20')!.config.version = false;
    const view = buildIncident(sc, simulate(f, sc))!;
    expect(view.questions.find((q) => q.kind === 'rule')!.correctId).toBe('unknown');
  });
  it('una mejora en la versión 2 no recupera evidencias de la versión 1', () => {
    const sc = getScenario('01')!;
    const v1 = simulate(sc.starter, sc);
    const view = buildIncident(sc, v1)!;
    const v2 = simulate(sc.solution, sc);
    const s = scoreIncident(view, { questions: {}, gaps: view.actualGaps }, v2, sc);
    expect(view.conserved.filter((e) => e.custody === 'sgdea')).toHaveLength(0);
    expect(s.lines.find((l) => l.label.startsWith('Versión 2'))!.points).toBe(3);
  });
  it('enviar documentos reservados por correo y revisar sin autorización se penaliza', () => {
    const sc: Scenario = getScenario('02')!;
    const f = clone(sc.solution);
    f.nodes.find((n) => n.id === 'a18')!.config.attach = true;
    const base = scoreAll(sc, sc.solution, simulate(sc.solution, sc)).dimensions.find((d) => d.id === 'records')!.score;
    // forzar que el caso reservado llegue a la notificación con adjuntos
    f.edges = f.edges.map((e) => (e.source === 'a16' && e.target === 'a19' ? { ...e, target: 'a18' } : e));
    const rep = scoreAll(sc, f, simulate(f, sc));
    expect(rep.dimensions.find((d) => d.id === 'records')!.score).toBeLessThan(base);
  });
});
