import { useInterfaceLanguage } from '../../app/providers/InterfaceLanguageProvider';
import { useMemo, useState } from 'react';
import {
  BeakerIcon,
  ArrowTopRightOnSquareIcon,
  ChatBubbleLeftEllipsisIcon,
  ClipboardDocumentCheckIcon,
  ClipboardDocumentListIcon,
  FlagIcon,
  ScissorsIcon,
  Squares2X2Icon,
} from '@heroicons/react/24/outline';
import { useParams } from 'react-router-dom';

import { Routes as AppRoutes } from '../../Routes';
import { AppPage } from '../../shared/components/AppPage';
import { Disclosure } from '../../shared/components/Disclosure';
import { RecordPageHeader } from '../../shared/components/records/RecordPageHeader';
import { safeFormatDate } from '../../shared/utils/dateFormatters';
import { ManualRecordActions } from '../manual-entry/ManualRecordActions';
import { useConditionsData } from './hooks/useConditionsData';
import {
  ConditionBundle,
  ConditionNote,
  RelatedKind,
  RelatedRecord,
} from './types';

const SECTIONS: {
  kind: RelatedKind;
  title: string;
  icon: typeof BeakerIcon;
}[] = [
  { kind: 'medication', title: 'Medications', icon: ClipboardDocumentListIcon },
  { kind: 'lab', title: 'Labs & results', icon: BeakerIcon },
  {
    kind: 'careplan',
    title: 'Care plans',
    icon: ClipboardDocumentCheckIcon,
  },
  { kind: 'goal', title: 'Goals', icon: FlagIcon },
  { kind: 'procedure', title: 'Procedures', icon: ScissorsIcon },
  {
    kind: 'referral',
    title: 'Referrals & follow-up',
    icon: ArrowTopRightOnSquareIcon,
  },
];

function formatDate(date?: string): string {
  return safeFormatDate(date, 'PP', date || 'Undated');
}

export function ConditionDetailTab() {
  const { conditionId } = useParams<{ conditionId: string }>();
  const decodedId = conditionId ? decodeURIComponent(conditionId) : '';
  const { bundles, status } = useConditionsData();

  const bundle = useMemo(
    () => bundles.find((item) => item.id === decodedId),
    [bundles, decodedId],
  );

  return (
    <AppPage banner={<DetailHeader bundle={bundle} />}>
      <div className="h-full overflow-y-auto bg-gray-50">
        <div className="mx-auto grid w-full max-w-7xl grid-cols-1 gap-4 px-4 py-4 pb-24 sm:px-6 lg:px-8">
          {status === 'loading' ? (
            <Placeholder text="Loading condition..." />
          ) : !bundle ? (
            <Placeholder text="This condition could not be found." />
          ) : (
            <ConditionDetail bundle={bundle} />
          )}
        </div>
      </div>
    </AppPage>
  );
}

function DetailHeader({ bundle }: { bundle?: ConditionBundle }) {
  const { t } = useInterfaceLanguage();
  return (
    <RecordPageHeader
      title={bundle?.name ?? 'Condition'}
      icon={Squares2X2Icon}
      backLink={{ to: AppRoutes.Conditions, label: 'All conditions' }}
      count={
        bundle && (
          <>
            {t(
              bundle.related.length === 1
                ? '{count} related record'
                : '{count} related records',
            ).replace('{count}', `${bundle.related.length}`)}
            {bundle.source ? ` · ${bundle.source}` : ''}
          </>
        )
      }
    />
  );
}

