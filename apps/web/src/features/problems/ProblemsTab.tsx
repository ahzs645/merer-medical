import {
  useEffect,
  useMemo,
  useState,
  type ComponentType,
  type ReactNode,
} from 'react';
import {
  CheckCircleIcon,
  ClipboardDocumentListIcon,
  NoSymbolIcon,
  PlusIcon,
  QuestionMarkCircleIcon,
  Squares2X2Icon,
} from '@heroicons/react/24/outline';
import { Link } from 'react-router-dom';

import { useRxDb } from '../../app/providers/RxDbProvider';
import { useUser } from '../../app/providers/UserProvider';
import { ClinicalDocument } from '../../models/clinical-document/ClinicalDocument.type';
import { ConnectionDocument } from '../../models/connection-document/ConnectionDocument.type';
import { Routes as AppRoutes } from '../../Routes';
import { AppPage } from '../../shared/components/AppPage';
import {
  RecordHeaderLink,
  RecordPageHeader,
} from '../../shared/components/records/RecordPageHeader';
import {
  CONDITION_VIEWS,
  RecordViewSwitch,
} from '../../shared/components/records/RecordViewSwitch';
import { ErrorPanel } from '../../shared/components/StatusPanel';
import { safeFormatDate } from '../../shared/utils/dateFormatters';
import { getFhirResource } from '../../shared/utils/fhirResource';
import { useRecordChangeTick } from '../../shared/utils/recordChangeSignal';
import { getManualRecordNote } from '../../shared/utils/manualRecordUtils';
import { buildAddRecordPath } from '../manual-entry/addRecordPath';
import { ManualRecordActions } from '../manual-entry/ManualRecordActions';
import { sourceTypeLabel } from '../provenance/provenanceLabels';
import { useListViewParams } from '../../shared/hooks/useListViewParams';

type ProblemStatus = 'active' | 'resolved' | 'unknown';

type ProblemItem = {
  id: string;
  document: ClinicalDocument;
  name: string;
  status: ProblemStatus;
  clinicalStatus?: string;
  verificationStatus?: string;
  category?: string;
  onsetDate?: string;
  recordedDate?: string;
  abatementDate?: string;
  source?: string;
  provenance?: string;
  codes: string[];
  note?: string;
};

type FilterId = ProblemStatus | 'all';
type FhirRecord = Record<string, unknown>;

const FILTERS: {
  id: FilterId;
  label: string;
  icon: ComponentType<{ className?: string }>;
}[] = [
  { id: 'all', label: 'All', icon: ClipboardDocumentListIcon },
  { id: 'active', label: 'Active', icon: CheckCircleIcon },
  { id: 'resolved', label: 'Resolved', icon: NoSymbolIcon },
  { id: 'unknown', label: 'Unknown', icon: QuestionMarkCircleIcon },
];

const GROUPS: { id: ProblemStatus; title: string }[] = [
  { id: 'active', title: 'Active conditions' },
  { id: 'resolved', title: 'Resolved conditions' },
  { id: 'unknown', title: 'Unknown status' },
];

// "Add problem" and "Add condition" (My Conditions) resolved to this same URL
// and produced a record that then showed up on both pages — two words for one
// thing. "Condition" is what the record is called in the form, and what this
// page's own description already calls its rows.
const ADD_CONDITION_PATH = buildAddRecordPath({
  type: 'condition',
  returnTo: AppRoutes.ConditionDetails,
});

export function ProblemsTab() {
  const { items, status, error } = useProblemsData();
  // Search and filter live in the URL, so the view survives Back, can be
  // linked, and comes back the same length it left.
  const {
    query,
    setQuery,
    filterId: selectedFilter,
    setFilterId: setSelectedFilter,
  } = useListViewParams<FilterId>({ defaultFilter: 'all' });

  const counts = useMemo(
    () =>
      FILTERS.reduce(
        (acc, filter) => {
          acc[filter.id] =
            filter.id === 'all'
              ? items.length
              : items.filter((item) => item.status === filter.id).length;
          return acc;
        },
        {} as Record<FilterId, number>,
      ),
    [items],
  );

  const filteredItems = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();

    return items.filter((item) => {
      if (selectedFilter !== 'all' && item.status !== selectedFilter) {
        return false;
      }

      if (!normalizedQuery) return true;

      return [
        item.name,
        item.clinicalStatus,
        item.verificationStatus,
        item.category,
        item.source,
        item.provenance,
        item.note,
        ...item.codes,
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(normalizedQuery));
    });
  }, [items, query, selectedFilter]);

  return (
    <AppPage
      banner={
        <ProblemsHeader
          totalCount={items.length}
          query={query}
          selectedFilter={selectedFilter}
          counts={counts}
          onQueryChange={setQuery}
          onFilterChange={setSelectedFilter}
        />
      }
    >
      <div className="h-full overflow-y-auto bg-gray-50">
        <div className="mx-auto grid w-full max-w-7xl grid-cols-1 gap-4 px-4 py-4 pb-24 sm:px-6 lg:px-8">
          {status === 'loading' ? (
            <div className="rounded-md bg-white p-8 text-center text-gray-600 shadow-sm ring-1 ring-gray-200">
              Loading conditions...
            </div>
          ) : status === 'error' ? (
            <ErrorPanel error={error} />
          ) : items.length === 0 ? (
            <EmptyProblemsState />
          ) : (
            <ProblemGroups
              items={filteredItems}
              selectedFilter={selectedFilter}
            />
          )}
        </div>
      </div>
    </AppPage>
  );
}

