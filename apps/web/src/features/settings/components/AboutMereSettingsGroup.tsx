import { useInterfaceLanguage } from '../../../app/providers/InterfaceLanguageProvider';
import { SettingsSection } from './SettingsSection';

export function AboutMereSettingsGroup() {
  const { t } = useInterfaceLanguage();

  return (
    <SettingsSection id="about-mere" title={t('About Mere')}>
      <div className="flex flex-col gap-1">
        <div className="text-sm text-gray-800">
          {t('Version')} {MERE_APP_VERSION}
        </div>
        <div className="flex flex-wrap gap-x-4 text-sm">
          {(
            [
              ['https://github.com/cfu288/mere-medical', 'Source code'],
              ['mailto:cfu288@meremedical.co', 'Send an email'],
              [
                'https://github.com/cfu288/mere-medical/issues/new',
                'Report a problem',
              ],
            ] as const
          ).map(([href, label]) => (
            <a
              key={href}
              className="text-primary-600 hover:text-primary-900 inline-flex min-h-9 items-center hover:underline"
              href={href}
            >
              {t(label)}
            </a>
          ))}
        </div>
        <div className="text-sm text-gray-800">
          {t('Made with')}
          <span className="px-1 text-red-600" role="img" aria-label="love">
            ❤️
          </span>
          by{' '}
          <a
            className="text-primary-500 hover:text-primary-900 hover:underline"
            href="https://www.cfu288.com"
          >
            Chris Fu
          </a>
        </div>
      </div>
    </SettingsSection>
  );
}
