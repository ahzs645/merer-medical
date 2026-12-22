import type {
  ForecastCountry,
  ForecastRecommendation,
} from '@mere/immunization-forecast';

import type { VaccineKey } from './utils/vaccineClassification';
import { ClinicalDocument } from '../../models/clinical-document/ClinicalDocument.type';

export type ImmunizationCountry = ForecastCountry;

export type ImmunizationRecord = {
  id: string;
  document: ClinicalDocument<unknown>;
  /** Everything the dose protects against; more than one for a combination. */
  vaccineKeys: VaccineKey[];
  vaccineName: string;
  date?: string;
  lotNumber?: string;
  manufacturer?: string;
  performer?: string;
  status?: string;
  doseNumber?: number;
  summary?: string;
};

export type ImmunizationRecommendation = ForecastRecommendation;
