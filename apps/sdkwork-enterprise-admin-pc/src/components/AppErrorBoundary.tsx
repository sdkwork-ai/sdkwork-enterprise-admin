import {
  Component,
  useCallback,
  useEffect,
  useState,
  type ComponentType,
  type ErrorInfo,
  type ReactNode,
} from 'react';
import type {
  SdkworkAppErrorPageLabels,
  SdkworkAppErrorPageProps,
} from '@sdkwork/appbase-pc-react';
import { useConsoleLocale } from '@sdkwork/enterprise-admin-pc-shell/providers';
import { appErrorBoundaryZhCn } from '../i18n/zh-CN/enterprise/app/error-boundary.js';
import { appErrorBoundaryEnUs } from '../i18n/en-US/enterprise/app/error-boundary.js';

/**
 * The Appbase error page is the selected error-recovery UI, but it lives in
 * the Appbase barrel alongside base-data pickers and country/currency tables.
 * Loading that barrel on every boot would put the whole Appbase runtime into
 * the first-screen graph, so it is fetched only after an error actually
 * occurs. The inline fallback below is the immediate accessible paint while
 * that isolated chunk is requested.
 */
type AppErrorPageComponent = ComponentType<SdkworkAppErrorPageProps>;

function loadAppErrorPage(): Promise<AppErrorPageComponent> {
  return import('@sdkwork/appbase-pc-react').then((module) => module.SdkworkAppErrorPage);
}

const fallbackStyle = {
  alignItems: 'center',
  display: 'flex',
  flexDirection: 'column',
  fontFamily: 'system-ui, sans-serif',
  gap: '0.75rem',
  justifyContent: 'center',
  minHeight: '100dvh',
  padding: '2rem',
  textAlign: 'center',
} as const;

function ImmediateErrorFallback({
  labels,
  onRetry,
}: {
  readonly labels: SdkworkAppErrorPageLabels;
  readonly onRetry: () => void;
}) {
  return (
    <main role="alert" style={fallbackStyle}>
      <h1>{labels.title}</h1>
      <p>{labels.description}</p>
      <button onClick={onRetry} type="button">{labels.retry}</button>
    </main>
  );
}

function AppErrorPageFallback({
  labels,
  onRetry,
}: {
  readonly labels: SdkworkAppErrorPageLabels;
  readonly onRetry: () => void;
}) {
  const [ErrorPage, setErrorPage] = useState<AppErrorPageComponent | null>(null);
  const handleRetry = useCallback(() => onRetry(), [onRetry]);

  useEffect(() => {
    let active = true;
    void loadAppErrorPage().then((component) => {
      if (active) setErrorPage(() => component);
    }).catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  if (ErrorPage === null) {
    return <ImmediateErrorFallback labels={labels} onRetry={handleRetry} />;
  }
  return <ErrorPage labels={labels} onRetry={handleRetry} />;
}

interface AppErrorBoundaryProps {
  readonly children: ReactNode;
}

interface AppErrorBoundaryState {
  readonly hasError: boolean;
}

export class AppErrorBoundary extends Component<AppErrorBoundaryProps, AppErrorBoundaryState> {
  override state: AppErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): AppErrorBoundaryState {
    return { hasError: true };
  }

  override componentDidCatch(error: unknown, errorInfo: ErrorInfo): void {
    console.error('[enterprise-admin] Uncaught application error', error, errorInfo);
  }

  private readonly handleRetry = (): void => {
    this.setState({ hasError: false });
  };

  override render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }
    return <LocalizedAppErrorPage onRetry={this.handleRetry} />;
  }
}

function LocalizedAppErrorPage({ onRetry }: { readonly onRetry: () => void }) {
  const { locale } = useConsoleLocale();
  const labels = locale === 'zh-CN' ? appErrorBoundaryZhCn : appErrorBoundaryEnUs;
  return <AppErrorPageFallback labels={labels} onRetry={onRetry} />;
}
