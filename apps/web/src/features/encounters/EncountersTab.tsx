import { useInterfaceLanguage } from '../../app/providers/InterfaceLanguageProvider';
import { useMemo } from 'react';
import {
  BuildingOffice2Icon,
  ChevronRightIcon,
} from '@heroicons/react/24/outline';
import { Link } from 'react-router-dom';

import { ClinicalDocument } from '../../models/clinical-document/ClinicalDocument.type';
import { ConnectionDocument } from '../../models/connection-document/ConnectionDocument.type';
import { Badge } from '../../shared/components/Badge';
import { RecordListPage } from '../../shared/components/records/RecordListPage';
import {
  compareByDateDesc,
  useRecordList,
} from '../../shared/hooks/useRecordList';
import { safeFormatDate } from '../../shared/utils/dateFormatters';
import { getEncounterLocation } from '../../shared/utils/fhirAccessHelpers';
import { getFhirResource } from '../../shared/utils/fhirResource';
import { firstText, periodStart } from '../../shared/utils/fhirText';
import { stripHtmlTags } from '../../services/fhir/R4';
import { ManualRecordActions } from '../manual-entry/ManualRecordActions';
import { SourceLine } from '../../shared/components/SourceLine';
import { timelineDatePath } from '../timeline/timelineQueryParam';
import { timelineDateKey } from '../timeline/utils/timelineDates';
import { useListViewParams } from '../../shared/hooks/useListViewParams';

// Resource types we treat as "records" when counting same-day activity.
const SAME_DAY_RESOURCE_TYPES = new Set<string>([
  'observation',
  'diagnosticreport',
  'procedure',
  'medicationstatement',
  'immunization',
  'condition',
]);

interface ParsedLocation {
  name?: string;
  address?: string;
  phone?: string;
}

/**
 * Best-effort split of a single concatenated location display string into
 * { name, address, phone }. Defensive: never throws, and falls back to
 * returning the raw string as `name` when parsing is uncertain.
 *
 * Example input:
 *   "Jasper Healthcare Centre Lab/DI 518 Robson Street Jasper, AB T0E 1E0 780-852-6606"
 */
function parseLocation(display: string): ParsedLocation {
  try {
    const raw = (display || '').trim();
    if (!raw) return {};

    let rest = raw;

    // Extract a trailing North-American phone number without swallowing the
    // trailing digit of a preceding postal code (e.g. "T0E 1E0 780-852-6606").
    let phone: string | undefined;
    const phoneMatch = rest.match(
      /(\+?1[\s.-]?)?(\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4})\s*$/,
    );
    if (phoneMatch && phoneMatch.index !== undefined) {
      phone = phoneMatch[0].trim();
      rest = rest.slice(0, phoneMatch.index).trim();
    }

    // Find where the "name" ends and the "address" begins. We treat the first
    // digit-led address token (e.g. a street number) or a known facility-type
    // marker (e.g. "Lab/DI") as the start of the address portion.
    let splitIndex = -1;

    const markerMatch = rest.match(/\bLab\/DI\b/i);
    if (markerMatch && markerMatch.index !== undefined) {
      splitIndex = markerMatch.index;
    }

    const numberMatch = rest.match(/\b\d/);
    if (numberMatch && numberMatch.index !== undefined) {
      if (splitIndex === -1 || numberMatch.index < splitIndex) {
        splitIndex = numberMatch.index;
      }
    }

    let name: string | undefined;
    let address: string | undefined;
    if (splitIndex > 0) {
      name = rest.slice(0, splitIndex).trim();
      address = rest.slice(splitIndex).trim() || undefined;
    } else {
      name = rest || undefined;
    }

    // If we couldn't pull out a meaningful name, fall back to the raw string.
    if (!name) {
      return { name: raw };
    }

    return { name, address, phone };
  } catch {
    return { name: display };
  }
}

interface EncounterItem {
  id: string;
  /** Kept for `ManualRecordActions`, which decides for itself whether this
   *  record was typed here or arrived from a provider. */
  document: ClinicalDocument;
  title: string;
  date?: string;
  classDisplay?: string;
  location?: string;
  reason?: string;
  sameDayCount: number;
  source?: string;
}

