export type PacketItem = {
  id: string;
  title: string;
  detail?: string;
  date?: string;
};

export type PacketSections = {
  problems: PacketItem[];
  medications: PacketItem[];
  allergies: PacketItem[];
  labs: PacketItem[];
  documents: PacketItem[];
  imaging: PacketItem[];
  procedures: PacketItem[];
  /**
   * How many records each shortened section was cut from. Only sections that
   * left something out appear, so a packet never looks complete when it isn't.
   */
  shortenedFrom?: Partial<Record<ShortenableSection, number>>;
};

/**
 * Sections that list the most recent few. Problems, medications and allergies
 * are never shortened: a clinician reads a missing one as "doesn't have it".
 */
export type ShortenableSection =
  | 'labs'
  | 'documents'
  | 'imaging'
  | 'procedures';

export type PacketOptions = {
  includeProblems: boolean;
  includeMedications: boolean;
  includeAllergies: boolean;
  includeLabs: boolean;
  includeDocuments: boolean;
  includeImaging: boolean;
  includeProcedures: boolean;
  includeQuestions: boolean;
};

export type PreviewFile = {
  name: string;
  type: string;
  size: number;
  url: string;
  previewType: 'pdf' | 'image' | 'text' | 'unsupported';
  text?: string;
};
