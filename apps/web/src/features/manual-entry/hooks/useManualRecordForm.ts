import {
  ChangeEvent,
  FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react';
import {
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom';

import { useRxDb } from '../../../app/providers/RxDbProvider';
import { useLocalConfig } from '../../../app/providers/LocalConfigProvider';
import { useNotificationDispatch } from '../../../app/providers/NotificationProvider';
import { useInterfaceLanguage } from '../../../app/providers/InterfaceLanguageProvider';
import { useUser } from '../../../app/providers/UserProvider';
import { putFileSet } from '../../../shared/storage/fileStore';
import {
  dayToTimestamp,
  localDateInputValue,
} from '../../../shared/utils/localDate';
import uuid4 from '../../../shared/utils/UUIDUtils';
import { useToothNumbering } from '../../dental/hooks/useToothNumbering';
import { Routes as AppRoutes } from '../../../Routes';
import { ClinicalDocument } from '../../../models/clinical-document/ClinicalDocument.type';
import {
  findConnectionByUrl,
  upsertConnection,
} from '../../../repositories/ConnectionRepository';
import {
  getClinicalDocumentById,
  insertClinicalDocument,
  upsertClinicalDocuments,
} from '../../../repositories/ClinicalDocumentRepository';
import {
  LinkedAttachmentFile,
  saveClinicalDocumentAttachment,
  supportsClinicalDocumentAttachments,
} from '../../../repositories/AttachmentRepository';
import {
  getManualMedicationParts,
  getManualRecordNote,
  isManualRecord,
} from '../../../shared/utils/manualRecordUtils';
import {
  LabResultRow,
  ManualObservationAbsentReason,
  ManualObservationValueKind,
  TerminologyEntry,
} from '../clinicalTerminology';
import { formExitTarget, safeReturnTo } from '../addRecordPath';
import {
  createLabRow,
  dentalEntryTypes,
  optometryEntryTypes,
  quickTemplates,
  recordTypes,
  type DentalEntryKind,
  type DeviceImportKind,
  type EyeSide,
  type ManualRecordKind,
  type ManualSpecialty,
  type ManualTemplate,
  type OptometryEntryKind,
} from '../manualRecordTypes';
import {
  appendSpecialtyNotes,
  buildClinicalDocument,
  buildSpecialtyDetails,
  getManualConnection,
  getManualRecordKind,
  getManualSpecialtyDetails,
  normalizeImagingDetails,
  parseManualAllergyFields,
  parseManualCoverageFields,
  parseManualFamilyRelationship,
  parseManualMedicationUse,
  parseManualObservationFields,
} from '../manualRecordBuilders';
import {
  buildLibreClinicalDocument,
  buildLibreConnection,
  LIBRE_CONNECTION_LOCATION,
  parseLibreViewFile,
} from '../../diabetes/libreView';
import type {
  ManualAllergySeverity,
  ManualMedicationUse,
} from '../manualFhirDocument';
import { vitalValueProblem } from '../knownVitals';
import { recordListRoute } from '../addRecordPath';
import { appendAuditLog } from '../../audit/auditLog';
import { notifyRecordsChanged } from '../../../shared/utils/recordChangeSignal';

function patchReducer<T>(state: T, patch: Partial<T>): T {
  return { ...state, ...patch };
}

// Default titles applied by the dental/optometry sub-type pickers. A title
// matching one of these is safe to replace when the user switches kinds; any
// other text was typed by the user and must be preserved.
const defaultEntryTitles = new Set<string>([
  ...dentalEntryTypes.map((entry) => entry.title),
  ...optometryEntryTypes.map((entry) => entry.title),
]);

// Keys of GeneralFields that only select which form is shown. Changing them
// is not user content, so they don't trigger the unsaved-changes warning.
const generalSelectionKeys = new Set<string>([
  'specialty',
  'recordType',
  'dentalEntryKind',
  'optometryEntryKind',
  'deviceImportType',
]);

type DentalFields = {
  toothNumber: string;
  dentalTeeth: string;
  toothRange: string;
  dentalQuadrant: string;
  dentalArch: string;
  dentition: string;
  dentalStatus: string;
  dentalSeverity: string;
  procedureCode: string;
  dentalProvider: string;
  dentalLocation: string;
  dentalFollowUp: string;
  dentalSurfaces: string[];
  dentalRecall: string;
  recallDueDate: string;
  /** '' until a saved record says otherwise; then the reader's preference. */
  numberingSystem: '' | 'universal' | 'fdi';
  orthoPhase: string;
  orthoArch: string;
  orthoAppliance: string;
  orthoStatus: string;
  alignerCurrent: string;
  alignerTotal: string;
  overjet: string;
  overbite: string;
  molarClass: string;
  nextVisit: string;
};

type OptometryFields = {
  eyeSide: EyeSide;
  odSphere: string;
  odCylinder: string;
  odAxis: string;
  odAdd: string;
  osSphere: string;
  osCylinder: string;
  osAxis: string;
  osAdd: string;
  pd: string;
  visualAcuityOd: string;
  visualAcuityOs: string;
  iopOd: string;
  iopOs: string;
  examMethod: string;
};

type SurgeryFields = {
  surgeryType: string;
  surgerySurgeon: string;
  laserPlatform: string;
  opticalZone: string;
  ablationDepth: string;
  flapThickness: string;
  iolModel: string;
  iolPower: string;
  targetRefraction: string;
  surgeryComplications: string;
  surgeryOutcome: string;
  surgeryFollowUp: string;
};

type ImagingFields = {
  imagingModality: string;
  imagingBodySite: string;
  imagingLaterality: string;
  imagingStudyType: string;
  imagingAccessionId: string;
  imagingStudyId: string;
};

type ObservationFields = {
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

type DocumentFileFields = {
  fileName: string;
  fileContentType: string;
  fileData?: string;
  linkedFile: LinkedAttachmentFile | null;
};

type GeneralFields = {
  specialty: ManualSpecialty;
  recordType: ManualRecordKind;
  dentalEntryKind: DentalEntryKind;
  optometryEntryKind: OptometryEntryKind;
  deviceImportType: DeviceImportKind;
  title: string;
  date: string;
  notes: string;
  familyRelationship: string;
  selectedTerminology?: TerminologyEntry;
};

type MedicationFields = {
  dose: string;
  frequency: string;
  route: string;
  medicationUse: ManualMedicationUse;
  medicationStopped: string;
};

type AllergyFields = {
  allergyReaction: string;
  allergySeverity: ManualAllergySeverity | '';
};

type CoverageFields = {
  coverageMemberId: string;
  coverageGroupNumber: string;
  coveragePlanType: string;
  coverageRelationship: string;
  coverageStatus: 'active' | 'cancelled';
  coveragePeriodStart: string;
  coveragePeriodEnd: string;
  coveragePhone: string;
  coverageAddress: string;
};

type LabRowsFields = {
  labRows: LabResultRow[];
};

const initialDentalFields: DentalFields = {
  toothNumber: '',
  dentalTeeth: '',
  toothRange: '',
  dentalQuadrant: '',
  dentalArch: '',
  dentition: '',
  dentalStatus: '',
  dentalSeverity: '',
  procedureCode: '',
  dentalProvider: '',
  dentalLocation: '',
  dentalFollowUp: '',
  dentalSurfaces: [],
  dentalRecall: '',
  recallDueDate: '',
  numberingSystem: '',
  orthoPhase: '',
  orthoArch: '',
  orthoAppliance: '',
  orthoStatus: '',
  alignerCurrent: '',
  alignerTotal: '',
  overjet: '',
  overbite: '',
  molarClass: '',
  nextVisit: '',
};

const initialOptometryFields: OptometryFields = {
  eyeSide: 'OU',
  odSphere: '',
  odCylinder: '',
  odAxis: '',
  odAdd: '',
  osSphere: '',
  osCylinder: '',
  osAxis: '',
  osAdd: '',
  pd: '',
  visualAcuityOd: '',
  visualAcuityOs: '',
  iopOd: '',
  iopOs: '',
  examMethod: '',
};

const initialSurgeryFields: SurgeryFields = {
  surgeryType: '',
  surgerySurgeon: '',
  laserPlatform: '',
  opticalZone: '',
  ablationDepth: '',
  flapThickness: '',
  iolModel: '',
  iolPower: '',
  targetRefraction: '',
  surgeryComplications: '',
  surgeryOutcome: '',
  surgeryFollowUp: '',
};

const initialImagingFields: ImagingFields = {
  imagingModality: '',
  imagingBodySite: '',
  imagingLaterality: '',
  imagingStudyType: '',
  imagingAccessionId: '',
  imagingStudyId: '',
};

const initialObservationFields: ObservationFields = {
  valueKind: 'quantity',
  comparator: '',
  value: '',
  unit: '',
  rangeLow: '',
  rangeHigh: '',
  rangeText: '',
  interpretation: '',
  absentReason: 'pending',
};

const initialDocumentFileFields: DocumentFileFields = {
  fileName: '',
  fileContentType: '',
  fileData: undefined,
  linkedFile: null,
};

const initialMedicationFields: MedicationFields = {
  dose: '',
  frequency: '',
  route: '',
  medicationUse: 'taking',
  medicationStopped: '',
};

const initialAllergyFields: AllergyFields = {
  allergyReaction: '',
  allergySeverity: '',
};

const initialCoverageFields: CoverageFields = {
  coverageMemberId: '',
  coverageGroupNumber: '',
  coveragePlanType: '',
  coverageRelationship: '',
  coverageStatus: 'active',
  coveragePeriodStart: '',
  coveragePeriodEnd: '',
  coveragePhone: '',
  coverageAddress: '',
};

const createInitialLabRowsFields = (): LabRowsFields => ({
  labRows: [createLabRow()],
});

export type UseManualRecordFormOptions = {
  // Edit an existing record without relying on a route param (e.g. in a modal).
  recordId?: string;
  // Presets that skip the guided type picker when opening the add form.
  initialRecordType?: ManualRecordKind;
  initialSpecialty?: ManualSpecialty;
  initialDentalKind?: DentalEntryKind;
  initialOptometryKind?: OptometryEntryKind;
  initialTitle?: string;
  // When set, every record saved from this form is linked to a source
  // document — its metadata.source_document_id / source_attachment_id are set
  // so it shows up under that document and can open the original file. Used by
  // the "add record from a document" flow so there is no separate link step.
  linkedDocumentId?: string;
  linkedAttachmentId?: string;
  // Called after a successful save/update instead of navigating to the timeline.
  // Lets a host (modal/popup) close itself and refresh in place.
  onComplete?: () => void;
};

export function useManualRecordForm(options: UseManualRecordFormOptions = {}) {
  const db = useRxDb();
  const user = useUser();
  const params = useParams();
  const recordId = options.recordId ?? params['recordId'];
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const localConfig = useLocalConfig();
  const notifyDispatch = useNotificationDispatch();
  const { t } = useInterfaceLanguage();
  const today = useMemo(() => localDateInputValue(), []);
  const paramSpecialty =
    searchParams.get('specialty') === 'dental' ||
    searchParams.get('specialty') === 'optometry'
      ? (searchParams.get('specialty') as ManualSpecialty)
      : undefined;
  const requestedSpecialty: ManualSpecialty =
    options.initialSpecialty ?? paramSpecialty ?? 'general';
  const requestedRecordType =
    options.initialRecordType ??
    (recordTypes.some((entry) => entry.value === searchParams.get('type'))
      ? (searchParams.get('type') as ManualRecordKind)
      : undefined);
  // An explicit file-import entry can skip the manual-reading chooser. Only
  // the supported file mode is accepted; absent/unknown query values retain
  // the usual manual-device default. Other record kinds ignore this preset.
  const requestedDeviceImportType: DeviceImportKind =
    requestedRecordType === 'device' &&
    searchParams.get('deviceImport') === 'freestyle_libre'
      ? 'freestyle_libre'
      : 'manual_reading';
  const requestedTitle =
    options.initialTitle ?? searchParams.get('title') ?? '';
  const requestedDental =
    options.initialDentalKind ??
    ((searchParams.get('dental') as DentalEntryKind | null) || undefined);
  const requestedOptometry =
    options.initialOptometryKind ??
    ((searchParams.get('optometry') as OptometryEntryKind | null) || undefined);
  // When the form is opened with a type/specialty preset (e.g. from a record
  // tab's "Add" button or a modal), skip the guided type picker and go straight
  // to the tailored form.
  const hasTypePreset = !!(
    requestedRecordType ||
    requestedSpecialty !== 'general' ||
    requestedDental ||
    requestedOptometry
  );
  // Where to go when leaving the form — saved, cancelled, discarded, or the
  // record failed to load: the page named by `returnTo`, else the page you
  // were on before (a step back in history), else — only when the form was
  // the first page opened, with nothing behind it — the timeline. Cancel and
  // Discard used to go straight to the Timeline whatever page sent you, and
  // a link without `returnTo` did the same on save: "Add medication" from
  // Medications, cancelled, landed on the home page. Landing on the Timeline
  // after adding a lab from the Labs page reads as a failure too — you asked
  // for one page, you were thrown to another, and the row you just typed is
  // nowhere in front of you.
  const returnTo = safeReturnTo(searchParams.get('returnTo'));
  const leave = useCallback(() => {
    const target = formExitTarget(returnTo, location.key);
    if (target === -1) navigate(-1);
    else navigate(target);
  }, [location.key, navigate, returnTo]);
  const complete = options.onComplete ?? leave;
  // Tracks whether the user has entered content since the form was last
  // pristine (fresh, reset, or hydrated from a loaded record) so hosts can
  // confirm before discarding it. Programmatic writes (presets, edit-load,
  // reset, picker defaults) are wrapped in withoutDirtyTracking so only real
  // user edits count.
  const dirtyRef = useRef(false);
  const suppressDirtyRef = useRef(false);
  const markDirty = () => {
    if (!suppressDirtyRef.current) dirtyRef.current = true;
  };
  const withoutDirtyTracking = (apply: () => void) => {
    const previous = suppressDirtyRef.current;
    suppressDirtyRef.current = true;
    try {
      apply();
    } finally {
      suppressDirtyRef.current = previous;
    }
  };
  const isDirty = useCallback(() => dirtyRef.current, []);
  const markClean = useCallback(() => {
    dirtyRef.current = false;
  }, []);
  const trackDirty =
    <T>(patchFields: (patch: Partial<T>) => void) =>
    (patch: Partial<T>) => {
      markDirty();
      patchFields(patch);
    };
  // Bumped when a submit is blocked by validation so the form can scroll the
  // first invalid field into view.
  const [failedSubmitCount, setFailedSubmitCount] = useState(0);
  const createInitialGeneralFields = (): GeneralFields => ({
    specialty: requestedSpecialty,
    recordType: requestedRecordType ?? 'condition',
    dentalEntryKind: 'cleaning',
    optometryEntryKind: 'checkup',
    deviceImportType: requestedDeviceImportType,
    title: '',
    date: today,
    notes: '',
    familyRelationship: '',
    selectedTerminology: undefined,
  });
  const [generalFields, patchGeneralFields] = useReducer(
    patchReducer<GeneralFields>,
    undefined,
    createInitialGeneralFields,
  );
  const setGeneralFields = (patch: Partial<GeneralFields>) => {
    if (Object.keys(patch).some((key) => !generalSelectionKeys.has(key))) {
      markDirty();
    }
    patchGeneralFields(patch);
  };
  const {
    specialty,
    recordType,
    dentalEntryKind,
    optometryEntryKind,
    deviceImportType,
    title,
    date,
    notes,
    familyRelationship,
    selectedTerminology,
  } = generalFields;
  // What the user pressed to get here, as a title — "Add medication". The page
  // header used to read "Add record" whichever button you came from, so the
  // page could not confirm it was the one you asked for. It follows "Change
  // record type"; each half is translated on its own because an interpolated
  // string can never match a dictionary key.
  const requestedTypeLabel = requestedRecordType
    ? recordTypes.find((entry) => entry.value === recordType)?.label
    : undefined;
  const presetAddTitle =
    recordType === 'device' && requestedDeviceImportType === 'freestyle_libre'
      ? t('Import device file')
      : requestedTypeLabel
        ? `${t('Add')} ${t(requestedTypeLabel).toLowerCase()}`
        : requestedSpecialty === 'dental'
          ? t('Add dental record')
          : requestedSpecialty === 'optometry'
            ? t('Add eye-care record')
            : undefined;
  const setSpecialty = (specialty: ManualSpecialty) =>
    setGeneralFields({ specialty });
  const setRecordType = (recordType: ManualRecordKind) =>
    setGeneralFields({ recordType });
  const setDentalEntryKind = (dentalEntryKind: DentalEntryKind) =>
    setGeneralFields({ dentalEntryKind });
  const setOptometryEntryKind = (optometryEntryKind: OptometryEntryKind) =>
    setGeneralFields({ optometryEntryKind });
  const setDeviceImportType = (deviceImportType: DeviceImportKind) =>
    setGeneralFields({ deviceImportType });
  const setTitle = (title: string) => setGeneralFields({ title });
  const setDate = (date: string) => setGeneralFields({ date });
  const setNotes = (notes: string) => setGeneralFields({ notes });
  const setFamilyRelationship = (familyRelationship: string) =>
    setGeneralFields({ familyRelationship });
  const setSelectedTerminology = (
    selectedTerminology: TerminologyEntry | undefined,
  ) => setGeneralFields({ selectedTerminology });
  const [dentalFields, patchDentalFields] = useReducer(
    patchReducer<DentalFields>,
    initialDentalFields,
  );
  const setDentalFields = trackDirty(patchDentalFields);
  const [optometryFields, patchOptometryFields] = useReducer(
    patchReducer<OptometryFields>,
    initialOptometryFields,
  );
  const setOptometryFields = trackDirty(patchOptometryFields);
  const [surgeryFields, patchSurgeryFields] = useReducer(
    patchReducer<SurgeryFields>,
    initialSurgeryFields,
  );
  const setSurgeryFields = trackDirty(patchSurgeryFields);
  const [imagingFields, patchImagingFields] = useReducer(
    patchReducer<ImagingFields>,
    initialImagingFields,
  );
  const setImagingFields = trackDirty(patchImagingFields);
  const {
    toothNumber,
    dentalTeeth,
    toothRange,
    dentalQuadrant,
    dentalArch,
    dentition,
    dentalStatus,
    dentalSeverity,
    procedureCode,
    dentalProvider,
    dentalLocation,
    dentalFollowUp,
    dentalSurfaces,
    dentalRecall,
    recallDueDate,
    numberingSystem: savedNumberingSystem,
    orthoPhase,
    orthoArch,
    orthoAppliance,
    orthoStatus,
    alignerCurrent,
    alignerTotal,
    overjet,
    overbite,
    molarClass,
    nextVisit,
  } = dentalFields;
  const {
    eyeSide,
    odSphere,
    odCylinder,
    odAxis,
    odAdd,
    osSphere,
    osCylinder,
    osAxis,
    osAdd,
    pd,
    visualAcuityOd,
    visualAcuityOs,
    iopOd,
    iopOs,
    examMethod,
  } = optometryFields;
  const {
    surgeryType,
    surgerySurgeon,
    laserPlatform,
    opticalZone,
    ablationDepth,
    flapThickness,
    iolModel,
    iolPower,
    targetRefraction,
    surgeryComplications,
    surgeryOutcome,
    surgeryFollowUp,
  } = surgeryFields;
  const {
    imagingModality,
    imagingBodySite,
    imagingLaterality,
    imagingStudyType,
    imagingAccessionId,
    imagingStudyId,
  } = imagingFields;
  const setToothNumber = (toothNumber: string) =>
    setDentalFields({ toothNumber });
  const setDentalTeeth = (dentalTeeth: string) =>
    setDentalFields({ dentalTeeth });
  const setToothRange = (toothRange: string) => setDentalFields({ toothRange });
  const setDentalQuadrant = (dentalQuadrant: string) =>
    setDentalFields({ dentalQuadrant });
  const setDentalArch = (dentalArch: string) => setDentalFields({ dentalArch });
  const setDentition = (dentition: string) => setDentalFields({ dentition });
  const setDentalStatus = (dentalStatus: string) =>
    setDentalFields({ dentalStatus });
  const setDentalSeverity = (dentalSeverity: string) =>
    setDentalFields({ dentalSeverity });
  const setProcedureCode = (procedureCode: string) =>
    setDentalFields({ procedureCode });
  const setDentalProvider = (dentalProvider: string) =>
    setDentalFields({ dentalProvider });
  const setDentalLocation = (dentalLocation: string) =>
    setDentalFields({ dentalLocation });
  const setDentalFollowUp = (dentalFollowUp: string) =>
    setDentalFields({ dentalFollowUp });
  const setDentalSurfaces = (
    next:
      | string[]
      | ((
          current: DentalFields['dentalSurfaces'],
        ) => DentalFields['dentalSurfaces']),
  ) =>
    setDentalFields({
      dentalSurfaces:
        typeof next === 'function' ? next(dentalFields.dentalSurfaces) : next,
    });
  const setDentalRecall = (dentalRecall: string) =>
    setDentalFields({ dentalRecall });
  const setRecallDueDate = (recallDueDate: string) =>
    setDentalFields({ recallDueDate });
  // A record keeps the numbering it was entered in. A new one takes the
  // reader's; an old one with none was always read as Universal.
  const [preferredNumbering] = useToothNumbering();
  const toothNumbering = savedNumberingSystem || preferredNumbering;
  const setOrthoPhase = (orthoPhase: string) => setDentalFields({ orthoPhase });
  const setOrthoArch = (orthoArch: string) => setDentalFields({ orthoArch });
  const setOrthoAppliance = (orthoAppliance: string) =>
    setDentalFields({ orthoAppliance });
  const setOrthoStatus = (orthoStatus: string) =>
    setDentalFields({ orthoStatus });
  const setAlignerCurrent = (alignerCurrent: string) =>
    setDentalFields({ alignerCurrent });
  const setAlignerTotal = (alignerTotal: string) =>
    setDentalFields({ alignerTotal });
  const setOverjet = (overjet: string) => setDentalFields({ overjet });
  const setOverbite = (overbite: string) => setDentalFields({ overbite });
  const setMolarClass = (molarClass: string) => setDentalFields({ molarClass });
  const setNextVisit = (nextVisit: string) => setDentalFields({ nextVisit });
  const setEyeSide = (eyeSide: EyeSide) => setOptometryFields({ eyeSide });
  const setOdSphere = (odSphere: string) => setOptometryFields({ odSphere });
  const setOdCylinder = (odCylinder: string) =>
    setOptometryFields({ odCylinder });
  const setOdAxis = (odAxis: string) => setOptometryFields({ odAxis });
  const setOdAdd = (odAdd: string) => setOptometryFields({ odAdd });
  const setOsSphere = (osSphere: string) => setOptometryFields({ osSphere });
  const setOsCylinder = (osCylinder: string) =>
    setOptometryFields({ osCylinder });
  const setOsAxis = (osAxis: string) => setOptometryFields({ osAxis });
  const setOsAdd = (osAdd: string) => setOptometryFields({ osAdd });
  const setPd = (pd: string) => setOptometryFields({ pd });
  const setVisualAcuityOd = (visualAcuityOd: string) =>
    setOptometryFields({ visualAcuityOd });
  const setVisualAcuityOs = (visualAcuityOs: string) =>
    setOptometryFields({ visualAcuityOs });
  const setIopOd = (iopOd: string) => setOptometryFields({ iopOd });
  const setIopOs = (iopOs: string) => setOptometryFields({ iopOs });
  const setExamMethod = (examMethod: string) =>
    setOptometryFields({ examMethod });
  const setSurgeryType = (surgeryType: string) =>
    setSurgeryFields({ surgeryType });
  const setSurgerySurgeon = (surgerySurgeon: string) =>
    setSurgeryFields({ surgerySurgeon });
  const setLaserPlatform = (laserPlatform: string) =>
    setSurgeryFields({ laserPlatform });
  const setOpticalZone = (opticalZone: string) =>
    setSurgeryFields({ opticalZone });
  const setAblationDepth = (ablationDepth: string) =>
    setSurgeryFields({ ablationDepth });
  const setFlapThickness = (flapThickness: string) =>
    setSurgeryFields({ flapThickness });
  const setIolModel = (iolModel: string) => setSurgeryFields({ iolModel });
  const setIolPower = (iolPower: string) => setSurgeryFields({ iolPower });
  const setTargetRefraction = (targetRefraction: string) =>
    setSurgeryFields({ targetRefraction });
  const setSurgeryComplications = (surgeryComplications: string) =>
    setSurgeryFields({ surgeryComplications });
  const setSurgeryOutcome = (surgeryOutcome: string) =>
    setSurgeryFields({ surgeryOutcome });
  const setSurgeryFollowUp = (surgeryFollowUp: string) =>
    setSurgeryFields({ surgeryFollowUp });
  const setImagingModality = (imagingModality: string) =>
    setImagingFields({ imagingModality });
  const setImagingBodySite = (imagingBodySite: string) =>
    setImagingFields({ imagingBodySite });
  const setImagingLaterality = (imagingLaterality: string) =>
    setImagingFields({ imagingLaterality });
  const setImagingStudyType = (imagingStudyType: string) =>
    setImagingFields({ imagingStudyType });
  const setImagingAccessionId = (imagingAccessionId: string) =>
    setImagingFields({ imagingAccessionId });
  const setImagingStudyId = (imagingStudyId: string) =>
    setImagingFields({ imagingStudyId });
  const [observationFields, patchObservationFields] = useReducer(
    patchReducer<ObservationFields>,
    initialObservationFields,
  );
  const setObservationFields = trackDirty(patchObservationFields);
  const {
    valueKind,
    comparator,
    value,
    unit,
    rangeLow,
    rangeHigh,
    rangeText,
    interpretation,
    absentReason,
  } = observationFields;
  const setValueKind = (valueKind: ManualObservationValueKind) =>
    setObservationFields({ valueKind });
  const setComparator = (comparator: string) =>
    setObservationFields({ comparator });
  const setValue = (value: string) => setObservationFields({ value });
  const setUnit = (unit: string) => setObservationFields({ unit });
  const setRangeLow = (rangeLow: string) => setObservationFields({ rangeLow });
  const setRangeHigh = (rangeHigh: string) =>
    setObservationFields({ rangeHigh });
  const setRangeText = (rangeText: string) =>
    setObservationFields({ rangeText });
  const setInterpretation = (interpretation: string) =>
    setObservationFields({ interpretation });
  const setAbsentReason = (absentReason: ManualObservationAbsentReason) =>
    setObservationFields({ absentReason });
  const [medicationFields, patchMedicationFields] = useReducer(
    patchReducer<MedicationFields>,
    initialMedicationFields,
  );
  const setMedicationFields = trackDirty(patchMedicationFields);
  const { dose, frequency, route, medicationUse, medicationStopped } =
    medicationFields;
  const setDose = (dose: string) => setMedicationFields({ dose });
  const setFrequency = (frequency: string) =>
    setMedicationFields({ frequency });
  const setRoute = (route: string) => setMedicationFields({ route });
  const setMedicationUse = (medicationUse: ManualMedicationUse) =>
    setMedicationFields({ medicationUse });
  const setMedicationStopped = (medicationStopped: string) =>
    setMedicationFields({ medicationStopped });
  const [allergyFields, patchAllergyFields] = useReducer(
    patchReducer<AllergyFields>,
    initialAllergyFields,
  );
  const setAllergyFields = trackDirty(patchAllergyFields);
  const { allergyReaction, allergySeverity } = allergyFields;
  const setAllergyReaction = (allergyReaction: string) =>
    setAllergyFields({ allergyReaction });
  const setAllergySeverity = (allergySeverity: ManualAllergySeverity | '') =>
    setAllergyFields({ allergySeverity });
  const [coverageFields, patchCoverageFields] = useReducer(
    patchReducer<CoverageFields>,
    initialCoverageFields,
  );
  const setCoverageFields = trackDirty(patchCoverageFields);
  const {
    coverageMemberId,
    coverageGroupNumber,
    coveragePlanType,
    coverageRelationship,
    coverageStatus,
    coveragePeriodStart,
    coveragePeriodEnd,
    coveragePhone,
    coverageAddress,
  } = coverageFields;
  const setCoverageMemberId = (coverageMemberId: string) =>
    setCoverageFields({ coverageMemberId });
  const setCoverageGroupNumber = (coverageGroupNumber: string) =>
    setCoverageFields({ coverageGroupNumber });
  const setCoveragePlanType = (coveragePlanType: string) =>
    setCoverageFields({ coveragePlanType });
  const setCoverageRelationship = (coverageRelationship: string) =>
    setCoverageFields({ coverageRelationship });
  const setCoverageStatus = (coverageStatus: 'active' | 'cancelled') =>
    setCoverageFields({ coverageStatus });
  const setCoveragePeriodStart = (coveragePeriodStart: string) =>
    setCoverageFields({ coveragePeriodStart });
  const setCoveragePeriodEnd = (coveragePeriodEnd: string) =>
    setCoverageFields({ coveragePeriodEnd });
  const setCoveragePhone = (coveragePhone: string) =>
    setCoverageFields({ coveragePhone });
  const setCoverageAddress = (coverageAddress: string) =>
    setCoverageFields({ coverageAddress });
  const [documentFileFields, patchDocumentFileFields] = useReducer(
    patchReducer<DocumentFileFields>,
    initialDocumentFileFields,
  );
  const setDocumentFileFields = trackDirty(patchDocumentFileFields);
  const { fileName, fileContentType, fileData, linkedFile } =
    documentFileFields;
  const setFileName = (fileName: string) => setDocumentFileFields({ fileName });
  const setFileContentType = (fileContentType: string) =>
    setDocumentFileFields({ fileContentType });
  const setFileData = (fileData: string | undefined) =>
    setDocumentFileFields({ fileData });
  const setLinkedFile = (linkedFile: LinkedAttachmentFile | null) =>
    setDocumentFileFields({ linkedFile });
  // Files that go to the file store rather than inline: a dental scan or a
  // whole DICOM folder. Kept as File objects until save.
  const [storedFiles, setStoredFilesState] = useState<File[]>([]);
  const setStoredFiles = (files: File[]) => {
    setStoredFilesState(files);
    setDocumentFileFields({
      fileData: undefined,
      fileName: files.length === 1 ? files[0].name : fileName,
    });
  };
  const [labRowsFields, patchLabRowsFields] = useReducer(
    patchReducer<LabRowsFields>,
    undefined,
    createInitialLabRowsFields,
  );
  const setLabRowsFields = trackDirty(patchLabRowsFields);
  const { labRows } = labRowsFields;
  const setLabRows = (
    next: LabResultRow[] | ((current: LabResultRow[]) => LabResultRow[]),
  ) =>
    setLabRowsFields({
      labRows: typeof next === 'function' ? next(labRowsFields.labRows) : next,
    });
  const [loadedDocument, setLoadedDocument] = useState<ClinicalDocument | null>(
    null,
  );
  const [isSaving, setIsSaving] = useState(false);
  const [isImportingLibre, setIsImportingLibre] = useState(false);
  const [keepAdding, setKeepAdding] = useState(false);
  const [savedCount, setSavedCount] = useState(0);
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const isEditing = !!recordId;
  const isDeviceImportType = recordType === 'device';
  const isManualDeviceReadingType =
    isDeviceImportType && deviceImportType === 'manual_reading';
  const isLibreImportType =
    isDeviceImportType && deviceImportType === 'freestyle_libre';
  const isObservationType = recordType === 'lab' || recordType === 'vital';
  const isDocumentType = recordType === 'document';
  const isMedicationType = recordType === 'medicationstatement';
  const isCoverageType = recordType === 'coverage';
  const isReferralType = recordType === 'servicerequest';
  const isSocialHistoryType = recordType === 'socialhistory';
  const isFamilyHistoryType = recordType === 'familymemberhistory';
  const canLinkSourceFile = supportsClinicalDocumentAttachments();
  const completedLabRows = labRows.filter((row) => row.title.trim());
  // New labs are entered through the multi-row table, so the single Name
  // field doesn't apply. Edited labs are single observations and need it.
  const isNewLabEntry = recordType === 'lab' && !isEditing;
  const titleMissing =
    isNewLabEntry || isDeviceImportType ? false : !title.trim();
  const existingFileSet = loadedDocument?.metadata?.file_set;
  const fileMissing =
    isDocumentType && !fileData && storedFiles.length === 0 && !existingFileSet;
  // A reading saved with no value sat in the list as if it had been taken.
  // Eye and tooth findings keep theirs in fields of their own.
  const valueProblem =
    recordType === 'vital' && specialty === 'general'
      ? vitalValueProblem(title, valueKind, value)
      : undefined;
  const stoppedBeforeStarted =
    recordType === 'medicationstatement' &&
    medicationUse === 'stopped' &&
    medicationStopped !== '' &&
    medicationStopped < date;
  const labRowsMissing = isNewLabEntry && completedLabRows.length === 0;
  const terminologyProfile = localConfig.terminology_profile || 'canada';
  const terminologyLanguage = localConfig.terminology_language || 'en';
  const terminologyLookupMode = localConfig.terminology_lookup_mode || 'hybrid';
  const terminologyRemoteEnabled =
    localConfig.terminology_remote_enabled || false;

  function resetFields() {
    withoutDirtyTracking(() => {
      setGeneralFields({
        title: '',
        notes: '',
        familyRelationship: '',
        selectedTerminology: undefined,
      });
      setObservationFields(initialObservationFields);
      setMedicationFields(initialMedicationFields);
      setAllergyFields(initialAllergyFields);
      setCoverageFields(initialCoverageFields);
      setDocumentFileFields(initialDocumentFileFields);
      setDentalFields(initialDentalFields);
      setOptometryFields(initialOptometryFields);
      setSurgeryFields(initialSurgeryFields);
      setImagingFields(initialImagingFields);
      setLabRowsFields(createInitialLabRowsFields());
    });
    dirtyRef.current = false;
    setSubmitAttempted(false);
  }

  function applyDentalEntryKind(nextKind: DentalEntryKind) {
    const config = dentalEntryTypes.find((entry) => entry.value === nextKind);
    if (!config) return;
    withoutDirtyTracking(() => {
      setDentalEntryKind(nextKind);
      setRecordType(config.recordType);
      // Only replace an empty title or a previous picker default — never
      // text the user typed themselves.
      if (!title.trim() || defaultEntryTitles.has(title)) {
        setTitle(config.title);
      }
      setSpecialty('dental');
    });
    setSubmitAttempted(false);
  }

  function applyOptometryEntryKind(nextKind: OptometryEntryKind) {
    const config = optometryEntryTypes.find(
      (entry) => entry.value === nextKind,
    );
    if (!config) return;
    withoutDirtyTracking(() => {
      setOptometryEntryKind(nextKind);
      setRecordType(config.recordType);
      // Only replace an empty title or a previous picker default — never
      // text the user typed themselves.
      if (!title.trim() || defaultEntryTitles.has(title)) {
        setTitle(config.title);
      }
      setSpecialty('optometry');
    });
    setSubmitAttempted(false);
  }

  function updateSpecialty(nextSpecialty: ManualSpecialty) {
    setSpecialty(nextSpecialty);
    if (nextSpecialty === 'dental') {
      applyDentalEntryKind(dentalEntryKind);
    } else if (nextSpecialty === 'optometry') {
      applyOptometryEntryKind(optometryEntryKind);
    }
  }

  function toggleDentalSurface(surface: string) {
    setDentalSurfaces((surfaces) =>
      surfaces.includes(surface)
        ? surfaces.filter((item) => item !== surface)
        : [...surfaces, surface],
    );
  }

  const isOrthodonticDentalEntry =
    dentalEntryKind.startsWith('orthodontic') ||
    dentalEntryKind === 'alignerCase' ||
    dentalEntryKind === 'cephalometricAnalysis' ||
    dentalEntryKind === 'retention';

  function applyTemplate(template: ManualTemplate) {
    // Template chips fill recreatable defaults, so they don't count as
    // unsaved user content on their own.
    withoutDirtyTracking(() => {
      setRecordType(template.kind);
      setTitle(template.title);
      setUnit(template.unit);
      setSelectedTerminology(template.terminology);
      if (template.kind === 'lab') {
        setLabRows([
          {
            ...createLabRow(),
            title: template.title,
            unit: template.unit,
            terminology: template.terminology,
          },
        ]);
      }
    });
    setSubmitAttempted(false);
  }

  function applyTerminology(entry: TerminologyEntry) {
    setSelectedTerminology(entry);
    setTitle(entry.display);
    if (entry.defaultUnit) setUnit(entry.defaultUnit);
  }

  function updateLabRow(
    rowId: string,
    patch: Partial<Omit<LabResultRow, 'id'>>,
  ) {
    setLabRows((rows) =>
      rows.map((row) => (row.id === rowId ? { ...row, ...patch } : row)),
    );
  }

  function applyLabTerminology(rowId: string, entry: TerminologyEntry) {
    updateLabRow(rowId, {
      title: entry.display,
      unit: entry.defaultUnit || '',
      terminology: entry,
    });
  }

  useEffect(() => {
    if (recordId) return;
    withoutDirtyTracking(() => {
      if (requestedSpecialty === 'dental') {
        applyDentalEntryKind(
          requestedDental &&
            dentalEntryTypes.some((entry) => entry.value === requestedDental)
            ? requestedDental
            : 'cleaning',
        );
      } else if (requestedSpecialty === 'optometry') {
        applyOptometryEntryKind(
          requestedOptometry &&
            optometryEntryTypes.some(
              (entry) => entry.value === requestedOptometry,
            )
            ? requestedOptometry
            : 'checkup',
        );
      } else if (requestedRecordType) {
        setRecordType(requestedRecordType);
      }
      if (requestedTitle) {
        setTitle(requestedTitle);
        // A new lab is a table of rows and has no single name field, so the
        // name asked for goes on its first row instead of nowhere.
        if (requestedRecordType === 'lab') {
          setLabRows([{ ...createLabRow(), title: requestedTitle }]);
        }
        const template = quickTemplates.find(
          (entry) =>
            entry.kind === requestedRecordType &&
            entry.title === requestedTitle,
        );
        if (template) setUnit(template.unit);
      }
    });
    // Apply presets once on initial add form load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!db || !recordId) return;

    let cancelled = false;
    getClinicalDocumentById(db, user.id, recordId)
      .then((doc) => {
        if (cancelled) return;
        if (!doc || !isManualRecord(doc)) {
          notifyDispatch({
            type: 'set_notification',
            message: t('Manual record not found'),
            variant: 'error',
          });
          // `complete`, not `leave`: in the edit dialog it closes the dialog
          // rather than stepping the page behind it back through history.
          complete();
          return;
        }
        setLoadedDocument(doc);
        // Hydrating from the stored record is not user input; keep the form
        // pristine until the user actually changes something.
        suppressDirtyRef.current = true;
        setRecordType(getManualRecordKind(doc));
        const manualDetails = getManualSpecialtyDetails(doc);
        setSpecialty(manualDetails.specialty);
        if (manualDetails.dentalEntryKind) {
          setDentalEntryKind(manualDetails.dentalEntryKind);
        }
        if (manualDetails.optometryEntryKind) {
          setOptometryEntryKind(manualDetails.optometryEntryKind);
        }
        setToothNumber(manualDetails.toothNumber || '');
        setDentalTeeth(manualDetails.dentalTeeth || '');
        setToothRange(manualDetails.toothRange || '');
        setDentalQuadrant(manualDetails.dentalQuadrant || '');
        setDentalArch(manualDetails.dentalArch || '');
        setDentition(manualDetails.dentition || '');
        setDentalStatus(manualDetails.dentalStatus || '');
        setDentalSeverity(manualDetails.dentalSeverity || '');
        setProcedureCode(manualDetails.procedureCode || '');
        setDentalProvider(manualDetails.dentalProvider || '');
        setDentalLocation(manualDetails.dentalLocation || '');
        setDentalFollowUp(manualDetails.dentalFollowUp || '');
        setDentalFields({ dentalSurfaces: manualDetails.dentalSurfaces || [] });
        setDentalRecall(manualDetails.dentalRecall || '');
        setRecallDueDate(manualDetails.recallDueDate || '');
        setDentalFields({
          numberingSystem: manualDetails.numberingSystem || 'universal',
        });
        setOrthoPhase(manualDetails.orthoPhase || '');
        setOrthoArch(manualDetails.orthoArch || '');
        setOrthoAppliance(manualDetails.orthoAppliance || '');
        setOrthoStatus(manualDetails.orthoStatus || '');
        setAlignerCurrent(manualDetails.alignerCurrent || '');
        setAlignerTotal(manualDetails.alignerTotal || '');
        setOverjet(manualDetails.overjet || '');
        setOverbite(manualDetails.overbite || '');
        setMolarClass(manualDetails.molarClass || '');
        setNextVisit(manualDetails.nextVisit || '');
        setEyeSide(manualDetails.eyeSide || 'OU');
        setOdSphere(manualDetails.odSphere || '');
        setOdCylinder(manualDetails.odCylinder || '');
        setOdAxis(manualDetails.odAxis || '');
        setOdAdd(manualDetails.odAdd || '');
        setOsSphere(manualDetails.osSphere || '');
        setOsCylinder(manualDetails.osCylinder || '');
        setOsAxis(manualDetails.osAxis || '');
        setOsAdd(manualDetails.osAdd || '');
        setPd(manualDetails.pd || '');
        setVisualAcuityOd(manualDetails.visualAcuityOd || '');
        setVisualAcuityOs(manualDetails.visualAcuityOs || '');
        setIopOd(manualDetails.iopOd || '');
        setIopOs(manualDetails.iopOs || '');
        setExamMethod(manualDetails.examMethod || '');
        setSurgeryType(manualDetails.surgeryType || '');
        setSurgerySurgeon(manualDetails.surgerySurgeon || '');
        setLaserPlatform(manualDetails.laserPlatform || '');
        setOpticalZone(manualDetails.opticalZone || '');
        setAblationDepth(manualDetails.ablationDepth || '');
        setFlapThickness(manualDetails.flapThickness || '');
        setIolModel(manualDetails.iolModel || '');
        setIolPower(manualDetails.iolPower || '');
        setTargetRefraction(manualDetails.targetRefraction || '');
        setSurgeryComplications(manualDetails.surgeryComplications || '');
        setSurgeryOutcome(manualDetails.surgeryOutcome || '');
        setSurgeryFollowUp(manualDetails.surgeryFollowUp || '');
        const imagingDetails = doc.metadata?.manual_imaging_details;
        setImagingModality(imagingDetails?.modality || '');
        setImagingBodySite(imagingDetails?.bodySite || '');
        setImagingLaterality(imagingDetails?.laterality || '');
        setImagingStudyType(imagingDetails?.studyType || '');
        setImagingAccessionId(imagingDetails?.accessionId || '');
        setImagingStudyId(imagingDetails?.studyId || '');
        setTitle(doc.metadata?.display_name || '');
        setDate((doc.metadata?.date || today).slice(0, 10));
        setNotes(getManualRecordNote(doc) || '');
        if (doc.data_record.resource_type === 'familymemberhistory') {
          setFamilyRelationship(parseManualFamilyRelationship(doc));
        }
        // Raw-FHIR field reconstruction lives beside the builders in
        // manualRecordParsing.ts; the parsed shapes match the field groups
        // so they apply as single patches.
        const { absentReason: parsedAbsentReason, ...observationPatch } =
          parseManualObservationFields(doc);
        setObservationFields(observationPatch);
        if (parsedAbsentReason) setAbsentReason(parsedAbsentReason);
        const medication = getManualMedicationParts(doc);
        setDose(medication.dose);
        setFrequency(medication.frequency);
        setRoute(medication.route);
        if (doc.data_record.resource_type === 'medicationstatement') {
          setMedicationFields(parseManualMedicationUse(doc));
        }
        if (doc.data_record.resource_type === 'allergyintolerance') {
          setAllergyFields(parseManualAllergyFields(doc));
        }
        const coveragePatch = parseManualCoverageFields(doc);
        if (coveragePatch) setCoverageFields(coveragePatch);
        if (doc.data_record.resource_type === 'documentreference_attachment') {
          setFileName(doc.metadata?.display_name || '');
          setFileContentType(doc.data_record.content_type);
          setFileData(
            typeof doc.data_record.raw === 'string'
              ? doc.data_record.raw
              : undefined,
          );
        }
        suppressDirtyRef.current = false;
        dirtyRef.current = false;
      })
      .catch((error) => {
        suppressDirtyRef.current = false;
        console.error(error);
        notifyDispatch({
          type: 'set_notification',
          message: `${t('Unable to load record')}: ${(error as Error).message}`,
          variant: 'error',
        });
        complete();
      });

    return () => {
      cancelled = true;
    };
  }, [db, navigate, notifyDispatch, recordId, today, user.id]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitAttempted(true);
    if (!db || isSaving) return;
    if (recordType === 'device') return;
    if (
      titleMissing ||
      fileMissing ||
      labRowsMissing ||
      valueProblem ||
      stoppedBeforeStarted
    ) {
      // Let the form scroll the first invalid field into view — a blocked
      // submit must never look like a silent no-op.
      setFailedSubmitCount((count) => count + 1);
      return;
    }

    setIsSaving(true);
    try {
      const connection = await getManualConnection(db, user.id);
      const recordDate = dayToTimestamp(date);
      const specialtyDetails = buildSpecialtyDetails({
        specialty,
        dentalEntryKind,
        toothNumber,
        dentalTeeth,
        toothRange,
        dentalQuadrant,
        dentalArch,
        dentition,
        dentalStatus,
        dentalSeverity,
        procedureCode,
        dentalProvider,
        dentalLocation,
        dentalFollowUp,
        dentalSurfaces,
        dentalRecall,
        recallDueDate,
        numberingSystem: toothNumbering,
        orthoPhase,
        orthoArch,
        orthoAppliance,
        orthoStatus,
        alignerCurrent,
        alignerTotal,
        overjet,
        overbite,
        molarClass,
        nextVisit,
        optometryEntryKind,
        eyeSide,
        odSphere,
        odCylinder,
        odAxis,
        odAdd,
        osSphere,
        osCylinder,
        osAxis,
        osAdd,
        pd,
        visualAcuityOd,
        visualAcuityOs,
        iopOd,
        iopOs,
        examMethod,
        surgeryType,
        surgerySurgeon,
        laserPlatform,
        opticalZone,
        ablationDepth,
        flapThickness,
        iolModel,
        iolPower,
        targetRefraction,
        surgeryComplications,
        surgeryOutcome,
        surgeryFollowUp,
        imagingDetails: {
          modality: imagingModality,
          bodySite: imagingBodySite,
          laterality: imagingLaterality,
          studyType: imagingStudyType,
          accessionId: imagingAccessionId,
          studyId: imagingStudyId,
        },
      });
      const enrichedNotes = appendSpecialtyNotes(notes, specialtyDetails);
      const fileSet =
        isDocumentType && storedFiles.length > 0
          ? await putFileSet(
              existingFileSet?.id || uuid4(),
              storedFiles,
              title.trim() || undefined,
            )
          : existingFileSet;
      const docs =
        recordType === 'lab' && !loadedDocument
          ? completedLabRows.map((row) =>
              buildClinicalDocument({
                connectionId: connection.id,
                userId: user.id,
                recordType,
                recordDate,
                title: row.title,
                notes: enrichedNotes,
                fileData,
                fileName,
                fileContentType,
                specialtyDetails,
                imagingDetails: normalizeImagingDetails({
                  modality: imagingModality,
                  bodySite: imagingBodySite,
                  laterality: imagingLaterality,
                  studyType: imagingStudyType,
                  accessionId: imagingAccessionId,
                  studyId: imagingStudyId,
                }),
                observation: {
                  valueKind: row.valueKind,
                  comparator: row.comparator,
                  value: row.value,
                  unit: row.unit,
                  rangeLow: row.rangeLow,
                  rangeHigh: row.rangeHigh,
                  rangeText: row.rangeText,
                  interpretation: row.interpretation,
                  absentReason: row.absentReason,
                },
                terminology: row.terminology,
                linkedDocumentId: options.linkedDocumentId,
                linkedAttachmentId: options.linkedAttachmentId,
              }),
            )
          : [
              buildClinicalDocument({
                connectionId:
                  loadedDocument?.connection_record_id || connection.id,
                userId: user.id,
                recordType,
                recordDate,
                title,
                notes: enrichedNotes,
                fileData,
                fileName,
                fileContentType,
                specialtyDetails,
                imagingDetails: normalizeImagingDetails({
                  modality: imagingModality,
                  bodySite: imagingBodySite,
                  laterality: imagingLaterality,
                  studyType: imagingStudyType,
                  accessionId: imagingAccessionId,
                  studyId: imagingStudyId,
                }),
                observation: {
                  valueKind,
                  comparator,
                  value,
                  unit,
                  rangeLow,
                  rangeHigh,
                  rangeText,
                  interpretation,
                  absentReason,
                },
                medication: {
                  dose,
                  frequency,
                  route,
                  use: medicationUse,
                  stoppedOn: medicationStopped
                    ? dayToTimestamp(medicationStopped)
                    : undefined,
                },
                allergy: {
                  reaction: allergyReaction,
                  severity: allergySeverity,
                },
                coverage: {
                  memberId: coverageMemberId,
                  groupNumber: coverageGroupNumber,
                  planType: coveragePlanType,
                  relationship: coverageRelationship,
                  status: coverageStatus,
                  periodStart: coveragePeriodStart,
                  periodEnd: coveragePeriodEnd,
                  phone: coveragePhone,
                  address: coverageAddress,
                },
                familyRelationship,
                terminology: selectedTerminology,
                linkedDocumentId: options.linkedDocumentId,
                linkedAttachmentId: options.linkedAttachmentId,
                loadedDocument,
                fileSet,
              }),
            ];

      const savedDocs = loadedDocument
        ? await upsertClinicalDocuments(db, docs)
        : await Promise.all(docs.map((doc) => insertClinicalDocument(db, doc)));

      await Promise.all(
        savedDocs.map((doc) =>
          appendAuditLog(db, {
            userId: user.id,
            actor: 'local-user',
            action: loadedDocument ? 'record.update' : 'record.create',
            targetId: doc.id,
            targetType: doc.data_record.resource_type,
            source: connection.name,
            summary: `${loadedDocument ? 'Updated' : 'Created'} ${doc.metadata?.display_name || doc.data_record.resource_type}`,
          }),
        ),
      );

      if (linkedFile) {
        await Promise.all(
          savedDocs.map((doc) =>
            saveClinicalDocumentAttachment(doc, linkedFile),
          ),
        );
      }

      // Everything is persisted; the form no longer holds unsaved content,
      // and subscribed record lists (timeline, tab pages) refresh in place.
      dirtyRef.current = false;
      notifyRecordsChanged();

      // Batch mode: stay on the form and clear the inputs so the next
      // record can be entered without navigating away.
      if (keepAdding && !loadedDocument) {
        setSavedCount((count) => count + docs.length);
        resetFields();
        notifyDispatch({
          type: 'set_notification',
          message: t('Record added — ready for the next one'),
          variant: 'success',
        });
        return;
      }

      // A freshly uploaded document opens straight to its detail page so the
      // user can work through it (view it and add linked records) right away.
      // A caller that named where to return wins over the document default:
      // "Add image or scan" should land you on Imaging, not on a file viewer.
      const uploadedDocumentId =
        !loadedDocument && recordType === 'document' && !returnTo
          ? savedDocs[0]?.metadata?.id
          : undefined;
      if (uploadedDocumentId) {
        notifyDispatch({
          type: 'set_notification',
          message: t('Document added — opening it'),
          variant: 'success',
        });
        navigate(
          `${AppRoutes.Documents}/detail/${encodeURIComponent(
            uploadedDocumentId,
          )}`,
        );
        return;
      }

      notifyDispatch({
        type: 'set_notification',
        message: loadedDocument
          ? t('Record updated')
          : docs.length === 1
            ? t('Record added')
            : `${docs.length} ${t('records added')}`,
        variant: 'success',
      });
      // Chosen from the general "Add record" list, there is no page it was
      // for, so land on the list the new record is in.
      const list =
        !loadedDocument && !hasTypePreset && !returnTo && !options.onComplete
          ? recordListRoute(recordType, specialty)
          : undefined;
      if (list) navigate(list, { replace: true });
      else complete();
    } catch (error) {
      console.error(error);
      notifyDispatch({
        type: 'set_notification',
        message: `${t('Unable to add record')}: ${(error as Error).message}`,
        variant: 'error',
      });
    } finally {
      setIsSaving(false);
    }
  }

  async function onLibreFileSelected(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!db || !file || isImportingLibre) return;

    setIsImportingLibre(true);
    try {
      const parsed = parseLibreViewFile(await file.text(), file.name);
      const existingConnection = await findConnectionByUrl(
        db,
        user.id,
        LIBRE_CONNECTION_LOCATION,
      );
      const connection = buildLibreConnection({
        userId: user.id,
        existingId: existingConnection?.id,
        importMeta: parsed,
      });
      await upsertConnection(db, user.id, connection);

      const docs = parsed.readings.map((reading) =>
        buildLibreClinicalDocument({
          userId: user.id,
          connectionId: connection.id,
          reading,
          importMeta: parsed,
        }),
      );
      await upsertClinicalDocuments(db, docs);
      await appendAuditLog(db, {
        userId: user.id,
        actor: 'local-user',
        action: 'record.import',
        targetType: 'observation',
        source: file.name,
        summary: `Imported ${docs.length} FreeStyle Libre readings`,
      });

      notifyDispatch({
        type: 'set_notification',
        message: `${docs.length} ${t('FreeStyle Libre readings imported')}`,
        variant: 'success',
      });
      notifyRecordsChanged();
      // A modal host closes itself via its callback; the standalone page
      // goes to Labs where the imported readings live.
      dirtyRef.current = false;
      if (options.onComplete) {
        options.onComplete();
      } else {
        navigate(AppRoutes.Labs);
      }
    } catch (error) {
      console.error(error);
      notifyDispatch({
        type: 'set_notification',
        message: `${t('Unable to import LibreView file')}: ${(error as Error).message}`,
        variant: 'error',
      });
    } finally {
      event.target.value = '';
      setIsImportingLibre(false);
    }
  }

  return {
    t,
    notifyDispatch,
    navigate,
    recordId,
    isEditing,
    hasTypePreset,
    presetAddTitle,
    returnTo,
    leave,
    specialty,
    setSpecialty,
    recordType,
    setRecordType,
    dentalEntryKind,
    setDentalEntryKind,
    optometryEntryKind,
    setOptometryEntryKind,
    toothNumber,
    setToothNumber,
    dentalTeeth,
    setDentalTeeth,
    toothRange,
    setToothRange,
    dentalQuadrant,
    setDentalQuadrant,
    dentalArch,
    setDentalArch,
    dentition,
    setDentition,
    dentalStatus,
    setDentalStatus,
    dentalSeverity,
    setDentalSeverity,
    procedureCode,
    setProcedureCode,
    dentalProvider,
    setDentalProvider,
    dentalLocation,
    setDentalLocation,
    dentalFollowUp,
    setDentalFollowUp,
    dentalSurfaces,
    setDentalSurfaces,
    dentalRecall,
    setDentalRecall,
    recallDueDate,
    setRecallDueDate,
    toothNumbering,
    orthoPhase,
    setOrthoPhase,
    orthoArch,
    setOrthoArch,
    orthoAppliance,
    setOrthoAppliance,
    orthoStatus,
    setOrthoStatus,
    alignerCurrent,
    setAlignerCurrent,
    alignerTotal,
    setAlignerTotal,
    overjet,
    setOverjet,
    overbite,
    setOverbite,
    molarClass,
    setMolarClass,
    nextVisit,
    setNextVisit,
    eyeSide,
    setEyeSide,
    odSphere,
    setOdSphere,
    odCylinder,
    setOdCylinder,
    odAxis,
    setOdAxis,
    odAdd,
    setOdAdd,
    osSphere,
    setOsSphere,
    osCylinder,
    setOsCylinder,
    osAxis,
    setOsAxis,
    osAdd,
    setOsAdd,
    pd,
    setPd,
    visualAcuityOd,
    setVisualAcuityOd,
    visualAcuityOs,
    setVisualAcuityOs,
    iopOd,
    setIopOd,
    iopOs,
    setIopOs,
    examMethod,
    setExamMethod,
    surgeryType,
    setSurgeryType,
    surgerySurgeon,
    setSurgerySurgeon,
    laserPlatform,
    setLaserPlatform,
    opticalZone,
    setOpticalZone,
    ablationDepth,
    setAblationDepth,
    flapThickness,
    setFlapThickness,
    iolModel,
    setIolModel,
    iolPower,
    setIolPower,
    targetRefraction,
    setTargetRefraction,
    surgeryComplications,
    setSurgeryComplications,
    surgeryOutcome,
    setSurgeryOutcome,
    surgeryFollowUp,
    setSurgeryFollowUp,
    imagingModality,
    setImagingModality,
    imagingBodySite,
    setImagingBodySite,
    imagingLaterality,
    setImagingLaterality,
    imagingStudyType,
    setImagingStudyType,
    imagingAccessionId,
    setImagingAccessionId,
    imagingStudyId,
    setImagingStudyId,
    deviceImportType,
    setDeviceImportType,
    title,
    setTitle,
    date,
    setDate,
    notes,
    setNotes,
    familyRelationship,
    setFamilyRelationship,
    valueKind,
    setValueKind,
    comparator,
    setComparator,
    value,
    setValue,
    unit,
    setUnit,
    selectedTerminology,
    setSelectedTerminology,
    labRows,
    setLabRows,
    rangeLow,
    setRangeLow,
    rangeText,
    setRangeText,
    rangeHigh,
    setRangeHigh,
    interpretation,
    setInterpretation,
    absentReason,
    setAbsentReason,
    dose,
    setDose,
    frequency,
    setFrequency,
    route,
    setRoute,
    medicationUse,
    setMedicationUse,
    medicationStopped,
    setMedicationStopped,
    allergyReaction,
    setAllergyReaction,
    allergySeverity,
    setAllergySeverity,
    coverageMemberId,
    setCoverageMemberId,
    coverageGroupNumber,
    setCoverageGroupNumber,
    coveragePlanType,
    setCoveragePlanType,
    coverageRelationship,
    setCoverageRelationship,
    coverageStatus,
    setCoverageStatus,
    coveragePeriodStart,
    setCoveragePeriodStart,
    coveragePeriodEnd,
    setCoveragePeriodEnd,
    coveragePhone,
    setCoveragePhone,
    coverageAddress,
    setCoverageAddress,
    fileName,
    setFileName,
    fileContentType,
    setFileContentType,
    fileData,
    setFileData,
    storedFiles,
    setStoredFiles,
    existingFileSet,
    linkedFile,
    setLinkedFile,
    loadedDocument,
    setLoadedDocument,
    isSaving,
    setIsSaving,
    isImportingLibre,
    setIsImportingLibre,
    keepAdding,
    setKeepAdding,
    savedCount,
    setSavedCount,
    submitAttempted,
    setSubmitAttempted,
    isDeviceImportType,
    isManualDeviceReadingType,
    isLibreImportType,
    isObservationType,
    isDocumentType,
    isMedicationType,
    isCoverageType,
    isReferralType,
    isSocialHistoryType,
    isFamilyHistoryType,
    canLinkSourceFile,
    completedLabRows,
    isNewLabEntry,
    titleMissing,
    fileMissing,
    labRowsMissing,
    valueProblem,
    stoppedBeforeStarted,
    isDirty,
    markClean,
    failedSubmitCount,
    terminologyProfile,
    terminologyLanguage,
    terminologyLookupMode,
    terminologyRemoteEnabled,
    isOrthodonticDentalEntry,
    resetFields,
    applyDentalEntryKind,
    applyOptometryEntryKind,
    updateSpecialty,
    toggleDentalSurface,
    applyTemplate,
    applyTerminology,
    updateLabRow,
    applyLabTerminology,
    onSubmit,
    onLibreFileSelected,
  };
}

export type ManualRecordFormController = ReturnType<typeof useManualRecordForm>;
