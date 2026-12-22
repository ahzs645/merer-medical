import {
  knownVitalCoding,
  LOINC_SYSTEM,
  parseBloodPressure,
} from './knownVitals';
import uuid4 from '../../shared/utils/UUIDUtils';
import {
  ClinicalDocument,
  ClinicalDocumentResourceType,
} from '../../models/clinical-document/ClinicalDocument.type';
import {
  ManualObservationAbsentReason,
  ManualObservationComparator,
  ManualObservationValueKind,
  TerminologyEntry,
} from './clinicalTerminology';
import { ClinicalManualRecordKind } from './manualRecordTypes';
import {
  ManualImagingDetails,
  ManualSpecialtyDetails,
} from './manualSpecialtyDetails';

function buildVisionLensSpecification(details?: ManualSpecialtyDetails) {
  if (!details) return undefined;
  const lenses = [
    {
      eye: 'right',
      sphere: details.odSphere,
      cylinder: details.odCylinder,
      axis: details.odAxis,
      add: details.odAdd,
    },
    {
      eye: 'left',
      sphere: details.osSphere,
      cylinder: details.osCylinder,
      axis: details.osAxis,
      add: details.osAdd,
    },
  ]
    .map((lens) => ({
      eye: lens.eye,
      sphere: parseNumber(lens.sphere),
      cylinder: parseNumber(lens.cylinder),
      axis: parseNumber(lens.axis),
      add: parseNumber(lens.add),
    }))
    .filter(
      (lens) =>
        lens.sphere !== undefined ||
        lens.cylinder !== undefined ||
        lens.axis !== undefined ||
        lens.add !== undefined,
    );
  return lenses.length ? lenses : undefined;
}

function buildDentalBodySite(details?: ManualSpecialtyDetails) {
  if (details?.specialty !== 'dental') return undefined;
  const parts = [
    details.toothNumber && `tooth ${details.toothNumber}`,
    details.dentalTeeth && `teeth ${details.dentalTeeth}`,
    details.toothRange && `range ${details.toothRange}`,
    details.dentalQuadrant && `quadrant ${details.dentalQuadrant}`,
    details.dentalArch && `arch ${details.dentalArch}`,
    details.dentition && `dentition ${details.dentition}`,
    details.dentalSurfaces?.length &&
      `surfaces ${details.dentalSurfaces.join('/')}`,
  ].filter(Boolean);
  return parts.length ? [{ text: parts.join('; ') }] : undefined;
}

const OBSERVATION_CATEGORY_SYSTEM =
  'http://terminology.hl7.org/CodeSystem/observation-category';

// Every page that lists observations selects on this coding, never on our
// `manual_kind`: a hand-entered "Body weight 72 kg" carried no category at all,
// so it reached the Timeline and then no other page in the app — VitalsTab
// filters on `vital-signs`, and the results chart on `vital-signs`/`laboratory`.
const OBSERVATION_CATEGORIES: Partial<
  Record<ClinicalManualRecordKind, { code: string; display: string }>
> = {
  vital: { code: 'vital-signs', display: 'Vital Signs' },
  lab: { code: 'laboratory', display: 'Laboratory' },
  socialhistory: { code: 'social-history', display: 'Social History' },
};

function buildObservationCategory(
  recordType: ClinicalManualRecordKind,
  details?: ManualSpecialtyDetails,
) {
  // A tooth finding is entered through the observation form, but it is an
  // exam finding, not a vital sign: categorised `vital-signs`, it was a vital
  // to every page that reads the coding.
  const standard =
    details?.specialty === 'dental' && recordType === 'vital'
      ? { code: 'exam', display: 'Exam' }
      : OBSERVATION_CATEGORIES[recordType];
  // The specialty entry stays alongside the standard coding rather than
  // instead of it: the dental and optometry pages search the serialized
  // category, so dropping it would hide a tooth finding from its own tab.
  const categories = [
    standard && {
      text: standard.display,
      coding: [
        {
          system: OBSERVATION_CATEGORY_SYSTEM,
          code: standard.code,
          display: standard.display,
        },
      ],
    },
    details?.specialty && { text: details.specialty },
  ].filter(Boolean);
  return categories.length ? categories : undefined;
}

