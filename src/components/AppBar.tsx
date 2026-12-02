import { useEffect, useRef, useState } from 'react';
import { Download, FileUp, Menu, Pause, Play, RotateCcw, BookOpen, Home } from 'lucide-react';
import { STAGES, useSession, sessionData, isValidSession, type StageId } from '../state/store';
import { navigate } from '../lib/router';
import { clock, downloadText, slug } from '../lib/format';
import { Logo } from './ui';
import { getScenario } from '../data/scenarios';

function useNow(ms = 1000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

export function exportSession() {
  const s = useSession.getState();
  const data = { app: 'FLOWLAB', kind: 'session', exportedAt: new Date().toISOString(), session: sessionData(s) };
  const name = `flowlab-${slug(s.group?.name ?? 'grupo')}-caso-${s.caseId ?? 'xx'}.json`;
  downloadText(name, JSON.stringify(data, null, 2));
}

export function importSessionFile(file: File, onDone: (ok: boolean, msg: string) => void) {
  const r = new FileReader();
  r.onload = () => {
    try {
      const parsed = JSON.parse(String(r.result));
      const s = parsed.session ?? parsed;
      if (!isValidSession(s)) throw new Error('El archivo no es una sesión de FLOWLAB.');
      useSession.getState().importSession(s);
      onDone(true, `Sesión de «${s.group?.name ?? 'grupo'}» importada.`);
    } catch (e) {
      onDone(false, e instanceof Error ? e.message : 'No se pudo leer el archivo.');
    }
  };
  r.readAsText(file);
}

const STAGE_INDEX: Record<StageId, number> = { brief: 0, design: 1, run: 2, incident: 3, social: 4 };

export function AppBar({ tone = 'light', current }: { tone?: 'light' | 'dark'; current?: StageId }) {
  const s = useSession();
  const now = useNow();
  const [menu, setMenu] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const sc = getScenario(s.caseId ?? undefined);
  const stage = current ?? s.stage;
  const idx = STAGE_INDEX[stage];
  const nowEff = s.pausedAt ?? now;
  const startedStage = s.stageStarted[stage] ?? nowEff;
  const elapsedStage = nowEff - startedStage - (s.pausedAt ? 0 : 0);
  const remaining = STAGES[idx].minutes * 60000 - elapsedStage;
  const total = s.startedAt ? nowEff - s.startedAt - s.pausedMs : 0;

  const canOpen = (i: number) => {
    if (i <= 2) return true;
    if (i === 3) return s.incident.unlocked;
    return s.incident.started;
  };

  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent) => {
      if (!(e.target as HTMLElement).closest('.fl-appbar-menu')) setMenu(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [menu]);

  return (
    <header className={`fl-appbar ${tone === 'dark' ? 'fl-dark is-dark' : ''}`}>
      <button className="fl-appbar-brand" onClick={() => navigate('/')} aria-label="Ir al inicio">
        <Logo tone={tone === 'dark' ? 'light' : 'dark'} />
      </button>
      {s.group && sc && (
        <div className="fl-appbar-ctx">
          <span className="fl-appbar-group">{s.group.name}</span>
          <span className="fl-appbar-case">
            <span className="mono">{sc.id}</span> {sc.area}
          </span>
        </div>
      )}
      <nav className="fl-stagebar" aria-label="Etapas de la actividad">
        {STAGES.map((st, i) => {
          const state = i < idx ? 'done' : i === idx ? 'current' : 'next';
          const disabled = !canOpen(i);
          return (
            <button
              key={st.id}
              className={`fl-stage fl-stage-${state}`}
              style={{ flexGrow: st.minutes }}
              disabled={disabled}
              aria-current={i === idx ? 'step' : undefined}
              title={disabled ? (i === 3 ? 'Se habilita después de la primera ejecución completa' : 'Se habilita al iniciar el incidente') : `${st.label} · ${st.minutes} min`}
              onClick={() => {
                if (i === 3 && !s.incident.started) {
                  navigate('/ejecucion');
                  return;
                }
                navigate(st.route);
              }}
            >
              <span className="fl-stage-bar" aria-hidden>
                {i === idx && <span className="fl-stage-fill" style={{ width: `${Math.min(100, Math.max(0, (elapsedStage / (st.minutes * 60000)) * 100))}%` }} />}
              </span>
              <span className="fl-stage-label">
                <span className="mono">{i + 1}</span> {st.label}
              </span>
            </button>
          );
        })}
      </nav>
      <div className="fl-appbar-timer" aria-live="off">
        <span className={`fl-timer ${remaining < 0 ? 'is-over' : remaining < 60000 ? 'is-low' : ''}`} title="Tiempo orientativo de la etapa. No bloquea la actividad.">
          <span className="mono">{clock(remaining)}</span>
          <small>{remaining < 0 ? 'tiempo extra' : 'de la etapa'}</small>
        </span>
        <button className="btn btn-ghost btn-icon" onClick={() => s.togglePause()} aria-label={s.pausedAt ? 'Reanudar cronómetro' : 'Pausar cronómetro'} title={s.pausedAt ? 'Reanudar cronómetro' : 'Pausar cronómetro'}>
          {s.pausedAt ? <Play size={16} /> : <Pause size={16} />}
        </button>
        <span className="fl-total mono" title="Tiempo total de la sesión">{clock(total)}</span>
      </div>
      <div className="fl-appbar-menu">
        <button className="btn btn-ghost btn-icon" aria-label="Menú de la sesión" aria-expanded={menu} onClick={() => setMenu((m) => !m)}>
          <Menu size={18} />
        </button>
        {menu && (
          <div className="fl-menu" role="menu">
            <button role="menuitem" onClick={() => { setMenu(false); navigate('/'); }}><Home size={15} /> Inicio</button>
            <button role="menuitem" onClick={() => { setMenu(false); exportSession(); }}><Download size={15} /> Exportar sesión (JSON)</button>
            <button role="menuitem" onClick={() => fileRef.current?.click()}><FileUp size={15} /> Importar sesión</button>
            <button role="menuitem" onClick={() => { setMenu(false); navigate('/fundamentos'); }}><BookOpen size={15} /> Fundamentos y referencias</button>
            <hr />
            <button role="menuitem" className="is-danger" onClick={() => {
              if (window.confirm('¿Reiniciar la sesión? Se borrará el avance guardado en este navegador. Exporta antes si quieres conservarlo.')) {
                s.reset();
                navigate('/');
              }
            }}><RotateCcw size={15} /> Reiniciar sesión</button>
          </div>
        )}
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) importSessionFile(f, (ok, msg) => { window.alert(msg); if (ok) navigate('/caso'); });
          e.target.value = '';
          setMenu(false);
        }} />
      </div>
    </header>
  );
}
