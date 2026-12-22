import { Disclosure } from '../../shared/components/Disclosure';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Reading } from '../../shared/components/Reading';
import { useSearchParams } from 'react-router-dom';
import {
  BeakerIcon,
  DocumentTextIcon,
  PhotoIcon,
} from '@heroicons/react/24/outline';

import { AppPage } from '../../shared/components/AppPage';
import { RecordPageHeader } from '../../shared/components/records/RecordPageHeader';
import { safeFormatDate } from '../../shared/utils/dateFormatters';
import { useInterfaceLanguage } from '../../app/providers/InterfaceLanguageProvider';
import { LabHistoryChart } from '../labs/components/LabHistoryChart';
import { LabHistoryTable } from '../labs/components/LabHistoryTable';
import { LabReferenceOverlayControls } from '../labs/components/LabReferenceOverlayControls';
import { LabReferenceStandardControl } from '../labs/components/LabReferenceStandardControl';
import { ReferenceRangeDisplay } from '../../shared/components/ReferenceRangeDisplay';
import { referenceOverlayLabels } from '../labs/enrichment/labEnrichment';
import { LabFlag, ReferenceOverlayMode } from '../labs/enrichment/types';
import { formatResultValue } from './utils/resultNormalization';
import { notableResultStatus, resultStatusLabel } from './utils/resultStatus';
import {
  filterResultGroups,
  resultTotals,
  type ResultFilter,
} from './utils/resultTotals';
import { useListViewParams } from '../../shared/hooks/useListViewParams';
import { useResultsData } from './hooks/useResultsData';
import { useLabReferenceStandard } from '../labs/hooks/useLabReferenceStandard';
import { ResultDetail, ResultGroup, ResultSummary, ResultType } from './types';
import { Routes as AppRoutes } from '../../Routes';
import { RESULT_SELECTION_PARAM } from './utils/resultRoute';
import { useMediaQuery } from '../../shared/hooks/useMediaQuery';

export function ResultsTab() {
  const { t } = useInterfaceLanguage();
  const [searchParams] = useSearchParams();
  const selectedId = searchParams.get(RESULT_SELECTION_PARAM);
  const listParams = new URLSearchParams(searchParams);
  listParams.delete(RESULT_SELECTION_PARAM);
  const listSearch = listParams.toString();
  const [referenceMode, setReferenceMode] = useLabReferenceStandard();
  const { groups, detailsById, status } = useResultsData(referenceMode);
  const { query, setQuery, filterId, setFilterId } =
    useListViewParams<ResultFilter>({ defaultFilter: 'all' });
  const totals = useMemo(() => resultTotals(groups), [groups]);
  const shownGroups = useMemo(
    () => filterResultGroups(groups, query, filterId),
    [groups, query, filterId],
  );
  const showingResult = Boolean(selectedId);
  const contentRef = useRef<HTMLDivElement>(null);
  const desktopLayout = useMediaQuery('(min-width: 1024px)');

  useLayoutEffect(() => {
    // List/detail changes only the query, so the scroll container survives.
    // Start the new phone view at its heading instead of retaining the old
    // list's offset. The shell still restores remembered positions on Back.
    if (!desktopLayout && contentRef.current) contentRef.current.scrollTop = 0;
  }, [desktopLayout, selectedId]);

  return (
    <AppPage
      contentClassName="overflow-y-hidden"
      banner={
        <RecordPageHeader
          title={t(showingResult ? 'Result details' : 'Results')}
          backLink={
            showingResult
              ? {
                  to: `${AppRoutes.Results}${listSearch ? `?${listSearch}` : ''}`,
                  label: 'All results',
                }
              : undefined
          }
          search={
            showingResult && !desktopLayout
              ? undefined
              : {
                  query,
                  onChange: setQuery,
                  placeholder: t('Search results'),
                }
          }
          filters={
            showingResult && !desktopLayout
              ? undefined
              : {
                  selectedId: filterId,
                  onSelect: setFilterId,
                  label: t('Filter results'),
                  items: [
                    { id: 'all', label: t('All'), count: totals.total },
                    {
                      id: 'attention',
                      label: t('Needs attention'),
                      count: totals.attention,
                    },
                    { id: 'labs', label: t('Labs'), count: totals.labs },
                    {
                      id: 'other',
                      label: t('Reports, imaging and other'),
                      count: totals.everythingElse,
                    },
                  ],
                }
          }
          description={t(
            'Labs, imaging, reports, and linked result documents.',
          )}
        />
      }
    >
      <div
        ref={contentRef}
        id="results-scroll-container"
        className="h-full overflow-y-auto"
      >
        <ResultsHubContent
          groups={shownGroups}
          detailsById={detailsById}
          status={status}
          referenceMode={referenceMode}
          setReferenceMode={setReferenceMode}
          narrowed={groups.length > 0}
        />
      </div>
    </AppPage>
  );
}

