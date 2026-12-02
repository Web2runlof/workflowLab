import { useMemo, useState } from 'react';
import { ArrowDown, Download, Play, RotateCcw, Users, X } from 'lucide-react';
import { exportSession } from '../components/AppBar';
import { IsoStack } from '../visuals/IsoStack';
import { Logo, LaSalleSlot, Modal } from '../components/ui';
import { SCENARIOS, getScenario } from '../data/scenarios';
import { STAGES, useSession } from '../state/store';
import { navigate, queryParam } from '../lib/router';
import type { CaseId } from '../engine/types';
import { CATEGORY_TEXT } from '../engine/scoring';

const PREMISES = [
  {
    family: 'Procesos y documentos',
    items: [
      'Todo proceso de negocio tiene una dimensión documental.',
      'Los procesos usan documentos y datos, generan evidencias mientras se ejecutan y producen resultados.',
      'Los documentos permiten demostrar si un proceso se ejecutó bien, mal o regular.',
    ],
  },
  {
    family: 'Automatización',
    items: [
      'Automatizar no significa necesariamente incorporar inteligencia artificial.',
      'Una automatización eficiente no es, por eso, confiable, auditable o sostenible.',
      'No todo registro técnico es automáticamente un documento electrónico de archivo.',
    ],
  },
  {
    family: 'Gestión documental',
    items: [
      'La gestión documental es transversal a toda la organización.',
      'El archivista participa desde el diseño de los procesos y de sus automatizaciones.',
      'La gestión documental no puede incorporarse solo al final del proceso.',
    ],
  },
];

