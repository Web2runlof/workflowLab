import { useState } from 'react';
import { KeyRound } from 'lucide-react';
import { Logo } from '../components/ui';
import { baseUrl } from '../lib/router';
import { checkInstructorKey, unlockInstructor } from '../lib/instructorKey';

/** Pantalla de clave del modo docente. La clave se recuerda solo durante esta pestaña. */
export function InstructorGate({ onUnlock }: { onUnlock: () => void }) {
  const [key, setKey] = useState('');
  const [error, setError] = useState('');
  return (
    <div className="instr-gate">
      <Logo />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (checkInstructorKey(key)) {
            unlockInstructor();
            onUnlock();
          } else {
            setError('La clave no es correcta. Revísela e intente de nuevo.');
          }
        }}
      >
        <KeyRound size={22} aria-hidden />
        <h1>Modo docente</h1>
        <p>Escriba la clave del docente para ver los escenarios, las soluciones y los resultados de los grupos.</p>
        <label className="field">
          <span>Clave</span>
          <input className="input" type="password" autoComplete="off" value={key} onChange={(e) => { setKey(e.target.value); setError(''); }} autoFocus />
        </label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="instr-gate-actions">
          <a className="btn btn-ghost" href={baseUrl()}>Ir a la vista de estudiantes</a>
          <button type="submit" className="btn btn-primary" disabled={!key.trim()}>Entrar</button>
        </div>
      </form>
    </div>
  );
}
