import { fnv } from '../engine/simulate';

/**
 * Clave del modo docente. Es solo DISUASIVA: la aplicación es estática y todos los datos
 * (incluidas las soluciones) viajan en el paquete que descarga el navegador.
 * Se guarda la huella de la clave, no la clave. Para cambiarla, compile con
 * VITE_INSTRUCTOR_KEY=<nueva clave> npm run build.
 */
const DEFAULT_KEY_HASH = 0xfa65900b;
const STORAGE = 'flowlab.instructor.ok';

const envKey = (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_INSTRUCTOR_KEY;
const KEY_HASH = envKey ? fnv(envKey.trim()) : DEFAULT_KEY_HASH;

export function checkInstructorKey(k: string | null | undefined): boolean {
  return !!k && fnv(k.trim()) === KEY_HASH;
}

export function instructorUnlocked(): boolean {
  try {
    return sessionStorage.getItem(STORAGE) === '1';
  } catch {
    return false;
  }
}

export function unlockInstructor() {
  try {
    sessionStorage.setItem(STORAGE, '1');
  } catch {
    /* sin almacenamiento: la clave se pedirá de nuevo */
  }
}

export function lockInstructor() {
  try {
    sessionStorage.removeItem(STORAGE);
  } catch {
    /* nada */
  }
}
