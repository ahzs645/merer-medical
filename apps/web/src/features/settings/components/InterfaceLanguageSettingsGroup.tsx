import { interfaceLanguages } from '../../../app/i18n/translations';
import { useInterfaceLanguage } from '../../../app/providers/InterfaceLanguageProvider';
import { StylizedSelect } from '../../../shared/components/StylizedSelect';
import { SettingsSection } from './SettingsSection';

export function InterfaceLanguageSettingsGroup() {
  const { language, setLanguage, t } = useInterfaceLanguage();

  return (
    <SettingsSection id="interface-language" title={t('Language')}>
      <label>
        <span className="sr-only">{t('Display language')}</span>
        <StylizedSelect
          value={language}
          onChange={(value) => setLanguage(value === 'ar' ? 'ar' : 'en')}
          className="max-w-xs"
          options={interfaceLanguages.map((item) => ({
            value: item.code,
            label: `${item.nativeLabel} (${item.label})`,
          }))}
        />
      </label>
    </SettingsSection>
  );
}
