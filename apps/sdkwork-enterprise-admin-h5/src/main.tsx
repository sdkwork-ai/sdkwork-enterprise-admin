import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { createEnterpriseAdminH5Runtime } from './bootstrap/runtime.js';
import { EnterpriseAdminH5App } from './App.js';
import './styles.css';

function requireRootElement(): HTMLElement {
  const element = document.getElementById('root');
  if (!element) {
    throw new Error('SDKWork Enterprise Admin H5 root element is missing.');
  }
  return element;
}

const root = requireRootElement();

async function start(): Promise<void> {
  try {
    const runtime = await createEnterpriseAdminH5Runtime();
    createRoot(root).render(
      <StrictMode>
        <EnterpriseAdminH5App runtime={runtime} />
      </StrictMode>,
    );
  } catch {
    createRoot(root).render(
      <main className="bootstrap-screen">
        <div className="card bootstrap-card" role="alert">
          <h1>Enterprise Admin could not start</h1>
          <p>Check the runtime configuration and your connection, then try again.</p>
          <button className="primary-button" type="button" onClick={() => window.location.reload()}>
            Retry
          </button>
        </div>
      </main>,
    );
  }
}

root.textContent = 'Loading Enterprise Admin…';
void start();
