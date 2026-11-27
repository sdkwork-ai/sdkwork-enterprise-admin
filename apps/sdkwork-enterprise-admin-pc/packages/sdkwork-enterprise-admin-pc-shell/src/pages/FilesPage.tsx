import type { DriveUploadPort } from '@sdkwork/enterprise-admin-pc-core';
import { DriveUploadPanel } from '../components/DriveUploadPanel';

export function FilesPage({ uploadPort }: { readonly uploadPort: DriveUploadPort | null }) {
  return (
    <div className="ea-page-stack">
      <section className="ea-page-intro">
        <p className="ea-eyebrow">Content operations</p>
        <h2>Drive-backed files</h2>
        <p>
          Use this surface to verify the canonical upload path. The panel delegates all transfer
          work to the Drive uploader and keeps storage details out of the UI.
        </p>
      </section>
      <DriveUploadPanel uploadPort={uploadPort} />
      <section className="ea-panel ea-panel-muted">
        <div>
          <p className="ea-eyebrow">Integration contract</p>
          <h3>Stable application resource context</h3>
          <p>
            Every upload supplies a stable resource type and resource id. Scene and source values
            provide additional ownership and cleanup context without hard-coding storage paths.
          </p>
        </div>
        <div className="ea-architecture-tags">
          <span>enterprise_admin_attachment</span>
          <span>sdkwork-enterprise-admin-pc</span>
        </div>
      </section>
    </div>
  );
}
