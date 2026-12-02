import { describe, expect, it } from 'vitest';
import { SCENARIOS, getScenario } from '../data/scenarios';
import { simulate } from './simulate';
import { blocking, validateFlow } from './validate';
import { scoreAll, scoreEfficiency } from './scoring';
import { buildIncident, incidentVariant, incidentVariants, scoreIncident } from './incident';
import { isOpenCase, outcomeEffect } from './outcome';
import { KINDS } from './catalog';
import { ruleCoverage } from './coverage';
import type { Flow, IncidentVariant, Scenario } from './types';

const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));

describe('A · rutas sin cierre', () => {
  for (const sc of SCENARIOS) {
    it(`caso ${sc.id}: entrada → capturar original → transferir al SGDEA queda bloqueado`, () => {
      const entry = sc.starter.nodes.find((n) => KINDS[n.kind].entry)!;
      const f: Flow = {
        nodes: [
          { id: 'e', kind: entry.kind, x: 0, y: 0, config: {} },
          { id: 'o', kind: 'ev_original', x: 1, y: 0, config: {} },
          { id: 's', kind: 'ev_sgdea', x: 2, y: 0, config: {} },
        ],
        edges: [
          { id: '1', source: 'e', target: 'o', sourceHandle: 'out' },
          { id: '2', source: 'o', target: 's', sourceHandle: 'out' },
        ],
      };
      const errs = blocking(validateFlow(f, sc));
      expect(errs.map((e) => e.code)).toContain('no-closure');
      expect(errs.find((e) => e.code === 'no-closure')!.title).toContain('sin aprobar ni rechazar el caso');
    });
    it(`caso ${sc.id}: el flujo inicial y la solución de referencia siguen siendo válidos`, () => {
      expect(validateFlow(sc.starter, sc).filter((i) => i.code === 'no-closure')).toHaveLength(0);
      expect(validateFlow(sc.solution, sc).filter((i) => i.code === 'no-closure')).toHaveLength(0);
    });
  }
  it('la validación y la simulación usan la misma definición de cierre', () => {
    const sc = getScenario('01')!;
    const pay = sc.solution.nodes.find((n) => n.config.op === 'erp_pay')!;
    const query = sc.solution.nodes.find((n) => n.config.op === 'erp_query')!;
    expect(outcomeEffect(pay, sc)).toBe('approved');
    expect(outcomeEffect(query, sc)).toBeNull();
  });
  it('una ejecución que termina sin decisión se marca como caso abierto', () => {
    expect(isOpenCase({ status: 'ok', decision: null })).toBe(true);
    expect(isOpenCase({ status: 'error', decision: null })).toBe(false);
    expect(isOpenCase({ status: 'ok', decision: 'approved' })).toBe(false);
    // Forzado (la validación lo impide): el caso queda abierto y no cuenta como procesamiento directo
    const sc = getScenario('03')!;
    const f: Flow = {
      nodes: [{ id: 'e', kind: 'in_form', x: 0, y: 0, config: {} }, { id: 'o', kind: 'ev_original', x: 1, y: 0, config: {} }],
      edges: [{ id: '1', source: 'e', target: 'o', sourceHandle: 'out' }],
    };
    const run = simulate(f, sc);
    expect(run.items.every((r) => isOpenCase(r))).toBe(true);
    const eff = scoreEfficiency(sc, f, run);
    expect(eff.lines[0].points).toBe(0);
  });
});

describe('B · eficiencia', () => {
  it('el flujo inicial del caso 04 (aprueba todo) baja de 12,8 y no supera 9', () => {
    const sc = getScenario('04')!;
    const eff = scoreAll(sc, sc.starter, simulate(sc.starter, sc)).dimensions.find((d) => d.id === 'efficiency')!;
    expect(eff.score).toBeLessThan(12.8);
    expect(eff.score).toBeLessThanOrEqual(9);
  });
  for (const sc of SCENARIOS) {
    it(`caso ${sc.id}: un flujo que aprueba todo no saca más de 9/15 en eficiencia`, () => {
      const entry = sc.starter.nodes.find((n) => KINDS[n.kind].entry)!;
      const f: Flow = {
        nodes: [{ id: 'e', kind: entry.kind, x: 0, y: 0, config: {} }, { id: 'a', kind: 'approve', x: 1, y: 0, config: { role: 'system' } }],
        edges: [{ id: '1', source: 'e', target: 'a', sourceHandle: 'out' }],
      };
      expect(blocking(validateFlow(f, sc))).toHaveLength(0);
      const eff = scoreAll(sc, f, simulate(f, sc)).dimensions.find((d) => d.id === 'efficiency')!;
      expect(eff.score).toBeLessThanOrEqual(9);
    });
    it(`caso ${sc.id}: la solución de referencia sigue en 90 y el flujo inicial por debajo de 45`, () => {
      const run = simulate(sc.solution, sc);
      expect(scoreAll(sc, sc.solution, run).total).toBe(90);
      const view = buildIncident(sc, run)!;
      const inc = scoreIncident(view, { questions: Object.fromEntries(view.questions.map((q) => [q.id, q.correctId])), gaps: [] }, run, sc);
      expect(scoreAll(sc, sc.solution, run, inc).total).toBe(100);
      const st = scoreAll(sc, sc.starter, simulate(sc.starter, sc));
      expect(st.total).toBeLessThan(45);
      expect(['fragil', 'funcional']).toContain(st.category);
    });
  }
});

