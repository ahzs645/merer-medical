import { ClinicalDocument } from '../../../models/clinical-document/ClinicalDocument.type';
import { getFhirResource } from '../../../shared/utils/fhirResource';
import { formatLabValue } from '../../labs/utils/labFormatters';
import {
  getInterpretationText,
  getObservationInterpretationFlag,
  getReferenceRangeDisplay,
  getReferenceRangeHigh,
  getReferenceRangeLow,
  getValueQuantity,
} from '../../timeline/utils/fhirpathParsers';
import { PacketItem, PacketSections, ShortenableSection } from '../types';

type LooseCoding = {
  code?: string;
  display?: string;
};

type LooseConcept = {
  coding?: LooseCoding[];
  code?: string;
  display?: string;
  text?: string;
};

type LooseDosage = { text?: string; timing?: { code?: LooseConcept } };

type LooseResource = {
  abatementDateTime?: string;
  clinicalStatus?: LooseConcept | string;
  code?: LooseConcept;
  criticality?: string;
  dosage?: LooseDosage[];
  dosageInstruction?: LooseDosage[];
  medicationCodeableConcept?: LooseConcept;
  medicationReference?: { display?: string };
  reaction?: { manifestation?: LooseConcept[]; severity?: string }[];
  status?: string;
  substance?: LooseConcept;
  verificationStatus?: LooseConcept | string;
};

type LabDocumentForFormatters = Parameters<typeof formatLabValue>[0];

const RECENT_LIMIT = 8;
const RESOURCE_TYPE_LABELS: Record<string, string> = {
  allergyintolerance: 'Allergy intolerance',
  diagnosticreport: 'Diagnostic report',
  documentreference: 'Document reference',
  documentreference_attachment: 'Document attachment',
  imagingstudy: 'Imaging study',
  medicationadministration: 'Medication administration',
  medicationdispense: 'Medication dispense',
  medicationorder: 'Medication order',
  medicationrequest: 'Medication request',
  medicationstatement: 'Medication statement',
  questionnaireresponse: 'Questionnaire response',
  servicerequest: 'Service request',
  visionprescription: 'Vision prescription',
};

export function buildPacket(documents: ClinicalDocument[]): PacketSections {
  const byType = (types: string[]) =>
    documents.filter((document) =>
      types.includes(document.data_record.resource_type),
    );
  const shortenedFrom: PacketSections['shortenedFrom'] = {};
  const recent = (
    section: ShortenableSection,
    matching: ClinicalDocument[],
    toItem: (document: ClinicalDocument) => PacketItem,
  ) => {
    if (matching.length > RECENT_LIMIT) {
      shortenedFrom[section] = matching.length;
    }
    return matching.slice(0, RECENT_LIMIT).map(toItem);
  };

  return {
    problems: byType(['condition']).filter(isActive).map(conditionItem),
    medications: byType([
      'medicationstatement',
      'medicationrequest',
      'medicationorder',
      'medicationdispense',
      'medicationadministration',
    ])
      .filter(isActive)
      .filter((document) => !isPlanned(document))
      .map(medicationItem),
    allergies: byType(['allergyintolerance'])
      .filter(isMeaningfulAllergy)
      .map(allergyItem),
    labs: recent(
      'labs',
      byType(['observation']).filter(isAbnormalLab),
      labItem,
    ),
    documents: recent(
      'documents',
      byType(['documentreference', 'documentreference_attachment']),
      genericItem,
    ),
    imaging: recent('imaging', byType(['imagingstudy', 'media']), genericItem),
    procedures: recent('procedures', byType(['procedure']), genericItem),
    shortenedFrom,
  };
}

function conditionItem(document: ClinicalDocument): PacketItem {
  const resource = getFhirResource<LooseResource>(document);
  return {
    ...baseItem(document),
    title: displayName(document, resource.code?.text || 'Condition'),
    detail: [resource.clinicalStatus, resource.verificationStatus]
      .map(displayConcept)
      .filter(Boolean)
      .join(' | '),
  };
}

function medicationItem(document: ClinicalDocument): PacketItem {
  const resource = getFhirResource<LooseResource>(document);
  const dosage = resource.dosage?.[0] ?? resource.dosageInstruction?.[0];
  return {
    ...baseItem(document),
    title: displayName(
      document,
      resource.medicationCodeableConcept?.text ||
        resource.medicationReference?.display ||
        'Medication',
    ),
    detail: [
      codeAsWords(resource.status),
      dosage?.text,
      displayConcept(dosage?.timing?.code),
    ]
      .filter(Boolean)
      .join(' | '),
  };
}