function parseNumber(value?: string) {
  if (!value?.trim()) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export function buildClinicalDocument({
  connectionId,
  userId,
  recordType,
  recordDate,
  title,
  notes,
  fileData,
  fileName,
  fileContentType,
  specialtyDetails,
  imagingDetails,
  observation,
  medication,
  allergy,
  coverage,
  familyRelationship,
  linkedDocumentId,
  linkedAttachmentId,
  terminology,
  loadedDocument,
  fileSet,
}: {
  connectionId: string;
  userId: string;
  recordType: ClinicalManualRecordKind;
  recordDate: string;
  title: string;
  notes: string;
  fileData?: string;
  fileName: string;
  fileContentType: string;
  specialtyDetails?: ManualSpecialtyDetails;
  imagingDetails?: ManualImagingDetails;
  observation?: {
    valueKind: ManualObservationValueKind;
    comparator: string;
    value: string;
    unit: string;
    rangeLow: string;
    rangeHigh: string;
    rangeText: string;
    interpretation: string;
    absentReason: ManualObservationAbsentReason;
  };
  medication?: ManualMedicationInput;
  allergy?: ManualAllergyInput;
  coverage?: ManualCoverageInput;
  familyRelationship?: string;
  linkedDocumentId?: string;
  linkedAttachmentId?: string;
  terminology?: TerminologyEntry;
  loadedDocument?: ClinicalDocument | null;
  /** Files kept in the file store rather than inline (dental scans, DICOM). */
  fileSet?: NonNullable<ClinicalDocument['metadata']>['file_set'];
}): ClinicalDocument {
  // The reader's own pick from the terminology list wins; a vital typed by
  // its everyday name still gets the code that name stands for.
  const vitalCoding = knownVitalCoding(recordType, title);
  const nextRecordId =
    loadedDocument?.metadata?.id?.replace(/^manual:/, '') || uuid4();
  const resourceType = getClinicalResourceType(recordType);
  const raw =
    recordType === 'document'
      ? fileSet
        ? ''
        : fileData || ''
      : buildManualFhirEntry(
          nextRecordId,
          recordType,
          title,
          notes,
          recordDate,
          observation,
          medication,
          terminology,
          specialtyDetails,
          coverage,
          familyRelationship,
          allergy,
        );

  return {
    id: loadedDocument?.id || '',
    connection_record_id: connectionId,
    user_id: userId,
    data_record: {
      raw,
      format:
        recordType === 'careplan' ||
        recordType === 'coverage' ||
        // DSTU2 has no ServiceRequest at all (it was ReferralRequest), so
        // labelling one DSTU2 would be a lie about the shape we just wrote.
        recordType === 'servicerequest'
          ? 'FHIR.R4'
          : 'FHIR.DSTU2',
      content_type:
        recordType === 'document'
          ? fileSet?.kind === 'dicom'
            ? 'application/dicom'
            : fileContentType || 'application/octet-stream'
          : 'application/json',
      resource_type: resourceType,
      // Every saved version, oldest first. It held only the one before this
      // save, so a second edit erased the first and the record's history
      // could never show more than its last change.
      version_history: loadedDocument
        ? [
            ...(loadedDocument.data_record.version_history || []),
            loadedDocument.data_record.raw,
          ]
        : [],
    },
    metadata: {
      id: `manual:${nextRecordId}`,
      date: recordDate,
      display_name: title.trim() || fileName,
      loinc_coding:
        terminology?.system === LOINC_SYSTEM
          ? [terminology.code]
          : !terminology && vitalCoding
            ? [vitalCoding.code]
            : [],
      terminology_profile: terminology?.profile,
      terminology_source: terminology?.source,
      terminology_source_version: terminology?.sourceVersion,
      manual_uncoded: recordType !== 'document' && !terminology && !vitalCoding,
      manual_specialty: specialtyDetails?.specialty,
      manual_subtype: specialtyDetails?.subtype,
      manual_specialty_details: specialtyDetails,
      manual_imaging_details: imagingDetails,
      source_document_id: linkedDocumentId,
      source_attachment_id: linkedAttachmentId,
      source_name: 'Manual entry',
      source_type: 'manual',
      source_location: 'manual://local',
      retrieved_at: new Date().toISOString(),
      entry_method: recordType === 'document' ? 'file-import' : 'manual-entry',
      original_filename: fileName || undefined,
      file_set: fileSet,
      mapping_confidence: recordType === 'document' ? 'source' : 'manual',
      provenance_notes:
        recordType === 'document'
          ? 'Original file preserved as a local document record.'
          : undefined,
    },
  };
}

export type ManualMedicationUse = 'taking' | 'stopped' | 'planned';

export type ManualMedicationInput = {
  dose: string;
  frequency: string;
  route: string;
  use?: ManualMedicationUse;
  /** The day it was stopped, as a timestamp, when known. */
  stoppedOn?: string;
};

export type ManualAllergySeverity = 'mild' | 'moderate' | 'severe';

export type ManualAllergyInput = {
  reaction: string;
  severity: ManualAllergySeverity | '';
};

/** `completed` is how DSTU2 says a medication is no longer taken. */
const MEDICATION_STATUS: Record<ManualMedicationUse, string> = {
  taking: 'active',
  stopped: 'completed',
  planned: 'intended',
};

function buildAllergyReaction(allergy?: ManualAllergyInput) {
  const reaction = allergy?.reaction.trim();
  const severity = allergy?.severity || undefined;
  if (!reaction && !severity) return undefined;
  return [
    {
      // A reaction must say what happened, even when only its severity is known.
      manifestation: [{ text: reaction || 'Reaction not described' }],
      severity,
    },
  ];
}

export type ManualCoverageInput = {
  memberId: string;
  groupNumber: string;
  planType: string;
  relationship: string;
  status: 'active' | 'cancelled';
  periodStart: string;
  periodEnd: string;
  phone: string;
  address: string;
};

function buildManualCoverageEntry(
  id: string,
  title: string,
  notes: string,
  coverage: ManualCoverageInput,
) {
  // Coverage class entries carry plan group, payer phone, and mailing address
  // using the same text keys the Insurance tab reads back.
  const classes = [
    coverage.groupNumber.trim() && {
      type: { text: 'group' },
      value: coverage.groupNumber.trim(),
    },
    coverage.phone.trim() && {
      type: { text: 'phone' },
      value: coverage.phone.trim(),
    },
    coverage.address.trim() && {
      type: { text: 'address' },
      value: coverage.address.trim(),
    },
  ].filter(Boolean);
  const start = coverage.periodStart.trim();
  const end = coverage.periodEnd.trim();
  return {
    fullUrl: `manual:${id}`,
    manual_kind: 'coverage',
    manual_uncoded: true,
    resource: {
      resourceType: 'Coverage',
      id,
      status: coverage.status,
      subscriberId: coverage.memberId.trim() || undefined,
      type: coverage.planType.trim()
        ? { text: coverage.planType.trim() }
        : undefined,
      relationship: coverage.relationship.trim()
        ? { text: coverage.relationship.trim() }
        : undefined,
      payor: [{ display: title.trim() }],
      period:
        start || end
          ? { start: start || undefined, end: end || undefined }
          : undefined,
      class: classes.length ? classes : undefined,
      text: notes.trim()
        ? { status: 'generated', div: notes.trim() }
        : undefined,
    },
  };
}

function buildManualFhirEntry(
  id: string,
  recordType: ClinicalManualRecordKind,
  title: string,
  notes: string,
  date: string,
  observation?: {
    valueKind: ManualObservationValueKind;
    comparator: string;
    value: string;
    unit: string;
    rangeLow: string;
    rangeHigh: string;
    rangeText: string;
    interpretation: string;
    absentReason: ManualObservationAbsentReason;
  },
  medication?: ManualMedicationInput,
  terminology?: TerminologyEntry,
  specialtyDetails?: ManualSpecialtyDetails,
  coverage?: ManualCoverageInput,
  familyRelationship?: string,
  allergy?: ManualAllergyInput,
) {
  if (recordType === 'coverage' && coverage) {
    return buildManualCoverageEntry(id, title, notes, coverage);
  }
  if (recordType === 'familymemberhistory') {
    return buildManualFamilyHistoryEntry(
      id,
      title,
      notes,
      date,
      familyRelationship || '',
      terminology,
    );
  }
  if (recordType === 'servicerequest') {
    return buildManualReferralEntry(
      id,
      title,
      notes,
      date,
      terminology,
      specialtyDetails,
    );
  }
  const resourceType = toFhirResourceType(recordType);
  const observationData = observation ?? {
    valueKind: 'quantity' as ManualObservationValueKind,
    comparator: '',
    value: '',
    unit: '',
    rangeLow: '',
    rangeHigh: '',
    rangeText: '',
    interpretation: '',
    absentReason: 'pending' as ManualObservationAbsentReason,
  };
  const vitalCoding = terminology ?? knownVitalCoding(recordType, title);
  const medicationUse =
    recordType === 'medicationstatement'
      ? medication?.use ?? 'taking'
      : undefined;
  const stoppedOn =
    medicationUse === 'stopped' ? medication?.stoppedOn : undefined;
  const medicationData = medication ?? { dose: '', frequency: '', route: '' };
  const hasMedicationDetail =
    recordType === 'medicationstatement' &&
    (medicationData.dose.trim() ||
      medicationData.frequency.trim() ||
      medicationData.route.trim());
  // A dental finding has no measured value. Writing the form's default
  // "pending" absent-reason would show "Pending" as its result.
  const observationValue: BuiltObservationValue =
    specialtyDetails?.specialty === 'dental'
      ? {}
      : buildObservationValue(observationData, vitalCoding);
  return {
    fullUrl: `manual:${id}`,
    manual_kind: recordType,
    manual_uncoded: !terminology,
    terminology_profile: terminology?.profile,
    terminology_source: terminology?.source,
    terminology_source_version: terminology?.sourceVersion,
    resource: {
      resourceType,
      id,
      category: buildObservationCategory(recordType, specialtyDetails),
      code: {
        text: title.trim(),
        coding: vitalCoding
          ? [
              {
                system: vitalCoding.system,
                code: vitalCoding.code,
                display: vitalCoding.display,
              },
            ]
          : specialtyDetails?.specialty === 'dental' &&
              specialtyDetails.procedureCode
            ? [
                {
                  code: specialtyDetails.procedureCode,
                  display: title.trim(),
                },
              ]
            : undefined,
      },
      text: notes.trim()
        ? {
            status: 'generated',
            div: notes.trim(),
          }
        : undefined,
      note: notes.trim() ? [{ text: notes.trim() }] : undefined,
      bodySite: buildDentalBodySite(specialtyDetails),
      method: specialtyDetails?.examMethod
        ? { text: specialtyDetails.examMethod }
        : undefined,
      severity:
        specialtyDetails?.specialty === 'dental' &&
        specialtyDetails.dentalSeverity
          ? { text: specialtyDetails.dentalSeverity }
          : undefined,
      performer:
        specialtyDetails?.specialty === 'dental' &&
        specialtyDetails.dentalProvider
          ? [{ display: specialtyDetails.dentalProvider }]
          : specialtyDetails?.specialty === 'optometry' &&
              specialtyDetails.surgerySurgeon
            ? [{ display: specialtyDetails.surgerySurgeon }]
            : undefined,
      lensSpecification:
        recordType === 'visionprescription'
          ? buildVisionLensSpecification(specialtyDetails)
          : undefined,
      recordedDate: date,
      effectiveDateTime: stoppedOn ? undefined : date,
      effectivePeriod: stoppedOn ? { start: date, end: stoppedOn } : undefined,
      reaction:
        recordType === 'allergyintolerance'
          ? buildAllergyReaction(allergy)
          : undefined,
      date,
      issued: date,
      status:
        dentalFhirStatus(recordType, specialtyDetails) ??
        (medicationUse
          ? MEDICATION_STATUS[medicationUse]
          : recordType === 'careplan' || recordType === 'allergyintolerance'
            ? 'active'
            : 'final'),
      clinicalStatus: dentalClinicalStatus(recordType, specialtyDetails),
      class: recordType === 'encounter' ? 'manual' : undefined,
      location:
        specialtyDetails?.specialty === 'dental' &&
        specialtyDetails.dentalLocation
          ? [{ location: { display: specialtyDetails.dentalLocation } }]
          : recordType === 'encounter' && notes.trim()
            ? [{ location: { display: notes.trim() } }]
            : undefined,
      title: recordType === 'careplan' ? title.trim() : undefined,
      // Goal resources describe their target in `description` and track state
      // in `lifecycleStatus`/`startDate` (read back by the Goals tab).
      description: recordType === 'goal' ? { text: title.trim() } : undefined,
      lifecycleStatus: recordType === 'goal' ? 'active' : undefined,
      startDate: recordType === 'goal' ? date : undefined,
      component: observationValue.component,
      valueQuantity: observationValue.valueQuantity,
      valueString: observationValue.valueString,
      valueCodeableConcept: observationValue.valueCodeableConcept,
      dataAbsentReason: observationValue.dataAbsentReason,
      referenceRange:
        observationData.rangeLow.trim() ||
        observationData.rangeHigh.trim() ||
        observationData.rangeText.trim()
          ? [
              {
                text: observationData.rangeText.trim() || undefined,
                low: observationData.rangeLow.trim()
                  ? {
                      value: observationData.rangeLow.trim(),
                      unit: observationData.unit.trim() || undefined,
                    }
                  : undefined,
                high: observationData.rangeHigh.trim()
                  ? {
                      value: observationData.rangeHigh.trim(),
                      unit: observationData.unit.trim() || undefined,
                    }
                  : undefined,
              },
            ]
          : undefined,
      interpretation: observationData.interpretation.trim()
        ? { text: observationData.interpretation.trim() }
        : undefined,
      dosage: hasMedicationDetail
        ? [
            {
              text: medicationData.dose.trim() || undefined,
              route: medicationData.route.trim()
                ? { text: medicationData.route.trim() }
                : undefined,
              timing: medicationData.frequency.trim()
                ? { code: { text: medicationData.frequency.trim() } }
                : undefined,
            },
          ]
        : undefined,
    },
  };
}

function buildManualFamilyHistoryEntry(
  id: string,
  title: string,
  notes: string,
  date: string,
  relationship: string,
  terminology?: TerminologyEntry,
) {
  const conditionText = title.trim();
  const relationshipText = relationship.trim();
  const noteText = notes.trim();
  return {
    fullUrl: `manual:${id}`,
    manual_kind: 'familymemberhistory',
    manual_uncoded: !terminology,
    terminology_profile: terminology?.profile,
    terminology_source: terminology?.source,
    terminology_source_version: terminology?.sourceVersion,
    resource: {
      resourceType: 'FamilyMemberHistory',
      id,
      status: 'completed',
      date,
      relationship: relationshipText ? { text: relationshipText } : undefined,
      condition: conditionText
        ? [
            {
              code: {
                text: conditionText,
                coding: terminology
                  ? [
                      {
                        system: terminology.system,
                        code: terminology.code,
                        display: terminology.display,
                      },
                    ]
                  : undefined,
              },
              note: noteText ? { text: noteText } : undefined,
            },
          ]
        : undefined,
      // Stored as an array so the shared manual-record note reader can surface
      // it on the timeline card the same way it does for other manual records.
      note: noteText ? [{ text: noteText }] : undefined,
    },
  };
}

/**
 * The generic entry would give a ServiceRequest `status: 'final'` and no
 * `intent`, which is not a valid referral and would put the word "final" in
 * the status badge on the Referrals card. This writes the four fields that tab
 * actually reads — status, code, occurrence/authoredOn, note — plus the
 * `intent` and `category` a ServiceRequest is required to carry.
 */
function buildManualReferralEntry(
  id: string,
  title: string,
  notes: string,
  date: string,
  terminology?: TerminologyEntry,
  details?: ManualSpecialtyDetails,
) {
  const noteText = notes.trim();
  // The form has no "referred by" field, so the only name we can honestly put
  // on the request is the specialty provider when one was entered; the tab
  // renders requester and performer only when they are present.
  const provider = details?.dentalProvider || details?.surgerySurgeon;
  return {
    fullUrl: `manual:${id}`,
    manual_kind: 'servicerequest',
    manual_uncoded: !terminology,
    terminology_profile: terminology?.profile,
    terminology_source: terminology?.source,
    terminology_source_version: terminology?.sourceVersion,
    resource: {
      resourceType: 'ServiceRequest',
      id,
      status: 'active',
      intent: 'order',
      category: [
        {
          text: 'Referral',
          coding: [
            {
              system: 'http://snomed.info/sct',
              code: '306206005',
              display: 'Referral to service',
            },
          ],
        },
      ],
      code: {
        text: title.trim(),
        coding: terminology
          ? [
              {
                system: terminology.system,
                code: terminology.code,
                display: terminology.display,
              },
            ]
          : undefined,
      },
      performer: provider ? [{ display: provider }] : undefined,
      authoredOn: date,
      occurrenceDateTime: date,
      text: noteText ? { status: 'generated', div: noteText } : undefined,
      note: noteText ? [{ text: noteText }] : undefined,
    },
  };
}

type BuiltObservationValue = {
  component?: Array<Record<string, unknown>>;
  valueQuantity?: Record<string, unknown>;
  valueString?: string;
  valueCodeableConcept?: Record<string, unknown>;
  dataAbsentReason?: Record<string, unknown>;
};

function buildObservationValue(
  observationData: {
    valueKind: ManualObservationValueKind;
    comparator: string;
    value: string;
    unit: string;
    absentReason: ManualObservationAbsentReason;
  },
  coding?: { system: string; code: string },
): BuiltObservationValue {
  const value = observationData.value.trim();
  const unit = observationData.unit.trim();
  const parsedQuantity = parseQuantityInput(value);
  const comparator =
    normalizeComparator(observationData.comparator) ||
    parsedQuantity.comparator;

  if (observationData.valueKind === 'absent') {
    return {
      dataAbsentReason: {
        coding: [
          {
            system: 'http://terminology.hl7.org/CodeSystem/data-absent-reason',
            code: observationData.absentReason,
            display: formatAbsentReason(observationData.absentReason),
          },
        ],
        text: formatAbsentReason(observationData.absentReason),
      },
    };
  }

  if (!value) return {};

  // A blood pressure is two readings under one heading, never one number.
  const pressure = parseBloodPressure(coding, value);
  if (pressure) {
    const reading = (code: string, display: string, reading: number) => ({
      code: {
        text: display,
        coding: [{ system: LOINC_SYSTEM, code, display }],
      },
      valueQuantity: {
        value: reading,
        unit: unit || 'mmHg',
        system: 'http://unitsofmeasure.org',
        code: 'mm[Hg]',
      },
    });
    return {
      component: [
        reading('8480-6', 'Systolic blood pressure', pressure.systolic),
        reading('8462-4', 'Diastolic blood pressure', pressure.diastolic),
      ],
    };
  }

  if (observationData.valueKind === 'quantity') {
    // "37,5" is thirty-seven and a half on much of the world's keypads.
    const numericValue = Number(
      parsedQuantity.value.replace(/^(-?\d+),(\d{1,2})$/, '$1.$2'),
    );
    if (Number.isFinite(numericValue)) {
      return {
        valueQuantity: {
          value: numericValue,
          comparator,
          unit: unit || undefined,
          system: unit ? 'http://unitsofmeasure.org' : undefined,
          code: unit || undefined,
        },
      };
    }

    return {
      valueString: `${comparator || ''}${value}${unit ? ` ${unit}` : ''}`,
    };
  }

  if (observationData.valueKind === 'coded') {
    return {
      valueCodeableConcept: {
        text: value,
        coding: [{ display: value }],
      },
    };
  }

  return {
    valueString: unit ? `${value} ${unit}` : value,
  };
}

function parseQuantityInput(value: string): {
  comparator?: ManualObservationComparator;
  value: string;
} {
  const match = value.trim().match(/^(<=|>=|<|>)\s*(.+)$/);
  if (!match) return { value };
  return {
    comparator: normalizeComparator(match[1]),
    value: match[2].trim(),
  };
}

function normalizeComparator(
  comparator: string,
): ManualObservationComparator | undefined {
  return comparator === '<' ||
    comparator === '<=' ||
    comparator === '>' ||
    comparator === '>='
    ? comparator
    : undefined;
}

function formatAbsentReason(reason: ManualObservationAbsentReason) {
  switch (reason) {
    case 'not-performed':
      return 'Not performed';
    case 'not-applicable':
      return 'Not applicable';
    case 'unknown':
      return 'Unknown';
    case 'pending':
    default:
      return 'Pending';
  }
}

function getClinicalResourceType(
  recordType: ClinicalManualRecordKind,
): ClinicalDocumentResourceType {
  if (recordType === 'lab' || recordType === 'vital') return 'observation';
  if (recordType === 'socialhistory') return 'observation';
  if (recordType === 'document') return 'documentreference_attachment';
  if (recordType === 'visionprescription') return 'visionprescription';
  if (recordType === 'goal') return 'goal';
  return recordType;
}

function toFhirResourceType(recordType: ClinicalManualRecordKind) {
  switch (recordType) {
    case 'medicationstatement':
      return 'MedicationStatement';
    case 'allergyintolerance':
      return 'AllergyIntolerance';
    case 'careplan':
      return 'CarePlan';
    case 'visionprescription':
      return 'VisionPrescription';
    case 'goal':
      return 'Goal';
    case 'servicerequest':
      return 'ServiceRequest';
    case 'lab':
    case 'vital':
    case 'socialhistory':
      return 'Observation';
    case 'familymemberhistory':
      return 'FamilyMemberHistory';
    default:
      return recordType.charAt(0).toUpperCase() + recordType.slice(1);
  }
}

/**
 * The FHIR status for a dental record's chosen status. Without it every
 * procedure was saved `final` (not a Procedure status) and every plan
 * `active`, whatever was chosen.
 */
export function dentalFhirStatus(
  recordType: ClinicalManualRecordKind,
  details?: ManualSpecialtyDetails,
): string | undefined {
  if (details?.specialty !== 'dental' || !details.dentalStatus)
    return undefined;
  const status = details.dentalStatus.toLowerCase();
  if (recordType === 'procedure') {
    if (/done|complete/.test(status)) return 'completed';
    if (/cancel|declin/.test(status)) return 'not-done';
    if (/plan|propos|accept|schedul/.test(status)) return 'preparation';
  }
  if (recordType === 'careplan') {
    if (/done|complete/.test(status)) return 'completed';
    if (/cancel|declin/.test(status)) return 'revoked';
    if (/propos/.test(status)) return 'draft';
    return 'active';
  }
  return undefined;
}

function dentalClinicalStatus(
  recordType: ClinicalManualRecordKind,
  details?: ManualSpecialtyDetails,
) {
  if (recordType !== 'condition' || details?.specialty !== 'dental') {
    return undefined;
  }
  const status = details.dentalStatus?.toLowerCase() || '';
  const code = /resolv/.test(status)
    ? 'resolved'
    : /active/.test(status)
      ? 'active'
      : undefined;
  return code
    ? {
        coding: [
          {
            system: 'http://terminology.hl7.org/CodeSystem/condition-clinical',
            code,
          },
        ],
      }
    : undefined;
}
