/**
 * Ecosistema empresarial en capas isométricas, construido con SVG propio.
 * Narrativa: aplicaciones de negocio → automatización → decisiones →
 * documentos y datos → evidencias gestionadas.
 */

const C = 0.866;
const S = 0.5;
const CX = 250;
const BASE = 548;
const GAP = 100;
const P = 86; // medio lado de la placa

type V = [number, number, number];

function pt(cy: number, [x, y, z]: V): [number, number] {
  return [CX + (x - y) * C, cy + (x + y) * S - z];
}
function poly(cy: number, pts: V[]) {
  return pts.map((p) => pt(cy, p).map((n) => n.toFixed(1)).join(',')).join(' ');
}
function box(cy: number, x: number, y: number, w: number, d: number, h: number, z0 = 0) {
  const top: V[] = [[x, y, z0 + h], [x + w, y, z0 + h], [x + w, y + d, z0 + h], [x, y + d, z0 + h]];
  const right: V[] = [[x + w, y, z0], [x + w, y + d, z0], [x + w, y + d, z0 + h], [x + w, y, z0 + h]];
  const left: V[] = [[x, y + d, z0], [x + w, y + d, z0], [x + w, y + d, z0 + h], [x, y + d, z0 + h]];
  return { top: poly(cy, top), right: poly(cy, right), left: poly(cy, left) };
}

function Box({ cy, x, y, w, d, h, z0 = 0, top = '#fff', left = '#e3e8ee', right = '#cfd6df', stroke = '#9aa6b4', className }: { cy: number; x: number; y: number; w: number; d: number; h: number; z0?: number; top?: string; left?: string; right?: string; stroke?: string; className?: string }) {
  const b = box(cy, x, y, w, d, h, z0);
  return (
    <g className={className} strokeLinejoin="round" strokeWidth={0.9} stroke={stroke}>
      <polygon points={b.left} fill={left} />
      <polygon points={b.right} fill={right} />
      <polygon points={b.top} fill={top} />
    </g>
  );
}

const LAYERS = [
  { n: 1, title: 'Aplicaciones de negocio', sub: 'ERP, CRM, correo y portales', color: '#4d7ff5' },
  { n: 2, title: 'Automatización', sub: 'Recibe, transforma e integra', color: '#7d8ea6' },
  { n: 3, title: 'Decisiones', sub: 'Reglas, condiciones y personas', color: '#f5a623' },
  { n: 4, title: 'Documentos y datos', sub: 'Originales y representaciones', color: '#a89bf2' },
  { n: 5, title: 'Evidencias gestionadas', sub: 'Vinculadas y transferidas al SGDEA', color: '#00b8a9' },
];

function Plate({ cy, color }: { cy: number; color: string }) {
  const t = 7;
  const b = box(cy, -P, -P, 2 * P, 2 * P, t, -t);
  const edge = poly(cy, [[-P, P, 0], [-P + 46, P, 0]]);
  return (
    <g>
      <polygon points={b.left} fill="#dfe4ea" stroke="#b9c2cd" strokeWidth={0.8} />
      <polygon points={b.right} fill="#cbd3dc" stroke="#b9c2cd" strokeWidth={0.8} />
      <polygon points={b.top} fill="rgba(255,255,255,0.92)" stroke="#b9c2cd" strokeWidth={0.9} />
      <polyline points={edge} stroke={color} strokeWidth={3} strokeLinecap="round" />
      {/* retícula sutil sobre la placa */}
      {[-43, 0, 43].map((g) => (
        <g key={g} stroke="#e7ebf0" strokeWidth={0.7}>
          <polyline points={poly(cy, [[g, -P + 4, 0.2], [g, P - 4, 0.2]])} />
          <polyline points={poly(cy, [[-P + 4, g, 0.2], [P - 4, g, 0.2]])} />
        </g>
      ))}
    </g>
  );
}

