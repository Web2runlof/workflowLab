import { useEffect, type ComponentType } from 'react';
import { useRoute, navigate, queryParam } from './lib/router';
import { useSession } from './state/store';
import { Landing } from './screens/Landing';
import { Brief } from './screens/Brief';
import { Editor } from './screens/Editor';
import { Execution } from './screens/Execution';
import { Evidence } from './screens/Evidence';
import { Incident } from './screens/Incident';
import { Dashboard } from './screens/Dashboard';
import { Presentation } from './screens/Presentation';
import { Report } from './screens/Report';
import { Instructor } from './screens/Instructor';
import { References } from './screens/References';

const SESSION_ROUTES: Record<string, ComponentType> = {
  '/caso': Brief,
  '/editor': Editor,
  '/ejecucion': Execution,
  '/evidencias': Evidence,
  '/incidente': Incident,
  '/resultados': Dashboard,
  '/presentacion': Presentation,
  '/informe': Report,
};

const TITLES: Record<string, string> = {
  '/': 'FLOWLAB · Intelligent Automation Simulator',
  '/caso': 'Comprender el caso · FLOWLAB',
  '/editor': 'Editor de automatizaciones · FLOWLAB',
  '/ejecucion': 'Execution Center · FLOWLAB',
  '/evidencias': 'Evidence Center · FLOWLAB',
  '/incidente': 'Production Incident · FLOWLAB',
  '/resultados': 'Resultados · FLOWLAB',
  '/presentacion': 'Presentación · FLOWLAB',
  '/informe': 'Informe de resultados · FLOWLAB',
  '/fundamentos': 'Fundamentos y referencias · FLOWLAB',
  '/docente': 'Modo docente · FLOWLAB',
};

export default function App() {
  const path = useRoute();
  const hasSession = useSession((s) => !!s.group && !!s.caseId && !!s.flowV1);
  const instructor = queryParam('mode') === 'instructor' || path === '/docente';

  useEffect(() => {
    document.title = instructor ? TITLES['/docente'] : TITLES[path] ?? TITLES['/'];
  }, [path, instructor]);

  useEffect(() => {
    if (!instructor && SESSION_ROUTES[path] && !hasSession) navigate('/');
  }, [path, hasSession, instructor]);

  if (instructor) return <Instructor />;
  if (path === '/fundamentos') return <References />;
  const Screen = SESSION_ROUTES[path];
  if (Screen && hasSession) return <Screen />;
  return <Landing />;
}
