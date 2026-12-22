import { useState } from 'react';
import { Reading } from '../../../shared/components/Reading';
import { Link } from 'react-router-dom';

import { ChevronDownIcon, ChevronRightIcon } from '@heroicons/react/24/outline';

import { useInterfaceLanguage } from '../../../app/providers/InterfaceLanguageProvider';
import { safeFormatDate } from '../../../shared/utils/dateFormatters';
import {
  buildLabReferenceEvaluation,
  summarizeLabGroupStatus,
} from '../enrichment/labEnrichment';
import {
  LabFlag,
  ReferenceContext,
  ReferenceOverlayMode,
} from '../enrichment/types';
import { LabGroup, ReportLink } from '../types';
import { formatLabValue, getLabDetailLink } from '../utils/labFormatters';
import { LabHistoryPanel } from './LabHistoryPanel';
import { LinkedReportList } from './LinkedReportList';

export function LabsTable({
  groups,
  reportsByObservationId,
  title,
  description,
  referenceMode,
  referenceContext,
}: {
  groups: LabGroup[];
  reportsByObservationId: Map<string, ReportLink[]>;
  title?: string;
  description?: string;
  referenceMode: ReferenceOverlayMode;
  referenceContext?: ReferenceContext;
}) {
  const { t } = useInterfaceLanguage();
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(new Set());

  function toggleExpanded(key: string) {
    setExpandedKeys((current) => {
      const next = new Set(current);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  }

  return (
    <section className="overflow-hidden rounded-md bg-white shadow-sm ring-1 ring-gray-200">
      {title ? (
        <div className="border-b border-gray-200 px-3 py-3 sm:px-5 sm:py-4">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="text-base font-semibold text-gray-900">
                {t(title)}
              </h2>
              {description ? (
                <p className="mt-1 hidden text-sm text-gray-600 sm:block">
                  {t(description)}
                </p>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
      {/* `table-shell` measures this column, not the window: see styles.css.
          The table only earns its place once it has ~50rem to lay out in, and
          between 768px and ~1360px it did not — the rail and the records side
          nav had taken the width the breakpoint assumed was there. */}
      <div className="table-shell">
        <div className="table-shell-cards divide-y divide-gray-200">
          {groups.map((group) => (
            <LabMobileRow
              key={group.key}
              group={group}
              expanded={expandedKeys.has(group.key)}
              onToggle={() => toggleExpanded(group.key)}
              reportsByObservationId={reportsByObservationId}
              referenceMode={referenceMode}
              referenceContext={referenceContext}
            />
          ))}
        </div>
        <div className="table-shell-table overflow-x-auto">
          <div className="min-w-[50rem]">
            <div className="grid grid-cols-[minmax(14rem,1.5fr)_minmax(8rem,0.8fr)_minmax(8rem,0.7fr)_minmax(13rem,1.15fr)_minmax(7rem,0.65fr)] gap-3 border-b border-gray-200 bg-gray-50 px-4 py-3 text-xs font-semibold uppercase tracking-wide text-gray-500">
              <div>{t('Lab test')}</div>
              <div>{t('Latest')}</div>
              <div>{t('Date')}</div>
              <div>{t('Linked report')}</div>
              <div>{t('Status')}</div>
            </div>
            <div className="divide-y divide-gray-200">
              {groups.map((group) => (
                <LabTableRow
                  key={group.key}
                  group={group}
                  expanded={expandedKeys.has(group.key)}
                  onToggle={() => toggleExpanded(group.key)}
                  reportsByObservationId={reportsByObservationId}
                  referenceMode={referenceMode}
                  referenceContext={referenceContext}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function LabMobileRow({
  group,
  expanded,
  onToggle,
  reportsByObservationId,
  referenceMode,
  referenceContext,
}: {
  group: LabGroup;
  expanded: boolean;
  onToggle: () => void;
  reportsByObservationId: Map<string, ReportLink[]>;
  referenceMode: ReferenceOverlayMode;
  referenceContext?: ReferenceContext;
}) {
  const { t } = useInterfaceLanguage();
  const latest = group.labs[0],
    latestReference = buildLabReferenceEvaluation({
      group,
      lab: latest,
      mode: referenceMode,
      referenceContext,
    }),
    statusSummary = summarizeLabGroupStatus(
      group,
      referenceMode,
      referenceContext,
    );

  return (
    <section>
      {/* The row was a `div[role="button"]` calling `navigate()`, with the
          expand control nested inside it — so it had no href to open in a new
          tab or copy, it announced itself as a button while behaving as a link,
          and it wrapped a second control inside a first. Two siblings instead:
          a real Link to the detail page, and a real button for the history. */}
      <div className="flex items-center gap-2 px-3 py-2.5 hover:bg-blue-50">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={expanded}
          className="-my-1 flex h-9 w-9 shrink-0 items-center justify-center rounded text-gray-500 hover:bg-gray-100 hover:text-gray-900"
          aria-label={`${expanded ? t('Collapse') : t('Expand')} ${group.name}`}
        >
          {expanded ? (
            <ChevronDownIcon className="h-5 w-5" />
          ) : (
            <ChevronRightIcon className="h-5 w-5" />
          )}
        </button>
        <Link
          to={getLabDetailLink(group.key)}
          className="min-w-0 flex-1 rounded text-start focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-600"
        >
          <div className="min-w-0 flex-1">
            {/* Wraps so a long value ("16.0 x 15.0 x 40 mm") or enlarged
                text drops the value under the name instead of pushing the
                row past the card's edge. */}
            <div className="flex flex-wrap items-start justify-between gap-x-2">
              <div className="min-w-0 flex-1 basis-32">
                <h2 className="break-words text-sm font-semibold leading-5 text-gray-900">
                  <bdi>{group.name}</bdi>
                </h2>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-gray-600">
                  {group.code ? <Reading>LOINC {group.code}</Reading> : null}
                  <span>
                    {group.labs.length}{' '}
                    {t(group.labs.length === 1 ? 'result' : 'results')}
                  </span>
                </div>
              </div>
              <div
                className={`ms-auto min-w-0 max-w-full break-words text-end text-sm font-semibold ${getFlagTextClass(
                  latestReference.flag,
                )}`}
              >
                {formatLabValue(latest) ? (
                  <Reading>{formatLabValue(latest)}</Reading>
                ) : (
                  t('No value')
                )}
              </div>
            </div>
            <div className="mt-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs">
              <span className="text-gray-600">
                {safeFormatDate(latest.metadata?.date, 'PP', t('Unknown'))}
              </span>
              <span className="flex flex-wrap items-center gap-x-2">
                {/* Same flag that colours the value above, so the two agree. */}
                <span
                  className={`font-semibold ${getLatestStatusClass(
                    latestReference.flag,
                  )}`}
                >
                  {getLatestStatusLabel(latestReference.flag)}
                </span>
                {statusSummary.abnormalCount > 0 ? (
                  <span className="font-medium text-gray-600">
                    <Reading>({statusSummary.label})</Reading>
                  </span>
                ) : null}
              </span>
            </div>
          </div>
        </Link>
      </div>
      {expanded ? (
        <LabHistoryPanel
          group={group}
          reportsByObservationId={reportsByObservationId}
        />
      ) : null}
    </section>
  );
}

function LabTableRow({
  group,
  expanded,
  onToggle,
  reportsByObservationId,
  referenceMode,
  referenceContext,
}: {
  group: LabGroup;
  expanded: boolean;
  onToggle: () => void;
  reportsByObservationId: Map<string, ReportLink[]>;
  referenceMode: ReferenceOverlayMode;
  referenceContext?: ReferenceContext;
}) {
  const { t } = useInterfaceLanguage();
  const latest = group.labs[0],
    latestReports = reportsByObservationId.get(latest.metadata?.id || '') || [],
    latestReference = buildLabReferenceEvaluation({
      group,
      lab: latest,
      mode: referenceMode,
      referenceContext,
    }),
    statusSummary = summarizeLabGroupStatus(
      group,
      referenceMode,
      referenceContext,
    );
  const referenceTooltip = [
    latestReference.referenceRange
      ? `${
          latestReference.mode === 'original'
            ? t('Source range')
            : t('Reference standard')
        }: ${latestReference.referenceRange}`
      : null,
    latestReference.referenceAgeBand
      ? `${t('Age band')}: ${latestReference.referenceAgeBand}`
      : null,
    latestReference.sourceReferenceRange &&
    latestReference.sourceReferenceRange !== latestReference.referenceRange
      ? `${t('Source range')}: ${latestReference.sourceReferenceRange}`
      : null,
    latestReference.isMappedStandard === false
      ? t('No mapped standard; using source range.')
      : null,
    latestReference.referenceNote || null,
  ]
    .filter(Boolean)
    .join('\n');

  return (
    <section>
      {/* A row cell holds the linked-report list, so the whole row cannot be
          one anchor without nesting links inside it. The lab name is the real
          link and its `::after` covers the row, which is what makes the row
          clickable; the two controls that must stay reachable — the expand
          button and the report links — are lifted above that overlay. The row
          was previously a `div[role="button"]` with a `navigate()` call, which
          had no href at all and swallowed both of them. */}
      <div className="relative grid w-full grid-cols-[minmax(14rem,1.5fr)_minmax(8rem,0.8fr)_minmax(8rem,0.7fr)_minmax(13rem,1.15fr)_minmax(7rem,0.65fr)] gap-3 px-4 py-4 text-start hover:bg-blue-50">
        <div className="flex min-w-0 gap-3">
          <button
            type="button"
            onClick={onToggle}
            aria-expanded={expanded}
            className="relative z-10 mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded text-gray-500 hover:bg-gray-100 hover:text-gray-900"
            aria-label={`${expanded ? t('Collapse') : t('Expand')} ${
              group.name
            }`}
          >
            {expanded ? (
              <ChevronDownIcon className="h-5 w-5" />
            ) : (
              <ChevronRightIcon className="h-5 w-5" />
            )}
          </button>
          <div className="min-w-0">
            <h2 className="break-words text-sm font-semibold text-gray-900">
              <Link
                to={getLabDetailLink(group.key)}
                className="rounded after:absolute after:inset-0 after:content-[''] focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-600"
              >
                <bdi>{group.name}</bdi>
              </Link>
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-600">
              {group.code ? <Reading>LOINC {group.code}</Reading> : null}
              <span>
                {group.labs.length}{' '}
                {t(group.labs.length === 1 ? 'result' : 'results')}
              </span>
            </div>
          </div>
        </div>
        <div
          className={`text-sm font-semibold ${getFlagTextClass(
            latestReference.flag,
          )}`}
        >
          {referenceTooltip ? (
            <span
              title={referenceTooltip}
              className="cursor-help border-b border-dotted border-gray-300"
            >
              {formatLabValue(latest) ? (
                <Reading>{formatLabValue(latest)}</Reading>
              ) : (
                t('No value')
              )}
            </span>
          ) : formatLabValue(latest) ? (
            <Reading>{formatLabValue(latest)}</Reading>
          ) : (
            t('No value')
          )}
          {latestReference.normalizedValue?.note ? (
            <div className="mt-1 text-xs font-medium leading-4 text-gray-500">
              {latestReference.normalizedValue.note}
            </div>
          ) : null}
        </div>
        <div className="text-sm text-gray-700">
          {safeFormatDate(latest.metadata?.date, 'PP', t('Unknown'))}
        </div>
        <div className="relative z-10 w-fit text-sm">
          <LinkedReportList reports={latestReports} />
        </div>
        <div className="text-sm">
          {/* Line one is the latest result, coloured from the same flag as the
              value cell; line two counts the group's history so a red "2 of 5
              high" can never be read as a verdict on an in-range latest value. */}
          <div
            className={`font-semibold ${getLatestStatusClass(
              latestReference.flag,
            )}`}
          >
            {getLatestStatusLabel(latestReference.flag)}
          </div>
          {statusSummary.abnormalCount > 0 ? (
            <div className="mt-0.5 text-xs font-medium text-gray-600">
              {statusSummary.label}
            </div>
          ) : null}
        </div>
      </div>
      {expanded ? (
        <LabHistoryPanel
          group={group}
          reportsByObservationId={reportsByObservationId}
        />
      ) : null}
    </section>
  );
}

function getFlagTextClass(flag: LabFlag): string {
  if (flag === 'high' || flag === 'low') return 'text-red-700';
  if (flag === 'borderline' || flag === 'abnormal') return 'text-amber-700';
  return 'text-gray-900';
}

/** Muted for an in-range latest value; otherwise matches the value colour. */
function getLatestStatusClass(flag: LabFlag): string {
  if (flag === 'high' || flag === 'low') return 'text-red-700';
  if (flag === 'borderline' || flag === 'abnormal') return 'text-amber-700';
  return 'text-gray-600';
}

const latestStatusLabels: Record<LabFlag, string> = {
  high: 'High',
  low: 'Low',
  borderline: 'Borderline',
  abnormal: 'Abnormal',
  normal: 'In range',
  identity: 'In range',
  unknown: 'No range',
};

function getLatestStatusLabel(flag: LabFlag): string {
  return latestStatusLabels[flag];
}