function mapEncounterDocs(
  docs: ClinicalDocument[],
  connectionsById: Map<string, ConnectionDocument>,
): EncounterItem[] {
  // Count, per calendar day, how many "records" (non-encounter resource
  // types of interest) happened. This is a DATE-BASED association only —
  // the underlying data has no encounter references.
  const recordsByDay = new Map<string, number>();
  for (const d of docs) {
    const resourceType = d.data_record?.resource_type;
    if (!resourceType || !SAME_DAY_RESOURCE_TYPES.has(resourceType)) {
      continue;
    }
    const day = (d.metadata?.date || '').slice(0, 10);
    if (!day) continue;
    recordsByDay.set(day, (recordsByDay.get(day) || 0) + 1);
  }

  return docs
    .filter((d) => d.data_record?.resource_type === 'encounter')
    .map((d) => {
      const r = getFhirResource<Record<string, unknown>>(d);
      // R4 has a coding here, DSTU2 one word, and visits typed into this app
      // carry the placeholder "manual".
      const visitClass = r['class'];
      const classDisplay =
        typeof visitClass === 'string'
          ? visitClass === 'manual'
            ? undefined
            : visitClass.charAt(0).toUpperCase() + visitClass.slice(1)
          : firstText((visitClass as Record<string, unknown>)?.['display']);
      const date = periodStart(r['period']) || d.metadata?.date;
      const day = (date || '').slice(0, 10);
      return {
        id: d.id,
        document: d,
        title:
          // Visits synced earlier hold the portal's HTML as their name.
          stripHtmlTags(d.metadata?.display_name) ||
          firstText((r['type'] as unknown[] | undefined)?.[0]) ||
          classDisplay ||
          'Encounter',
        date,
        classDisplay,
        location: getEncounterLocation(d),
        reason: firstText(
          ((r['reasonCode'] ?? r['reason']) as unknown[] | undefined)?.[0],
        ),
        // Same-day count of OTHER records (encounters aren't counted above).
        sameDayCount: day ? recordsByDay.get(day) || 0 : 0,
        source:
          connectionsById.get(d.connection_record_id)?.name ||
          d.metadata?.source_name,
      };
    });
}

function useEncounters() {
  return useRecordList<EncounterItem>({
    // Encounters plus the resource types counted as same-day activity —
    // mapEncounterDocs partitions them.
    resourceTypes: ['encounter', ...SAME_DAY_RESOURCE_TYPES],
    mapDocs: mapEncounterDocs,
    sort: compareByDateDesc,
  });
}

export function EncountersTab() {
  const { t } = useInterfaceLanguage();
  const { items, status, error } = useEncounters();
  // Search lives in the URL, so the view survives Back, can be linked, and
  // comes back the same length it left — see useListViewParams.
  const { query, setQuery } = useListViewParams();

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) =>
      [item.title, item.location, item.source]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q)),
    );
  }, [items, query]);

  return (
    <RecordListPage
      title="Visits"
      search={{
        query,
        onChange: setQuery,
        placeholder: 'Search visits',
        label: 'Search visits',
      }}
      status={status}
      error={error}
      loadingText="Loading visits…"
      errorText="Unable to load visits."
      isEmpty={items.length === 0}
      emptyText="No visits recorded yet."
      emptyIcon={<BuildingOffice2Icon className="h-6 w-6" />}
      isNoMatch={filtered.length === 0}
      noMatchText="No visits match this search."
    >
      {filtered.map((item) => {
        const parsed = item.location ? parseLocation(item.location) : undefined;
        return (
          <article
            key={item.id}
            className="rounded-md bg-white p-4 shadow-sm ring-1 ring-gray-200"
          >
            <div className="relative flex flex-wrap items-start justify-between pe-8 gap-x-3 gap-y-1">
              {/* The card's actions — View source, Edit, History, Delete — sit
                  behind one quiet button in its corner, not a row of buttons
                  under every record. */}
              <div className="absolute -end-2 -top-1.5">
                <ManualRecordActions item={item.document} inline />
              </div>
              <div className="min-w-0 flex-1 basis-48">
                <h2 className="break-words text-sm font-semibold text-gray-900">
                  <bdi>{item.title}</bdi>
                </h2>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-gray-500">
                  {item.classDisplay && (
                    <Badge className="capitalize">{item.classDisplay}</Badge>
                  )}
                </div>
                <SourceLine source={item.source} />
              </div>
              {item.date && (
                <span className="shrink-0 text-sm text-gray-500">
                  {safeFormatDate(item.date, 'PP', '')}
                </span>
              )}
            </div>

            {parsed && (parsed.name || parsed.address || parsed.phone) && (
              <div className="mt-2 text-xs">
                {parsed.name && (
                  <p className="font-medium text-gray-700">{parsed.name}</p>
                )}
                {parsed.address && (
                  <p className="text-gray-500">{parsed.address}</p>
                )}
                {parsed.phone && (
                  <p className="text-gray-500">{parsed.phone}</p>
                )}
              </div>
            )}

            {item.reason && (
              <p className="mt-2 break-words text-xs text-gray-600">
                <bdi>{item.reason}</bdi>
              </p>
            )}

            {/* The count used to be a grey chip that said how many other
                records share the day and went nowhere. It opens that day on
                the timeline now. */}
            {item.sameDayCount > 0 && item.date && (
              <Link
                to={timelineDatePath(timelineDateKey(item.date))}
                className="text-primary-700 hover:text-primary-900 mt-2 inline-flex min-h-9 items-center gap-1 text-sm font-medium"
              >
                {t(
                  item.sameDayCount === 1
                    ? '{count} other record this day'
                    : '{count} other records this day',
                ).replace('{count}', `${item.sameDayCount}`)}
                <ChevronRightIcon
                  className="h-4 w-4 rtl:rotate-180"
                  aria-hidden="true"
                />
              </Link>
            )}
          </article>
        );
      })}
    </RecordListPage>
  );
}
