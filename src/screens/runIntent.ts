/** Intención de ejecución pasada del editor al Execution Center (no se persiste). */
let pending: { all: boolean; item?: string } | null = null;

export function setPendingRun(p: { all: boolean; item?: string }) {
  pending = p;
}

export function takePendingRun() {
  const p = pending;
  pending = null;
  return p;
}
