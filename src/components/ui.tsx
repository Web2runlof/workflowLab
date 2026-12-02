import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Archive, BadgeCheck, Boxes, Braces, CircleCheck, CircleX, ClipboardList, Contact, CopyX, DatabaseZap, Equal, FileArchive,
  FileInput, Fingerprint, FolderTree, GraduationCap, ListChecks, Mail, MousePointerClick, Plug, Scale, ScanText, ScrollText,
  Send, ShieldCheck, Signpost, Split, Stamp, Tag, Tags, TextSearch, TriangleAlert, UserCheck, X, Circle, Clock3,
  type LucideIcon,
} from 'lucide-react';
import type { NodeKind } from '../engine/types';
import { baseUrl } from '../lib/router';

export const KIND_ICON: Record<NodeKind, LucideIcon> = {
  in_email: Mail, in_form: ClipboardList, in_document: FileInput, in_structured: Braces, in_query: DatabaseZap,
  ocr: ScanText, extract: TextSearch, classify_ai: Tags, validate: ListChecks, normalize: Equal, dedupe: CopyX,
  rule: Scale, condition: Split, route: Signpost, human: UserCheck, approve: BadgeCheck, reject: CircleX,
  api: Plug, rpa: MousePointerClick, erp: Boxes, crm: Contact, sis: GraduationCap, notify: Send,
  ev_original: FileArchive, ev_metadata: Tag, ev_event: ScrollText, ev_decision: Stamp, ev_exception: TriangleAlert,
  ev_expediente: FolderTree, ev_sgdea: Archive, ev_integrity: Fingerprint, ev_access: ShieldCheck,
};

export function KindIcon({ kind, size = 16 }: { kind: NodeKind; size?: number }) {
  const I = KIND_ICON[kind];
  return <I size={size} strokeWidth={1.8} aria-hidden />;
}

/** Marca de FLOWLAB: una ruta ortogonal que termina en un documento. */
export function LogoMark({ size = 26, tone = 'dark' }: { size?: number; tone?: 'dark' | 'light' }) {
  const ink = tone === 'dark' ? '#101820' : '#ffffff';
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden>
      <rect x="2" y="3" width="7" height="7" rx="1.2" fill="#1358ED" />
      <path d="M9 6.5h7.5a2 2 0 0 1 2 2V12" fill="none" stroke={ink} strokeWidth="2" strokeLinecap="round" />
      <path d="M12 12.5h8.2l3.8 3.8V25a1 1 0 0 1-1 1H13a1 1 0 0 1-1-1z" fill="none" stroke={ink} strokeWidth="2" strokeLinejoin="round" />
      <path d="M20.2 12.5v3.8H24" fill="none" stroke={ink} strokeWidth="2" strokeLinejoin="round" />
      <rect x="15" y="19.5" width="6" height="2.2" rx="1" fill="#00B8A9" />
    </svg>
  );
}

export function Logo({ tone = 'dark', compact = false }: { tone?: 'dark' | 'light'; compact?: boolean }) {
  return (
    <span className={`fl-logo fl-logo-${tone}`}>
      <LogoMark tone={tone} />
      {!compact && (
        <span className="fl-logo-word">
          <b>FLOW</b>LAB
        </span>
      )}
    </span>
  );
}

/**
 * Espacio para el logotipo oficial de la Universidad de La Salle.
 * No se recrea el logotipo: si el archivo public/brand/lasalle.png no existe,
 * se muestra solo el nombre de la institución.
 */
export function LaSalleSlot({ tone = 'dark' }: { tone?: 'dark' | 'light' }) {
  const [ok, setOk] = useState(true);
  const src = new URL('brand/lasalle.png', baseUrl()).toString();
  return (
    <span className={`fl-lasalle fl-lasalle-${tone}`}>
      {ok && <img src={src} alt="Universidad de La Salle" onError={() => setOk(false)} height={28} />}
      {!ok && <span>Universidad de La Salle</span>}
    </span>
  );
}

