import './themeInit';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { ConsoleLocaleProvider, ConsoleThemeProvider } from '@sdkwork/enterprise-admin-pc-shell/providers';

import App from './App';
import './index.css';
import { AppErrorBoundary } from './components/AppErrorBoundary.js';
import { describeRuntime, readAppRuntimeEnvironment } from './appbase/runtime';

const container = document.getElementById('root');
if (container === null) {
  throw new Error('Application root element #root is missing.');
}

const runtime = readAppRuntimeEnvironment();
if (import.meta.env.DEV) {
  console.info(`[sdkwork] ${describeRuntime(runtime)}`);
}

createRoot(container).render(
  <StrictMode>
    <BrowserRouter>
      <ConsoleLocaleProvider>
        <ConsoleThemeProvider>
          <AppErrorBoundary><App /></AppErrorBoundary>
        </ConsoleThemeProvider>
      </ConsoleLocaleProvider>
    </BrowserRouter>
  </StrictMode>,
);
