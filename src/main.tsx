import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/manrope';
import '@fontsource-variable/geist-mono';
import '@xyflow/react/dist/style.css';
import './styles/base.css';
import './styles/app.css';
import './styles/landing.css';
import './styles/screens.css';
import './styles/editor.css';
import './styles/execution.css';
import './styles/evidence.css';
import './styles/incident.css';
import './styles/results.css';
import App from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
