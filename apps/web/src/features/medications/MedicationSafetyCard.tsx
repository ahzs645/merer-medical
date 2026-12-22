import {
  ChevronRightIcon,
  ExclamationTriangleIcon,
} from '@heroicons/react/24/outline';
import { type ReactNode, useState } from 'react';
import { Link } from 'react-router-dom';

import { Routes as AppRoutes } from '../../Routes';
import { useInterfaceLanguage } from '../../app/providers/InterfaceLanguageProvider';
import { FormSheet } from '../../shared/components/FormSheet';
import { buildAddRecordPath } from '../manual-entry/addRecordPath';
import {
  AllergyCheckDetails,
  comparedAnything,
  Names,
} from './allergyCheck/AllergyCheckDetails';
import type { currentAllergies } from './allergyCheck/currentAllergies';
import type { AllergyCheckState } from './allergyCheck/useAllergyCheck';
import type { useMedicationInteractions } from './hooks/useMedicationInteractions';
import { InteractionDetails } from './interactions/InteractionDetails';

const ADD_ALLERGY_PATH = buildAddRecordPath({
  type: 'allergyintolerance',
  returnTo: AppRoutes.Medications,
});

/** Names shown on a row before the rest become a number. */
const NAMES_SHOWN = 3;

/**
 * What to know before reading the list: the allergies, and what the two checks
 * say about them. One line each; the reasons are a tap away in a sheet.
 *
 * It used to be three boxes of explanation, which put the first medication
 * below the fold of a phone. What a row may not leave out is that something
 * came up, that something was not checked, or that nothing was.
 */
export function MedicationSafetyCard({
  allergies,
  negationCount,
  allergyCheck,
  interactions,
}: ReturnType<typeof currentAllergies> & {
  allergyCheck: AllergyCheckState;
  interactions: ReturnType<typeof useMedicationInteractions>;
}) {
  const { t } = useInterfaceLanguage();

  return (
    <section
      aria-label={t('Allergies and safety checks')}
      className="divide-y divide-gray-200 overflow-hidden rounded-md bg-white shadow-sm ring-1 ring-gray-200"
    >
      <Row>
        <span className="font-semibold text-gray-900">{t('Allergies')}: </span>
        {allergies.length > 0 ? (
          allergies.map((allergy, index) => (
            <span key={allergy.id}>
              {index > 0 && ' · '}
              <bdi className="font-medium text-gray-900">{allergy.name}</bdi>
              {allergy.reaction && (
                <>
                  {' '}
                  <bdi>({allergy.reaction})</bdi>
                </>
              )}
            </span>
          ))
        ) : negationCount > 0 ? (
          t('your records say you have none.')
        ) : (
          <>
            {t('none recorded, so your medications are not checked.')}{' '}
            <RowLink to={ADD_ALLERGY_PATH}>{t('Add an allergy')}</RowLink>
          </>
        )}
      </Row>
      {allergies.length > 0 && <AllergyCheckRow check={allergyCheck} />}
      <InteractionsRow {...interactions} />
    </section>
  );
}

function AllergyCheckRow({ check }: { check: AllergyCheckState }) {
  const { t } = useInterfaceLanguage();
  const { status, result, data, retry } = check;

  if (status === 'loading') {
    return <Row>{t('Checking your medications against your allergies…')}</Row>;
  }
  if (status === 'error' || !result || !data) {
    return (
      <Row>
        <span className="text-red-700">
          {t(
            'The allergy check could not load, so your medications were not checked against your allergies.',
          )}
        </span>{' '}
        <button
          type="button"
          onClick={retry}
          className="text-primary-700 font-semibold underline underline-offset-2"
        >
          {t('Try again')}
        </button>
      </Row>
    );
  }

  const { findings } = result;
  const notChecked = [
    ...result.allergiesNotChecked,
    ...result.medicationsNotChecked,
  ];
  if (
    result.medicationsChecked.length + result.medicationsNotChecked.length ===
    0
  )
    return null;

  return (
    <SheetRow
      title={t('Allergy check')}
      warning={findings.length > 0}
      details={<AllergyCheckDetails result={result} data={data} />}
    >
      {findings.length > 0 ? (
        <>
          <span className="block font-semibold text-gray-900">
            {t('May not go with your allergies')}
          </span>
          <ShortList
            names={findings.map(({ medication }) => medication.name)}
          />
        </>
      ) : comparedAnything(result) ? (
        <span className="block">{t('No allergy match found')}</span>
      ) : (
        <span className="block">
          {t('Your medications could not be checked against your allergies')}
        </span>
      )}
      <NotCheckedLine names={notChecked} />
    </SheetRow>
  );
}

