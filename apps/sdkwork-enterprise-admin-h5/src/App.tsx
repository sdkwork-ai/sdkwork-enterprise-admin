import { SdkworkMobileAppErrorBoundary } from '@sdkwork/appbase-mobile-react';
import { EnterpriseAdminShell } from '@sdkwork/enterprise-admin-h5-shell';
import type { EnterpriseAdminH5Runtime } from './bootstrap/runtime.js';
import { brandLogoUrl } from 'virtual:oem-branding';

export function EnterpriseAdminH5App({ runtime }: { readonly runtime: EnterpriseAdminH5Runtime }) {
  return (
    <SdkworkMobileAppErrorBoundary
      labels={{
        description: "Retry the current screen. Your session remains on this device.",
        retry: "Retry",
        title: "Enterprise Admin could not continue",
      }}
      variant="page"
    >
      <EnterpriseAdminShell
        config={runtime.config}
        filesPort={runtime.filesPort}
        sessionService={runtime.sessionService}
        uploadPort={runtime.uploadPort}
        {...(brandLogoUrl === undefined ? {} : { brandLogoUrl })}
      />
    </SdkworkMobileAppErrorBoundary>
  );
}
