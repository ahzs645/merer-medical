import { FormEvent, useEffect, useId, useState } from 'react';
import {
  ChevronRightIcon,
  ClipboardDocumentCheckIcon,
  PlusIcon,
} from '@heroicons/react/24/outline';
import { format, parseISO } from 'date-fns';
import { Link } from 'react-router-dom';

import { useInterfaceLanguage } from '../../app/providers/InterfaceLanguageProvider';
import { Disclosure } from '../../shared/components/Disclosure';
import { useRxDb } from '../../app/providers/RxDbProvider';
import { useUser } from '../../app/providers/UserProvider';
import { ClinicalDocument } from '../../models/clinical-document/ClinicalDocument.type';
import { WorkflowRecord } from '../../models/workflow-record/WorkflowRecord.type';
import { Routes as AppRoutes } from '../../Routes';
import {
  deleteWorkflowRecord,
  listWorkflowRecords,
  upsertWorkflowRecord,
} from '../../repositories/WorkflowRecordRepository';
import { AppPage } from '../../shared/components/AppPage';
import { FormSheet } from '../../shared/components/FormSheet';
import {
  RecordHeaderLink,
  RecordPageHeader,
} from '../../shared/components/records/RecordPageHeader';
import { StylizedSelect } from '../../shared/components/StylizedSelect';
import { resourceTypeLabel } from '../../shared/utils/resourceTypeLabels';
import { formatDisplayText } from '../../shared/utils/StyleUtils';
import { useRecordChangeTick } from '../../shared/utils/recordChangeSignal';
import { buildAddRecordPath } from '../manual-entry/addRecordPath';
import { RecordMoreDetails } from '../provenance/RecordMoreDetails';
import { ManualRecordActions } from '../manual-entry/ManualRecordActions';

type CareResourceType = 'careplan' | 'goal' | 'servicerequest';

type CareDocument = ClinicalDocument & {
  data_record: ClinicalDocument['data_record'] & {
    resource_type: CareResourceType;
  };
};

type LocalCareItem = {
  id: string;
  title: string;
  kind: 'task' | 'reminder';
  dueDate: string;
  note: string;
  completed: boolean;
  createdAt: string;
};

type CareResource = {
  id?: string;
  title?: string;
  description?: string | { text?: string };
  code?: { text?: string };
  status?: string;
  lifecycleStatus?: string;
  intent?: string;
  authoredOn?: string;
  statusDate?: string;
  addresses?: { display?: string }[];
  goal?: { display?: string }[];
};

const CARE_RESOURCE_TYPES: CareResourceType[] = [
  'careplan',
  'goal',
  'servicerequest',
];
const NEW_CARE_PLAN_PATH = buildAddRecordPath({
  type: 'careplan',
  returnTo: AppRoutes.CarePlans,
});

function storageKey(userId: string) {
  return `mere-medical:care-items:${userId}`;
}

