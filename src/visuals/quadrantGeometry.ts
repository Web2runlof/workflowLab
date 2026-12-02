import { CATEGORY_TEXT, categorize } from '../engine/scoring';
import type { ScoreReport } from '../engine/types';

/**
 * Geometría del cuadrante. Las zonas se dibujan con los mismos cortes que usa categorize()
 * (50 y 75) y cada etiqueta se ubica dentro de su propia zona. La prueba
 * quadrant.test.ts comprueba que ningún punto dentro de una etiqueta pertenezca a otra categoría.
 */
export const CUTS = [50, 75] as const;

export interface QuadFrame { W: number; H: number; m: { l: number; r: number; t: number; b: number } }

export function frame(size: 'md' | 'lg'): QuadFrame {
  return { W: size === 'lg' ? 520 : 420, H: size === 'lg' ? 420 : 340, m: { l: 48, r: 16, t: 16, b: 40 } };
}

/** Zonas en coordenadas de datos (x = eficiencia, y = capacidad probatoria). La controlada es una «L». */
export const ZONES: Array<{ cat: ScoreReport['category']; rects: Array<[number, number, number, number]> }> = [
  { cat: 'fragil', rects: [[0, 0, 50, 50]] },
  { cat: 'documentada', rects: [[0, 50, 50, 100]] },
  { cat: 'funcional', rects: [[50, 0, 100, 50]] },
  { cat: 'controlada', rects: [[50, 50, 75, 100], [75, 50, 100, 75]] },
  { cat: 'gobernada', rects: [[75, 75, 100, 100]] },
];

/** Ancla de cada etiqueta (datos) y alineación del texto. */
export const LABEL_ANCHORS: Record<ScoreReport['category'], { x: number; y: number; anchor: 'start' | 'end'; valign: 'top' | 'bottom' }> = {
  documentada: { x: 2, y: 97.5, anchor: 'start', valign: 'top' },
  fragil: { x: 2, y: 2.5, anchor: 'start', valign: 'bottom' },
  funcional: { x: 98, y: 2.5, anchor: 'end', valign: 'bottom' },
  controlada: { x: 52, y: 97.5, anchor: 'start', valign: 'top' },
  gobernada: { x: 98, y: 97.5, anchor: 'end', valign: 'top' },
};

export const ZONE_FONT_PX = 11.5;
/** Estimación conservadora del ancho de un carácter en negrita (Manrope). */
const CHAR_W = 0.64;

/** Caja de la etiqueta en coordenadas de datos: [x0, y0, x1, y1]. */
export function labelBox(cat: ScoreReport['category'], f: QuadFrame): [number, number, number, number] {
  const a = LABEL_ANCHORS[cat];
  const iw = f.W - f.m.l - f.m.r;
  const ih = f.H - f.m.t - f.m.b;
  const wData = (CATEGORY_TEXT[cat].short.length * ZONE_FONT_PX * CHAR_W * 100) / iw;
  const hData = (ZONE_FONT_PX * 1.25 * 100) / ih;
  const x0 = a.anchor === 'start' ? a.x : a.x - wData;
  const x1 = a.anchor === 'start' ? a.x + wData : a.x;
  const y0 = a.valign === 'top' ? a.y - hData : a.y;
  const y1 = a.valign === 'top' ? a.y : a.y + hData;
  return [x0, y0, x1, y1];
}

/** Línea base del texto (en datos) para un ancla superior o inferior. */
export function labelBaseline(cat: ScoreReport['category'], f: QuadFrame): number {
  const [, y0, , y1] = labelBox(cat, f);
  // La línea base queda cerca del borde inferior de la caja.
  return y0 + (y1 - y0) * 0.2;
}

export function categoryAt(x: number, y: number) {
  return categorize(x, y);
}
