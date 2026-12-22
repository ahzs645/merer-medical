import { useId, useMemo, useState, type ReactNode } from 'react';
import { AllergyIntolerance, BundleEntry, FhirResource } from 'fhir/r2';
import {
  BeakerIcon,
  CheckCircleIcon,
  ChevronDownIcon,
  ClockIcon,
  ExclamationTriangleIcon,
  NoSymbolIcon,
  PlusIcon,
  ShieldCheckIcon,
} from '@heroicons/react/24/outline';
import { format, parseISO } from 'date-fns';
import { Link } from 'react-router-dom';

import { Routes as AppRoutes } from '../../Routes';
import { useInterfaceLanguage } from '../../app/providers/InterfaceLanguageProvider';
import { ClinicalDocument } from '../../models/clinical-document/ClinicalDocument.type';
import { AppPage } from '../../shared/components/AppPage';
import {
  RecordHeaderLink,
  RecordPageHeader,
} from '../../shared/components/records/RecordPageHeader';
import {
  allergyWithdrawal,
  isAllergyNegation,
} from '../../shared/utils/allergyNegation';
import { getAllergyIntoleranceDisplayName } from '../../shared/utils/fhirAccessHelpers';
import { getFhirResource } from '../../shared/utils/fhirResource';
import {
  actionChipClass,
  ManualRecordActions,
  manualRecordActionRowClass,
} from '../manual-entry/ManualRecordActions';
import { useMedicationsData } from './hooks/useMedicationsData';
import { useMedicationInteractions } from './hooks/useMedicationInteractions';
import {
  type MedicationReconciliationState,
  type MedicationTimelineItem,
} from './';
import {
  humanize,
  matchesMedicationFilter,
  type MedicationFilterId,
  type MedicationViewItem,
  needsReconciliationReview,
  reviewReason,
  sourceLabel,
} from './medicationViewModel';
import { useListViewParams } from '../../shared/hooks/useListViewParams';
import { buildAddRecordPath } from '../manual-entry/addRecordPath';

type FilterChip = {
  id: MedicationFilterId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
};

const FILTERS: FilterChip[] = [
  { id: 'all', label: 'All', icon: ShieldCheckIcon },
  { id: 'current', label: 'Current', icon: CheckCircleIcon },
  { id: 'planned', label: 'Planned', icon: ClockIcon },
  { id: 'stopped', label: 'Stopped', icon: NoSymbolIcon },
  { id: 'supplements', label: 'Supplements', icon: BeakerIcon },
  {
    id: 'needsReview',
    label: 'Needs review',
    icon: ExclamationTriangleIcon,
  },
];

const ADD_MEDICATION_PATH = buildAddRecordPath({
  type: 'medicationstatement',
  returnTo: AppRoutes.Medications,
});

export function MedicationsTab() {
  // Search and filter live in the URL, so the view survives Back, can be
  // linked, and comes back the same length it left.
  const {
    query,
    setQuery,
    filterId: selectedFilter,
    setFilterId: setSelectedFilter,
  } = useListViewParams<FilterChip['id']>({ defaultFilter: 'all' });
  const { t } = useInterfaceLanguage();
  const { allergies, filteredItems, items, status, supplementItems } =
    useMedicationsData({ query, selectedFilter });
  const medicationInteractions = useMedicationInteractions(items);

  const counts = useMemo(() => {
    return FILTERS.reduce(
      (acc, filter) => {
        acc[filter.id] = items.filter((item) =>
          matchesMedicationFilter(item, filter.id),
        ).length;
        return acc;
      },
      {} as Record<MedicationFilterId, number>,
    );
  }, [items]);

  return (
    <AppPage
      banner={
        <RecordPageHeader<FilterChip['id']>
          title="Medications"
          // The old description listed the filter chips back to the reader
          // ("planned therapy, stopped medications, supplements…") a few
          // pixels above the chips themselves, and cost three lines on a phone
          // to do it. Say what the page is instead; the chips say the rest.
          description="Prescriptions and supplements from all your sources, with your allergies alongside."
          search={{
            query,
            onChange: setQuery,
            placeholder:
              'Search medication, condition, source, status, or supplement ingredient',
            label: 'Search medications',
          }}
          // One action, so it can be the plus alone on a phone and still sit
          // beside the title. Adding an allergy moved to the Allergies page,
          // which is the page that owns them.
          action={
            <RecordHeaderLink
              to={ADD_MEDICATION_PATH}
              label={t('Add medication')}
              compact
            />
          }
          filters={{
            items: FILTERS.map((filter) => ({
              ...filter,
              count: counts[filter.id] || 0,
            })),
            selectedId: selectedFilter,
            onSelect: setSelectedFilter,
            label: 'Filter medications',
          }}
        />
      }
    >
      <div className="h-full overflow-y-auto bg-gray-50">
        <div className="mx-auto grid w-full max-w-7xl grid-cols-1 gap-4 px-4 py-4 pb-24 sm:px-6 lg:px-8">
          {status === 'loading' ? (
            <div className="rounded-md bg-white p-8 text-center text-gray-600 shadow-sm ring-1 ring-gray-200">
              Loading medications...
            </div>
          ) : items.length === 0 ? (
            <EmptyMedicationsState />
          ) : (
            <>
              {/* Search and the group filters live in the banner now, with
                  every other record tab's. */}
              <AllergySafetyPanel allergies={allergies} />
              <MedicationInteractionPanel
                {...medicationInteractions}
                hasMedications={items.length > 0}
              />

              {supplementItems.length > 0 && (
                <SupplementsPanel items={supplementItems} />
              )}

              <MedicationSection
                title={sectionTitle(selectedFilter)}
                items={filteredItems}
              />
            </>
          )}
        </div>
      </div>
    </AppPage>
  );
}

