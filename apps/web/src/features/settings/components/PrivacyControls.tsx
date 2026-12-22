import { Switch } from '@headlessui/react';
import { type ReactNode } from 'react';
import { Link } from 'react-router-dom';

import { useInterfaceLanguage } from '../../../app/providers/InterfaceLanguageProvider';
import { useLocalConfig } from '../../../app/providers/LocalConfigProvider';
import { useRxDb } from '../../../app/providers/RxDbProvider';
import {
  useRawUserPreferences,
  useUserPreferences,
} from '../../../app/providers/UserPreferencesProvider';
import { useUser } from '../../../app/providers/UserProvider';
import { Routes } from '../../../Routes';
import { classNames } from '../../../shared/utils/StyleUtils';
import uuid4 from '../../../shared/utils/UUIDUtils';
import { useConnectionCards } from '../../connections/hooks/useConnectionCards';

const LOCAL_SOURCES = new Set<string>(['manual', 'freestyle_libre']);

/**
 * Where the records go, in one sentence, and then one row for each thing that
 * can send them somewhere. Each setting is here once: the proxy used to have
 * both a card with a button and a switch further down.
 */
export function PrivacyControls({
  onTogglePassword,
}: {
  onTogglePassword: () => void;
}) {
  const { t } = useInterfaceLanguage();
  const db = useRxDb();
  const user = useUser();
  const userPreferences = useUserPreferences();
  const rawUserPreferences = useRawUserPreferences();
  const localConfig = useLocalConfig();

  const useProxy = !!userPreferences?.use_proxy;
  const cloudAiEnabled =
    !!localConfig.experimental__use_openai_rag &&
    localConfig.experimental__ai_provider === 'openai';
  const nameLookupEnabled =
    !!localConfig.medication_interactions_enabled &&
    !!localConfig.medication_name_lookup_enabled;
  const lookupsEnabled =
    nameLookupEnabled || !!localConfig.terminology_remote_enabled;
  // Records typed here and files imported here also have a "connection"; only
  // the ones with somewhere to sync from count as portals.
  const portalCount = (useConnectionCards() ?? []).filter(
    (connection) => !LOCAL_SOURCES.has(connection.get('source')),
  ).length;

  const sending = [
    portalCount > 0 && t('Health portals'),
    cloudAiEnabled && t('Cloud AI'),
    lookupsEnabled && t('Online name lookups'),
  ].filter(Boolean);

  const setProxy = (value: boolean) => {
    if (rawUserPreferences) {
      rawUserPreferences.update({ $set: { use_proxy: value } });
    } else if (db && user?.id) {
      db.user_preferences.insert({
        id: uuid4(),
        user_id: user.id,
        use_proxy: value,
      });
    }
  };

  return (
    <>
      <p
        role="status"
        className={classNames(
          'rounded-md px-3 py-2 text-sm font-medium',
          sending.length > 0
            ? 'bg-amber-50 text-amber-900'
            : 'bg-gray-50 text-gray-900',
        )}
      >
        {sending.length > 0
          ? t('This app connects to other servers for: {list}').replace(
              '{list}',
              sending.join(', '),
            )
          : t('Your records stay on this device.')}
      </p>
      <ul className="mt-1 divide-y divide-gray-100">
        <SwitchRow
          id="encrypt_database"
          label={t('Password protection')}
          description={t(
            'Encrypts your records and asks for a password to open them.',
          )}
          checked={localConfig.use_encrypted_database}
          onChange={onTogglePassword}
        />
        <SwitchRow
          id="use_proxy"
          label={t('Sync portals through a proxy')}
          description={
            <>
              {t(
                'Some portals need it. The proxy can see all of your health data, so use it only if you trust who runs this app.',
              )}
              {useProxy && portalCount === 0
                ? ` ${t('Not in use: no portal is connected.')}`
                : null}
            </>
          }
          checked={useProxy}
          onChange={() => setProxy(!useProxy)}
        />
        <LinkRow
          to={`${Routes.Settings}#experimental`}
          label={t('Cloud AI')}
          description={
            cloudAiEnabled
              ? t(
                  'Medical information may be sent to OpenAI. A local model (Ollama) keeps it on this device.',
                )
              : t('When on, medical information may be sent to OpenAI.')
          }
          on={cloudAiEnabled}
        />
        <LinkRow
          to={`${Routes.Settings}#${
            nameLookupEnabled || !lookupsEnabled
              ? 'medication-interactions'
              : 'terminology'
          }`}
          label={t('Online name lookups')}
          description={t(
            'When on, sends medication names or search terms to a lookup service.',
          )}
          on={lookupsEnabled}
        />
      </ul>
    </>
  );
}

function SwitchRow({
  id,
  label,
  description,
  checked,
  onChange,
}: {
  id: string;
  label: string;
  description: ReactNode;
  checked: boolean;
  onChange: () => void;
}) {
  return (
    <Switch.Group
      id={id}
      as="li"
      className="flex items-center justify-between gap-4 py-3"
    >
      <div className="min-w-0">
        <Switch.Label
          as="h3"
          className="text-sm font-semibold text-gray-900"
          passive
        >
          {label}
        </Switch.Label>
        <Switch.Description className="text-sm text-gray-600">
          {description}
        </Switch.Description>
      </div>
      <Switch
        checked={checked}
        onChange={onChange}
        className={classNames(
          checked ? 'bg-primary-500' : 'bg-gray-200',
          "focus:ring-primary-500 relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out after:absolute after:-inset-2 after:content-[''] focus:outline-none focus:ring-2 focus:ring-offset-2",
        )}
      >
        <span
          aria-hidden="true"
          className={classNames(
            checked ? 'translate-x-5 rtl:-translate-x-5' : 'translate-x-0',
            'inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out',
          )}
        />
      </Switch>
    </Switch.Group>
  );
}

function LinkRow({
  to,
  label,
  description,
  on,
}: {
  to: string;
  label: string;
  description: string;
  on: boolean;
}) {
  const { t } = useInterfaceLanguage();
  return (
    <li className="flex items-center justify-between gap-4 py-3">
      <div className="min-w-0">
        <h3 className="text-sm font-semibold text-gray-900">
          {label}{' '}
          <span
            className={classNames(
              'ms-1 rounded-full px-2 py-0.5 text-xs',
              on ? 'bg-amber-100 text-amber-900' : 'bg-gray-100 text-gray-700',
            )}
          >
            {on ? t('On') : t('Off')}
          </span>
        </h3>
        <p className="text-sm text-gray-600">{description}</p>
      </div>
      <Link
        to={to}
        aria-label={`${t('Change')}: ${label}`}
        className="text-primary-700 -me-2 inline-flex min-h-9 flex-shrink-0 items-center rounded-md px-2 text-sm font-semibold hover:bg-gray-50"
      >
        {t('Change')}
      </Link>
    </li>
  );
}