function Layer1({ cy }: { cy: number }) {
  const sys = [
    { x: -6, y: 6, c: '#1358ed' },
    { x: 34, y: 6, c: '#4d7ff5' },
    { x: -6, y: 46, c: '#1358ed' },
    { x: 34, y: 46, c: '#4d7ff5' },
  ];
  return (
    <g>
      {sys.map((s, i) => (
        <g key={i}>
          <Box cy={cy} x={s.x} y={s.y} w={28} d={28} h={20 + (i % 2) * 8} />
          <polyline points={poly(cy, [[s.x + 4, s.y + 28, 6], [s.x + 24, s.y + 28, 6]])} stroke={s.c} strokeWidth={2.2} strokeLinecap="round" />
        </g>
      ))}
      <polyline points={poly(cy, [[22, 20, 0.5], [34, 20, 0.5]])} stroke="#9aa6b4" strokeWidth={1} strokeDasharray="2 2" />
      <polyline points={poly(cy, [[8, 34, 0.5], [8, 46, 0.5]])} stroke="#9aa6b4" strokeWidth={1} strokeDasharray="2 2" />
    </g>
  );
}

function Layer2({ cy }: { cy: number }) {
  const path = `M${pt(cy, [-62, 40, 3]).join(' ')} L${pt(cy, [-8, 40, 3]).join(' ')} L${pt(cy, [-8, 6, 3]).join(' ')} L${pt(cy, [52, 6, 3]).join(' ')}`;
  return (
    <g>
      <path d={path} fill="none" stroke="#7d8ea6" strokeWidth={1.4} strokeDasharray="3 3" />
      <Box cy={cy} x={-74} y={28} w={24} d={24} h={6} top="#fff" />
      <Box cy={cy} x={-20} y={28} w={24} d={24} h={6} top="#fff" />
      <Box cy={cy} x={-20} y={-6} w={24} d={24} h={6} top="#fff" />
      <Box cy={cy} x={40} y={-6} w={24} d={24} h={6} top="#eaf0fe" stroke="#4d7ff5" />
      <g className="iso-packet">
        <circle r={4.2} fill="#1358ed">
          <animateMotion dur="3.6s" repeatCount="indefinite" path={path} />
        </circle>
      </g>
    </g>
  );
}

function Layer3({ cy }: { cy: number }) {
  // Compuerta de decisión: en isométrico, un cuadrado alineado se lee como rombo
  return (
    <g strokeLinejoin="round">
      <polyline points={poly(cy, [[34, 18, 1], [72, 18, 1], [72, 58, 1]])} fill="none" stroke="#00b8a9" strokeWidth={2} />
      <polyline points={poly(cy, [[14, 38, 1], [14, 72, 1], [-40, 72, 1]])} fill="none" stroke="#e5484d" strokeWidth={2} strokeDasharray="3 2.5" />
      <Box cy={cy} x={-6} y={-2} w={40} d={40} h={16} top="#fbd58f" left="#e9a93b" right="#d99520" stroke="#b77a12" />
      <polygon points={poly(cy, [[14, 4, 16.2], [28, 18, 16.2], [14, 32, 16.2], [0, 18, 16.2]])} fill="none" stroke="#b77a12" strokeWidth={1.2} />
      <Box cy={cy} x={64} y={54} w={16} d={16} h={8} top="#e3f6f4" stroke="#00a092" />
      <Box cy={cy} x={-56} y={64} w={16} d={16} h={8} top="#fdeced" stroke="#d03a40" />
    </g>
  );
}

function Layer4({ cy }: { cy: number }) {
  const sheets = [0, 1, 2];
  // Cilindro de datos
  const [ex, ey] = pt(cy, [52, 52, 0]);
  return (
    <g>
      {sheets.map((i) => (
        <Box key={i} cy={cy} x={-30 + i * 6} y={8 - i * 6} w={34} d={44} h={2.2} z0={i * 6} top={i === 2 ? '#ffffff' : '#f4f2fe'} stroke="#8c7fe0" />
      ))}
      {[0, 1, 2].map((r) => (
        <polyline key={r} points={poly(cy, [[-14 + 0, -4 + 6 + r * 9, 15], [-14 + 22, -4 + 6 + r * 9, 15]])} stroke="#c3bbf5" strokeWidth={1.6} strokeLinecap="round" />
      ))}
      <g>
        <path d={`M${ex - 17} ${ey - 26} v22 a17 8.5 0 0 0 34 0 v-22`} fill="#e9e5fd" stroke="#8c7fe0" strokeWidth={0.9} />
        <ellipse cx={ex} cy={ey - 26} rx={17} ry={8.5} fill="#ffffff" stroke="#8c7fe0" strokeWidth={0.9} />
        <path d={`M${ex - 17} ${ey - 15} a17 8.5 0 0 0 34 0`} fill="none" stroke="#c3bbf5" strokeWidth={0.9} />
      </g>
    </g>
  );
}