export function Toggle({ checked, onChange, label, help }: { checked: boolean; onChange: (v: boolean) => void; label: string; help?: string }) {
  return (
    <label className="toggle">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="toggle-track" aria-hidden />
      <span>
        {label}
        {help && <span className="field-help" style={{ display: 'block', marginTop: 2 }}>{help}</span>}
      </span>
    </label>
  );
}

export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: Array<{ value: T; label: string }>; onChange: (v: T) => void; label: string }) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export type Tone = 'good' | 'warn' | 'bad' | 'neutral' | 'info';

export function Status({ tone, children, icon }: { tone: Tone; children: ReactNode; icon?: ReactNode }) {
  const I = tone === 'good' ? CircleCheck : tone === 'bad' ? CircleX : tone === 'warn' ? TriangleAlert : tone === 'info' ? Clock3 : Circle;
  return (
    <span className={`status status-${tone}`}>
      {icon ?? <I aria-hidden strokeWidth={2.2} />}
      {children}
    </span>
  );
}

export function Modal({ open, onClose, title, children, width = 560, tone = 'light', labelledBy }: { open: boolean; onClose: () => void; title: string; children: ReactNode; width?: number; tone?: 'light' | 'dark'; labelledBy?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const t = setTimeout(() => ref.current?.querySelector<HTMLElement>('input, button, select, textarea, [tabindex]')?.focus(), 30);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'Tab' && ref.current) {
        const f = [...ref.current.querySelectorAll<HTMLElement>('input, button, select, textarea, a[href], [tabindex]:not([tabindex="-1"])')].filter((x) => !x.hasAttribute('disabled'));
        if (!f.length) return;
        const first = f[0];
        const last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(t);
      document.removeEventListener('keydown', onKey);
      prev?.focus?.();
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className={`fl-modal-backdrop ${tone === 'dark' ? 'fl-dark' : ''}`} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="fl-modal" role="dialog" aria-modal="true" aria-labelledby={labelledBy ?? 'modal-title'} style={{ width: `min(${width}px, 100vw - 32px)` }} ref={ref}>
        <header className="fl-modal-head">
          <h2 id={labelledBy ?? 'modal-title'}>{title}</h2>
          <button className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Cerrar">
            <X size={18} />
          </button>
        </header>
        <div className="fl-modal-body">{children}</div>
      </div>
    </div>
  );
}

/** Número que se anima hacia su nuevo valor (respeta movimiento reducido). */
export function AnimatedNumber({ value, decimals = 0, duration = 600 }: { value: number; decimals?: number; duration?: number }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce) {
      setShown(value);
      from.current = value;
      return;
    }
    const start = performance.now();
    const a = from.current;
    let raf = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / duration);
      const e = 1 - Math.pow(1 - k, 3);
      setShown(a + (value - a) * e);
      if (k < 1) raf = requestAnimationFrame(tick);
      else from.current = value;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);
  return <>{shown.toLocaleString('es-CO', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}</>;
}

/**
 * Indica qué versión del flujo se está viendo después del incidente («Versión 1 · en producción»
 * o «Versión 2 · proyección») y permite cambiar entre ambas cuando las dos se han ejecutado.
 */
export function VersionSwitch({ value, onChange, canSwitch, hint, compact = false }: { value: 1 | 2; onChange: (v: 1 | 2) => void; canSwitch: boolean; hint?: string; compact?: boolean }) {
  const full = (v: 1 | 2) => (v === 1 ? 'Versión 1 · en producción' : 'Versión 2 · proyección');
  const label = (v: 1 | 2) => (compact ? (v === 1 ? 'V1 · en producción' : 'V2 · proyección') : full(v));
  return (
    <div className={`version-switch is-v${value} ${compact ? 'is-compact' : ''}`} role="group" aria-label="Versión del flujo que se está viendo">
      {canSwitch ? (
        <div className="segmented">
          {([1, 2] as const).map((v) => (
            <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)} title={full(v)} aria-label={full(v)}>{label(v)}</button>
          ))}
        </div>
      ) : (
        <span className="version-tag" title={full(value)}>{label(value)}</span>
      )}
      {hint && <span className="version-hint">{hint}</span>}
    </div>
  );
}
