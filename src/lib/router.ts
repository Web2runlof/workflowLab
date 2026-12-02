import { useEffect, useState } from 'react';

/** Enrutador mínimo por hash: compatible con GitHub Pages sin configuración de servidor. */
export function currentPath(): string {
  const h = window.location.hash.replace(/^#/, '');
  return h || '/';
}

export function navigate(path: string) {
  if (currentPath() === path) return;
  window.location.hash = path;
  window.scrollTo({ top: 0 });
}

export function useRoute(): string {
  const [path, setPath] = useState(currentPath());
  useEffect(() => {
    const on = () => setPath(currentPath());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return path;
}

export function queryParam(name: string): string | null {
  return new URLSearchParams(window.location.search).get(name);
}

export function baseUrl(): string {
  return window.location.origin + window.location.pathname;
}

export function assignmentLink(caseId: string) {
  return `${baseUrl()}?case=${caseId}`;
}
