/**
 * Turns a stored resource into a valid R4 one.
 *
 * Records are kept as they arrived: portals send DSTU2 or R4, and entries
 * typed here share one loose shape. The export promises R4, so the conversion
 * happens on the way out and nothing stored, or any screen reading it, changes.
 */
import R4_ELEMENTS from './r4Elements.json';
import {
  HL7,
  Loose,
  actors,
  allowedCode,
  annotations,
  clean,
  codeOf,
  concept,
  dateOnly,
  dateTime,
  first,
  hl7Concept,
  instant,
  isObject,
  list,
  narrative,
  typedQuantity,
} from './r4Values';

const ELEMENTS = R4_ELEMENTS as Record<string, string>;

type Context = {
  /** Typed into this app, or built by one of its importers. */
  manual: boolean;
  /** The record's own date, for types where R4 insists on one. */
  date?: string;
};

function dosage(value: string | Loose): Loose {
  if (typeof value === 'string') return { text: value };
  const {
    quantityQuantity,
    quantityRange,
    doseQuantity = quantityQuantity,
    doseRange = quantityRange,
    rateRatio,
    rateRange,
    siteCodeableConcept,
    siteReference: _siteReference,
    additionalInstructions,
    ...rest
  } = value;
  const repeat = rest.timing?.repeat;
  if (repeat) {
    const { periodUnits, durationUnits, ...kept } = repeat;
    rest.timing = {
      ...rest.timing,
      repeat: {
        ...kept,
        periodUnit: kept.periodUnit || periodUnits,
        durationUnit: kept.durationUnit || durationUnits,
      },
    };
  }
  const hasDose = doseQuantity || doseRange || rateRatio || rateRange;
  return {
    ...rest,
    site: rest.site || siteCodeableConcept,
    additionalInstruction:
      rest.additionalInstruction || list(additionalInstructions),
    doseAndRate:
      rest.doseAndRate ||
      (hasDose && [
        {
          doseQuantity,
          doseRange: doseQuantity ? undefined : doseRange,
          rateRatio,
          rateRange: rateRatio ? undefined : rateRange,
        },
      ]),
  };
}

const ENCOUNTER_CLASS: Record<string, string> = {
  inpatient: 'IMP',
  outpatient: 'AMB',
  ambulatory: 'AMB',
  emergency: 'EMER',
  home: 'HH',
  field: 'FLD',
  daytime: 'SS',
  virtual: 'VR',
};

const ALLERGY_CRITICALITY: Record<string, string> = {
  CRITL: 'low',
  CRITH: 'high',
  CRITU: 'unable-to-assess',
};

const GOAL_LIFECYCLE: Record<string, string> = {
  proposed: 'proposed',
  planned: 'planned',
  accepted: 'accepted',
  'in-progress': 'active',
  achieved: 'completed',
  'on-hold': 'on-hold',
  cancelled: 'cancelled',
  rejected: 'rejected',
};

const UNKNOWN_EXTENSION = {
  extension: [
    {
      url: 'http://hl7.org/fhir/StructureDefinition/data-absent-reason',
      valueCode: 'unknown',
    },
  ],
};

function conditionStatus(value: unknown) {
  if (isObject(value) && value.coding) {
    return {
      ...value,
      coding: value.coding.map((coding: Loose) => ({
        system: `${HL7}condition-clinical`,
        ...coding,
      })),
    };
  }
  return hl7Concept('condition-clinical', codeOf(value));
}

/** DSTU2 has one allergy status; R4 splits it into clinical and verification. */
function allergyStatuses(r: Loose) {
  const status = typeof r.status === 'string' ? r.status : '';
  const verification = [
    'unconfirmed',
    'confirmed',
    'refuted',
    'entered-in-error',
  ].includes(status)
    ? status
    : undefined;
  let clinical: string | undefined = 'active';
  if (status === 'inactive' || status === 'resolved') clinical = status;
  if (status === 'refuted') clinical = 'inactive';
  if (status === 'entered-in-error') clinical = undefined;
  return {
    clinicalStatus:
      r.clinicalStatus || hl7Concept('allergyintolerance-clinical', clinical),
    verificationStatus:
      r.verificationStatus ||
      hl7Concept('allergyintolerance-verification', verification),
  };
}

