import { useEffect, useState } from 'react';

import { useInterfaceLanguage } from '../../../app/providers/InterfaceLanguageProvider';
import { getReviewedCase } from '../../../shared/storage/fileStore';
import { formatRecordDate } from '../../../shared/utils/dateFormatters';

/** Says that a scan has a copy reviewed in the CBCT viewer, and since when. */
export function ReviewedCaseNote({
  setId,
  refresh,
}: {
  setId: string;
  /** Change this to look again, e.g. when the viewer closes. */
  refresh: unknown;
}) {
  const { t } = useInterfaceLanguage();
  const [savedAt, setSavedAt] = useState<number | null>(null);
  useEffect(() => {
    let cancelled = false;
    getReviewedCase(setId)
      .then((saved) => !cancelled && setSavedAt(saved?.createdAt ?? null))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [setId, refresh]);
  if (savedAt === null) return null;
  return (
    <p className="text-xs text-gray-600">
      {t('Reviewed copy saved {date}').replace(
        '{date}',
        formatRecordDate(new Date(savedAt).toISOString(), ''),
      )}
    </p>
  );
}
