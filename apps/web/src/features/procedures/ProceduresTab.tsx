import { useMemo } from 'react';
import { ScissorsIcon } from '@heroicons/react/24/outline';

import { ClinicalDocument } from '../../models/clinical-document/ClinicalDocument.type';
import { ConnectionDocument } from '../../models/connection-document/ConnectionDocument.type';
import { Badge } from '../../shared/components/Badge';
import { RecordListPage } from '../../shared/components/records/RecordListPage';
import {
  compareByDateDesc,
  useRecordList,
} from '../../shared/hooks/useRecordList';
import { safeFormatDate } from '../../shared/utils/dateFormatters';
import { getFhirResource } from '../../shared/utils/fhirResource';
import { firstText, periodStart } from '../../shared/utils/fhirText';
import { RecordMoreDetails } from '../provenance/RecordMoreDetails';
import { ManualRecordActions } from '../manual-entry/ManualRecordActions';
import { SourceLine } from '../../shared/components/SourceLine';
import { useListViewParams } from '../../shared/hooks/useListViewParams';

interface ProcedureItem {
  id: string;
  /** Kept for `ManualRecordActions`, which decides for itself whether this
   *  record was typed here or arrived from a provider. */
  document: ClinicalDocument;
  name: string;
  status?: string;
  date?: string;
  source?: string;
}

function mapProcedureDocs(
  docs: ClinicalDocument[],
  connectionsById: Map<string, ConnectionDocument>,
): ProcedureItem[] {
  return docs.map((d) => {
    const r = getFhirResource<Record<string, unknown>>(d);
    return {
      id: d.id,
      document: d,
      name: d.metadata?.display_name || firstText(r['code']) || 'Procedure',
      status: firstText(r['status']),
      date:
        (r['performedDateTime'] as string) ||
        periodStart(r['performedPeriod']) ||
        d.metadata?.date,
      source:
        connectionsById.get(d.connection_record_id)?.name ||
        d.metadata?.source_name,
    };
  });
}

function useProcedures() {
  return useRecordList<ProcedureItem>({
    resourceTypes: ['procedure'],
    mapDocs: mapProcedureDocs,
    sort: compareByDateDesc,
  });
}

export function ProceduresTab() {
  const { items, status, error } = useProcedures();
  // Search lives in the URL, so the view survives Back, can be linked, and
  // comes back the same length it left — see useListViewParams.
  const { query, setQuery } = useListViewParams();

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) =>
      [item.name, item.source]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q)),
    );
  }, [items, query]);

  return (
    <RecordListPage
      title="Procedures"
      search={{
        query,
        onChange: setQuery,
        placeholder: 'Search procedures',
        label: 'Search procedures',
      }}
      status={status}
      error={error}
      loadingText="Loading procedures…"
      errorText="Unable to load procedures."
      isEmpty={items.length === 0}
      emptyText="No procedures recorded yet."
      emptyIcon={<ScissorsIcon className="h-6 w-6" />}
      isNoMatch={filtered.length === 0}
      noMatchText="No procedures match this search."
    >
      {filtered.map((item) => (
        <article
          key={item.id}
          className="rounded-md bg-white px-4 pb-2 pt-3 shadow-sm ring-1 ring-gray-200"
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
                <bdi>{item.name}</bdi>
              </h2>
            </div>
            {item.date && (
              <span className="shrink-0 text-sm text-gray-500">
                {safeFormatDate(item.date, 'PP', '')}
              </span>
            )}
          </div>
          <RecordMoreDetails
            document={item.document}
            title={item.name}
            lead={
              <>
                {/* Done is what a reader assumes of a procedure with a date. */}
                {item.status && !/^(completed|final)$/i.test(item.status) && (
                  <Badge className="capitalize">{item.status}</Badge>
                )}
                <SourceLine source={item.source} className="!mt-0" />
              </>
            }
          />
        </article>
      ))}
    </RecordListPage>
  );
}