/** Groups the list shows at first, and adds each time more are asked for. */
const RESULTS_SHOWN = 30;

function ResultsHubContent({
  groups,
  detailsById,
  status,
  referenceMode,
  setReferenceMode,
  narrowed,
}: {
  groups: ResultGroup[];
  detailsById: Map<string, ResultDetail>;
  status: string;
  referenceMode: ReferenceOverlayMode;
  setReferenceMode: (mode: ReferenceOverlayMode) => void;
  /** There are results, so an empty list is down to the search or filter. */
  narrowed: boolean;
}) {
  const { t } = useInterfaceLanguage();
  // The overlay list starts from the saved standard too, so the comparison
  // bands match the table the moment the page opens.
  const [enabledOverlayModes, setEnabledOverlayModes] = useState<
    ReferenceOverlayMode[]
  >(() => [referenceMode]);
  const [searchParams, setSearchParams] = useSearchParams();
  // A long history is shown a stretch at a time. It starts again at the top
  // when the search or the filter changes what the list holds.
  const listKey = `${searchParams.get('q') ?? ''}|${searchParams.get('filter') ?? ''}`;
  const [shownList, setShownList] = useState({
    key: listKey,
    count: RESULTS_SHOWN,
  });
  const shownCount =
    shownList.key === listKey ? shownList.count : RESULTS_SHOWN;
  const visibleGroups = groups.slice(0, shownCount);
  const selectedId = searchParams.get(RESULT_SELECTION_PARAM) || undefined;
  const selectResult = (id: string) => {
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      next.set(RESULT_SELECTION_PARAM, id);
      return next;
    });
  };
  const selectedDetail = useMemo(() => {
    if (selectedId) {
      return detailsById.get(selectedId);
    }
    return groups[0]?.results[0]
      ? detailsById.get(groups[0].results[0].detailId)
      : undefined;
  }, [detailsById, groups, selectedId]);

  return (
    // On a desktop the page is exactly as tall as the window and each column
    // scrolls by itself. With one tall page, clicking a result further down
    // changed a detail pane 2,000px up and the click looked dead.
    <section className="mx-auto flex min-h-full w-full max-w-7xl flex-col gap-3 bg-gray-50 p-3 sm:gap-4 sm:p-4 lg:h-full lg:min-h-[32rem] lg:px-8">
      {/* No page title or blurb here: the banner above carries both. */}
      <div className="flex min-h-0 flex-1 flex-col gap-3 sm:gap-4">
        <div className="grid min-h-0 flex-1 gap-4 lg:grid-rows-[minmax(0,1fr)] lg:grid-cols-[minmax(20rem,0.9fr)_minmax(0,1.4fr)]">
          <section
            aria-label={t('Result list')}
            className={`${selectedId ? 'hidden lg:block' : ''} min-h-0 overflow-y-auto rounded-md border border-gray-200 bg-white shadow-sm`}
          >
            {status === 'loading' ? (
              <div className="p-4 text-sm text-gray-600">
                {t('Loading results...')}
              </div>
            ) : groups.length === 0 ? (
              <div className="p-4 text-sm text-gray-600">
                {t(
                  narrowed
                    ? 'No results match. Clear the search or choose All.'
                    : 'No results found.',
                )}
              </div>
            ) : (
              <>
                {visibleGroups.map((group, index) => (
                  <ResultGroupSection
                    key={group.id}
                    group={group}
                    // Most groups are one result, so a busy day printed the
                    // same "OCT 22, 2026" header over every row. Name the day
                    // once and let the rows that follow sit under it.
                    showDate={
                      index === 0 ||
                      !sameDay(groups[index - 1].date, group.date)
                    }
                    selectedId={selectedDetail?.detailId}
                    onSelect={selectResult}
                  />
                ))}
                {groups.length > shownCount && (
                  <button
                    type="button"
                    onClick={() =>
                      setShownList({
                        key: listKey,
                        count: shownCount + RESULTS_SHOWN,
                      })
                    }
                    className="text-primary-700 min-h-11 w-full border-t border-gray-100 px-3 text-sm font-semibold hover:bg-gray-50"
                  >
                    {t('Show earlier results')}
                  </button>
                )}
                <div className="border-t border-gray-100 px-3 py-1">
                  <Disclosure
                    title={t('Reference ranges')}
                    note={referenceOverlayLabels[referenceMode]}
                  >
                    <LabReferenceStandardControl
                      selectedMode={referenceMode}
                      setSelectedMode={setReferenceMode}
                    />
                  </Disclosure>
                </div>
              </>
            )}
          </section>

          <section
            aria-label={t('Selected result')}
            className={`${selectedId ? '' : 'hidden lg:block'} min-h-0 overflow-y-auto rounded-md border border-gray-200 bg-white shadow-sm`}
          >
            {status === 'loading' ? (
              <div role="status" className="p-4 text-sm text-gray-600">
                {t('Loading result...')}
              </div>
            ) : selectedDetail ? (
              <ResultDetailPanel
                detail={selectedDetail}
                enabledOverlayModes={enabledOverlayModes}
                setEnabledOverlayModes={setEnabledOverlayModes}
              />
            ) : (
              <div className="p-6 text-sm text-gray-600">
                {t(
                  selectedId
                    ? 'This result is no longer available.'
                    : 'Select a result to view details.',
                )}
              </div>
            )}
          </section>
        </div>
      </div>
    </section>
  );
}

