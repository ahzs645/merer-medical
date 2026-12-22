import { useMemo } from 'react';
import { Link } from 'react-router-dom';

import { Routes as AppRoutes } from '../../Routes';
import { useInterfaceLanguage } from '../../app/providers/InterfaceLanguageProvider';
import { AppPage } from '../../shared/components/AppPage';
import { EmptyState } from '../../shared/components/records/RecordListPage';
import {
  RecordHeaderLink,
  RecordPageHeader,
} from '../../shared/components/records/RecordPageHeader';
import { safeFormatDate } from '../../shared/utils/dateFormatters';
import { ALL_RECORD_CATEGORIES, RECORD_GROUPS } from './recordCategories';
import {
  categoryCount,
  countForCategory,
  latestRecordDate,
  useRecordCounts,
  type CategoryCount,
} from './useRecordCounts';
import { useListViewParams } from '../../shared/hooks/useListViewParams';
import { useRecordSearch } from '../../shared/components/useRecordSearch';
import { resourceTypeLabel } from '../../shared/utils/resourceTypeLabels';
import { TIMELINE_QUERY_PARAM } from '../timeline/timelineQueryParam';

/** How many categories the wide-viewport overview ranks before it stops. */
const OVERVIEW_ROWS = 6;

/**
 * Sub-label under a category name: a tally, or — where there is no honest
 * single number to show — what the category holds.
 *
 * Five of these cards are combined views with no 1:1 resource tally, and they
 * used to read "Not counted", which on a phone was the whole story: Labs,
 * Vitals, Imaging, All results and My conditions all announcing an absence,
 * with the footnote that explains why living in a `lg`-only block. A card
 * saying what it is beats a card saying what it could not compute.
 */
function countText(
  count: CategoryCount,
  blurb: string | undefined,
  t: (text: string) => string,
): string {
  switch (count.kind) {
    case 'count':
      // A format string, not a sentence built in English and looked up: "13
      // records" is one of an unbounded set, so every counted card on this hub
      // stayed English in Arabic.
      return (
        count.value === 1 ? t('{count} record') : t('{count} records')
      ).replace('{count}', `${count.value}`);
    case 'pending':
      return t('Counting…');
    case 'unavailable':
      return blurb ? t(blurb) : t('Count unavailable');
    default:
      return blurb ? t(blurb) : t('Not counted');
  }
}

/**
 * Records landing page: search the user's records, or browse grouped category
 * cards with approximate counts. Replaces the old
 * redirect straight to Labs and gives the low-discoverability categories
 * (Referrals, Histories, Providers, …) a real home.
 *
 * The card grid is the only Records navigation below `lg`. From `lg` up the
 * side rail already lists the same categories, groups and counts immediately
 * to the left, so the grid only appears there as search results and browsing
 * gets an overview the rail can't give instead.
 */