function useProblemsData() {
  const db = useRxDb();
  const user = useUser();
  // Refetch when a manual record is added, edited, or deleted.
  const recordChangeTick = useRecordChangeTick();
  const [items, setItems] = useState<ProblemItem[]>([]);
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>(
    'loading',
  );
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    let isMounted = true;

    async function fetchProblems() {
      setStatus('loading');
      setError(null);
      const [conditionDocs, connectionDocs] = await Promise.all([
        db.clinical_documents
          .find({
            selector: {
              user_id: user.id,
              'data_record.resource_type': 'condition',
            },
            sort: [{ 'metadata.date': 'desc' }],
          })
          .exec(),
        db.connection_documents
          .find({
            selector: {
              user_id: user.id,
            },
          })
          .exec(),
      ]);

      if (!isMounted) return;

      const connectionsById = new Map(
        connectionDocs.map((doc) => {
          const connection = doc.toMutableJSON() as ConnectionDocument;
          return [connection.id, connection] as const;
        }),
      );

      setItems(
        conditionDocs.map((doc) => {
          const document = doc.toMutableJSON() as ClinicalDocument;
          return toProblemItem(
            document,
            connectionsById.get(document.connection_record_id),
          );
        }),
      );
      setStatus('success');
    }

    fetchProblems().catch((e) => {
      if (!isMounted) return;
      setError(e instanceof Error ? e : new Error(String(e)));
      setStatus('error');
    });

    return () => {
      isMounted = false;
    };
  }, [db, user.id, recordChangeTick]);

  return { items, status, error };
}

function ProblemsHeader({
  totalCount,
  query,
  selectedFilter,
  counts,
  onQueryChange,
  onFilterChange,
}: {
  totalCount: number;
  query: string;
  selectedFilter: FilterId;
  counts: Record<FilterId, number>;
  onQueryChange: (query: string) => void;
  onFilterChange: (filter: FilterId) => void;
}) {
  return (
    // Same title and icon as the by-topic view: this is the other reading of
    // one category, not a second one. The switch is what changes, and the
    // description says what this reading adds.
    <RecordPageHeader<FilterId>
      title="Conditions"
      icon={Squares2X2Icon}
      description={`${totalCount} ${
        totalCount === 1 ? 'condition' : 'conditions'
      }, each with its status, dates, codes and where it came from.`}
      search={{
        query,
        onChange: onQueryChange,
        placeholder: 'Search diagnosis, code, status, source, or note',
        label: 'Search conditions',
      }}
      action={
        <>
          <RecordViewSwitch views={CONDITION_VIEWS} label="Condition views" />
          <RecordHeaderLink
            to={ADD_CONDITION_PATH}
            label="Add condition"
            compact
          />
        </>
      }
      filters={{
        items: FILTERS.map((filter) => ({
          ...filter,
          count: counts[filter.id] || 0,
        })),
        selectedId: selectedFilter,
        onSelect: onFilterChange,
        label: 'Filter conditions by status',
      }}
    />
  );
}