function sameDay(a?: string, b?: string): boolean {
  if (!a || !b) return a === b;
  return a.slice(0, 10) === b.slice(0, 10);
}

function ResultGroupSection({
  group,
  showDate = true,
  selectedId,
  onSelect,
}: {
  group: ResultGroup;
  showDate?: boolean;
  selectedId?: string;
  onSelect: (id: string) => void;
}) {
  // Most groups hold exactly one result. Its heading is the order name when
  // there is one, else the result's own title — so the list either printed
  // every name twice, header then row, or, where the two differed ("OCT RNFL
  // report" over "OCT RNFL diagnostic report"), hung a second name for the
  // same item over it as if it headed a group. A one-result group keeps the
  // date as its header and lets the row say the name once; a group that
  // genuinely collects several still gets its heading.
  const namesOneResult = group.results.length === 1;

  return (
    <div className="border-b border-gray-100 last:border-b-0">
      {(showDate || !namesOneResult) && (
        <div className="bg-gray-50 px-3 py-2">
          {showDate && (
            <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
              {safeFormatDate(group.date, 'PP', 'Unknown date')}
            </p>
          )}
          {namesOneResult ? null : (
            <h2 className="line-clamp-2 break-words text-sm font-semibold text-gray-900">
              {group.title}
            </h2>
          )}
        </div>
      )}
      <div className="divide-y divide-gray-100">
        {group.results.map((result) => (
          <ResultRow
            key={result.detailId}
            result={result}
            selected={selectedId === result.detailId}
            onSelect={onSelect}
          />
        ))}
      </div>
    </div>
  );
}