function InteractionsRow({
  bundleStatus,
  enabled,
  error,
  interactions,
  status,
  unchecked,
}: ReturnType<typeof useMedicationInteractions>) {
  const { t } = useInterfaceLanguage();
  const settings = `${AppRoutes.Settings}#medication-interactions`;

  // Silence here read as "checked, and nothing found".
  if (!enabled) {
    return (
      <Row>
        {t('Not checked for interactions with each other.')}{' '}
        <RowLink to={settings}>{t('Turn on')}</RowLink>
      </Row>
    );
  }
  if (status === 'error') {
    return (
      <Row>
        <span className="text-red-700">
          {t('The interaction check failed, so nothing was checked.')} {error}
        </span>
      </Row>
    );
  }
  if (status === 'loading' || status === 'idle') {
    return <Row>{t('Checking your medications…')}</Row>;
  }
  if (!bundleStatus.installed) {
    return (
      <Row>
        {t(
          'Interaction checks are on, but the interaction list is not loaded, so nothing was checked.',
        )}{' '}
        <RowLink to={settings}>{t('Load it in Settings')}</RowLink>
      </Row>
    );
  }

  return (
    <SheetRow
      title={t('Medication interactions')}
      warning={interactions.length > 0}
      details={
        <InteractionDetails
          interactions={interactions}
          unchecked={unchecked}
          updatedAt={bundleStatus.updatedAt}
        />
      }
    >
      {interactions.length > 0 ? (
        <>
          <span className="block font-semibold text-gray-900">
            {t('May not go together')}
          </span>
          <ShortList
            names={interactions.map(({ medications, drugs }) =>
              (medications ?? drugs).join(' + '),
            )}
          />
        </>
      ) : (
        <span className="block">{t('No interactions found')}</span>
      )}
      <NotCheckedLine names={unchecked} />
    </SheetRow>
  );
}

const ROW_CLASS = 'px-4 py-3 text-sm text-gray-700';

function Row({ children }: { children: ReactNode }) {
  return <p className={`${ROW_CLASS} break-words`}>{children}</p>;
}

function RowLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link
      to={to}
      className="text-primary-700 font-semibold underline underline-offset-2"
    >
      {children}
    </Link>
  );
}

/** The whole row is the button: a bigger target than a "Details" link. */
function SheetRow({
  title,
  warning,
  details,
  children,
}: {
  title: string;
  warning: boolean;
  details: ReactNode;
  children: ReactNode;
}) {
  const { t } = useInterfaceLanguage();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        className={`${ROW_CLASS} focus-visible:ring-primary-500 flex w-full items-center gap-3 text-start focus:outline-none focus-visible:ring-2 focus-visible:ring-inset ${
          warning ? 'bg-amber-50 hover:bg-amber-100' : 'hover:bg-gray-50'
        }`}
      >
        {warning && (
          <ExclamationTriangleIcon
            aria-hidden="true"
            className="h-6 w-6 shrink-0 text-amber-700"
          />
        )}
        <span className="min-w-0 flex-1 break-words">{children}</span>
        <span className="text-primary-700 inline-flex shrink-0 items-center gap-0.5 font-semibold">
          {t(warning ? 'See why' : 'Details')}
          <ChevronRightIcon
            aria-hidden="true"
            className="h-4 w-4 rtl:rotate-180"
          />
        </span>
      </button>
      <FormSheet
        open={open}
        title={title}
        onRequestClose={() => setOpen(false)}
        closeLabel={t('Close')}
        narrow
      >
        {details}
      </FormSheet>
    </>
  );
}

/** One name a line: "250 mg" wrapping onto the next one read as a third. */
function ShortList({ names }: { names: string[] }) {
  const { t } = useInterfaceLanguage();
  const rest = names.length - NAMES_SHOWN;
  return (
    <>
      {names.slice(0, NAMES_SHOWN).map((name) => (
        <span key={name} className="block text-gray-900">
          <bdi>{name}</bdi>
        </span>
      ))}
      {rest > 0 && (
        <span className="block text-gray-900">
          {t('{count} more').replace('{count}', `${rest}`)}
        </span>
      )}
    </>
  );
}

function NotCheckedLine({ names }: { names: string[] }) {
  const { t } = useInterfaceLanguage();
  if (names.length === 0) return null;
  return (
    <span className="mt-0.5 block text-gray-600">
      {t('Could not check:')}{' '}
      <Names names={names.slice(0, NAMES_SHOWN)} separator=", " />
      {names.length > NAMES_SHOWN &&
        `, ${t('{count} more').replace('{count}', `${names.length - NAMES_SHOWN}`)}`}
    </span>
  );
}