function allergyItem(document: ClinicalDocument): PacketItem {
  const resource = getFhirResource<LooseResource>(document);
  return {
    ...baseItem(document),
    title: displayName(
      document,
      resource.substance?.text || resource.code?.text || 'Allergy',
    ),
    detail: [
      criticalityLabel(resource.criticality),
      displayConcept(resource.reaction?.[0]?.manifestation?.[0]),
      codeAsWords(resource.reaction?.[0]?.severity),
    ]
      .filter(Boolean)
      .join(' | '),
  };
}

/** DSTU2 stores codes (CRITL), R4 words (low); neither is for a reader. */
function criticalityLabel(value: string | undefined): string | undefined {
  switch (value?.toLowerCase()) {
    case 'critl':
    case 'low':
      return 'Low risk';
    case 'crith':
    case 'high':
      return 'High risk';
    default:
      return undefined;
  }
}

function labItem(document: ClinicalDocument): PacketItem {
  const labDocument = document as LabDocumentForFormatters;
  const interpretation = getInterpretationText(labDocument);
  const referenceRange = getReferenceRangeDisplay(labDocument);
  return {
    ...baseItem(document),
    title: displayName(document, 'Lab result'),
    detail: [
      formatLabValue(labDocument),
      interpretation && isWithinPrintedRange(labDocument)
        ? `${interpretation} (flagged by the lab, though within the range it printed)`
        : interpretation,
      referenceRange ? `Reference: ${referenceRange}` : undefined,
    ]
      .filter(Boolean)
      .join(' | '),
  };
}

function genericItem(document: ClinicalDocument): PacketItem {
  return {
    ...baseItem(document),
    title: displayName(
      document,
      labelForType(document.data_record.resource_type),
    ),
    detail: labelForType(document.data_record.resource_type),
  };
}

function baseItem(document: ClinicalDocument): PacketItem {
  return {
    id: document.id,
    title: document.metadata?.display_name || document.id,
    date: formatDisplayDate(document.metadata?.date),
  };
}

function formatDisplayDate(value?: string) {
  if (!value) return undefined;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function displayName(document: ClinicalDocument, fallback: string) {
  const resource = getFhirResource<LooseResource>(document);
  return (
    document.metadata?.display_name ||
    resource.code?.text ||
    resource.code?.coding?.[0]?.display ||
    fallback
  );
}

function isActive(document: ClinicalDocument) {
  const resource = getFhirResource<LooseResource>(document);
  const statusText = [
    resource.status,
    displayConcept(resource.clinicalStatus),
    displayConcept(resource.verificationStatus),
  ]
    .join(' ')
    .toLowerCase();

  return !/\b(inactive|resolved|refuted|entered-in-error|stopped|completed|cancelled)\b/.test(
    statusText,
  );
}

/** Not started yet, so not one of the "Current medications". */
function isPlanned(document: ClinicalDocument) {
  return getFhirResource<LooseResource>(document).status === 'intended';
}

function isAbnormalLab(document: ClinicalDocument) {
  return (
    getObservationInterpretationFlag(document as LabDocumentForFormatters) !==
    'normal'
  );
}

/**
 * Some labs flag against a different range from the one they print. Their flag
 * stands, but the packet says so instead of showing "2.1 | High | 1.2 - 2.2".
 */
function isWithinPrintedRange(document: LabDocumentForFormatters): boolean {
  const low = Number(getReferenceRangeLow(document)?.value ?? NaN);
  const high = Number(getReferenceRangeHigh(document)?.value ?? NaN);
  const value = Number(getValueQuantity(document) ?? NaN);
  return value >= low && value <= high;
}

function isMeaningfulAllergy(document: ClinicalDocument) {
  const resource = getFhirResource<LooseResource>(document);
  const title = displayName(
    document,
    resource.substance?.text || resource.code?.text || '',
  ).toLowerCase();

  return !/\b(no known allergies|not on file|unknown)\b/.test(title);
}

function displayConcept(value: unknown): string | undefined {
  if (!value) return undefined;
  if (typeof value === 'string') return codeAsWords(value);
  if (!isLooseConcept(value)) return undefined;
  return (
    value.text ||
    value.coding?.[0]?.display ||
    codeAsWords(value.coding?.[0]?.code)
  );
}

/**
 * "entered-in-error" as "Entered in error". Only for codes: run over whole
 * lines it capitalised every word and took the hyphen out of "0.5-1 tablet".
 */
function codeAsWords(value?: string): string | undefined {
  if (!value || !/^[a-z]+(-[a-z]+)*$/.test(value)) return value;
  const words = value.replace(/-/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function isLooseConcept(value: unknown): value is LooseConcept {
  return typeof value === 'object' && value !== null;
}

function labelForType(type: string) {
  if (RESOURCE_TYPE_LABELS[type]) return RESOURCE_TYPE_LABELS[type];

  return type
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .split('_')
    .join(' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/\b\w/g, (char) => char.toUpperCase());
}