function EmptyMedicationsState() {
  const { t } = useInterfaceLanguage();

  return (
    <div className="rounded-md bg-white p-8 text-center shadow-sm ring-1 ring-gray-200">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary-50 text-primary-700">
        <BeakerIcon className="h-6 w-6" />
      </div>
      <h2 className="mt-4 text-lg font-semibold text-gray-900">
        {t('No medications yet')}
      </h2>
      <p className="mx-auto mt-2 max-w-xl text-sm text-gray-600">
        {t(
          'Add a prescription, over-the-counter medication, or supplement directly. Connected portal records will appear here too.',
        )}
      </p>
      <Link
        to={ADD_MEDICATION_PATH}
        className="mt-5 inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-primary-700"
      >
        <PlusIcon className="h-5 w-5" />
        {t('Add medication')}
      </Link>
    </div>
  );
}

function AllergySafetyPanel({ allergies }: { allergies: ClinicalDocument[] }) {
  const { t } = useInterfaceLanguage();
  if (allergies.length === 0) return null;

  const activeAllergies = allergies
    .map((doc) => {
      const resource = getFhirResource<AllergyIntolerance & FhirResource>(
        doc as ClinicalDocument<BundleEntry<AllergyIntolerance>>,
      );
      const status =
        (resource as any)?.clinicalStatus?.text ||
        (resource as any)?.status ||
        'active';
      const name =
        getAllergyIntoleranceDisplayName(doc) ||
        (resource as any)?.code?.text ||
        doc.metadata?.display_name ||
        'Allergy';
      return {
        id: doc.id,
        name,
        status,
        // "No Known Allergies" / "Not on File" are statements about the list,
        // not allergens. Chipping them next to PENICILLIN reads as five more
        // things the patient reacts to, which is the opposite of what they say.
        withdrawn: allergyWithdrawal(
          (resource as unknown as Record<string, unknown>) ?? {},
        ),
        isNegation: isAllergyNegation(
          (resource as unknown as Record<string, unknown>) ?? {},
          name,
        ),
        reaction: ((resource as any)?.reaction || [])
          .map((reaction: any) =>
            [
              reaction.manifestation?.[0]?.text,
              reaction.severity,
              reaction.description,
            ]
              .filter(Boolean)
              .join(' - '),
          )
          .filter(Boolean)
          .join('; '),
      };
    })
    .filter(
      (item) =>
        !item.withdrawn &&
        !['inactive', 'resolved', 'entered-in-error'].includes(
          item.status.toLowerCase(),
        ),
    );

  if (activeAllergies.length === 0) return null;

  const allergens = activeAllergies.filter((item) => !item.isNegation);
  const negationCount = activeAllergies.length - allergens.length;

  return (
    // A strip, not a second Allergies page. What this screen owes the reader is
    // "here is what you react to, before you prescribe" — the names and the
    // reactions. Managing the list, including the records that state there is
    // no allergy, belongs on the page that owns allergies, one tap away.
    <section
      aria-labelledby="allergy-safety-heading"
      className="rounded-md bg-amber-50/60 px-3 py-2.5 ring-1 ring-amber-200"
    >
      {/* Centred, not baseline-aligned: the heading is an icon and a label in
          an inline-flex, whose baseline is the icon's bottom edge, so on one
          line "ALLERGIES" rode high and "All allergies" — padded to 44px —
          sat low. The link keeps a 44px tap area, drawn by an invisible
          pseudo-element so it no longer makes the strip twice as tall. */}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <h2
          id="allergy-safety-heading"
          className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-amber-900"
        >
          <ExclamationTriangleIcon className="h-4 w-4 shrink-0 text-amber-600" />
          Allergies
        </h2>
        {allergens.length > 0 ? (
          <p className="min-w-0 text-sm text-gray-800">
            {allergens.map((allergy, index) => (
              <span key={allergy.id}>
                {index > 0 && <span className="text-amber-700"> · </span>}
                <span className="font-medium">{allergy.name}</span>
                {allergy.reaction ? (
                  <span className="text-gray-600"> ({allergy.reaction})</span>
                ) : null}
              </span>
            ))}
          </p>
        ) : (
          <p className="text-sm text-gray-800">
            None recorded — your sources sent only &ldquo;no known
            allergy&rdquo; statements.
          </p>
        )}
        {/* The strip names every active allergen, so a link to "all
            allergies" led to the same list. It stays only when something was
            left out: the "no known allergy" records. */}
        {negationCount > 0 && (
          <Link
            to={AppRoutes.Allergies}
            className="relative ms-auto text-sm font-medium text-primary-700 underline after:absolute after:-inset-x-2 after:-inset-y-3 after:content-['']"
          >
            {t(
              negationCount === 1
                ? '+{count} “none” record'
                : '+{count} “none” records',
            ).replace('{count}', `${negationCount}`)}
          </Link>
        )}
      </div>
    </section>
  );
}