const CONVERT: Record<string, (r: Loose, context: Context) => Loose> = {
  Observation(r, { manual }) {
    const quantity = manual ? typedQuantity : (value: Loose) => value;
    return {
      ...r,
      status: allowedCode(
        'registered preliminary final amended corrected cancelled entered-in-error unknown',
        r.status,
        'unknown',
      ),
      category: list(r.category),
      interpretation: list(r.interpretation).map(concept),
      performer: list(r.performer),
      bodySite: first(r.bodySite),
      note: annotations(r.note, r.comments),
      effectiveDateTime: dateTime(r.effectiveDateTime),
      issued: instant(r.issued),
      valueQuantity: quantity(r.valueQuantity),
      component: list(r.component).map((part) =>
        part.valueQuantity
          ? { ...part, valueQuantity: quantity(part.valueQuantity) }
          : part,
      ),
      dataAbsentReason:
        codeOf(r.dataAbsentReason) === 'pending'
          ? {
              ...hl7Concept('data-absent-reason', 'temp-unknown'),
              text: r.dataAbsentReason.text,
            }
          : r.dataAbsentReason,
      referenceRange: list(r.referenceRange).map(({ meaning, ...range }) => ({
        ...range,
        low: manual
          ? typedQuantity(range.low, r.valueQuantity?.unit)
          : range.low,
        high: manual
          ? typedQuantity(range.high, r.valueQuantity?.unit)
          : range.high,
        type: range.type || meaning,
      })),
    };
  },
  Condition: (r) => ({
    ...r,
    clinicalStatus: conditionStatus(r.clinicalStatus),
    verificationStatus:
      typeof r.verificationStatus === 'string'
        ? hl7Concept('condition-ver-status', r.verificationStatus)
        : r.verificationStatus,
    category: list(r.category).map((category) =>
      category?.coding
        ? {
            ...category,
            coding: category.coding.map((coding: Loose) =>
              coding.code === 'diagnosis'
                ? {
                    ...coding,
                    code: 'encounter-diagnosis',
                    display: 'Encounter Diagnosis',
                  }
                : coding,
            ),
          }
        : category,
    ),
    bodySite: list(r.bodySite),
    recordedDate: dateTime(r.recordedDate || r.dateRecorded),
    note: annotations(r.note, r.notes),
  }),
  AllergyIntolerance: (r) => ({
    ...r,
    ...allergyStatuses(r),
    code: r.code || r.substance,
    criticality: ALLERGY_CRITICALITY[r.criticality] || r.criticality,
    category: list(r.category).filter((category) =>
      ['food', 'medication', 'environment', 'biologic'].includes(category),
    ),
    onsetDateTime: dateTime(r.onsetDateTime || r.onset),
    asserter: r.asserter || r.reporter,
    recordedDate: dateTime(r.recordedDate),
    note: annotations(r.note),
    reaction: list(r.reaction).map(
      ({ certainty: _certainty, note, ...reaction }) => ({
        ...reaction,
        note: annotations(note),
      }),
    ),
  }),
  Immunization: (r, { date }) => ({
    ...r,
    status: r.wasNotGiven
      ? 'not-done'
      : allowedCode(
          'completed entered-in-error not-done',
          r.status,
          'completed',
        ),
    vaccineCode: r.vaccineCode || r.code,
    occurrenceDateTime:
      dateTime(r.occurrenceDateTime || r.date || r.effectiveDateTime) ||
      (r.occurrenceString ? undefined : date),
    occurrenceString:
      r.occurrenceString ||
      (r.occurrenceDateTime || r.date || r.effectiveDateTime || date
        ? undefined
        : 'Date not recorded'),
    primarySource:
      r.primarySource ??
      (typeof r.reported === 'boolean' ? !r.reported : undefined),
    performer: [
      ...actors(r.performer),
      ...list(r.requester).map((actor) => ({
        function: hl7Concept('v2-0443', 'OP'),
        actor,
      })),
    ],
    note: annotations(r.note),
    reasonCode: r.reasonCode || list(r.explanation?.reason),
    statusReason: r.statusReason || first(r.explanation?.reasonNotGiven),
    protocolApplied:
      r.protocolApplied ||
      list(r.vaccinationProtocol)
        .filter((protocol) => protocol.doseSequence)
        .map((protocol) => ({
          series: protocol.series,
          authority: protocol.authority,
          targetDisease: protocol.targetDisease,
          doseNumberPositiveInt: protocol.doseSequence,
          seriesDosesPositiveInt: protocol.seriesDoses,
        })),
  }),
  MedicationStatement: (r) => ({
    ...r,
    status: r.wasNotTaken
      ? 'not-taken'
      : allowedCode(
          'active completed entered-in-error intended stopped on-hold unknown not-taken',
          r.status,
          'unknown',
        ),
    medicationCodeableConcept: r.medicationReference
      ? undefined
      : r.medicationCodeableConcept || r.code,
    effectiveDateTime: dateTime(r.effectiveDateTime),
    dateAsserted: dateTime(r.dateAsserted),
    note: annotations(r.note),
    dosage: list(r.dosage).map(dosage),
    statusReason: list(r.statusReason, r.reasonNotTaken),
    reasonCode: list(r.reasonCode, r.reasonForUseCodeableConcept),
    reasonReference: list(r.reasonReference, r.reasonForUseReference),
    derivedFrom: r.derivedFrom || r.supportingInformation,
  }),
  // Renamed in R4.
  MedicationOrder: (r) => ({
    ...r,
    resourceType: 'MedicationRequest',
    status: allowedCode(
      'active on-hold completed entered-in-error stopped draft',
      r.status,
      'unknown',
    ),
    intent: 'order',
    authoredOn: dateTime(r.dateWritten),
    requester: r.prescriber,
    note: annotations(r.note),
    statusReason: r.reasonEnded,
    reasonCode: list(r.reasonCodeableConcept),
    reasonReference: list(r.reasonReference),
    dosageInstruction: list(r.dosageInstruction).map(dosage),
    dispenseRequest: r.dispenseRequest && {
      ...r.dispenseRequest,
      medicationCodeableConcept: undefined,
      medicationReference: undefined,
    },
    substitution: r.substitution && {
      allowedCodeableConcept: r.substitution.type,
      reason: r.substitution.reason,
    },
  }),
  Procedure: (r, { manual }) => ({
    ...r,
    status: r.notPerformed
      ? 'not-done'
      : r.status === 'aborted'
        ? 'stopped'
        : allowedCode(
            'preparation in-progress not-done on-hold stopped completed entered-in-error unknown',
            r.status,
            'completed',
          ),
    category: first(r.category),
    bodySite: list(r.bodySite),
    performer: actors(r.performer),
    location: first(r.location)?.location || first(r.location),
    performedDateTime:
      r.performedPeriod || r.performedString
        ? undefined
        : dateTime(r.performedDateTime || (manual ? r.date : undefined)),
    note: annotations(r.note, r.notes),
    reasonCode: list(r.reasonCode, r.reasonCodeableConcept),
    reasonReference: list(r.reasonReference),
    statusReason: r.statusReason || first(r.reasonNotPerformed),
    basedOn: r.basedOn || list(r.request),
  }),
  DiagnosticReport: (r) => ({
    ...r,
    status: allowedCode(
      'registered partial preliminary final amended corrected appended cancelled entered-in-error unknown',
      r.status,
      'unknown',
    ),
    category: list(r.category),
    performer: list(r.performer),
    conclusionCode: r.conclusionCode || r.codedDiagnosis,
    basedOn: r.basedOn || r.request,
    imagingStudy: list(r.imagingStudy, r.imagingStudyReference),
    media: r.media || list(r.image),
    effectiveDateTime: dateTime(r.effectiveDateTime),
    issued: instant(r.issued),
  }),
  DocumentReference: (r) => ({
    ...r,
    status: allowedCode(
      'current superseded entered-in-error',
      r.status,
      'current',
    ),
    type: r.type || r.code,
    category: list(r.category, r.class),
    date: instant(r.date || r.indexed || r.created),
    author: list(r.author),
    context: r.context && {
      ...r.context,
      encounter: list(r.context.encounter),
    },
    content: list(r.content).map((content) => ({
      ...content,
      format: first(content.format),
      attachment: content.attachment && {
        ...content.attachment,
        hash: /^[A-Za-z0-9+/]+=*$/.test(content.attachment.hash || '')
          ? content.attachment.hash
          : undefined,
      },
    })),
  }),
  CarePlan: (r) => ({
    ...r,
    status:
      r.status === 'cancelled'
        ? 'revoked'
        : r.status === 'proposed'
          ? 'draft'
          : allowedCode(
              'draft active on-hold revoked completed entered-in-error unknown',
              r.status,
              'unknown',
            ),
    intent: r.intent || 'plan',
    title: r.title || r.code?.text,
    created: dateTime(r.created || r.date),
    category: list(r.category),
    author: first(r.author),
    contributor:
      r.contributor || list(r.participant).map((person) => person.member),
    note: annotations(r.note),
    activity: list(r.activity).map(({ actionResulting, ...activity }) => {
      const {
        category: _category,
        prohibited,
        ...detail
      } = activity.detail ?? {};
      return {
        ...activity,
        outcomeReference: activity.outcomeReference || actionResulting,
        progress: annotations(activity.progress),
        detail: activity.detail && {
          ...detail,
          doNotPerform: detail.doNotPerform ?? prohibited,
          status: detail.status || 'unknown',
          statusReason: first(detail.statusReason),
        },
      };
    }),
  }),
  Encounter: (r, { manual }) => {
    const code =
      typeof r.class === 'string' ? ENCOUNTER_CLASS[r.class] : undefined;
    const notes = annotations(r.note).map((note) => note.text);
    return {
      ...r,
      status: allowedCode(
        'planned arrived triaged in-progress onleave finished cancelled entered-in-error unknown',
        r.status,
        'finished',
      ),
      class: isObject(r.class)
        ? r.class
        : code
          ? { system: `${HL7}v3-ActCode`, code }
          : UNKNOWN_EXTENSION,
      type: r.type || list(r.code),
      period: r.period || (r.date ? { start: dateTime(r.date) } : undefined),
      reasonCode: list(r.reasonCode, r.reason),
      reasonReference: list(r.reasonReference, r.indication),
      participant: list(
        r.participant,
        list(r.performer).map((individual) => ({ individual })),
      ),
      // The entry form keeps a visit's notes in its location as well.
      location: list(r.location).filter(
        (place) => !manual || !notes.includes(place.location?.display),
      ),
    };
  },
  Goal: (r) => ({
    ...r,
    description: concept(r.description) || r.code,
    lifecycleStatus: r.lifecycleStatus || GOAL_LIFECYCLE[r.status] || 'active',
    startDate: dateOnly(r.startDate),
    statusDate: dateOnly(r.statusDate),
    note: annotations(r.note),
  }),
  FamilyMemberHistory: (r) => ({
    ...r,
    relationship: r.relationship || { text: 'Not recorded' },
    note: annotations(r.note),
    condition: list(r.condition).map((condition) => ({
      ...condition,
      note: annotations(condition.note),
    })),
  }),
  ServiceRequest: (r) => ({ ...r, note: annotations(r.note) }),
  Coverage: (r) => ({ ...r, payor: list(r.payor) }),
  VisionPrescription: (r, { date }) => ({
    ...r,
    status: allowedCode(
      'active cancelled draft entered-in-error',
      r.status,
      'active',
    ),
    created: dateTime(r.created || r.date) || date,
    _created: r.created || r.date || date ? undefined : UNKNOWN_EXTENSION,
    dateWritten: dateTime(r.dateWritten || r.date) || date,
    _dateWritten:
      r.dateWritten || r.date || date ? undefined : UNKNOWN_EXTENSION,
    prescriber: r.prescriber ||
      first(r.performer) || { display: 'Not recorded' },
    lensSpecification: list(r.lensSpecification).map((lens) => ({
      ...lens,
      product: concept(lens.product) || { text: r.code?.text || 'Lens' },
      note: annotations(lens.note),
    })),
  }),
  Patient: (r) => ({
    ...r,
    name: list(r.name).map((name) => ({
      ...name,
      family: Array.isArray(name.family) ? name.family.join(' ') : name.family,
    })),
    generalPractitioner: r.generalPractitioner || r.careProvider,
  }),
};

