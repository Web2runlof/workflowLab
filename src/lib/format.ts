export const money = (n: number) => '$' + Math.round(n).toLocaleString('es-CO');

export function duration(sec: number) {
  if (sec < 60) return `${sec} s`;
  const m = Math.round(sec / 60);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return `${h} h ${m % 60} min`;
}

export function clock(ms: number) {
  const neg = ms < 0;
  const t = Math.abs(Math.round(ms / 1000));
  const m = Math.floor(t / 60);
  const s = t % 60;
  return `${neg ? '+' : ''}${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function timeOf(iso: string) {
  return iso.slice(11, 19);
}

export function pct(v: number) {
  return `${Math.round(v * 100)} %`;
}

export function downloadText(filename: string, text: string, type = 'application/json') {
  const blob = new Blob([text], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(a.href);
    a.remove();
  }, 200);
}

export function slug(s: string) {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

export const prefersReducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Puntuación con coma decimal (es-CO). */
export const pts = (n: number | undefined | null) => (n === undefined || n === null ? '—' : n.toLocaleString('es-CO', { maximumFractionDigits: 1 }));
