import { Reading } from '../../../shared/components/Reading';
import { useEffect, useState } from 'react';

import { useRxDb } from '../../../app/providers/RxDbProvider';
import { useUser } from '../../../app/providers/UserProvider';
import { Routes as AppRoutes } from '../../../Routes';
import { listWorkflowRecords } from '../../../repositories/WorkflowRecordRepository';
import { useInterfaceLanguage } from '../../../app/providers/InterfaceLanguageProvider';
import { safeFormatDate } from '../../../shared/utils/dateFormatters';
import {
  TRACKER_ENTRY_KIND,
  type TrackerEntry,
} from '../../trackers/trackerTypes';
import { SummaryListCard } from './SummaryListCard';

/**
 * Surfaces patient-logged tracker entries (symptoms, vitals, mood, sleep,
 * activity) on the Summary dashboard. Trackers used to live only on their own
 * Utilities tab and never appeared anywhere else; this gives that
 * patient-generated data a home on the main dashboard. Renders nothing when
 * there are no entries.
 */
export function TrackersSummaryCard() {
  const db = useRxDb();
  const user = useUser();
  const { t } = useInterfaceLanguage();
  const [entries, setEntries] = useState<TrackerEntry[]>([]);

  useEffect(() => {
    let mounted = true;
    listWorkflowRecords<TrackerEntry>(db, user.id, TRACKER_ENTRY_KIND).then(
      (records) => {
        if (!mounted) return;
        setEntries(
          records
            .map((record) => record.payload)
            .sort(
              (a, b) =>
                new Date(b.recordedAt).getTime() -
                new Date(a.recordedAt).getTime(),
            ),
        );
      },
    );
    return () => {
      mounted = false;
    };
  }, [db, user.id]);

  if (entries.length === 0) return null;

  return (
    <SummaryListCard
      title={t('Trackers')}
      to={AppRoutes.Trackers}
      rows={entries.map((entry) => ({
        id: entry.id,
        title: entry.label,
        detail: (
          <Reading>
            {entry.value} {entry.unit}
          </Reading>
        ),
        date: safeFormatDate(entry.recordedAt, 'PP', ''),
      }))}
    />
  );
}