const HAS_SUBJECT = new Set(
  'Observation Condition MedicationStatement MedicationRequest Procedure DiagnosticReport DocumentReference CarePlan CareTeam Encounter Goal ServiceRequest ImagingStudy List'.split(
    ' ',
  ),
);
const HAS_PATIENT = new Set(
  'AllergyIntolerance Immunization FamilyMemberHistory VisionPrescription Device'.split(
    ' ',
  ),
);

/**
 * Details some entries carry on a type where R4 has no element for them (a
 * condition's treating dentist, a procedure's severity). They are kept as
 * words rather than dropped.
 */
const KEPT_AS_WORDS: Record<string, string> = {
  severity: 'Severity',
  bodySite: 'Site',
  method: 'Method',
  location: 'Location',
  performer: 'Clinician',
  conclusion: 'Conclusion',
  description: 'Description',
  note: '',
};
/** Already carried across under another name by the converters above. */
const MOVED = new Set(['Encounter.performer', 'VisionPrescription.performer']);

function asWords(value: unknown): string {
  return list(value)
    .map((item) =>
      typeof item === 'string'
        ? item
        : item.text ||
          item.display ||
          item.actor?.display ||
          item.location?.display ||
          item.coding?.[0]?.display,
    )
    .filter(Boolean)
    .join(', ');
}