function ResultRow({
  result,
  selected,
  onSelect,
}: {
  result: ResultSummary;
  selected: boolean;
  onSelect: (id: string) => void;
}) {
  const { t } = useInterfaceLanguage();
  const Icon = resultTypeIcon(result.type);

  return (
    <button
      type="button"
      onClick={() => onSelect(result.detailId)}
      className={`grid w-full grid-cols-[auto_minmax(0,1fr)] gap-3 px-3 py-3 text-start hover:bg-blue-50 ${
        selected ? 'bg-blue-50' : ''
      }`}
    >
      <Icon className="mt-0.5 h-5 w-5 text-primary-700" />
      <div className="min-w-0">
        <div className="flex items-start justify-between gap-2">
          {/* Two lines rather than one: "Operative note — examination
              under anesthesia …" lost the part that said what it was. */}
          <p className="line-clamp-2 break-words text-sm font-semibold text-gray-900">
            <bdi>{result.title}</bdi>
          </p>
          <StatusBadge
            abnormal={result.abnormal}
            flag={result.flag}
            status={result.status}
          />
        </div>
        {result.value && (
          <p className="mt-0.5 line-clamp-2 break-words text-sm text-gray-900">
            <Reading>{result.value}</Reading>
          </p>
        )}
        <p className="mt-1 text-xs text-gray-600">
          <bdi>{result.source || resultTypeLabel(result.type)}</bdi>
        </p>
        {result.metadataOnly ? (
          // "Report metadata only" was jargon for: the source sent the
          // name and date, but no values or report text.
          <p className="mt-1 text-xs font-medium text-amber-700">
            {t('Name and date only — no report text')}
          </p>
        ) : null}
      </div>
    </button>
  );
}

function ResultDetailPanel({
  detail,
  enabledOverlayModes,
  setEnabledOverlayModes,
}: {
  detail: ResultDetail;
  enabledOverlayModes: ReferenceOverlayMode[];
  setEnabledOverlayModes: (modes: ReferenceOverlayMode[]) => void;
}) {
  const enabledOverlays = (detail.labOverlays || []).filter((overlay) =>
    enabledOverlayModes.includes(overlay.mode),
  );

  return (
    <div className="space-y-4 p-4">
      <header className="border-b border-gray-200 pb-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
              {resultTypeLabel(detail.type)}
            </p>
            {/* h2: the banner already owns the page's only h1. */}
            <h2 className="mt-1 text-xl font-semibold text-gray-900">
              <bdi>{detail.title}</bdi>
            </h2>
            <p className="mt-1 text-sm text-gray-600">
              {safeFormatDate(
                detail.resultDate || detail.date,
                'PP',
                'Unknown date',
              )}
              {detail.organization ? ` · ${detail.organization}` : ''}
            </p>
          </div>
        </div>
      </header>

      {detail.type === 'lab' && detail.group && detail.lab ? (
        <div className="space-y-4">
          <section className="rounded-md border border-gray-200 p-3">
            <InfoBlock
              label="Latest value"
              value={formatResultValue(detail.lab)}
            />
            {detail.labEvaluation ? (
              <div className="mt-3">
                <ReferenceRangeDisplay
                  range={detail.labEvaluation.referenceRange}
                  ageBand={detail.labEvaluation.referenceAgeBand}
                  citation={detail.labEvaluation.referenceCitation}
                />
                {detail.labEvaluation.referenceNote ? (
                  <p className="mt-1 text-xs text-gray-600">
                    <bdi>{detail.labEvaluation.referenceNote}</bdi>
                  </p>
                ) : null}
              </div>
            ) : null}
          </section>

          <LabReferenceOverlayControls
            overlays={detail.labOverlays || []}
            enabledModes={enabledOverlayModes}
            setEnabledModes={setEnabledOverlayModes}
          />
          <LabHistoryChart
            group={detail.group}
            referenceOverlays={enabledOverlays}
          />
          <LabHistoryTable
            group={detail.group}
            reportsByObservationId={
              new Map([[detail.lab.metadata?.id || '', detail.reports || []]])
            }
          />
        </div>
      ) : (
        <ReportDetailBody detail={detail} />
      )}
      <MetadataFold detail={detail} />
    </div>
  );
}