export function Landing() {
  const s = useSession();
  const presetCase = queryParam('case');
  const validPreset = presetCase && getScenario(presetCase) ? (presetCase as CaseId) : null;
  const [open, setOpen] = useState(false);
  const hasSession = !!s.group && !!s.caseId;
  const sc = getScenario(s.caseId ?? undefined);

  const resumeRoute = useMemo(() => STAGES.find((x) => x.id === s.stage)?.route ?? '/caso', [s.stage]);

  return (
    <div className="landing">
      <a className="skip-link" href="#contenido">Saltar al contenido</a>
      <header className="lp-top wrap">
        <Logo />
        <nav className="lp-nav" aria-label="Secciones">
          <a href="#como-funciona">Cómo funciona</a>
          <a href="#/fundamentos">Fundamentos</a>
        </nav>
        <LaSalleSlot />
      </header>

      <main id="contenido">
        <section className="lp-hero wrap">
          <div className="lp-hero-copy">
            <p className="lp-meta">
              <span>Diplomado · Universidad de La Salle</span>
              <span>Sesión 04 · Automatización inteligente</span>
              <span>Prof. Sergio Gómez Flórez</span>
            </p>
            <p className="lp-tagline">Diseña. Automatiza. Ejecuta. Demuestra.</p>
            <h1 className="lp-title">
              <span>Automatizar un proceso es fácil.</span>
              <span>Demostrar que se ejecutó correctamente es otra historia.</span>
            </h1>
            <p className="lp-lede">
              FLOWLAB es un simulador de automatizaciones empresariales. Tu grupo recibe un caso, completa un flujo, lo ejecuta contra seis casos de prueba y, tres meses después, enfrenta una auditoría que solo puede responder con las evidencias que su diseño conservó.
            </p>
            {validPreset && !hasSession && (
              <p className="lp-assigned">
                Caso asignado por el docente: <b>{getScenario(validPreset)!.id} · {getScenario(validPreset)!.area}</b>
              </p>
            )}
            <div className="lp-cta">
              {hasSession ? (
                <>
                  <button className="btn btn-primary btn-lg" onClick={() => navigate(resumeRoute)}>
                    <Play size={17} /> Continuar con {s.group!.name}
                  </button>
                  <button className="btn btn-lg" onClick={() => setOpen(true)}>
                    <RotateCcw size={16} /> Nueva simulación
                  </button>
                </>
              ) : (
                <>
                  <button className="btn btn-primary btn-lg" onClick={() => setOpen(true)}>
                    <Play size={17} /> Iniciar simulación
                  </button>
                  <a className="btn btn-lg" href="#como-funciona">
                    <ArrowDown size={16} /> Cómo funciona
                  </a>
                </>
              )}
            </div>
            {hasSession && sc && (
              <p className="lp-resume muted">
                Sesión guardada en este navegador: caso <span className="mono">{sc.id}</span> {sc.title}, etapa «{STAGES.find((x) => x.id === s.stage)?.label}».
              </p>
            )}
            <dl className="lp-facts">
              <div><dt>Duración</dt><dd>30 minutos</dd></div>
              <div><dt>Modalidad</dt><dd>En grupo, en salas virtuales</dd></div>
              <div><dt>Acceso</dt><dd>Libre, sin registro</dd></div>
            </dl>
          </div>
          <div className="lp-hero-art">
            <IsoStack />
          </div>
        </section>

        <section id="como-funciona" className="lp-how fl-dark">
          <div className="wrap">
            <div className="lp-how-head">
              <h2>Treinta minutos, cinco etapas</h2>
              <p>
                Un integrante comparte pantalla y opera el simulador; el resto del grupo decide. El cronómetro orienta, pero nunca bloquea: el docente define cuándo avanzar.
              </p>
            </div>
            <ol className="ruler" aria-label="Etapas y duración">
              {STAGES.map((st, i) => (
                <li key={st.id} style={{ flexGrow: st.minutes }}>
                  <span className="ruler-bar" aria-hidden>
                    {Array.from({ length: st.minutes }).map((_, k) => (
                      <i key={k} />
                    ))}
                  </span>
                  <span className="ruler-n mono">{String(i + 1).padStart(2, '0')}</span>
                  <span className="ruler-t">{st.label}</span>
                  <span className="ruler-m mono">{st.minutes} min</span>
                  <span className="ruler-p">{st.produces}</span>
                </li>
              ))}
            </ol>
            <p className="ruler-axis mono" aria-hidden>
              <span>0:00</span>
              <span>30:00</span>
            </p>
          </div>
        </section>

        <section className="lp-outcomes wrap">
          <div className="lp-outcomes-copy">
            <h2>Lo que su grupo va a demostrar</h2>
            <p>
              La puntuación no premia la cantidad de componentes. Compara el comportamiento real del flujo con el resultado esperado de cada caso de prueba y separa dos capacidades que suelen confundirse.
            </p>
            <ul className="lp-out-list">
              <li><b>Eficiencia operativa.</b> Resolver el problema de negocio, con datos correctos y sin pasos ni revisiones innecesarias.</li>
              <li><b>Capacidad probatoria.</b> Poder explicar, reconstruir y demostrar después lo que ocurrió con cada caso.</li>
              <li><b>Respuesta al incidente.</b> Reconstruir una operación con lo que realmente se conservó, y mejorar el flujo sabiendo que el pasado no se recupera.</li>
            </ul>
          </div>
          <figure className="lp-quad" aria-label="Las cinco categorías del diagnóstico, con cortes en 50 y 75">
            <div className="lp-quad-grid">
              {/* Mismos cortes que el cuadrante de resultados: 50 y 75 en ambos ejes */}
              <div className="q q-doc"><b>{CATEGORY_TEXT.documentada.short}</b><span>{CATEGORY_TEXT.documentada.tagline}</span></div>
              <div className="q q-ctl"><b>{CATEGORY_TEXT.controlada.short}</b><span>{CATEGORY_TEXT.controlada.tagline}</span></div>
              <div className="q q-gob"><b>{CATEGORY_TEXT.gobernada.short}</b><span>{CATEGORY_TEXT.gobernada.tagline}</span></div>
              <div className="q q-ctl2" aria-hidden="true" />
              <div className="q q-fra"><b>{CATEGORY_TEXT.fragil.short}</b><span>{CATEGORY_TEXT.fragil.tagline}</span></div>
              <div className="q q-fun"><b>{CATEGORY_TEXT.funcional.short}</b><span>{CATEGORY_TEXT.funcional.tagline}</span></div>
              <span className="lp-cut lp-cut-x50" aria-hidden="true">50</span>
              <span className="lp-cut lp-cut-x75" aria-hidden="true">75</span>
              <span className="lp-cut lp-cut-y50" aria-hidden="true">50</span>
              <span className="lp-cut lp-cut-y75" aria-hidden="true">75</span>
            </div>
            <figcaption>
              <span className="ax-y">Capacidad probatoria</span>
              <span className="ax-x">Eficiencia operativa</span>
            </figcaption>
          </figure>
        </section>

        <section className="lp-premises">
          <div className="wrap">
            <h2>Premisas de la actividad</h2>
            <div className="lp-prem-grid">
              {PREMISES.map((p) => (
                <div key={p.family} className="lp-prem">
                  <h3>{p.family}</h3>
                  <ul>
                    {p.items.map((t) => (
                      <li key={t}>{t}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="lp-foot wrap">
        <div>
          <Logo />
          <p className="muted">Simulador pedagógico. Las capacidades de OCR, IDP y clasificación, los tiempos y los costos son simulados. Organizaciones, personas y datos son ficticios.</p>
        </div>
        <div className="lp-foot-links">
          <a href="#/fundamentos">Fundamentos y referencias</a>
          <span>
            Diseñado y creado por:{' '}
            <a href="https://www.linkedin.com/in/sergio-gomez-florez/" target="_blank" rel="noreferrer">Sergio Gómez Flórez</a>
          </span>
        </div>
      </footer>

      <GroupSetup open={open} onClose={() => setOpen(false)} preset={validPreset} />
    </div>
  );
}

function GroupSetup({ open, onClose, preset }: { open: boolean; onClose: () => void; preset: CaseId | null }) {
  const start = useSession((s) => s.startSession);
  const curName = useSession((s) => s.group?.name ?? null);
  const curCase = useSession((s) => s.caseId);
  const current = curName && curCase ? { name: curName, caseId: curCase } : null;
  const [askReplace, setAskReplace] = useState(false);
  const [exported, setExported] = useState(false);
  const [name, setName] = useState('');
  const [members, setMembers] = useState<string[]>([]);
  const [draft, setDraft] = useState('');
  const [caseId, setCaseId] = useState<CaseId | null>(preset);
  const [error, setError] = useState('');

  const addMember = () => {
    const v = draft.trim();
    if (v && !members.includes(v)) setMembers([...members, v]);
    setDraft('');
  };

  const submit = (confirmed = false) => {
    if (!name.trim()) return setError('Escribe el número o el nombre del grupo.');
    if (!caseId) return setError('Selecciona el caso asignado a tu grupo.');
    if (current && !confirmed) return setAskReplace(true);
    const extra = draft.trim() ? [draft.trim()] : [];
    start({ name: name.trim(), members: [...members, ...extra.filter((m) => !members.includes(m))] }, caseId, !!preset);
    onClose();
    navigate('/caso');
  };

  return (
    <Modal open={open} onClose={() => { setAskReplace(false); onClose(); }} title="Identifica a tu grupo" width={620}>
      <form
        className="setup"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <label className="field">
          <span>Número o nombre del grupo</span>
          <input className="input" value={name} onChange={(e) => { setName(e.target.value); setError(''); }} placeholder="Por ejemplo: Grupo 3" maxLength={60} />
        </label>
        <div className="field">
          <span>Integrantes <em className="muted">(opcional)</em></span>
          <div className="chips-input">
            {members.map((m) => (
              <span key={m} className="chip">
                {m}
                <button type="button" aria-label={`Quitar a ${m}`} onClick={() => setMembers(members.filter((x) => x !== m))}><X size={12} /></button>
              </span>
            ))}
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ',') {
                  e.preventDefault();
                  addMember();
                }
              }}
              onBlur={addMember}
              placeholder={members.length ? 'Agregar otro nombre' : 'Escribe un nombre y presiona Enter'}
              aria-label="Agregar integrante"
            />
          </div>
        </div>
        {preset ? (
          <div className="setup-assigned">
            <Users size={16} />
            <span>Caso asignado por el docente: <b><span className="mono">{preset}</span> {getScenario(preset)!.area} · {getScenario(preset)!.title}</b></span>
          </div>
        ) : (
          <fieldset className="field case-pick">
            <legend className="field-label">Caso asignado</legend>
            {SCENARIOS.map((c) => (
              <label key={c.id} className={`case-opt ${caseId === c.id ? 'is-on' : ''}`}>
                <input type="radio" name="case" value={c.id} checked={caseId === c.id} onChange={() => { setCaseId(c.id); setError(''); }} />
                <span className="case-opt-n mono">{c.id}</span>
                <span className="case-opt-t">
                  <b>{c.area}</b>
                  <span>{c.title}</span>
                </span>
              </label>
            ))}
          </fieldset>
        )}
        {error && <p className="form-error" role="alert">{error}</p>}
        {askReplace && current ? (
          <div className="setup-replace" role="alert">
            <p>Se reemplazará el avance de <b>{current.name}</b>, caso <span className="mono">{current.caseId}</span>. Ese avance solo está guardado en este navegador.</p>
            <div className="setup-actions">
              <button type="button" className="btn btn-ghost" onClick={() => setAskReplace(false)}>Cancelar</button>
              <button type="button" className="btn" onClick={() => { exportSession(); setExported(true); }}><Download size={15} /> {exported ? 'Exportado · exportar de nuevo' : 'Exportar primero'}</button>
              <button type="button" className="btn btn-primary" onClick={() => submit(true)}>Reemplazar</button>
            </div>
          </div>
        ) : (
          <div className="setup-actions">
            <button type="button" className="btn" onClick={onClose}>Cancelar</button>
            <button type="submit" className="btn btn-primary">Comenzar con el caso</button>
          </div>
        )}
        <p className="field-help">El avance se guarda solo en este navegador. Puedes exportarlo en cualquier momento desde el menú de la sesión.</p>
      </form>
    </Modal>
  );
}
