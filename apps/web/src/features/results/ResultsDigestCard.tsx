import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRightIcon } from '@heroicons/react/24/outline';

import { Routes as AppRoutes } from '../../Routes';
import { safeFormatDate } from '../../shared/utils/dateFormatters';
import { useInterfaceLanguage } from '../../app/providers/InterfaceLanguageProvider';
import { useResultsData } from './hooks/useResultsData';
import { SummaryCard } from '../summary/components/SummaryListCard';
import { ResultSummary } from './types';
import { recordSearchPath } from '../../shared/utils/recordSearchPath';
import { resultDetailPath } from './utils/resultRoute';

const HIGHLIGHT_COUNT = 4;

/**
 * Compact results digest for the Summary page: headline counts plus the few
 * results that most likely need a look. Each highlight opens its own detail
 * view; the header links to all results. Replaces the previous approach of embedding the entire
 * master–detail Results hub (stat tiles, reference-standard picker and all)
 * inside Summary, so "results" has one canonical home.
 */
export function ResultsDigestCard() {
  const { t } = useInterfaceLanguage();
  const { groups, detailsById, status } = useResultsData('canadian');

  const { totals, highlights } = useMemo(() => {
    const results = groups.flatMap((group) => group.results);
    const byDateDesc = (a: ResultSummary, b: ResultSummary) =>
      (b.date ?? '').localeCompare(a.date ?? '');
    const abnormal = results.filter((result) => result.abnormal);
    return {
      totals: {
        total: results.length,
        labs: results.filter((result) => result.type === 'lab').length,
        imaging: results.filter((result) => result.type === 'imaging').length,
        attention: abnormal.length,
      },
      // Lead with abnormal results; when everything is normal, show the most
      // recent results instead so the card is never an empty box.
      highlights: (abnormal.length > 0 ? abnormal : results)
        .slice()
        .sort(byDateDesc)
        .slice(0, HIGHLIGHT_COUNT),
    };
  }, [groups]);

  const attention = totals.attention > 0;
  return (
    <SummaryCard
      wide
      title={t(attention ? 'Results to check' : 'Latest results')}
      to={
        attention ? `${AppRoutes.Results}?filter=attention` : AppRoutes.Results
      }
      linkLabel={t('See all {count}').replace(
        '{count}',
        `${attention ? totals.attention : totals.total}`,
      )}
    >
      {status === 'loading' ? (
        <p className="mt-3 text-sm text-gray-600">{t('Loading results...')}</p>
      ) : totals.total === 0 ? (
        <p className="mt-3 text-sm text-gray-600">{t('No results found.')}</p>
      ) : (
        <ul className="divide-y divide-gray-100">
          {highlights.map((result) => {
            const detail = detailsById.get(result.detailId);
            const destination =
              detail && (result.type === 'lab' || result.type === 'document')
                ? recordSearchPath(detail.document) ??
                  resultDetailPath(result.detailId)
                : resultDetailPath(result.detailId);
            return (
              <li key={result.detailId}>
                <Link
                  to={destination}
                  className="hover:bg-primary-50 -mx-2 flex min-h-11 items-center gap-3 rounded-md px-2 py-2"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block break-words text-sm font-medium text-gray-900">
                      {result.title}
                    </span>
                    <span className="block text-xs text-gray-600">
                      {safeFormatDate(result.date, 'PP', t('Unknown date'))}
                    </span>
                  </span>
                  <ChevronRightIcon
                    className="h-4 w-4 shrink-0 text-gray-400 rtl:rotate-180"
                    aria-hidden="true"
                  />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </SummaryCard>
  );
}
