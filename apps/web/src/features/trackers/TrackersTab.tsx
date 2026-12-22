import { useEffect, useMemo, useState } from 'react';
import { Reading } from '../../shared/components/Reading';
import {
  ChartBarIcon,
  ChevronRightIcon,
  FaceSmileIcon,
  HeartIcon,
  MoonIcon,
  PlusIcon,
  SparklesIcon,
} from '@heroicons/react/24/outline';
import { format, parseISO } from 'date-fns';

import { useInterfaceLanguage } from '../../app/providers/InterfaceLanguageProvider';
import { useRxDb } from '../../app/providers/RxDbProvider';
import { useUser } from '../../app/providers/UserProvider';
import { WorkflowRecord } from '../../models/workflow-record/WorkflowRecord.type';
import {
  deleteWorkflowRecord,
  listWorkflowRecords,
  upsertWorkflowRecord,
} from '../../repositories/WorkflowRecordRepository';
import { AppPage } from '../../shared/components/AppPage';
import {
  RecordHeaderButton,
  RecordPageHeader,
} from '../../shared/components/records/RecordPageHeader';
import { useUndoableDelete } from '../../shared/hooks/useUndoableDelete';
import { TrackerEntrySheet, type TrackerEntryDraft } from './TrackerEntrySheet';
import {
  TRACKER_ENTRY_KIND,
  type TrackerEntry,
  type TrackerKind,
} from './trackerTypes';

const PAGE_SIZE = 25;

function storageKey(userId: string) {
  return `mere-medical:tracker-entries:${userId}`;
}

export function TrackersTab() {
  const { t } = useInterfaceLanguage();
  const db = useRxDb();
  const user = useUser();
  const deleteWithUndo = useUndoableDelete();
  const [entries, setEntries] = useState<TrackerEntry[]>([]);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [addOpen, setAddOpen] = useState(false);
  const [editing, setEditing] = useState<TrackerEntry>();
  // The sheet slides out still showing the entry, so closing keeps it.
  const openAdd = () => {
    setEditing(undefined);
    setAddOpen(true);
  };

  useEffect(() => {
    let isMounted = true;

    async function fetchEntries() {
      const records = await listWorkflowRecords<TrackerEntry>(
        db,
        user.id,
        TRACKER_ENTRY_KIND,
      );
      if (records.length > 0) {
        if (isMounted) setEntries(records.map((record) => record.payload));
        return;
      }

      const legacyEntries = readLegacyTrackerEntries(user.id);
      if (legacyEntries.length > 0) {
        await Promise.all(
          legacyEntries.map((entry) =>
            saveTrackerEntryRecord(db, user.id, entry),
          ),
        );
        localStorage.removeItem(storageKey(user.id));
      }
      if (isMounted) setEntries(legacyEntries);
    }

    fetchEntries();

    return () => {
      isMounted = false;
    };
  }, [db, user.id]);

  const recentEntries = useMemo(
    () =>
      [...entries]
        .sort(
          (a, b) =>
            new Date(b.recordedAt).getTime() - new Date(a.recordedAt).getTime(),
        )
        .slice(0, limit),
    [entries, limit],
  );

  async function saveEntry(draft: TrackerEntryDraft) {
    const entry: TrackerEntry = {
      id: editing?.id ?? crypto.randomUUID(),
      kind: draft.kind,
      label: draft.label,
      value: draft.value,
      unit: draft.unit,
      recordedAt: new Date(draft.recordedAt).toISOString(),
      note: draft.note,
    };
    await saveTrackerEntryRecord(db, user.id, entry);
    setEntries((current) => [
      entry,
      ...current.filter((candidate) => candidate.id !== entry.id),
    ]);
  }

  async function deleteEntry(id: string) {
    const entry = entries.find((candidate) => candidate.id === id);
    if (!entry) return;
    // Deleted on the tap, with the way back in the toast.
    await deleteWithUndo({
      description: `${entry.label} entry`,
      remove: async () => {
        await deleteWorkflowRecord(db, user.id, id);
        setEntries((current) =>
          current.filter((candidate) => candidate.id !== id),
        );
      },
      restore: async () => {
        await saveTrackerEntryRecord(db, user.id, entry);
        setEntries((current) =>
          [entry, ...current].sort((a, b) =>
            b.recordedAt.localeCompare(a.recordedAt),
          ),
        );
      },
    });
  }

  return (
    <AppPage
      banner={
        <RecordPageHeader
          title="Trackers"
          description="Log symptoms, vitals, mood, sleep, and activity between visits."
          action={
            <RecordHeaderButton onClick={openAdd} label="Add entry" compact />
          }
        />
      }
    >
      <div className="h-full overflow-y-auto bg-gray-50">
        <div className="page-column w-full px-4 py-4 pb-24 sm:px-6 lg:px-8">
          <section className="rounded-md bg-white shadow-sm ring-1 ring-gray-200">
            <h2 className="sr-only">{t('Recent entries')}</h2>
            <div className="divide-y divide-gray-100">
              {recentEntries.length === 0 ? (
                <div className="px-4 py-10 text-center">
                  <SparklesIcon className="mx-auto h-10 w-10 text-gray-400" />
                  <h3 className="mt-3 text-sm font-semibold text-gray-900">
                    No tracker entries yet
                  </h3>
                  <p className="mt-1 text-sm text-gray-600">
                    Add an entry to start a patient-generated history.
                  </p>
                  <button
                    type="button"
                    onClick={openAdd}
                    className="bg-primary hover:bg-primary-700 mt-4 inline-flex min-h-9 items-center gap-2 rounded-md px-4 text-sm font-semibold text-white shadow-sm"
                  >
                    <PlusIcon className="h-5 w-5" />
                    Add entry
                  </button>
                </div>
              ) : (
                recentEntries.map((entry) => (
                  <TrackerEntryRow
                    key={entry.id}
                    entry={entry}
                    onOpen={() => {
                      setEditing(entry);
                      setAddOpen(true);
                    }}
                  />
                ))
              )}
            </div>
          </section>

          {entries.length > limit && (
            <button
              type="button"
              onClick={() => setLimit((current) => current + PAGE_SIZE)}
              className="text-primary-700 hover:bg-primary-50 mt-3 min-h-11 w-full rounded-md bg-white px-4 text-sm font-semibold shadow-sm ring-1 ring-gray-200"
            >
              {t('Show earlier entries')}
            </button>
          )}
        </div>
      </div>
      <TrackerEntrySheet
        open={addOpen}
        onClose={() => setAddOpen(false)}
        entry={editing}
        onSubmit={saveEntry}
        onDelete={deleteEntry}
      />
    </AppPage>
  );
}

