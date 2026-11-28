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
        title: '应用发生异常',
        description: '管理控制台遇到意外错误，请重试。如果问题持续存在，请联系企业管理员。',
        retry: '重新加载',
      }}
    >
      <App />
    </SdkworkAppErrorBoundary>
  </StrictMode>,
);