/** Where a result came from: for a call to the lab, not for reading it. */
function MetadataFold({ detail }: { detail: ResultDetail }) {
  const { t } = useInterfaceLanguage();
  const facts: [string, string | undefined][] = [
    ['Status', resultStatusLabel(detail.status)],
    ['Collected', formatMaybeDate(detail.collectionDate)],
    ['Updated', formatMaybeDate(detail.updatedDate)],
    ['Performer', detail.performer || detail.provider],
    ['Source range', detail.labEvaluation?.sourceReferenceRange],
    ['Accession', detail.accessionId],
    ['Report ID', detail.reportId || detail.studyId],
  ];
  return (
    <Disclosure
      title={t('Details')}
      className="rounded-md border border-gray-200 px-3 py-1"
    >
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {facts.map(
          ([label, value]) =>
            value && <InfoBlock key={label} label={label} value={value} />,
        )}
      </div>
    </Disclosure>
  );
}

function ReportDetailBody({ detail }: { detail: ResultDetail }) {
  return (
    <div className="space-y-4">
      {detail.metadataOnly ? (
        <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          The source sent only a name and date, with no values or report text.
        </div>
      ) : null}
      <TextSection title="Impression" value={detail.impression} />
      <TextSection title="Narrative" value={detail.narrative} />
      <TextSection title="Result note" value={detail.resultNote} />
      {detail.providerComments.length > 0 ? (
        <section>
          <h2 className="text-sm font-semibold text-gray-900">
            Provider comments
          </h2>
          <ul className="mt-2 list-disc space-y-1 ps-5 text-sm text-gray-700">
            {detail.providerComments.map((comment, index) => (
              <li key={`${comment}-${index}`}>{comment}</li>
            ))}
          </ul>
        </section>
      ) : null}
      {detail.linkedDocuments.length > 0 && (
        <section>
          <h2 className="text-sm font-semibold text-gray-900">
            Linked documents and reports
          </h2>
          <div className="mt-2 divide-y divide-gray-100 rounded-md border border-gray-200">
            {detail.linkedDocuments.map((document) => (
              <div key={document.id} className="px-3 py-2">
                <p className="text-sm font-medium text-gray-900">
                  {document.title}
                </p>
                <p className="text-xs text-gray-500">
                  {document.type}
                  {document.date
                    ? ` · ${safeFormatDate(document.date, 'PP', '')}`
                    : ''}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function TextSection({ title, value }: { title: string; value?: string }) {
  if (!value) return null;
  return (
    <section>
      <h2 className="text-sm font-semibold text-gray-900">{title}</h2>
      <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-gray-700">
        <bdi>{value}</bdi>
      </p>
    </section>
  );
}

function InfoBlock({ label, value }: { label: string; value?: string }) {
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
        {label}
      </p>
      <p className="mt-1 break-words text-sm font-medium text-gray-900">
        <bdi>{value || 'Not available'}</bdi>
      </p>
    </div>
  );
}

/**
 * Nothing at all for the ordinary case — see `notableResultStatus`. A row with
 * no badge is a finished, unremarkable result, which is what almost every row
 * is; the badge is for the ones that are not.
 */
function StatusBadge({
  status,
  abnormal,
  flag,
}: {
  status: string;
  abnormal: boolean;
  flag?: LabFlag;
}) {
  const { t } = useInterfaceLanguage();
  const notable = notableResultStatus(status);
  if (!abnormal && !notable) return null;

  const tone = abnormal
    ? 'bg-amber-100 text-amber-800'
    : 'bg-gray-100 text-gray-700';

  return (
    <span
      className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${tone}`}
    >
      {t(abnormal ? (flag && FLAG_LABEL[flag]) || 'Attention' : notable || '')}
    </span>
  );
}

const FLAG_LABEL: Partial<Record<LabFlag, string>> = {
  high: 'High',
  low: 'Low',
  borderline: 'Borderline',
  abnormal: 'Abnormal',
};

function resultTypeIcon(type: ResultType) {
  if (type === 'lab') return BeakerIcon;
  if (type === 'imaging') return PhotoIcon;
  return DocumentTextIcon;
}

function resultTypeLabel(type: ResultType) {
  if (type === 'lab') return 'Lab result';
  if (type === 'imaging') return 'Imaging / radiology';
  if (type === 'diagnostic-report') return 'Diagnostic report';
  if (type === 'document') return 'Document';
  if (type === 'procedure') return 'Procedure';
  return 'Result';
}

function formatMaybeDate(value?: string) {
  return value ? safeFormatDate(value, 'PP', value) : undefined;
}
