import { FlagIcon } from '@heroicons/react/24/outline';

import { Routes as AppRoutes } from '../../Routes';
import { ClinicalDocument } from '../../models/clinical-document/ClinicalDocument.type';
import { FactList } from '../../shared/components/FactList';
import {
  EmptyStateLink,
  RecordListPage,
} from '../../shared/components/records/RecordListPage';
import { RecordHeaderLink } from '../../shared/components/records/RecordPageHeader';
import { useRecordList } from '../../shared/hooks/useRecordList';
import { safeFormatDate } from '../../shared/utils/dateFormatters';
import { getFhirResource } from '../../shared/utils/fhirResource';
import { firstText, isRecord } from '../../shared/utils/fhirText';
import { buildAddRecordPath } from '../manual-entry/addRecordPath';
import { RecordMoreDetails } from '../provenance/RecordMoreDetails';
import { ManualRecordActions } from '../manual-entry/ManualRecordActions';

const ADD_GOAL_PATH = buildAddRecordPath({
  type: 'goal',
  returnTo: AppRoutes.Goals,
});

interface GoalItem {
  id: string;
  /** Kept for `ManualRecordActions`, which decides for itself whether this
   *  record was typed here or arrived from a provider. */
  document: ClinicalDocument;
  description: string;
  status?: string;
  achievement?: string;
  addresses: string[];
  startDate?: string;
  /** "Hemoglobin A1c: < 6.5 %" — what counts as reaching the goal. */
  target?: string;
  dueDate?: string;
}

/**
 * A goal's target, as one line. FHIR keeps it in `target[]` (a measure plus a
 * detail quantity, string or range), and without it a goal named "Weight" reads
 * as an intention with no number.
 */
function goalTarget(r: Record<string, unknown>): {
  target?: string;
  dueDate?: string;
} {
  const first = Array.isArray(r['target']) ? r['target'][0] : undefined;
  if (!isRecord(first)) return {};
  const quantity = isRecord(first['detailQuantity'])
    ? [
        first['detailQuantity']['comparator'],
        first['detailQuantity']['value'],
        first['detailQuantity']['unit'],
      ]
        .filter((part) => part !== undefined && part !== null && part !== '')
        .join(' ')
    : undefined;
  const detail =
    (typeof first['detailString'] === 'string'
      ? first['detailString']
      : undefined) || quantity;
  const measure = firstText(first['measure']);
  const target = [measure, detail].filter(Boolean).join(': ') || undefined;
  return {
    target,
    dueDate:
      typeof first['dueDate'] === 'string' ? first['dueDate'] : undefined,
  };
}

function mapGoalDocs(docs: ClinicalDocument[]): GoalItem[] {
  return docs.map((d) => {
    const r = getFhirResource<Record<string, unknown>>(d);
    const addresses = Array.isArray(r['addresses'])
      ? (r['addresses'] as unknown[])
          .map((a) => (isRecord(a) ? (a['display'] as string) : undefined))
          .filter((x): x is string => Boolean(x))
      : [];
    return {
      id: d.id,
      document: d,
      description:
        firstText(r['description']) || d.metadata?.display_name || 'Goal',
      status: firstText(r['lifecycleStatus']) || firstText(r['status']),
      achievement: firstText(r['achievementStatus']),
      addresses,
      startDate: (r['startDate'] as string) || d.metadata?.date,
      ...goalTarget(r),
    };
  });
}

function useGoals() {
  return useRecordList<GoalItem>({
    resourceTypes: ['goal'],
    mapDocs: mapGoalDocs,
  });
}

export function GoalsTab() {
  const { items, status, error } = useGoals();

  return (
    <RecordListPage
      title="Goals"
      action={<RecordHeaderLink to={ADD_GOAL_PATH} label="Add goal" compact />}
      status={status}
      error={error}
      loadingText="Loading goals…"
      errorText="Unable to load goals."
      isEmpty={items.length === 0}
      emptyText="No health goals recorded yet."
      emptyIcon={<FlagIcon className="h-6 w-6" />}
      emptyAction={<EmptyStateLink to={ADD_GOAL_PATH} label="Add goal" />}
    >
      {items.map((item) => (
        <article
          key={item.id}
          className="rounded-md bg-white px-4 pb-2 pt-3 shadow-sm ring-1 ring-gray-200"
        >
          <div className="relative flex items-start justify-between pe-8 gap-3">
            {/* The card's actions — View source, Edit, History, Delete — sit
                behind one quiet button in its corner, not a row of buttons
                under every record. */}
            <div className="absolute -end-2 -top-1.5">
              <ManualRecordActions item={item.document} inline />
            </div>
            <div className="min-w-0">
              <h2 className="break-words text-sm font-semibold text-gray-900">
                <bdi>{item.description}</bdi>
              </h2>
              {item.target && (
                <p className="mt-1 text-sm text-gray-800">
                  Target: {item.target}
                  {item.dueDate
                    ? ` by ${safeFormatDate(item.dueDate, 'PP', item.dueDate)}`
                    : ''}
                </p>
              )}
            </div>
            {item.startDate && (
              <span className="shrink-0 text-sm text-gray-500">
                {safeFormatDate(item.startDate, 'PP', '')}
              </span>
            )}
          </div>
          <RecordMoreDetails
            document={item.document}
            title={item.description}
            lead={
              <span className="flex flex-wrap gap-x-1">
                <FactList
                  facts={[
                    // "Active" says nothing once the progress is known.
                    item.achievement,
                    (!item.achievement || item.status !== 'active') &&
                      item.status && (
                        <span className="capitalize">{item.status}</span>
                      ),
                    ...item.addresses,
                  ]}
                />
              </span>
            }
          />
        </article>
      ))}
    </RecordListPage>
  );
}