/** The whole row opens the entry, where it can be corrected or deleted. */
function TrackerEntryRow({
  entry,
  onOpen,
}: {
  entry: TrackerEntry;
  onOpen: () => void;
}) {
  const { t } = useInterfaceLanguage();
  const Icon = trackerIcon(entry.kind);

  return (
    <button
      type="button"
      onClick={onOpen}
      className="focus-visible:outline-primary flex w-full items-center gap-3 px-4 py-3 text-start hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2"
    >
      <span className="sr-only">{t('Edit entry')}: </span>
      <span className="bg-primary-50 text-primary-700 self-start rounded-md p-2">
        <Icon className="h-5 w-5" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-baseline justify-between gap-x-3">
          <span className="text-sm font-semibold text-gray-900">
            <bdi>{entry.label}</bdi>
          </span>
          <span className="text-xs text-gray-600">
            {formatDateTime(entry.recordedAt)}
          </span>
        </span>
        <span className="block text-sm text-gray-800">
          <Reading>
            {entry.value} {entry.unit}
          </Reading>
        </span>
        {entry.note && (
          <span className="block truncate text-xs text-gray-600">
            <bdi>{entry.note}</bdi>
          </span>
        )}
      </span>
      <ChevronRightIcon
        className="h-4 w-4 shrink-0 text-gray-400 rtl:rotate-180"
        aria-hidden="true"
      />
    </button>
  );
}

function readLegacyTrackerEntries(userId: string): TrackerEntry[] {
  try {
    const raw = localStorage.getItem(storageKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveTrackerEntryRecord(
  db: Parameters<typeof upsertWorkflowRecord>[0],
  userId: string,
  entry: TrackerEntry,
): Promise<WorkflowRecord<TrackerEntry>> {
  return upsertWorkflowRecord(db, {
    id: entry.id,
    user_id: userId,
    kind: TRACKER_ENTRY_KIND,
    payload: entry,
    created_at: entry.recordedAt,
  });
}

function trackerIcon(kind: TrackerKind) {
  if (kind === 'mood') return FaceSmileIcon;
  if (kind === 'sleep') return MoonIcon;
  if (kind === 'activity') return SparklesIcon;
  if (kind === 'vital') return HeartIcon;
  return ChartBarIcon;
}

function formatDateTime(value: string) {
  try {
    return format(parseISO(value), 'MMM d, yyyy h:mm a');
  } catch {
    return value;
  }
}
