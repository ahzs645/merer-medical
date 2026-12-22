import type { MangoQuerySelector } from 'rxdb';

import type { ClinicalDocument } from '../../models/clinical-document/ClinicalDocument.type';
import { escapeRegExp } from './escapeRegExp';
import { getFhirResource } from './fhirResource';
import { firstText } from './fhirText';

/** Where a FHIR resource keeps what it is about, most specific first. */
const NAME_FIELDS = [
  'code',
  'substance',
  'vaccineCode',
  'medicationCodeableConcept',
  'title',
  'description',
  'type',
  'category',
] as const;

/**
 * What a record is called. Portals often send a code with a display and no
 * free text, and those records are stored without a `display_name`: searching
 * for "penicillin" found nothing beside a penicillin allergy.
 */
export function recordName(document: ClinicalDocument): string {
  if (document.metadata?.display_name) return document.metadata.display_name;
  const resource = getFhirResource<Record<string, unknown>>(document);
  if (!resource || typeof resource !== 'object') return '';
  return (
    NAME_FIELDS.map((field) => firstText(resource[field])).find(Boolean) ?? ''
  );
}

/** Records whose name contains the words typed, stored name or not. */
export function nameMatches(
  query: string,
): MangoQuerySelector<ClinicalDocument<unknown>> {
  const regex = { $regex: `.*${escapeRegExp(query)}.*`, $options: 'si' };
  const inResource = NAME_FIELDS.flatMap((field) =>
    ['', '.text', '.coding.display'].map((part) => ({
      [`data_record.raw.resource.${field}${part}`]: regex,
    })),
  );
  return {
    $or: [
      { 'metadata.display_name': regex },
      {
        $and: [
          { 'metadata.display_name': { $in: [null, ''] } },
          { $or: inResource },
        ],
      },
    ],
  } as MangoQuerySelector<ClinicalDocument<unknown>>;
}
