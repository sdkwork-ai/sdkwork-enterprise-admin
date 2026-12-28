/**
 * Theme owner for OS color-scheme observation.
 *
 * THEME_DARKMODE_SPEC.md section 6 / section 9: OS preference is read only in
 * the platform theme owner module; hooks and components consume the resolved
 * mode through this module instead of calling `matchMedia` themselves.
 */

export function readSystemDarkMode(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-color-scheme: dark)').matches
    : false;
}

export function subscribeSystemDarkMode(onChange: (systemDark: boolean) => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return () => undefined;
  }
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  const handleChange = (event: MediaQueryListEvent): void => {
    onChange(event.matches);
  };
  media.addEventListener('change', handleChange);
  return () => {
    media.removeEventListener('change', handleChange);
  };
}