/** Mutaciones de la solución: cada salida de cada decisión se redirige a otro cierre del flujo. */
function mutations(sc: Scenario): Flow[] {
  const sol = sc.solution;
  const closures = sol.nodes.filter((n) => outcomeEffect(n, sc) && n.kind !== 'human');
  const deciders = sol.nodes.filter((n) => ['validate', 'dedupe', 'rule', 'condition', 'route', 'human'].includes(n.kind));
  const out: Flow[] = [];
  for (const d of deciders) {
    for (const e of sol.edges.filter((x) => x.source === d.id)) {
      for (const c of closures) {
        if (c.id === e.target) continue;
        const f = clone(sol);
        f.edges.find((x) => x.id === e.id)!.target = c.id;
        if (!blocking(validateFlow(f, sc)).length) out.push(f);
      }
    }
  }
  return out;
}

describe('D · el relato del incidente corresponde a lo que hizo la versión 1', () => {
  for (const sc of SCENARIOS) {
    it(`caso ${sc.id}: cada variante del relato coincide con el resultado real del caso objetivo`, () => {
      const item = sc.items.find((i) => i.id === sc.incident.targetItem)!;
      const seen = new Set<IncidentVariant>();
      const flows = [sc.starter, sc.solution, ...mutations(sc)];
      expect(flows.length).toBeGreaterThan(5);
      for (const f of flows) {
        const run = simulate(f, sc);
        const view = buildIncident(sc, run)!;
        const r = view.result;
        seen.add(view.variant);
        // El relato elegido es exactamente el texto de esa variante
        const text = (sc.incident.framing[view.variant] ?? '').replace('{detalle}', '');
        expect(view.framing.startsWith(text.split('{detalle}')[0].slice(0, 30))).toBe(true);
        // …y la variante corresponde al resultado real
        switch (view.variant) {
          case 'critical': expect(r.decision === 'approved' && (item.expected.decision === 'rejected' || r.badDataEffect)).toBe(true); break;
          case 'wrong': expect(r.status === 'ok' && r.decision !== null && !(r.correct && r.detailCorrect)).toBe(true); break;
          case 'wrongDetail': expect(r.decision === item.expected.decision && !r.detailCorrect).toBe(true); break;
          case 'open': expect(isOpenCase(r)).toBe(true); break;
          case 'error': expect(r.status).toBe('error'); break;
          case 'exposure':
          case 'success': expect(r.correct && r.detailCorrect).toBe(true); break;
        }
        expect(view.variant).toBe(incidentVariant(sc, item, r));
        // Un relato de error o de caso abierto nunca habla de una decisión que no ocurrió
        if (view.variant === 'success') expect(view.failure).toBe(false);
        else expect(view.failure).toBe(true);
      }
      expect(seen.size).toBeGreaterThanOrEqual(2);
      if (item.expected.decision === 'rejected') expect(seen.has('critical')).toBe(true);
      expect(seen.has('wrong') || seen.has('wrongDetail')).toBe(true);
      // Todas las variantes del escenario están redactadas
      expect(incidentVariants(sc).map((v) => v.id)).toEqual(expect.arrayContaining(['wrong', 'open', 'error', 'success']));
    });
  }

  it('la respuesta de información se construye con lo que la ejecución usó', () => {
    const sc = getScenario('01')!;
    const fact = (f: Flow, s: Scenario = sc) => buildIncident(s, simulate(f, s))!.questions.find((x) => x.kind === 'info')!.options.find((o) => o.id === 'fact')!.label;
    // Solución: el duplicado se detecta antes de consultar el ERP, así que no hubo consulta
    const sol = fact(sc.solution);
    expect(sol).toContain('FE-2026-00467');
    expect(sol).toContain('OCR');
    expect(sol).toContain('93 %');
    expect(sol).not.toContain('consulta');
    // Flujo inicial: no hubo OCR, pero sí consulta al ERP
    const st = fact(sc.starter);
    expect(st).not.toContain('OCR');
    expect(st).toContain('ERP Andina');
    // Caso 03: la solución consulta la pasarela y Campus SIS
    const sc3 = getScenario('03')!;
    expect(fact(sc3.solution, sc3)).toContain('Pasarela de pagos');
  });

  it('sin decisión, las preguntas de tiempo y actor cambian de enunciado', () => {
    // Caso 01, flujo inicial: la factura escaneada no puede leerse y el error no está gestionado
    const sc = getScenario('01')!;
    const v = buildIncident(sc, simulate(sc.starter, sc))!;
    expect(v.result.decision).toBeNull();
    expect(v.variant).toBe('error');
    expect(v.questions.find((q) => q.kind === 'time')!.prompt).toBe('¿Cuándo se detuvo o quedó sin trámite el caso?');
    expect(v.questions.find((q) => q.kind === 'actor')!.prompt).toBe('¿Qué paso fue el último en actuar sobre el caso?');
    // Con decisión, se conservan los enunciados del escenario
    const s = buildIncident(sc, simulate(sc.solution, sc))!;
    expect(s.questions.find((q) => q.kind === 'time')!.prompt).toBe(sc.incident.questions.find((q) => q.kind === 'time')!.prompt);
  });

  it('el registro del sistema de negocio prueba el efecto, no la decisión', () => {
    const sc = getScenario('04')!;
    const view = buildIncident(sc, simulate(sc.starter, sc))!;
    const time = view.questions.find((q) => q.kind === 'time')!;
    const eff = view.questions.find((q) => q.kind === 'effect')!;
    expect(time.correctId).toBe('unknown');
    expect(time.explanation).toContain('fecha de recepción');
    expect(eff.correctId).toBe('fact');
    expect(eff.options.find((o) => o.id === 'fact')!.label).toContain('no quién lo decidió');
  });

  it('las explicaciones de lo desconocido dependen del tipo de pregunta', () => {
    const sc = getScenario('02')!;
    const view = buildIncident(sc, simulate(sc.starter, sc))!;
    const acc = view.questions.find((q) => q.kind === 'access')!;
    expect(acc.correctId).toBe('unknown');
    expect(acc.explanation).toContain('No hay registro de accesos conservado; no puede demostrarse quién consultó el anexo después de la vinculación');
    const expl = new Set(view.questions.filter((q) => q.correctId === 'unknown').map((q) => q.explanation));
    expect(expl.size).toBe(view.questions.filter((q) => q.correctId === 'unknown').length);
  });
});

