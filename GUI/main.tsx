import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter';
import './Common/tokens.css';
import './Common/motion.css';
import './Common/common.css';
import './app.css';
import App from './App';

const rootEl = document.getElementById('root');
if (!rootEl) {
  throw new Error('Root element missing');
}

createRoot(rootEl).render(
  <StrictMode>
    <App />
  </StrictMode>
);