function ProblemGroups({
  items,
  selectedFilter,
}: {
  items: ProblemItem[];
  selectedFilter: FilterId;
}) {
  const groups =
    selectedFilter === 'all'
      ? GROUPS
      : GROUPS.filter((group) => group.id === selectedFilter);

  if (items.length === 0) {
    return (
      <div className="rounded-md bg-white p-8 text-center text-gray-600 shadow-sm ring-1 ring-gray-200">
        No conditions match this view.
      </div>
    );
  }

  return (
    <>
      {groups.map((group) => {
        const groupItems = items.filter((item) => item.status === group.id);
        if (groupItems.length === 0) return null;

        return (
          <section key={group.id} className="min-w-0">
            <div className="mb-2 flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-700">
                {group.title}
              </h2>
              <span className="text-sm text-gray-500">
                {groupItems.length}{' '}
                {groupItems.length === 1 ? 'record' : 'records'}
              </span>
            </div>
            <div className="grid gap-3">
              {groupItems.map((item) => (
                <ProblemCard key={item.id} item={item} />
              ))}
            </div>
          </section>
        );
      })}
    </>
  );
}

function ProblemCard({ item }: { item: ProblemItem }) {
  return (
    <article className="relative min-w-0 rounded-md bg-white p-4 shadow-sm ring-1 ring-gray-200">
      {/* View source, Edit, History and Delete, behind one quiet button. */}
      <div className="absolute end-2 top-2.5">
        <ManualRecordActions item={item.document} inline />
      </div>
      {/* No date beside the title: it was `onset || recorded`, and the grid
          below prints whichever of those the record has, so every card said
          the same date twice. */}
      <div className="min-w-0 pe-8">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="break-words text-base font-semibold text-gray-900">
            <bdi>{item.name}</bdi>
          </h3>
          <StatusBadge status={item.status} />
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          {item.clinicalStatus &&
            humanize(item.clinicalStatus) !== humanize(item.status) && (
              <Badge>{humanize(item.clinicalStatus)}</Badge>
            )}
          {item.verificationStatus && (
            <Badge>{humanize(item.verificationStatus)}</Badge>
          )}
          {item.category && <Badge>{item.category}</Badge>}
          {item.codes.slice(0, 3).map((code) => (
            <Badge key={code}>{code}</Badge>
          ))}
        </div>
      </div>

      {/* Two columns on a phone: the dates are short, and one per row made a
          condition card taller than the screen. Source carries the
          provenance — it was printed twice, once as "Source: ClearView
          Optometry" and again as "Provenance: ClearView Optometry · Manual"
          right under it. */}
      <dl className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Detail label="Onset" value={formatProblemDate(item.onsetDate)} />
        <Detail label="Recorded" value={formatProblemDate(item.recordedDate)} />
        <Detail
          label="Resolved"
          value={formatProblemDate(item.abatementDate)}
        />
        <Detail label="Source" value={item.provenance || item.source} />
      </dl>

      {item.note && (
        <p className="mt-3 whitespace-pre-line rounded-md bg-gray-50 p-3 text-sm text-gray-700">
          <bdi>{item.note}</bdi>
        </p>
      )}
    </article>
  );
}

function EmptyProblemsState() {
  return (
    <div className="rounded-md bg-white p-8 text-center shadow-sm ring-1 ring-gray-200">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary-50 text-primary-700">
        <ClipboardDocumentListIcon className="h-6 w-6" />
      </div>
      <h2 className="mt-4 text-lg font-semibold text-gray-900">
        No conditions yet
      </h2>
      <p className="mx-auto mt-2 max-w-xl text-sm text-gray-600">
        Diagnoses and problem list items from connected portals or manual
        records will appear here.
      </p>
      <Link
        to={ADD_CONDITION_PATH}
        className="mt-5 inline-flex min-h-9 items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-primary-700"
      >
        <PlusIcon className="h-5 w-5 shrink-0" />
        Add condition
      </Link>
    </div>
  );
}

function toProblemItem(
  document: ClinicalDocument,
  connection?: ConnectionDocument,
): ProblemItem {
  const resource = getFhirResource<FhirRecord>(document);
  const clinicalStatus = getCodeText(resource['clinicalStatus']);
  const verificationStatus = getCodeText(resource['verificationStatus']);
  const category = firstText(resource['category']);
  const codes = getCodes(resource['code']);
  const onsetDate = getDateValue(
    resource['onsetDateTime'] || resource['onsetPeriod'],
  );
  const abatementDate = getDateValue(
    resource['abatementDateTime'] || resource['abatementPeriod'],
  );
  const recordedDate =
    getStringValue(resource['recordedDate']) ||
    getStringValue(resource['dateRecorded']) ||
    document.metadata?.date;

  return {
    id: document.id,
    document,
    name:
      document.metadata?.display_name ||
      firstText(resource['code']) ||
      codes[0] ||
      'Unnamed problem',
    status: getProblemStatus(clinicalStatus, abatementDate),
    clinicalStatus,
    verificationStatus,
    category,
    onsetDate,
    recordedDate,
    abatementDate,
    source: connection?.name || humanize(connection?.source || ''),
    provenance: getProvenanceSummary(document, connection),
    codes,
    note: getManualRecordNote(document),
  };
}

