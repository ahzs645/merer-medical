import { useInterfaceLanguage } from '../../app/providers/InterfaceLanguageProvider';
import { ClinicalDocument } from '../../models/clinical-document/ClinicalDocument.type';
import { ConnectionDocument } from '../../models/connection-document/ConnectionDocument.type';
import { Disclosure } from '../../shared/components/Disclosure';
import { safeFormatDate } from '../../shared/utils/dateFormatters';
import { buildRecordProvenance } from './provenance';
import {
  entryMethodLabel,
  mappingLabel,
  sourceTypeLabel,
} from './provenanceLabels';

export function ProvenancePanel({
  document,
  connection,
}: {
  document: ClinicalDocument;
  connection?: Partial<ConnectionDocument>;
}) {
  const { t } = useInterfaceLanguage();
  const provenance = buildRecordProvenance(document, connection);
  // Where the record came from, in words. `manual-entry` and `manual` are how
  // this app stores those answers, not how anybody would give them.
  const rows = [
    ['Source', provenance.sourceName],
    ['Source type', sourceTypeLabel(provenance.sourceType)],
    ['How it arrived', entryMethodLabel(provenance.entryMethod)],
    [
      'Retrieved',
      provenance.retrievedAt &&
        safeFormatDate(provenance.retrievedAt, 'PP', ''),
    ],
    [
      'Recorded',
      provenance.recordedAt && safeFormatDate(provenance.recordedAt, 'PP', ''),
    ],
    ['Original file', provenance.originalFilename],
  ].filter((row): row is [string, string] => Boolean(row[1]));

  // Facts about the file rather than about the record. True, worth keeping,
  // and not what somebody opening a consent form is asking — so they fold away
  // instead of sitting in the grid between the source and the date.
  const technical = [
    ['Fields', mappingLabel(provenance.mappingConfidence)],
    ['Original format', provenance.originalFormat],
    ['Content type', provenance.originalContentType],
  ].filter((row): row is [string, string] => Boolean(row[1]));

  const arrived = entryMethodLabel(provenance.entryMethod);

  return (
    <Disclosure
      className="rounded-md border border-gray-200 bg-white px-4 py-1"
      title={t('Where this came from')}
      note={[provenance.sourceName, arrived && t(arrived)]
        .filter(Boolean)
        .join(' · ')}
    >
      <dl className="grid gap-2 text-sm sm:grid-cols-2">
        {[...rows, ...technical].map(([label, value]) => (
          <div key={label}>
            <dt className="font-medium text-gray-600">{t(label)}</dt>
            <dd className="break-words text-gray-900">
              <bdi>{t(value)}</bdi>
            </dd>
          </div>
        ))}
      </dl>
      {provenance.notes && (
        <p className="mt-3 text-sm text-gray-700">{provenance.notes}</p>
      )}
    </Disclosure>
  );
}