function Layer5({ cy }: { cy: number }) {
  return (
    <g>
      <Box cy={cy} x={-4} y={4} w={54} d={40} h={30} top="#ffffff" left="#e6f7f5" right="#c9ece8" stroke="#00a092" />
      <Box cy={cy} x={-6} y={2} w={58} d={44} h={5} z0={30} top="#ffffff" left="#d8f2ef" right="#b9e6e1" stroke="#00a092" />
      <polyline points={poly(cy, [[8, 44, 14], [34, 44, 14]])} stroke="#00b8a9" strokeWidth={3} strokeLinecap="round" />
      <polyline points={poly(cy, [[8, 44, 21], [24, 44, 21]])} stroke="#9fdcd5" strokeWidth={2} strokeLinecap="round" />
      {/* sello de integridad */}
      <Box cy={cy} x={-40} y={52} w={20} d={20} h={4} top="#e3f6f4" stroke="#00a092" />
      <circle cx={pt(cy, [-30, 62, 4])[0]} cy={pt(cy, [-30, 62, 4])[1]} r={4} fill="none" stroke="#007a70" strokeWidth={1.3} />
    </g>
  );
}

const CONTENT = [Layer1, Layer2, Layer3, Layer4, Layer5];

export function IsoStack() {
  const cys = LAYERS.map((_, i) => BASE - i * GAP);
  const riser = [80, -14] as const; // punto local donde suben los datos
  return (
    <svg className="iso-stack" viewBox="0 0 720 660" role="img" aria-labelledby="iso-title iso-desc">
      <title id="iso-title">Ecosistema de automatización en cinco capas</title>
      <desc id="iso-desc">Las aplicaciones de negocio intercambian datos; la automatización los transforma; se toman decisiones; se producen documentos y datos, y las evidencias quedan gestionadas en el SGDEA.</desc>
      <defs>
        <linearGradient id="iso-fade" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#00b8a9" stopOpacity="0.9" />
          <stop offset="1" stopColor="#1358ed" stopOpacity="0.9" />
        </linearGradient>
      </defs>
      {cys.map((cy, i) => {
        const L = CONTENT[i];
        const next = cys[i + 1];
        const [rx, ry] = pt(cy, [riser[0], riser[1], 0]);
        return (
          <g key={i} className="iso-layer" style={{ animationDelay: `${i * 90}ms` }}>
            <Plate cy={cy} color={LAYERS[i].color} />
            <L cy={cy} />
            {next !== undefined && (
              <g>
                <line x1={rx} y1={ry} x2={rx} y2={ry - GAP + 7} stroke="url(#iso-fade)" strokeWidth={1.4} strokeDasharray="2 3" />
                <g className="iso-packet iso-riser" style={{ animationDelay: `${i * 0.55}s` }}>
                  <rect x={rx - 5} y={ry - 13} width={10} height={13} rx={1.5} fill="#1358ed" />
                  <line x1={rx - 2.5} x2={rx + 2.5} y1={ry - 8.5} y2={ry - 8.5} stroke="#fff" strokeWidth={1.1} />
                  <line x1={rx - 2.5} x2={rx + 1.5} y1={ry - 5.5} y2={ry - 5.5} stroke="#fff" strokeWidth={1.1} />
                </g>
              </g>
            )}
          </g>
        );
      })}
      {/* Leyendas con líneas guía */}
      {cys.map((cy, i) => {
        const [ax, ay] = pt(cy, [P, -P, 0]);
        const lx = 452;
        const ly = cy - 4;
        return (
          <g key={`l${i}`} className="iso-label">
            <polyline points={`${ax + 6},${ay} ${lx - 14},${ly}`} fill="none" stroke="#b9c2cd" strokeWidth={1} />
            <circle cx={ax + 6} cy={ay} r={2.2} fill={LAYERS[i].color} />
            <text x={lx} y={ly - 4} className="iso-n">{String(LAYERS[i].n).padStart(2, '0')}</text>
            <text x={lx + 30} y={ly - 4} className="iso-t">{LAYERS[i].title}</text>
            <text x={lx + 30} y={ly + 14} className="iso-s">{LAYERS[i].sub}</text>
          </g>
        );
      })}
    </svg>
  );
}