export function CarePlansTab() {
  const { t } = useInterfaceLanguage();
  const db = useRxDb();
  const user = useUser();
  const [documents, setDocuments] = useState<CareDocument[]>([]);
  const [status, setStatus] = useState<'loading' | 'success'>('loading');
  // Refetch when a manual record is added, edited, or deleted.
  const recordChangeTick = useRecordChangeTick();
  const [localItems, setLocalItems] = useState<LocalCareItem[]>([]);
  const [adding, setAdding] = useState(false);
  const formFieldId = useId();
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<LocalCareItem['kind']>('task');
  const [dueDate, setDueDate] = useState('');
  const [note, setNote] = useState('');

  useEffect(() => {
    let isMounted = true;

    async function fetchCareDocuments() {
      setStatus('loading');
      const docs = await db.clinical_documents
        .find({
          selector: {
            user_id: user.id,
            'data_record.resource_type': { $in: CARE_RESOURCE_TYPES },
          },
          sort: [{ 'metadata.date': 'desc' }],
        })
        .exec();

      if (!isMounted) return;
      setDocuments(docs.map((doc) => doc.toMutableJSON() as CareDocument));
      setStatus('success');
    }

    fetchCareDocuments();

    return () => {
      isMounted = false;
    };
  }, [db, user.id, recordChangeTick]);

  useEffect(() => {
    let isMounted = true;

    async function fetchLocalItems() {
      const records = await listWorkflowRecords<LocalCareItem>(
        db,
        user.id,
        'care-task',
      );
      if (records.length > 0) {
        if (isMounted) setLocalItems(records.map((record) => record.payload));
        return;
      }

      const legacyItems = readLegacyCareItems(user.id);
      if (legacyItems.length > 0) {
        await Promise.all(
          legacyItems.map((item) => saveCareItemRecord(db, user.id, item)),
        );
        localStorage.removeItem(storageKey(user.id));
      }
      if (isMounted) setLocalItems(legacyItems);
    }

    fetchLocalItems();

    return () => {
      isMounted = false;
    };
  }, [db, user.id, recordChangeTick]);

  const allPlans = documents.filter(
    (doc) => doc.data_record.resource_type === 'careplan',
  );
  const plans = allPlans.filter((doc) => writtenName(doc));
  // Portals send plans with no title, reason or goal. A stack of cards all
  // called "Care plan" hid the ones that say something.
  const unnamedPlans = allPlans.filter((doc) => !writtenName(doc));
  // Goals and referrals each have a page of their own; this one says how many.
  const elsewhere = [
    { to: AppRoutes.Goals, label: 'Goals', type: 'goal' },
    { to: AppRoutes.Referrals, label: 'Referrals', type: 'servicerequest' },
  ]
    .map((link) => ({
      ...link,
      count: documents.filter(
        (doc) => doc.data_record.resource_type === link.type,
      ).length,
    }))
    .filter((link) => link.count > 0);

  function addLocalItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalizedTitle = title.trim();
    if (!normalizedTitle) return;

    const item: LocalCareItem = {
      id: crypto.randomUUID(),
      title: normalizedTitle,
      kind,
      dueDate,
      note: note.trim(),
      completed: false,
      createdAt: new Date().toISOString(),
    };
    saveCareItemRecord(db, user.id, item);
    setLocalItems((items) => [item, ...items]);
    setTitle('');
    setKind('task');
    setDueDate('');
    setNote('');
    setAdding(false);
  }

  function toggleLocalItem(id: string) {
    setLocalItems((items) => {
      const next = items.map((item) =>
        item.id === id ? { ...item, completed: !item.completed } : item,
      );
      const changed = next.find((item) => item.id === id);
      if (changed) saveCareItemRecord(db, user.id, changed);
      return next;
    });
  }

  function deleteLocalItem(id: string) {
    deleteWorkflowRecord(db, user.id, id);
    setLocalItems((items) => items.filter((item) => item.id !== id));
  }

  return (
    <AppPage
      banner={
        <RecordPageHeader
          title="Care plans"
          description="Care plans, goals, orders, and your own checklist tasks and reminders."
          action={
            <RecordHeaderLink
              to={NEW_CARE_PLAN_PATH}
              label="New care plan"
              compact
            />
          }
        />
      }
    >
      <div className="h-full overflow-y-auto bg-gray-50">
        <div className="mx-auto grid w-full max-w-7xl grid-cols-1 gap-4 px-4 py-4 pb-24 sm:px-6 lg:px-8 lg:grid-cols-[minmax(0,1fr)_360px]">
          <section className="grid content-start gap-4">
            {status === 'loading' ? (
              <div className="rounded-md bg-white p-8 text-center text-gray-600 shadow-sm ring-1 ring-gray-200">
                Loading care plan records...
              </div>
            ) : allPlans.length === 0 ? (
              <div className="rounded-md bg-white p-8 text-center shadow-sm ring-1 ring-gray-200">
                <ClipboardDocumentCheckIcon className="mx-auto h-10 w-10 text-gray-400" />
                <h2 className="mt-3 text-sm font-semibold text-gray-900">
                  No care plans yet
                </h2>
                <p className="mt-1 text-sm text-gray-600">
                  They appear here once synced, imported or added.
                </p>
                <Link
                  to={NEW_CARE_PLAN_PATH}
                  className="mt-4 inline-flex items-center justify-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-semibold text-white shadow-sm hover:bg-primary-700"
                >
                  <PlusIcon className="h-5 w-5" />
                  Create care plan
                </Link>
              </div>
            ) : (
              <>
                {plans.length > 0 && (
                  <div className="divide-y divide-gray-100 rounded-md bg-white shadow-sm ring-1 ring-gray-200">
                    {plans.map((item) => (
                      <CareResourceRow key={item.id} item={item} />
                    ))}
                  </div>
                )}
                {unnamedPlans.length > 0 && (
                  <Disclosure
                    className="rounded-md bg-white px-4 py-1 shadow-sm ring-1 ring-gray-200"
                    title={`${t('Plans sent without a name')} (${unnamedPlans.length})`}
                  >
                    <div className="-mx-4 divide-y divide-gray-100">
                      {unnamedPlans.map((item) => (
                        <CareResourceRow key={item.id} item={item} />
                      ))}
                    </div>
                  </Disclosure>
                )}
              </>
            )}
            {elsewhere.length > 0 && (
              <nav
                aria-label={t('Related records')}
                className="divide-y divide-gray-100 rounded-md bg-white shadow-sm ring-1 ring-gray-200"
              >
                {elsewhere.map(({ to, label, count }) => (
                  <Link
                    key={to}
                    to={to}
                    className="flex min-h-11 items-center justify-between gap-3 px-4 py-2 text-sm font-semibold text-gray-900 hover:bg-gray-50"
                  >
                    {t(label)}
                    <span className="flex items-center gap-1 font-normal text-gray-600">
                      {count}
                      <ChevronRightIcon
                        className="h-4 w-4 text-gray-400 rtl:rotate-180"
                        aria-hidden="true"
                      />
                    </span>
                  </Link>
                ))}
              </nav>
            )}
          </section>

          <aside className="grid content-start gap-4">
            <section className="rounded-md bg-white shadow-sm ring-1 ring-gray-200">
              <div className="flex items-center justify-between gap-2 border-b border-gray-200 px-4 py-2">
                <h2 className="text-sm font-semibold text-gray-900">
                  Checklist
                </h2>
                <button
                  type="button"
                  onClick={() => setAdding(true)}
                  aria-haspopup="dialog"
                  aria-label="Add task or reminder"
                  className="text-primary-700 hover:text-primary-900 inline-flex min-h-9 items-center gap-1 text-sm font-semibold"
                >
                  <PlusIcon aria-hidden="true" className="h-4 w-4" />
                  Add
                </button>
              </div>
              <div className="divide-y divide-gray-100">
                {localItems.length === 0 ? (
                  <p className="px-4 py-4 text-sm text-gray-600">
                    No tasks or reminders yet.
                  </p>
                ) : (
                  localItems.map((item) => (
                    <div key={item.id} className="px-4 py-3">
                      <div className="flex items-start gap-3">
                        <input
                          type="checkbox"
                          checked={item.completed}
                          onChange={() => toggleLocalItem(item.id)}
                          className="mt-1 h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary"
                        />
                        <div className="min-w-0 flex-1">
                          <p
                            className={`text-sm font-medium ${
                              item.completed
                                ? 'text-gray-500 line-through'
                                : 'text-gray-900'
                            }`}
                          >
                            <bdi>{item.title}</bdi>
                          </p>
                          <div className="mt-1 flex flex-wrap gap-2 text-xs text-gray-600">
                            <span className="capitalize">{item.kind}</span>
                            {item.dueDate && (
                              <span>Due {formatDate(item.dueDate)}</span>
                            )}
                          </div>
                          {item.note && (
                            <p className="mt-2 whitespace-pre-line text-sm text-gray-600">
                              <bdi>{item.note}</bdi>
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => deleteLocalItem(item.id)}
                          className="text-xs font-medium text-gray-500 hover:text-red-600"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>
          </aside>
        </div>
      </div>
      <FormSheet
        open={adding}
        title="Add task or reminder"
        onRequestClose={() => setAdding(false)}
        narrow
      >
        <form onSubmit={addLocalItem} className="px-4 py-4 sm:px-6">
          {/* Labels, not placeholders: placeholder text is gone the moment
                  you type, and "Task/Reminder" beside a bare date picker gives
                  a half-filled form nothing to read back from. */}
          <div className="grid gap-3">
            <div>
              <label
                htmlFor={`${formFieldId}-title`}
                className="block text-sm font-medium text-gray-700"
              >
                What do you need to do?
              </label>
              <input
                id={`${formFieldId}-title`}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                className="mt-1 min-h-9 w-full rounded-md border border-gray-300 px-3 py-2 text-sm shadow-sm focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label
                  htmlFor={`${formFieldId}-kind`}
                  className="block text-sm font-medium text-gray-700"
                >
                  Kind
                </label>
                <div className="mt-1">
                  <StylizedSelect
                    id={`${formFieldId}-kind`}
                    value={kind}
                    onChange={(value) =>
                      setKind(value as LocalCareItem['kind'])
                    }
                    options={[
                      { value: 'task', label: 'Task' },
                      { value: 'reminder', label: 'Reminder' },
                    ]}
                  />
                </div>
              </div>
              <div>
                <label
                  htmlFor={`${formFieldId}-due`}
                  className="block text-sm font-medium text-gray-700"
                >
                  Due
                </label>
                <input
                  id={`${formFieldId}-due`}
                  type="date"
                  value={dueDate}
                  onChange={(event) => setDueDate(event.target.value)}
                  className="mt-1 min-h-9 w-full rounded-md border border-gray-300 px-3 py-2 text-sm shadow-sm focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>
            </div>
            <div>
              <label
                htmlFor={`${formFieldId}-note`}
                className="block text-sm font-medium text-gray-700"
              >
                Note{' '}
                <span className="font-normal text-gray-500">(optional)</span>
              </label>
              <textarea
                id={`${formFieldId}-note`}
                value={note}
                onChange={(event) => setNote(event.target.value)}
                rows={3}
                className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm shadow-sm focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
            <button
              type="submit"
              className="inline-flex min-h-9 items-center justify-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-semibold text-white shadow-sm hover:bg-primary-700"
            >
              <PlusIcon className="h-5 w-5" />
              Add item
            </button>
          </div>
        </form>
      </FormSheet>
    </AppPage>
  );
}

function CareResourceRow({ item }: { item: CareDocument }) {
  const resource = getCareResource(item);
  const date =
    item.metadata?.date || resource?.authoredOn || resource?.statusDate;
  const status =
    resource?.status || resource?.lifecycleStatus || resource?.intent || '';
  const name = displayName(item);
  const description =
    typeof resource?.description === 'string'
      ? resource.description
      : resource?.description?.text;

  return (
    <article className="relative px-4 pb-1 pt-3">
      {/* View source, Edit, History and Delete, behind one quiet button. */}
      <div className="absolute end-2 top-2.5">
        <ManualRecordActions item={item} inline />
      </div>
      <h3 className="pe-8 text-sm font-semibold text-gray-900">
        <bdi>{name}</bdi>
      </h3>
      {/* A goal's description is often its name — "Lower hemoglobin A1c below
          7%" printed as the title and again as the line under it. */}
      {description && description.trim() !== name.trim() && (
        <p className="mt-2 whitespace-pre-line text-sm text-gray-600">
          {description}
        </p>
      )}
      <RecordMoreDetails
        document={item}
        title={name}
        lead={[status && formatDisplayText(status), date && formatDate(date)]
          .filter(Boolean)
          .join(' · ')}
      />
    </article>
  );
}

function readLegacyCareItems(userId: string): LocalCareItem[] {
  try {
    const raw = localStorage.getItem(storageKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveCareItemRecord(
  db: Parameters<typeof upsertWorkflowRecord>[0],
  userId: string,
  item: LocalCareItem,
): Promise<WorkflowRecord<LocalCareItem>> {
  return upsertWorkflowRecord(db, {
    id: item.id,
    user_id: userId,
    kind: 'care-task',
    payload: item,
    created_at: item.createdAt,
  });
}

/**
 * The name on the card.
 *
 * `resource.id` used to end the fallback chain, and portals hand out care plans
 * with no title, description or code at all — so seven of the eight plans in
 * the demo set rendered their opaque source identifier as the heading
 * ("abe3196c-2f56-43e1-9fb1-cd78b4c3f270", "TJxi4Rbf6Cp1aiFxX0ua9XXyVGa2a67…").
 * An id is not a name. When there is nothing to call the record, say what kind
 * of record it is.
 */
function displayName(item: CareDocument) {
  return (
    writtenName(item) || resourceTypeLabel(item.data_record.resource_type, 1)
  );
}

/** A name the record itself gives, or else what the plan is for or aims at. */
function writtenName(item: CareDocument) {
  const resource = getCareResource(item);
  const list = (entries?: { display?: string }[]) =>
    entries?.flatMap((entry) => entry.display?.trim() || []).join(', ');
  return (
    item.metadata?.display_name ||
    resource?.title ||
    (typeof resource?.description === 'string'
      ? resource.description
      : resource?.description?.text) ||
    resource?.code?.text ||
    list(resource?.addresses) ||
    list(resource?.goal)
  );
}

function getCareResource(item: CareDocument) {
  const raw = item.data_record.raw as { resource?: CareResource } | undefined;
  return raw?.resource;
}

function formatDate(value: string) {
  try {
    return format(parseISO(value), 'MMM d, yyyy');
  } catch {
    return value;
  }
}