function MedicationInteractionPanel({
  bundleStatus,
  enabled,
  error,
  hasMedications,
  interactions,
  status,
  unchecked,
}: ReturnType<typeof useMedicationInteractions> & {
  hasMedications: boolean;
}) {
  const { t } = useInterfaceLanguage();
  if (!hasMedications) return null;

  const settingsLink = (label: string) => (
    <Link
      to={`${AppRoutes.Settings}#medication-interactions`}
      className="text-primary-700 font-semibold underline underline-offset-2"
    >
      {label}
    </Link>
  );

  // Silence here read as "checked, and nothing found".
  if (!enabled) {
    return (
      <p className="rounded-md bg-white px-3 py-2.5 text-sm text-gray-700 shadow-sm ring-1 ring-gray-200">
        {t(
          'Nothing on this page is checked for interactions with your other medications or your allergies.',
        )}{' '}
        {settingsLink(t('Turn on interaction checks'))}
      </p>
    );
  }

  return (
    <section
      aria-labelledby="medication-interactions-heading"
      className="rounded-md bg-white p-4 shadow-sm ring-1 ring-amber-200"
    >
      <div className="flex items-center gap-2">
        <ShieldCheckIcon className="h-5 w-5 text-amber-700" />
        <h2
          id="medication-interactions-heading"
          className="text-sm font-semibold uppercase tracking-wide text-gray-700"
        >
          {t('Medication interactions')}
        </h2>
      </div>
      {status === 'error' ? (
        <p className="mt-2 text-sm text-red-700">
          {t('The interaction check failed, so nothing was checked.')} {error}
        </p>
      ) : status === 'loading' || status === 'idle' ? (
        <p className="mt-2 text-sm text-gray-600">
          {t('Checking your medications…')}
        </p>
      ) : !bundleStatus.installed ? (
        <p className="mt-2 text-sm text-gray-700">
          {t(
            'Interaction checks are on, but the interaction list is not loaded, so nothing was checked.',
          )}{' '}
          {settingsLink(t('Load it in Settings'))}
        </p>
      ) : (
        <>
          {interactions.length === 0 ? (
            <p className="mt-2 text-sm text-gray-700">
              {t(
                'No known interactions between the medications that could be checked. That does not prove the combination is safe.',
              )}
            </p>
          ) : (
            <ul className="mt-3 grid gap-2">
              {interactions.map((interaction) => (
                <li
                  key={`${interaction.id}|${interaction.medications?.join('|')}`}
                  className="rounded-md border border-amber-200 bg-amber-50 p-3"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={interactionSeverityTone(interaction.severity)}>
                      {humanize(interaction.severity)}
                    </Badge>
                    <p className="min-w-0 text-sm font-semibold text-gray-900">
                      {(interaction.medications ?? interaction.drugs).join(
                        ' + ',
                      )}
                    </p>
                  </div>
                  <p className="mt-1 text-sm text-gray-700">
                    {t('Listed as')} {interaction.drugs.join(' + ')}
                  </p>
                  {interaction.description && (
                    <p className="mt-2 text-sm text-gray-700">
                      {interaction.description}
                    </p>
                  )}
                  {interaction.management && (
                    <p className="mt-1 text-sm text-gray-700">
                      {interaction.management}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
          {unchecked.length > 0 && (
            <p className="mt-3 text-sm text-amber-900">
              <span className="font-semibold">
                {t('Not checked, because the list does not know them:')}
              </span>{' '}
              {unchecked.join(', ')}
            </p>
          )}
          <p className="mt-3 text-xs text-gray-600">
            {t(
              'Stopped medications and allergies are not part of this check. Ask a pharmacist or clinician before changing anything.',
            )}{' '}
            {t('Source')}: DDInter
            {bundleStatus.updatedAt
              ? `, ${formatDate(bundleStatus.updatedAt)}`
              : ''}
          </p>
        </>
      )}
    </section>
  );
}

function SupplementsPanel({ items }: { items: MedicationViewItem[] }) {
  const facts = items.flatMap((item) =>
    item.nutritionFacts.map((fact) => ({
      ...fact,
      medicationName: item.name,
      id: `${item.id}-${fact.label}-${fact.value}`,
    })),
  );

  // A panel announcing that there is nothing to show cost a screenful on a
  // phone between the allergy strip and the first medication.
  if (facts.length === 0) return null;

  return (
    <section className="rounded-md bg-white p-4 shadow-sm ring-1 ring-gray-200">
      <div className="flex items-center gap-2">
        <BeakerIcon className="h-5 w-5 text-primary-700" />
        <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-700">
          Supplements and Nutrition
        </h2>
      </div>
      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {facts.map((fact) => (
          <div
            key={fact.id}
            className="rounded-md border border-gray-200 bg-gray-50 p-3"
          >
            <p className="text-xs font-medium text-gray-500">
              {fact.medicationName}
            </p>
            <p className="mt-1 text-sm font-semibold text-gray-900">
              {fact.label}
            </p>
            <p className="text-sm text-gray-700">{fact.value}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

function MedicationSection({
  title,
  items,
}: {
  title: string;
  items: MedicationViewItem[];
}) {
  if (items.length === 0) {
    return (
      <div className="rounded-md bg-white p-8 text-center text-gray-600 shadow-sm ring-1 ring-gray-200">
        No medications match this view.
      </div>
    );
  }

  return (
    <section>
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-700">
          <bdi>{title}</bdi>
        </h2>
        <span className="text-sm text-gray-500">
          {items.length} {items.length === 1 ? 'record' : 'records'}
        </span>
      </div>
      <div className="grid gap-3">
        {items.map((item) => (
          <MedicationCard key={item.id} item={item} />
        ))}
      </div>
    </section>
  );
}

function MedicationCard({ item }: { item: MedicationViewItem }) {
  const { t } = useInterfaceLanguage();
  const [isExpanded, setIsExpanded] = useState(false);
  const detailsId = useId();
  // On a phone the four labelled fields stacked one per row, then Why, then
  // Source: a single medication ran past a screen, and a list of seventy-three
  // became something to scroll rather than read. Collapsed, a phone card is
  // the name, the chips, and the one line a person scans for — how much, how
  // often. Desktop has the width to show the fields at a glance, so only the
  // history and record details wait behind the toggle there.
  const summary = [item.dose, item.frequency].filter(Boolean).join(' · ');
  const cardDate =
    item.status === 'stopped' && item.stopDate
      ? { label: 'Stopped', date: item.stopDate }
      : item.startDate
        ? {
            label: item.status === 'intended' ? 'Planned' : 'Started',
            date: item.startDate,
          }
        : item.stopDate
          ? { label: 'Stopped', date: item.stopDate }
          : undefined;
  const showAdherence = Boolean(item.adherence && item.adherence !== 'unknown');
  const hasFields = Boolean(
    item.dose || item.frequency || item.route || showAdherence,
  );

  return (
    <article className="rounded-md bg-white p-4 shadow-sm ring-1 ring-gray-200">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-3">
        <div className="min-w-0">
          <h3 className="break-words text-base font-semibold text-gray-900">
            <bdi>{item.name}</bdi>
          </h3>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Badge tone={statusTone(item.status)}>
              {humanize(item.status)}
            </Badge>
            {item.category !== 'unknown' && (
              <Badge>{humanize(item.category)}</Badge>
            )}
            <ReconciliationBadge state={item.reconciliationState} />
          </div>
          {needsReconciliationReview(item) && (
            <p className="mt-2 text-sm text-gray-700">
              {t(reviewReason(item))}
            </p>
          )}
        </div>
        {/* A bare date did not say what happened on it. */}
        {cardDate && (
          <div className="shrink-0 text-xs text-gray-500 sm:text-end">
            {t(cardDate.label)}{' '}
            <span className="text-sm text-gray-700 sm:block">
              {formatDate(cardDate.date)}
            </span>
          </div>
        )}
      </div>

      {summary && !isExpanded && (
        <p className="mt-3 line-clamp-2 break-words text-sm text-gray-800 sm:hidden">
          <bdi>{summary}</bdi>
        </p>
      )}

      <div id={detailsId} className={isExpanded ? 'block' : 'hidden sm:block'}>
        {hasFields && (
          <dl className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {item.dose && <Detail label="Dose" value={item.dose} />}
            {item.frequency && (
              <Detail label="Frequency" value={item.frequency} />
            )}
            {item.route && <Detail label="Route" value={item.route} />}
            {/* "Adherence: unknown" is the absence of a finding, printed as
                one — and since no portal writes the adherence extension, it
                was on every card. The reconciliation badge above already says
                the record is incomplete; a field repeating it does not. */}
            {showAdherence && (
              <Detail label="Adherence" value={humanize(item.adherence!)} />
            )}
          </dl>
        )}

        <div className="mt-4 grid gap-2 text-sm text-gray-700">
          {item.conditionReason && (
            <InlineFact label="Why" value={item.conditionReason} />
          )}
          {item.source.label && (
            <InlineFact label="Source" value={sourceLabel(item.source)} />
          )}
          {item.conditionalInstructions && (
            <InlineFact
              label="Condition"
              value={item.conditionalInstructions}
            />
          )}
          {item.stopReason && (
            <InlineFact label="Stopped because" value={item.stopReason} />
          )}
        </div>

        {isExpanded && (
          <div className="mt-4 grid gap-4 border-t border-gray-200 pt-4 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,0.7fr)]">
            <HistoryList events={item.history} />
            <DetailPanel item={item} />
          </div>
        )}
      </div>

      {/* The toggle used to be a 44px button on a line of its own, above a
          row of 32px actions — two sizes of button, one after the other. It
          is one of the row now, drawn the same way. */}
      <div className={manualRecordActionRowClass}>
        <button
          type="button"
          className={`${actionChipClass} border-gray-300 text-gray-800 hover:bg-gray-50`}
          onClick={() => setIsExpanded((value) => !value)}
          aria-expanded={isExpanded}
          aria-controls={detailsId}
        >
          <ChevronDownIcon
            aria-hidden="true"
            className={[
              'h-4 w-4 transition-transform motion-reduce:transition-none',
              isExpanded ? 'rotate-180' : '',
            ].join(' ')}
          />
          {/* "Details" rather than "Show details": the chevron already says
              it opens, and the shorter label keeps the toggle, View source,
              Edit and the menu on one row on a phone. */}
          {t(isExpanded ? 'Hide details' : 'Details')}
        </button>
        {/* Closed, the card offers only "…"; opened, its details come with
            View source and Edit spelled out — the place for them is the
            record someone chose to look into, not every row of the list. */}
        <ManualRecordActions
          item={item.document}
          inline
          variant={isExpanded ? 'buttons' : 'menu'}
        />
      </div>
    </article>
  );
}

function HistoryList({
  events,
}: {
  events: MedicationTimelineItem['history'];
}) {
  return (
    <div>
      <h4 className="text-sm font-semibold text-gray-900">
        Medication history
      </h4>
      <ol className="mt-3 space-y-3">
        {events.map((event) => (
          <li
            key={`${event.type}-${event.date || 'undated'}-${event.label}`}
            className="flex gap-3"
          >
            <div className="mt-1 h-2 w-2 shrink-0 rounded-full bg-primary-600" />
            <div className="min-w-0">
              <p className="text-sm font-medium text-gray-900">{event.label}</p>
              <p className="text-xs text-gray-500">{formatDate(event.date)}</p>
              {event.notes && event.notes.length > 0 && (
                <p className="mt-1 whitespace-pre-line text-sm text-gray-700">
                  {event.notes.join('\n')}
                </p>
              )}
              {event.source?.label && (
                <p className="mt-1 text-xs font-medium text-gray-500">
                  Source: {sourceLabel(event.source)}
                </p>
              )}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

function DetailPanel({ item }: { item: MedicationViewItem }) {
  return (
    <div className="rounded-md border border-gray-200 bg-gray-50 p-3">
      <h4 className="text-sm font-semibold text-gray-900">Record details</h4>
      <dl className="mt-3 grid gap-3">
        {item.startDate && (
          <Detail label="Start date" value={formatDate(item.startDate)} />
        )}
        {item.stopDate && (
          <Detail label="Stop date" value={formatDate(item.stopDate)} />
        )}
        <Detail label="FHIR resource" value={humanize(item.resourceType)} />
      </dl>
      {item.nutritionFacts.length > 0 && (
        <div className="mt-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
            Nutrition
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {item.nutritionFacts.map((fact) => (
              <Badge key={`${fact.label}-${fact.value}`}>
                {fact.label}: {fact.value}
              </Badge>
            ))}
          </div>
        </div>
      )}
      {item.notes.length > 0 && (
        <p className="mt-4 whitespace-pre-line text-sm leading-6 text-gray-700">
          {item.notes.join('\n')}
        </p>
      )}
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs font-semibold uppercase tracking-wide text-gray-500">
        {label}
      </dt>
      <dd className="mt-1 break-words text-sm text-gray-900">
        <bdi>{value}</bdi>
      </dd>
    </div>
  );
}

function InlineFact({ label, value }: { label: string; value: string }) {
  return (
    <p>
      <span className="font-semibold text-gray-900">{label}:</span>{' '}
      <bdi>{value}</bdi>
    </p>
  );
}

function Badge({
  children,
  tone = 'gray',
}: {
  children: ReactNode;
  tone?: 'gray' | 'green' | 'yellow' | 'red' | 'blue' | 'amber';
}) {
  const classes = {
    gray: 'bg-gray-100 text-gray-700',
    green: 'bg-green-50 text-green-700',
    yellow: 'bg-yellow-50 text-yellow-800',
    red: 'bg-red-50 text-red-700',
    blue: 'bg-blue-50 text-blue-700',
    amber: 'bg-amber-100 text-amber-800',
  };

  return (
    <span
      className={[
        'inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium',
        classes[tone],
      ].join(' ')}
    >
      {children}
    </span>
  );
}

function ReconciliationBadge({
  state,
}: {
  state: MedicationReconciliationState;
}) {
  // `unknown` is the absence of a reconciliation finding, not a finding of its
  // own. Rendering it hung a grey "unknown" chip beside the name of every
  // fully-described medication, which reads as a problem with the record.
  if (state === 'unknown') return null;

  const tone =
    state === 'verified'
      ? 'green'
      : state === 'patient-says-not-taking' || state === 'conflicting-sources'
        ? 'red'
        : 'yellow';

  return <Badge tone={tone}>{humanize(state)}</Badge>;
}

function statusTone(status: string): 'gray' | 'green' | 'yellow' | 'red' {
  if (status === 'active') return 'green';
  if (['intended', 'on-hold', 'unknown'].includes(status)) return 'yellow';
  if (['stopped', 'entered-in-error'].includes(status)) return 'red';
  return 'gray';
}

function interactionSeverityTone(
  severity: string,
): 'gray' | 'green' | 'amber' | 'red' {
  if (severity === 'contraindicated') return 'red';
  if (severity === 'major') return 'red';
  if (severity === 'moderate') return 'amber';
  if (severity === 'minor') return 'green';
  return 'gray';
}

function bundleReadinessTone(
  readiness?: string,
): 'gray' | 'green' | 'amber' | 'red' {
  if (readiness === 'installed') return 'green';
  if (readiness === 'stale') return 'amber';
  return 'gray';
}

function sectionTitle(filter: FilterChip['id']) {
  const selected = FILTERS.find((item) => item.id === filter);
  return selected?.label || 'Medications';
}

function formatDate(date?: string) {
  if (!date) return 'Undated';
  try {
    return format(parseISO(date), 'MMM d, yyyy');
  } catch {
    return date;
  }
}