function ConditionDetail({ bundle }: { bundle: ConditionBundle }) {
  const { t } = useInterfaceLanguage();
  const timeline = useMemo(() => buildTimeline(bundle), [bundle]);

  return (
    <>
      <section className="rounded-md bg-white p-4 shadow-sm ring-1 ring-gray-200 sm:p-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center rounded-md px-2 py-1 text-xs font-medium capitalize ring-1 ring-inset ring-gray-500/20">
            {bundle.status}
          </span>
          {bundle.topicLabels.map((label) => (
            <span
              key={label}
              className="inline-flex items-center rounded-md bg-primary-50 px-2 py-1 text-xs font-medium text-primary-700 ring-1 ring-inset ring-primary-600/10"
            >
              {label}
            </span>
          ))}
        </div>
        <p className="mt-3 text-sm text-gray-900">
          {bundle.onsetDate
            ? `${t('Since')} ${formatDate(bundle.onsetDate)}`
            : `${t('Recorded')} ${formatDate(bundle.recordedDate)}`}
        </p>
        <Disclosure title={t('Details')} className="mt-1">
          <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Detail label="Onset" value={formatDate(bundle.onsetDate)} />
            <Detail label="Recorded" value={formatDate(bundle.recordedDate)} />
            <Detail label="Source" value={bundle.source || 'Unknown'} />
            <Detail
              label="Codes"
              value={bundle.codes.slice(0, 3).join(', ') || 'None'}
            />
          </dl>
          {bundle.aliases.length > 0 && (
            <p className="mt-3 text-xs text-gray-600">
              <span>Also recorded as:</span> {bundle.aliases.join(' · ')}
            </p>
          )}
        </Disclosure>
        {/* The list rows carry no actions; this page is where a condition's
            source is read and the record is corrected. */}
        <ManualRecordActions
          item={bundle.document}
          variant="buttons"
          explainReadOnly
        />
      </section>

      {bundle.notes.length > 0 && <NotesSection notes={bundle.notes} />}

      {bundle.related.length === 0 ? (
        <Placeholder text="No related medications, labs, or care plans were found for this condition yet." />
      ) : (
        SECTIONS.map((section) => {
          const items = bundle.related.filter(
            (record) => record.kind === section.kind,
          );
          if (items.length === 0) return null;
          return (
            <RelatedSection
              key={section.kind}
              title={section.title}
              icon={section.icon}
              items={items}
            />
          );
        })
      )}

      {timeline.length > 1 && (
        <Disclosure
          title={t('Everything in date order')}
          className="rounded-md bg-white px-4 py-1 shadow-sm ring-1 ring-gray-200"
        >
          <ol className="relative ms-3 border-s border-gray-200">
            {timeline.map((event) => (
              <li key={event.id} className="mb-4 ms-4">
                <div className="absolute -start-1.5 mt-1.5 h-3 w-3 rounded-full bg-primary-400 ring-4 ring-white" />
                <time className="text-xs font-medium uppercase tracking-wide text-gray-500">
                  {formatDate(event.date)}
                </time>
                <p className="text-sm text-gray-900">{event.name}</p>
                <p className="text-xs text-gray-500">{event.detail}</p>
              </li>
            ))}
          </ol>
        </Disclosure>
      )}
    </>
  );
}

/** Rows a section shows before the rest is asked for. */
const RELATED_SHOWN = 4;

function RelatedSection({
  title,
  icon,
  items,
}: {
  title: string;
  icon: typeof BeakerIcon;
  items: RelatedRecord[];
}) {
  const { t } = useInterfaceLanguage();
  const [showAll, setShowAll] = useState(false);
  // Said once for the section when it holds for every row in it.
  const allGuessed = items.every((item) => item.confidence === 'related');
  const mixed =
    !allGuessed && items.some((item) => item.confidence === 'related');
  const reasonsDiffer = new Set(items.map((item) => item.reason)).size > 1;
  const shown = showAll ? items : items.slice(0, RELATED_SHOWN);
  return (
    <section>
      <SectionHeading icon={icon} title={title} count={items.length} />
      {allGuessed && (
        <p className="-mt-1 mb-2 text-xs text-gray-600">
          {t('Matched by topic. Your record does not link them.')}
        </p>
      )}
      <div className="divide-y divide-gray-100 rounded-md bg-white shadow-sm ring-1 ring-gray-200">
        {shown.map((item) => (
          <article
            key={item.id}
            className="flex items-baseline justify-between gap-3 px-4 py-2.5"
          >
            <div className="min-w-0">
              <h3 className="break-words text-sm font-medium text-gray-900">
                <bdi>{item.name}</bdi>
              </h3>
              {reasonsDiffer && (
                <p className="mt-0.5 text-xs text-gray-600">{item.reason}</p>
              )}
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1">
              <span className="text-xs text-gray-600">
                {formatDate(item.date)}
              </span>
              {mixed && <ConfidenceBadge confidence={item.confidence} />}
            </div>
          </article>
        ))}
        {items.length > RELATED_SHOWN && (
          <button
            type="button"
            onClick={() => setShowAll(!showAll)}
            aria-expanded={showAll}
            className="text-primary-700 min-h-11 w-full px-4 text-start text-sm font-semibold hover:bg-gray-50"
          >
            {showAll
              ? t('Show fewer')
              : t('Show all {count}').replace('{count}', String(items.length))}
          </button>
        )}
      </div>
    </section>
  );
}

