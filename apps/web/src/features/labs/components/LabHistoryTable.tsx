import { safeFormatDate } from '../../../shared/utils/dateFormatters';
import { Reading } from '../../../shared/components/Reading';
import { getReferenceRangeDisplay } from '../../timeline/utils/fhirpathParsers';
import { LabGroup, ReportLink } from '../types';
import { formatLabValue } from '../utils/labFormatters';
import {
  getLabResultDetail,
  getLabResultStatusClass,
} from '../utils/labResultDetails';
import { LabReferenceRange } from './LabReferenceRange';
import { LinkedReportList } from './LinkedReportList';
import { ManualRecordActions } from '../../manual-entry/ManualRecordActions';
import { isManualRecord } from '../../../shared/utils/manualRecordUtils';

export function LabHistoryTable({
  group,
  reportsByObservationId,
  onRowClick,
}: {
  group: LabGroup;
  reportsByObservationId: Map<string, ReportLink[]>;
  onRowClick?: () => void;
}) {
  const Row = onRowClick ? 'button' : 'div';
  return (
    <div className="overflow-hidden rounded-md bg-white ring-1 ring-gray-200">
      <div className="hidden grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)_minmax(0,0.9fr)_minmax(0,1.3fr)_minmax(0,1.8fr)] gap-3 border-b border-gray-200 px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-gray-500 md:grid">
        <div>Date</div>
        <div>Value</div>
        <div>Flag</div>
        <div>Range</div>
        <div>Report</div>
      </div>
      <div className="divide-y divide-gray-100">
        {group.labs.map((lab) => {
          const reports =
              reportsByObservationId.get(lab.metadata?.id || '') || [],
            detail = getLabResultDetail(lab);

          return (
            <div key={lab.id}>
              <Row
                {...(onRowClick && { type: 'button', onClick: onRowClick })}
                className="grid w-full grid-cols-[1fr_auto] gap-x-3 gap-y-0.5 px-3 py-2.5 text-start md:gap-3 md:py-2 md:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)_minmax(0,0.9fr)_minmax(0,1.3fr)_minmax(0,1.8fr)]"
              >
                <div className="text-xs text-gray-700">
                  {safeFormatDate(lab.metadata?.date, 'PP', 'Unknown')}
                </div>
                <div className="order-first md:order-none">
                  <div className="text-sm font-semibold text-gray-900 md:text-xs">
                    <Reading>{formatLabValue(lab) || 'No value'}</Reading>
                  </div>
                </div>
                <div
                  className={`order-first text-end text-xs font-semibold md:order-none md:text-start ${getLabResultStatusClass(
                    detail.status,
                  )}`}
                >
                  <bdi>{detail.statusLabel}</bdi>
                </div>
                <div className="text-end md:text-start">
                  <LabReferenceRange
                    range={getReferenceRangeDisplay(lab)}
                    label="Range"
                  />
                </div>
                {reports.length > 0 && (
                  <div className="col-span-2 text-xs md:col-span-1">
                    <LinkedReportList reports={reports} />
                  </div>
                )}
                {detail.comments[0] && (
                  <div className="col-span-full text-xs text-gray-700">
                    {detail.comments[0]}
                  </div>
                )}
              </Row>
              {isManualRecord(lab) && (
                <div className="px-3 pb-2">
                  <ManualRecordActions item={lab} />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
