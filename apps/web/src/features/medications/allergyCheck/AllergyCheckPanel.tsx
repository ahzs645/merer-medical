import {
  ChevronDownIcon,
  ExclamationTriangleIcon,
  ShieldCheckIcon,
} from '@heroicons/react/24/outline';
import type { ReactNode } from 'react';

import { useInterfaceLanguage } from '../../../app/providers/InterfaceLanguageProvider';
import { Badge, type BadgeTone } from '../../../shared/components/Badge';
import { safeFormatDate } from '../../../shared/utils/dateFormatters';
import { fillTemplate } from '../../../shared/utils/fillTemplate';
import type { AllergyMatch, AllergyToCheck } from './checkAllergies';
import type { DrugAllergyData, LabelStatement } from './drugAllergyData';
import { FAMILY_NAMES } from './familyNames';
import type { AllergyCheckState } from './useAllergyCheck';

const KINDS: Record<AllergyMatch['kind'], { label: string; tone: BadgeTone }> =
  {
    same: { label: 'Same medicine', tone: 'danger' },
    family: { label: 'Same family', tone: 'warning' },
    related: { label: 'Label warning', tone: 'neutral' },
  };

/** What the check found, and what it could not look at. */
export function AllergyCheckPanel({ check }: { check: AllergyCheckState }) {
  const { t } = useInterfaceLanguage();
  const { status, result, data, retry } = check;

  if (status === 'loading') {
    return (
      <Card>
        <p className="mt-2 text-sm text-gray-600">
          {t('Checking your medications against your allergies…')}
        </p>
      </Card>
    );
  }
  if (status === 'error' || !result || !data) {
    return (
      <Card>
        <p className="mt-2 text-sm text-red-700">
          {t(
            'The allergy check could not load, so your medications were not checked against your allergies.',
          )}{' '}
          <button
            type="button"
            onClick={retry}
            className="font-semibold underline underline-offset-2"
          >
            {t('Try again')}
          </button>
        </p>
      </Card>
    );
  }

  const {
    findings,
    allergiesChecked,
    allergiesNotChecked,
    medicationsChecked,
    medicationsNotChecked,
  } = result;
  const comparedAnything =
    allergiesChecked.length > 0 && medicationsChecked.length > 0;

  return (
    <Card hasFindings={findings.length > 0}>
      {findings.length > 0 ? (
        <>
          <p className="mt-2 text-sm font-medium text-gray-900">
            {t(
              'Ask a pharmacist or clinician about these. Do not stop or change a medication on your own.',
            )}
          </p>
          <ul className="mt-3 grid gap-2">
            {findings.map(({ medication, matches }) => (
              <li
                key={medication.id}
                className={`rounded-md border p-3 ${
                  matches[0].kind === 'same'
                    ? 'border-red-200 bg-red-50'
                    : 'border-amber-200 bg-amber-50'
                }`}
              >
                <p className="break-words text-sm font-semibold text-gray-900">
                  <bdi>{medication.name}</bdi>
                </p>
                {matches.map((match, index) => (
                  <div key={index} className="mt-1.5">
                    <AllergyMatchText match={match} data={data} withKind />
                  </div>
                ))}
              </li>
            ))}
          </ul>
        </>
      ) : comparedAnything ? (
        <p className="mt-2 text-sm text-gray-700">
          {t(
            'No match between your current medications and the allergies that could be checked. That does not prove they are safe for you.',
          )}
        </p>
      ) : (
        <p className="mt-2 text-sm text-gray-700">
          {medicationsChecked.length + medicationsNotChecked.length === 0
            ? t('No current medications to check.')
            : t('Nothing here could be checked.')}
        </p>
      )}
      {allergiesNotChecked.length > 0 && (
        <NotChecked
          label={t('Allergies this check has no rules for:')}
          names={allergiesNotChecked}
        />
      )}
      {medicationsNotChecked.length > 0 && (
        <NotChecked
          label={t('Medications it does not recognize:')}
          names={medicationsNotChecked}
        />
      )}
      <p className="mt-3 text-xs text-gray-600">
        {t(
          'Only active ingredients are compared, not fillers such as lactose, gelatin or dyes. Stopped medications are left out. The check runs on this device.',
        )}{' '}
        {t('Source')}: RxNorm, FDA, Health Canada,{' '}
        {safeFormatDate(data.built, 'PP', data.built)}
      </p>
    </Card>
  );
}