/**
 * What each source said about this problem, oldest first, so the history
 * reads in the order it happened. Undated notes (a problem-list entry with no
 * date) go first: they are background, not events.
 */
function NotesSection({ notes }: { notes: ConditionNote[] }) {
  const ordered = [...notes].sort((a, b) =>
    (a.time || '').localeCompare(b.time || ''),
  );
  return (
    <section>
      <SectionHeading
        icon={ChatBubbleLeftEllipsisIcon}
        title="History & comments"
        count={notes.length}
      />
      <ol className="grid gap-2">
        {ordered.map((note, index) => (
          <li
            key={`${note.time || 'undated'}-${index}`}
            className="rounded-md bg-white p-3 shadow-sm ring-1 ring-gray-200"
          >
            {(note.time || note.author) && (
              <p className="mb-1 text-xs text-gray-500">
                {note.time ? formatDate(note.time) : 'Undated'}
                {note.author ? ` · ${note.author}` : ''}
              </p>
            )}
            <p className="whitespace-pre-line break-words text-sm text-gray-900">
              {note.text}
            </p>
          </li>
        ))}
      </ol>
    </section>
  );
}

function ConfidenceBadge({
  confidence,
}: {
  confidence: RelatedRecord['confidence'];
}) {
  if (confidence === 'linked') {
    return (
      <span className="inline-flex items-center rounded bg-green-50 px-1.5 py-0.5 text-xs font-medium text-green-700 ring-1 ring-inset ring-green-600/20">
        Linked
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded bg-blue-50 px-1.5 py-0.5 text-xs font-medium text-blue-700 ring-1 ring-inset ring-blue-600/20">
      Related
    </span>
  );
}

interface TimelineEvent {
  id: string;
  date?: string;
  name: string;
  detail: string;
}

function buildTimeline(bundle: ConditionBundle): TimelineEvent[] {
  const events: TimelineEvent[] = [];
  const onset = bundle.onsetDate || bundle.recordedDate;
  if (onset) {
    events.push({
      id: `${bundle.id}-onset`,
      date: onset,
      name: bundle.name,
      detail: 'Condition recorded',
    });
  }
  bundle.related.forEach((record) => {
    if (!record.date) return;
    events.push({
      id: record.id,
      date: record.date,
      name: record.name,
      detail: record.reason,
    });
  });
  return events
    .filter((event) => event.date)
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
}

/**
 * The count is its own text node: the Arabic interface translates whole text
 * nodes, so "Medications (8)" built as one string never matched "Medications".
 */
function SectionHeading({
  icon: Icon,
  title,
  count,
}: {
  icon: typeof BeakerIcon;
  title: string;
  count?: number;
}) {
  return (
    <div className="mb-2 flex items-center gap-2">
      <Icon className="h-5 w-5 text-gray-500" />
      <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-700">
        <span>{title}</span>
        {count !== undefined && <span> ({count})</span>}
      </h2>
    </div>
  );
}

function Detail({ label, value }: { label: string; value?: string }) {
  return (
    <div>
      <dt className="text-xs font-semibold uppercase tracking-wide text-gray-500">
        {label}
      </dt>
      <dd className="mt-1 break-words text-sm text-gray-900">
        <bdi>{value || 'Unknown'}</bdi>
      </dd>
    </div>
  );
}

function Placeholder({ text }: { text: string }) {
  return (
    <div className="rounded-md bg-white p-8 text-center text-gray-600 shadow-sm ring-1 ring-gray-200">
      {text}
    </div>
  );
}
