import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { ConsoleLocaleProvider } from '@sdkwork/enterprise-admin-pc-shell';

import App from './App';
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
    <ConsoleLocaleProvider>
      <AppErrorBoundary><App /></AppErrorBoundary>
    </ConsoleLocaleProvider>
  </StrictMode>,
);
