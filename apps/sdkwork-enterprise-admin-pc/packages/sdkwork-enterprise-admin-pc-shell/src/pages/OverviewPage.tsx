import { UnavailablePage } from '../components/UnavailablePage.js';
import { useConsoleLocale } from '../components/ConsoleLocaleContext.js';
import { localizeResolvedConsoleNavigation } from '../navigation.js';

export function OverviewPage() {
  const { locale } = useConsoleLocale();
  const navigation = localizeResolvedConsoleNavigation('overview', locale);
  return <UnavailablePage title={navigation.item.label} description={navigation.item.description} />;
}
