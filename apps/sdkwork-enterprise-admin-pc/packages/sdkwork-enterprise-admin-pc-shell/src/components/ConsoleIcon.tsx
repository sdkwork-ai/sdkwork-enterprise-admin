import type { ConsoleIconId } from '@sdkwork/enterprise-admin-pc-core';

interface ConsoleIconProps {
  readonly id: ConsoleIconId;
  readonly filled?: boolean;
  readonly size?: number;
}

export function ConsoleIcon({ id, filled = false, size = 18 }: ConsoleIconProps) {
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: filled ? 'currentColor' : 'none',
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
    focusable: false,
  };

  switch (id) {
    case 'overview':
      return <svg {...common}>{filled ? <path d="M3 3h8v8H3zm10 0h8v5h-8zM3 13h8v8H3zm10-3h8v11h-8z" /> : <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="5" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="12" width="7" height="9" rx="1.5" /></>}</svg>;
    case 'accounts':
      return <svg {...common}>{filled ? <><circle cx="9" cy="8" r="4" /><path d="M2 21v-2a6 6 0 0 1 12 0v2zm13-12a4 4 0 0 1 0 8h-1v-2h1a2 2 0 0 0 0-4h1zm2 10v-2a5 5 0 0 0-2-4h3a4 4 0 0 1 4 4v2z" /></> : <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20v-1.5a5.5 5.5 0 0 1 11 0V20M16 5.2a3.5 3.5 0 0 1 0 6.6M18 14a5 5 0 0 1 3.5 4.8V20" /></>}</svg>;
    case 'roles':
      return <svg {...common}>{filled ? <path d="M12 2 4 5v6c0 5 3.4 9.2 8 11 4.6-1.8 8-6 8-11V5zm-1.2 14.2-3.4-3.4 1.4-1.4 2 2 4.6-4.6 1.4 1.4z" /> : <><path d="M12 2 4 5v6c0 5 3.4 9.2 8 11 4.6-1.8 8-6 8-11V5z" /><path d="m8.5 12 2.3 2.3 4.8-4.8" /></>}</svg>;
    case 'seats':
      return <svg {...common}>{filled ? <path d="M5 3h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-5v4h3v2H7v-2h3v-4H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" /> : <><rect x="3" y="3" width="18" height="12" rx="2" /><path d="M8 21h8m-4-4v4" /></>}</svg>;
    case 'ai-resources':
      return <svg {...common}>{filled ? <path d="m12 2 2.4 6.6L21 11l-6.6 2.4L12 20l-2.4-6.6L3 11l6.6-2.4zM19 17l.9 2.1L22 20l-2.1.9L19 23l-.9-2.1L16 20l2.1-.9z" /> : <><path d="m12 3 2.3 6.7L21 12l-6.7 2.3L12 21l-2.3-6.7L3 12l6.7-2.3z" /><path d="m19 2 .8 2.2L22 5l-2.2.8L19 8l-.8-2.2L16 5l2.2-.8z" /></>}</svg>;
    case 'agents':
      return <svg {...common}>{filled ? <><rect x="4" y="6" width="16" height="14" rx="4" /><path d="M12 2v4M9 2h6M1 11v5m22-5v5" /><circle cx="9" cy="12" r="1" /><circle cx="15" cy="12" r="1" /><path d="M9 16h6" /></> : <><rect x="4" y="6" width="16" height="14" rx="4" /><path d="M12 2v4M9 2h6M1 11v5m22-5v5M9 12h.01M15 12h.01M9 16h6" /></>}</svg>;
    case 'observability':
      return <svg {...common}>{filled ? <path d="M2 13h5l3-9 4 16 3-9h5v2h-3.7l-2 6-4-16-3 9H7v-2H2z" /> : <path d="M2 13h5l3-9 4 16 3-9h5M2 17h3m14-8h3" />}</svg>;
    case 'client-config':
      return <svg {...common}>{filled ? <><rect x="3" y="3" width="18" height="18" rx="3" /><path d="M9 3v18M3 8h18" /></> : <><rect x="3" y="3" width="18" height="18" rx="3" /><path d="M9 3v18M3 8h18" /></>}</svg>;
    case 'client-download':
      return <svg {...common}>{filled ? <path d="M11 2h2v10.2l3.6-3.6L18 10l-6 6-6-6 1.4-1.4 3.6 3.6zM4 16h2v4h12v-4h2v6H4z" /> : <><path d="M12 3v12m-4-4 4 4 4-4M4 16v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4" /></>}</svg>;
    case 'subscription':
      return <svg {...common}>{filled ? <path d="M3 5h18v14H3zm3 3v8h12V8zm2 2h5v4H8z" /> : <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 10h18M7 15h4" /></>}</svg>;
    case 'analytics':
      return <svg {...common}>{filled ? <path d="M4 20V10h4v10zm6 0V4h4v16zm6 0v-7h4v7z" /> : <><path d="M4 20V10h4v10zm6 0V4h4v16zm6 0v-7h4v7z" /><path d="M2 20h20" /></>}</svg>;
    case 'logs':
      return <svg {...common}>{filled ? <path d="M5 2h14v20H5zm3 4h8v2H8zm0 4h8v2H8zm0 4h5v2H8z" /> : <><path d="M5 2h14v20H5z" /><path d="M8 6h8M8 10h8M8 14h5" /></>}</svg>;
    case 'security':
      return <svg {...common}>{filled ? <><rect x="4" y="10" width="16" height="11" rx="2" /><path d="M7 10V7a5 5 0 0 1 10 0v3zm5 4v3" /></> : <><rect x="4" y="10" width="16" height="11" rx="2" /><path d="M7 10V7a5 5 0 0 1 10 0v3M12 14v3" /></>}</svg>;
    case 'settings':
      return <svg {...common}>{filled ? <path d="m10 2-.6 2.4-2 .9L5 4.6 2.6 8.7l1.7 1.8v2L2.6 14.3 5 18.4l2.4-.7 2 .9L10 21h4l.6-2.4 2-.9 2.4.7 2.4-4.1-1.7-1.8v-2l1.7-1.8L19 4.6l-2.4.7-2-.9L14 2zm2 6a4 4 0 1 1 0 8 4 4 0 0 1 0-8z" /> : <><path d="m10 2-.6 2.4-2 .9L5 4.6 2.6 8.7l1.7 1.8v2L2.6 14.3 5 18.4l2.4-.7 2 .9L10 21h4l.6-2.4 2-.9 2.4.7 2.4-4.1-1.7-1.8v-2l1.7-1.8L19 4.6l-2.4.7-2-.9L14 2z" /><circle cx="12" cy="12" r="3" /></>}</svg>;
    case 'open-platform':
      return <svg {...common}>{filled ? <path d="m8 8-5 4 5 4V8zm8 0 5 4-5 4V8zm-3-5-2 18" /> : <><path d="m8 8-5 4 5 4V8zm8 0 5 4-5 4V8zm-3-5-2 18" /></>}</svg>;
    case 'development':
      return <svg {...common}>{filled ? <path d="M3 5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zm3 3 3 4-3 4h2.4l3-4-3-4zm6 0 3 4-3 4h2.4l3-4-3-4z" /> : <><rect x="3" y="3" width="18" height="18" rx="3" /><path d="m8 8 3 4-3 4m5 0h4" /></>}</svg>;
    case 'orders':
      return <svg {...common}>{filled ? <path d="M5 2h14v20l-3-2-4 2-4-2-3 2zm2 4h10v2H7zm0 4h10v2H7zm0 4h6v2H7z" /> : <><path d="M5 2h14v20l-3-2-4 2-4-2-3 2z" /><path d="M8 6h8M8 10h8M8 14h5" /></>}</svg>;
  }
}