/** Splits off what R4 does not define, keeping the parts worth reading. */
function keepAllowed(resource: Loose): { kept: Loose; words: string[] } {
  const type = resource.resourceType;
  const allowed = ELEMENTS[type]?.split(' ');
  if (!allowed) return { kept: resource, words: [] };
  const kept: Loose = {};
  const words: string[] = [];
  for (const [key, value] of Object.entries(resource)) {
    if (key === 'resourceType' || allowed.includes(key.replace(/^_/, ''))) {
      kept[key] = value;
      continue;
    }
    if (!(key in KEPT_AS_WORDS) || MOVED.has(`${type}.${key}`)) continue;
    const text = asWords(value);
    const label = KEPT_AS_WORDS[key];
    if (text) words.push(label ? `${label}: ${text}` : text);
  }
  return { kept, words };
}

/** A prescription typed without lens numbers is not one FHIR can express. */
function withoutLenses(r: Loose): Loose {
  if (r.resourceType !== 'VisionPrescription') return r;
  if (list(r.lensSpecification).length) return r;
  return {
    ...r,
    resourceType: 'Observation',
    status: 'final',
    category: [hl7Concept('observation-category', 'exam')],
  };
}

export function toR4Resource(
  stored: Loose,
  patientReference: string,
  context: Context,
): Loose {
  const source = withoutLenses(stored);
  const converted = CONVERT[source.resourceType]?.(source, context) ?? {
    ...source,
  };
  const type = converted.resourceType;

  const patient = { reference: patientReference };
  if (HAS_SUBJECT.has(type)) converted.subject = patient;
  if (HAS_PATIENT.has(type)) converted.patient = patient;
  if (type === 'Coverage') converted.beneficiary = patient;

  const { kept, words } = keepAllowed(converted);
  const alreadySaid = JSON.stringify([kept.text, kept.note, kept.conclusion]);
  const extra = words.filter(
    (text) => !alreadySaid.includes(JSON.stringify(text).slice(1, -1)),
  );
  const takesNotes = ELEMENTS[type]?.split(' ').includes('note');
  if (takesNotes && extra.length) {
    kept.note = [...list(kept.note), { text: extra.join('\n') }];
  }
  kept.text = narrative(kept.text, takesNotes ? '' : extra.join('\n'));
  return clean(kept);
}