function getProblemStatus(
  clinicalStatus: string | undefined,
  abatementDate: string | undefined,
): ProblemStatus {
  const normalized = clinicalStatus?.toLowerCase();
  if (abatementDate || normalized === 'resolved' || normalized === 'inactive') {
    return 'resolved';
  }
  if (
    normalized === 'active' ||
    normalized === 'recurrence' ||
    normalized === 'relapse'
  ) {
    return 'active';
  }
  return 'unknown';
}

function getProvenanceSummary(
  document: ClinicalDocument,
  connection?: ConnectionDocument,
) {
  // Who it came from and how it arrived — not the wire format it arrived in,
  // and not its identifier on the far end. Those used to be in this line, so a
  // condition card read "ClearView Optometry · Manual · FHIR.R4 ·
  // Condition/demo-dry-eye", and a Cerner one printed the whole endpoint URL.
  // The provenance panel is where that belongs; this is the sentence version.
  // `manual` is the absence of a source, not one: "ClearView Optometry ·
  // Manual" read as a clinic with a department called Manual.
  const sourceType = sourceTypeLabel(connection?.source);
  const parts = [
    connection?.name,
    sourceType ? humanize(sourceType) : undefined,
  ].filter(Boolean);

  return parts.length > 0 ? parts.join(' · ') : undefined;
}

function getCodeText(value: unknown): string | undefined {
  if (!value) return undefined;
  if (typeof value === 'string') return value;
  return firstText(value);
}

function firstText(value: unknown): string | undefined {
  if (!value) return undefined;
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) {
    return value.map(firstText).find(Boolean);
  }
  if (!isRecord(value)) return undefined;

  const coding = value['coding'];
  return (
    getStringValue(value['text']) ||
    getStringValue(value['display']) ||
    getStringValue(value['code']) ||
    (Array.isArray(coding) ? coding.map(firstText).find(Boolean) : undefined)
  );
}

function getCodes(codeableConcept: unknown): string[] {
  if (!isRecord(codeableConcept)) return [];
  const coding = codeableConcept['coding'];
  if (!Array.isArray(coding)) return [];

  return coding
    .filter(isRecord)
    .map((code) =>
      [getStringValue(code['display']), getStringValue(code['code'])]
        .filter(Boolean)
        .join(' '),
    )
    .filter(Boolean);
}

function getDateValue(value: unknown): string | undefined {
  if (!value) return undefined;
  if (typeof value === 'string') return value;
  if (!isRecord(value)) return undefined;
  return getStringValue(value['start']) || getStringValue(value['end']);
}

function getStringValue(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

function isRecord(value: unknown): value is FhirRecord {
  return typeof value === 'object' && value !== null;
}

function StatusBadge({ status }: { status: ProblemStatus }) {
  const className =
    status === 'active'
      ? 'bg-green-50 text-green-700 ring-green-600/20'
      : status === 'resolved'
        ? 'bg-gray-100 text-gray-700 ring-gray-500/20'
        : 'bg-amber-50 text-amber-700 ring-amber-600/20';

  return (
    <span
      className={`inline-flex items-center rounded-md px-2 py-1 text-xs font-medium ring-1 ring-inset ${className}`}
    >
      {humanize(status)}
    </span>
  );
}

function Badge({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center rounded-md bg-gray-100 px-2 py-1 text-xs font-medium text-gray-700 ring-1 ring-inset ring-gray-500/10">
      {children}
    </span>
  );
}

/**
 * A fact, or nothing. Most conditions record no onset and no resolution date,
 * so a four-cell grid that printed "Unknown" for whatever it lacked spent two
 * of its four cells, on every card, saying so.
 */
function Detail({ label, value }: { label: string; value?: string }) {
  if (!value) return null;
  return (
    <div>
      <dt className="text-xs font-semibold uppercase tracking-wide text-gray-500">
        {label}
      </dt>
      <dd className="mt-1 break-words text-sm text-gray-900">{value}</dd>
    </div>
  );
}

function formatProblemDate(date?: string) {
  if (!date) return undefined;
  return safeFormatDate(date, 'PP', date);
}

function humanize(value: string) {
  return value
    .replace(/[_-]+/g, ' ')
    .replace(/\w\S*/g, (word) => word.charAt(0).toUpperCase() + word.slice(1));
}