function Card({
  children,
  hasFindings = false,
}: {
  children: ReactNode;
  hasFindings?: boolean;
}) {
  const { t } = useInterfaceLanguage();
  const Icon = hasFindings ? ExclamationTriangleIcon : ShieldCheckIcon;
  return (
    <section
      aria-labelledby="allergy-check-heading"
      className={`rounded-md bg-white p-4 shadow-sm ring-1 ${
        hasFindings ? 'ring-amber-300' : 'ring-gray-200'
      }`}
    >
      <div className="flex items-center gap-2">
        <Icon className="h-5 w-5 shrink-0 text-amber-700" />
        <h2
          id="allergy-check-heading"
          className="text-sm font-semibold uppercase tracking-wide text-gray-700"
        >
          {t('Allergy check')}
        </h2>
      </div>
      {children}
    </section>
  );
}

function NotChecked({ label, names }: { label: string; names: string[] }) {
  return (
    <p className="mt-3 break-words text-sm text-gray-800">
      <span className="font-semibold">{label}</span>{' '}
      <Names names={names} separator=", " />
    </p>
  );
}

function Names({
  names,
  separator,
}: {
  names: ReactNode[];
  separator: string;
}) {
  return (
    <>
      {names.map((name, index) => (
        <span key={index}>
          {index > 0 && separator}
          <bdi>{name}</bdi>
        </span>
      ))}
    </>
  );
}

/** Why one medication and one allergy came up together. */
export function AllergyMatchText({
  match,
  data,
  withKind = false,
}: {
  match: AllergyMatch;
  data: DrugAllergyData;
  withKind?: boolean;
}) {
  const { t } = useInterfaceLanguage();
  const label =
    match.label === undefined ? undefined : data.labels[match.label];
  const drug = <bdi className="font-medium">{match.drug}</bdi>;
  const family = match.family ? t(FAMILY_NAMES[match.family].label) : '';

  const contains = !match.drug
    ? null
    : fillTemplate(
        match.drugVaries
          ? t('Some products with this name contain {drug}.')
          : t('Contains {drug}.'),
        { drug },
      );

  return (
    <div className="text-sm text-gray-800">
      {withKind && (
        <Badge tone={KINDS[match.kind].tone}>
          {t(KINDS[match.kind].label)}
        </Badge>
      )}
      <p className={withKind ? 'mt-1' : ''}>
        {contains}{' '}
        {match.kind === 'family' &&
          `${t('It is one of the {family}.').replace('{family}', family)} `}
        {match.kind === 'related' &&
          label &&
          fillTemplate(
            t('The label for {drug} mentions people with this allergy.'),
            { drug: <bdi className="font-medium">{label.drug}</bdi> },
          )}{' '}
        <span className="block">
          {t('Your recorded allergy:')}{' '}
          <Names
            names={match.allergies.map(allergyWithReaction)}
            separator=" · "
          />
        </span>
        {match.allergyDrug && (
          <span className="block">
            {fillTemplate(
              t('Only some products named in that allergy contain {drug}.'),
              { drug: <bdi>{match.allergyDrug}</bdi> },
            )}
          </span>
        )}
      </p>
      {label && <LabelQuote label={label} />}
    </div>
  );
}

function allergyWithReaction({ name, reaction }: AllergyToCheck) {
  return reaction ? `${name} (${reaction})` : name;
}

function LabelQuote({ label }: { label: LabelStatement }) {
  const { t } = useInterfaceLanguage();
  return (
    <details className="group mt-1">
      <summary className="inline-flex min-h-[44px] cursor-pointer list-none items-center gap-1 font-medium text-primary-700 sm:min-h-0 [&::-webkit-details-marker]:hidden">
        {t('What the label says')}
        <ChevronDownIcon className="h-4 w-4 transition-transform group-open:rotate-180" />
      </summary>
      <blockquote
        lang="en"
        dir="ltr"
        className="mt-1 border-s-2 border-gray-300 ps-3 text-start text-gray-700"
      >
        “{label.quote}”
      </blockquote>
      <p className="mt-1 text-xs text-gray-600">
        {fillTemplate(t('US label for {drug}, {date}.'), {
          drug: <bdi>{label.drug}</bdi>,
          date: safeFormatDate(label.date, 'PP', label.date),
        })}{' '}
        <a
          href={`https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=${label.setId}`}
          target="_blank"
          rel="noreferrer"
          className="font-medium text-primary-700 underline underline-offset-2"
        >
          {t('Read it on DailyMed')}
        </a>
      </p>
    </details>
  );
}
