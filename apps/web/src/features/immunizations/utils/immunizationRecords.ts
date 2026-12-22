import { ClinicalDocument } from '../../../models/clinical-document/ClinicalDocument.type';
import { getFhirResource } from '../../../shared/utils/fhirResource';
import { ImmunizationRecord } from '../types';
import { classifyVaccine } from './vaccineClassification';

/**
 * Only the fields we actually read off an Immunization resource. Sources mix
 * FHIR DSTU2 and R4 (e.g. R4's `protocolApplied`), so a single FHIR type from
 * the `fhir` package would not line up — this captures the read surface, with
 * every field optional because portals populate them inconsistently.
 */
type CodedText = {
  text?: string;
  coding?: Array<{ system?: string; code?: string; display?: string }>;
};

type ImmunizationResource = {
  date?: string;
  occurrenceDateTime?: string;
  status?: string;
  /** DSTU2 says "this was not given" here rather than in `status`. */
  wasNotGiven?: boolean;
  lotNumber?: string;
  manufacturer?: { display?: string };
  performer?:
    | { display?: string }
    | Array<{ display?: string; actor?: { display?: string } }>;
  vaccineCode?: CodedText;
  code?: CodedText;
  protocolApplied?: Array<{ doseNumberPositiveInt?: number }>;
  note?: Array<{ text?: string }>;
};

export function mapImmunizationDocument(
  document: ClinicalDocument<unknown>,
): ImmunizationRecord {
  const resource = getFhirResource<ImmunizationResource>(document);
  const vaccineName = getVaccineName(document);
  const performer = Array.isArray(resource.performer)
    ? resource.performer[0]?.actor?.display || resource.performer[0]?.display
    : resource.performer?.display;

  return {
    id: document.id,
    document,
    vaccineKeys: classifyVaccine({
      name: vaccineName,
      // A dose typed into this app keeps its code on `code`.
      codings: (resource.vaccineCode ?? resource.code)?.coding,
    }),
    vaccineName,
    date:
      document.metadata?.date || resource.occurrenceDateTime || resource.date,
    lotNumber: resource.lotNumber,
    manufacturer: resource.manufacturer?.display,
    performer,
    status: resource.wasNotGiven ? 'not-done' : resource.status,
    doseNumber: resource.protocolApplied?.[0]?.doseNumberPositiveInt,
    summary: resource.note?.[0]?.text,
  };
}

/** A dose that was refused, not given, or withdrawn is not protection. */
export function wasGiven(record: Pick<ImmunizationRecord, 'status'>): boolean {
  return !['not-done', 'entered-in-error'].includes(record.status ?? '');
}

export function buildImmunizationCounts(records: ImmunizationRecord[]) {
  return {
    total: records.length,
    vaccineTypes: new Set(records.flatMap((record) => record.vaccineKeys)).size,
    boostersTracked: records.filter((record) =>
      record.vaccineKeys.some((key) =>
        ['covid-19', 'influenza', 'tdap-td'].includes(key),
      ),
    ).length,
  };
}

function getVaccineName(document: ClinicalDocument<unknown>) {
  const resource = getFhirResource<ImmunizationResource>(document);
  return (
    document.metadata?.display_name ||
    resource?.vaccineCode?.text ||
    resource?.vaccineCode?.coding?.[0]?.display ||
    'Immunization'
  );
}
