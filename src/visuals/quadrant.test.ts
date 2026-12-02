import { describe, expect, it } from 'vitest';
import { categorize, CATEGORY_TEXT } from '../engine/scoring';
import { ZONES, frame, labelBox } from './quadrantGeometry';

describe('cuadrante', () => {
  it('cada zona dibujada corresponde exactamente a categorize()', () => {
    for (const z of ZONES) {
      for (const [x0, y0, x1, y1] of z.rects) {
        for (let x = x0; x < x1; x += 0.5) for (let y = y0; y < y1; y += 0.5) {
          // Puntos interiores (los bordes superiores pertenecen a la zona siguiente)
          expect(categorize(x + 0.01, y + 0.01)).toBe(z.cat);
        }
      }
    }
  });
  it('las zonas cubren todo el plano sin solaparse', () => {
    for (let x = 0; x <= 100; x += 2.5) for (let y = 0; y <= 100; y += 2.5) {
      const xx = Math.min(x, 99.99), yy = Math.min(y, 99.99);
      const hits = ZONES.filter((z) => z.rects.some(([a, b, c, d]) => xx >= a && xx < c && yy >= b && yy < d));
      expect(hits).toHaveLength(1);
      expect(hits[0].cat).toBe(categorize(xx, yy));
    }
  });
  it('ningún punto dentro de una etiqueta pertenece a otra categoría', () => {
    for (const size of ['md', 'lg'] as const) {
      const f = frame(size);
      for (const cat of Object.keys(CATEGORY_TEXT) as Array<keyof typeof CATEGORY_TEXT>) {
        const [x0, y0, x1, y1] = labelBox(cat, f);
        expect(x0).toBeGreaterThanOrEqual(0);
        expect(x1).toBeLessThanOrEqual(100);
        for (let i = 0; i <= 20; i++) for (let j = 0; j <= 20; j++) {
          const x = x0 + ((x1 - x0) * i) / 20;
          const y = y0 + ((y1 - y0) * j) / 20;
          expect(categorize(x, y), `${cat} (${size}) en ${x.toFixed(1)}, ${y.toFixed(1)}`).toBe(cat);
        }
      }
    }
  });
});
