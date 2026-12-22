import type { MedicationViewItem } from '../medicationViewModel';

export type MedicationInteractionSeverity =
  | 'contraindicated'
  | 'major'
  | 'moderate'
  | 'minor'
  | 'unknown';

export type MedicationInteraction = {
  id: string;
  source: string;
  severity: MedicationInteractionSeverity;
  drugs: [string, string];
  /** The person's own medications behind each side, as they are listed. */
  medications?: [string, string];
  description?: string;
  management?: string;
  provenance?: MedicationInteractionProvenance;
};

export type MedicationInteractionProvenance = {
  sourceVersion?: string;
  ddinterIds?: [string | undefined, string | undefined];
  matchedAliases?: [string, string];
  matchedInputNames?: [string, string];
  matchedRxcuis?: [string | undefined, string | undefined];
  matchStrategy: 'normalized_alias' | 'rxnorm_expansion';
};

export type MedicationInteractionBundleStatus = {
  installed: boolean;
  readiness: 'missing' | 'installed' | 'stale';
  recordCount: number;
  updatedAt?: string;
  sourceVersion?: string;
  message?: string;
  license?: string;
  sourceUrl?: string;
  fileCount?: number;
};

export type MedicationInteractionCheckOptions = {
  /** Whether names may be sent to RxNav, the US National Library of Medicine. */
  allowOnlineLookup: boolean;
};

export type MedicationInteractionCheck = {
  interactions: MedicationInteraction[];
  /** Medications the data does not know, so nothing was checked for them. */
  unchecked: string[];
};

export type MedicationInteractionEngine = {
  id: 'ddinter';
  label: string;
  source: string;
  estimatedSize: string;
  checkInteractions: (
    medications: MedicationViewItem[],
    options: MedicationInteractionCheckOptions,
  ) => Promise<MedicationInteractionCheck>;
  getBundleStatus: () => Promise<MedicationInteractionBundleStatus>;
};