describe('E · cobertura de reglas por escenario', () => {
  for (const sc of SCENARIOS) {
    it(`caso ${sc.id}: lista qué regla falla de forma aislada y advierte las que nunca deciden`, () => {
      const cov = ruleCoverage(sc);
      const lines = cov.map((c) => `${c.ruleId ?? '—'} ${c.label}: aislada en ${c.isolatedIn.join(', ') || 'ningún caso'} · ${c.decisive ? `decisiva (${c.changedItems.join(', ')})` : 'NUNCA DECISIVA'}`);
      console.info(`Caso ${sc.id}\n  ${lines.join('\n  ')}`);
      const never = cov.filter((c) => !c.decisive && c.ruleId);
      if (never.length) console.warn(`Caso ${sc.id}: reglas que nunca son decisivas en la solución de referencia: ${never.map((c) => c.ruleId).join(', ')}`);
      // Cada escenario prueba de forma aislada al menos una regla
      expect(cov.some((c) => c.isolatedIn.length > 0)).toBe(true);
    });
  }
  it('caso 01: R-04 (recepción conforme) queda aislada en TC-06 y es decisiva', () => {
    const sc = getScenario('01')!;
    const r4 = ruleCoverage(sc).find((c) => c.ruleId === 'R-04')!;
    expect(r4.isolatedIn).toEqual(['TC-06']);
    expect(r4.decisive).toBe(true);
    expect(r4.changedItems).toContain('TC-06');
  });
});
