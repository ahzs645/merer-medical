import { EyeLaterality, OptometryRecordKind } from '../types';

/** What each kind is called on screen; the type names are the model's. */
export const OPTOMETRY_KIND_LABELS: Record<OptometryRecordKind, string> = {
  prescription: 'Prescription',
  refraction: 'Refraction',
  visualAcuity: 'Visual acuity',
  iop: 'Eye pressure',
  diagnosis: 'Condition',
  procedure: 'Procedure',
  surgery: 'Surgery',
  checkup: 'Eye exam',
  report: 'Report',
  retail: 'Glasses or lens order',
  admin: 'Document',
};

export const EYE_LABELS: Record<EyeLaterality, string> = {
  OD: 'Right eye',
  OS: 'Left eye',
  OU: 'Both eyes',
};