export function RecordsHub() {
  const { t } = useInterfaceLanguage();
  // Search lives in the URL, so the view survives Back, can be linked, and
  // comes back the same length it left — see useListViewParams.
  const { query, setQuery } = useListViewParams();
  const recordCounts = useRecordCounts();
  const q = query.trim().toLowerCase();
  const searching = q.length > 0;
  const {
    hits,
    searching: searchingRecords,
    error: searchError,
  } = useRecordSearch(query);

  const groups = useMemo(() => {
    if (!q) return RECORD_GROUPS;
    return RECORD_GROUPS.map((group) => ({
      ...group,
      items: group.items.filter((item) => item.label.toLowerCase().includes(q)),
    })).filter((group) => group.items.length > 0);
  }, [q]);

  return (
    <AppPage
      banner={
        <RecordPageHeader
          title="Records"
          search={{
            query,
            onChange: setQuery,
            placeholder: 'Search records',
            label: 'Search records and categories',
          }}
          // The hub is where "add a record of some kind" belongs: every
          // category page already carries its own typed add button, and this
          // is the one page that covers the types that don't have one.
          action={
            <RecordHeaderLink
              to={AppRoutes.AddRecord}
              label="Add record"
              compact
            />
          }
        />
      }
    >
      <div className="h-full overflow-y-auto bg-gray-50">
        <div className="page-column grid w-full grid-cols-1 gap-6 px-4 py-4 pb-24 sm:px-6 lg:px-8">
          {searching && (
            <section
              aria-labelledby="record-search-heading"
              aria-busy={searchingRecords}
            >
              <h2
                id="record-search-heading"
                className="mb-2 text-sm font-semibold text-gray-900"
              >
                {t('Matching records')}
              </h2>
              {q.length < 2 ? (
                <p className="text-sm text-gray-600">
                  {t('Type at least 2 characters to search your records.')}
                </p>
              ) : searchingRecords ? (
                <p role="status" className="text-sm text-gray-600">
                  {t('Searching records…')}
                </p>
              ) : searchError ? (
                <p role="alert" className="text-sm text-red-700">
                  {t('Unable to search records. Try again.')}
                </p>
              ) : hits.length > 0 ? (
                <>
                  <ul className="divide-y divide-gray-200 overflow-hidden rounded-md bg-white shadow-sm ring-1 ring-gray-200">
                    {hits.map((hit) => (
                      <li key={hit.id}>
                        <Link
                          to={hit.path}
                          className="hover:bg-primary-50 flex min-h-9 flex-col gap-1 px-4 py-3"
                        >
                          <span className="break-words text-sm font-semibold text-gray-900">
                            {hit.name}
                          </span>
                          <span className="text-xs text-gray-600">
                            {t(resourceTypeLabel(hit.resourceType, 1))} ·{' '}
                            {hit.dateLabel}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                  <Link
                    to={`${AppRoutes.Timeline}?${TIMELINE_QUERY_PARAM}=${encodeURIComponent(query.trim())}`}
                    className="text-primary-700 mt-2 inline-flex min-h-9 items-center text-sm font-semibold underline"
                  >
                    {t('Search Timeline')}
                  </Link>
                </>
              ) : groups.length > 0 ? (
                <p className="text-sm text-gray-600">
                  {t('No matching records. Browse the categories below.')}
                </p>
              ) : (
                <EmptyState
                  text={`No records or categories match “${query}”.`}
                />
              )}
            </section>
          )}
          {groups.length > 0 && (
            <>
              {!searching && <RecordsOverview />}
              <div className={`grid gap-6 ${searching ? '' : 'lg:hidden'}`}>
                {groups.map((group) => (
                  <section key={group.heading}>
                    <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
                      {group.heading}
                    </h2>
                    {/* Columns are sized in rem, so enlarged phone text drops
                        to one column instead of squeezing "Measurements" out
                        of a half-width card. */}
                    <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,8.5rem),1fr))] gap-2 sm:gap-3 lg:grid-cols-3">
                      {group.items.map((item) => {
                        const Icon = item.icon;
                        const count = categoryCount(item, recordCounts);
                        return (
                          <Link
                            key={item.to}
                            to={item.to}
                            className="hover:ring-primary-300 hover:bg-primary-50 flex items-center gap-2.5 rounded-md bg-white p-3 shadow-sm ring-1 ring-gray-200 sm:gap-3 sm:p-4"
                          >
                            <span className="bg-primary-50 text-primary-700 flex h-9 w-9 shrink-0 items-center justify-center rounded-full sm:h-10 sm:w-10">
                              <Icon className="h-5 w-5" />
                            </span>
                            <span className="min-w-0 break-words">
                              <span className="block text-sm font-semibold leading-snug text-gray-900">
                                <bdi>{item.label}</bdi>
                              </span>
                              {/* One colour for both: the sub-label is a
                                  tally or a description, and both are content.
                                  gray-400 at 12px is 2.54:1 on white, well
                                  under the 4.5 AA asks for small text; gray-600
                                  clears it at 7:1. */}
                              <span className="block text-xs text-gray-600">
                                {countText(count, item.blurb, t)}
                              </span>
                            </span>
                          </Link>
                        );
                      })}
                    </div>
                  </section>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </AppPage>
  );
}

/**
 * Wide-viewport landing. Re-listing the categories would just mirror the side
 * rail, so this ranks the categories that actually hold records by their most
 * recent record — ordering and dates the rail doesn't show.
 */
function RecordsOverview() {
  const { t } = useInterfaceLanguage();
  const { counts, latest, status } = useRecordCounts();

  const recent = useMemo(
    () =>
      ALL_RECORD_CATEGORIES.map((category) => ({
        category,
        count: countForCategory(category, counts) ?? 0,
        date: latestRecordDate(category, latest),
      }))
        .filter((entry) => entry.count > 0)
        .sort(
          (a, b) =>
            (b.date ? Date.parse(b.date) : 0) -
              (a.date ? Date.parse(a.date) : 0) || b.count - a.count,
        )
        .slice(0, OVERVIEW_ROWS),
    [counts, latest],
  );

  return (
    <section className="hidden gap-6 lg:grid">
      <div className="rounded-md bg-white p-6 shadow-sm ring-1 ring-gray-200">
        <h2 className="text-base font-semibold text-gray-900">
          What is in Records
        </h2>
        <p className="mt-1 text-sm text-gray-600">
          Everything imported from your connected providers: results, your
          health profile, visits and care, documents, and the dental and
          optometry workspaces. Pick a category from the list on the left, or
          search above to jump straight to one.
        </p>
        {status === 'success' && recent.length === 0 && (
          <p className="mt-3 text-sm text-gray-600">
            Nothing has been imported yet.{' '}
            <Link
              to={AppRoutes.AddConnection}
              className="text-primary-700 hover:text-primary-900 font-medium underline"
            >
              Add a patient portal
            </Link>{' '}
            to start pulling in your history.
          </p>
        )}
      </div>

      {recent.length > 0 && (
        <div>
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
            Most recent records
          </h2>
          <ul className="divide-y divide-gray-200 overflow-hidden rounded-md bg-white shadow-sm ring-1 ring-gray-200">
            {recent.map(({ category, count, date }) => {
              const Icon = category.icon;
              return (
                <li key={category.to}>
                  <Link
                    to={category.to}
                    className="hover:bg-primary-50 flex items-center gap-3 px-4 py-3"
                  >
                    <span className="bg-primary-50 text-primary-700 flex h-9 w-9 shrink-0 items-center justify-center rounded-full">
                      <Icon className="h-5 w-5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-gray-900">
                        {category.label}
                      </span>
                      <span className="block text-xs text-gray-500">
                        {t(
                          count === 1 ? '{count} record' : '{count} records',
                        ).replace('{count}', `${count}`)}
                      </span>
                    </span>
                    {date && (
                      <span className="shrink-0 text-xs text-gray-500">
                        Latest {safeFormatDate(date, 'PP')}
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
          <p className="mt-2 text-xs text-gray-500">
            Combined views such as Labs, Vitals, Imaging and All results are not
            tallied, so they never appear here — open them from the list on the
            left.
          </p>
        </div>
      )}
    </section>
  );
}
