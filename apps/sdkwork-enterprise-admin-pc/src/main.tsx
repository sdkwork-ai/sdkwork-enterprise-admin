import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { SdkworkAppErrorBoundary } from '@sdkwork/appbase-pc-react';

import App from './App';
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
    <SdkworkAppErrorBoundary
      labels={{
        title: 'Application error',
        description: 'The administration shell hit an unexpected error. Retry to recover.',
        retry: 'Retry',
      }}
    >
      <App />
    </SdkworkAppErrorBoundary>
  </StrictMode>,
);
