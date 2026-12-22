const DATA_URL = '/assets/drug-allergy/drug-allergy.json';

/** What a rule is about: a family of drugs, one drug, or something else. */
type RuleEnd = { family?: string; drug?: number; substance?: string };

export type LabelStatement = {
  /** The drug whose label it is. */
  drug: string;
  /** Opens the label on DailyMed. */
  setId: string;
  date: string;
  quote: string;
};

/** Built by scripts/drug-allergy; numbers are positions in `drugs`. */
export type DrugAllergyData = {
  built: string;
  rxnorm: string;
  drugs: string[];
  /** Name on a box or a chart, to what every product with that name contains. */
  names: Record<string, number | number[]>;
  /** What only some products with that name contain. */
  varies: Record<string, number | number[]>;
  /** How families and other allergens are written on an allergy record. */
  terms: Record<string, string[]>;
  families: Array<{ id: string; members: number[]; label?: number }>;
  related: Array<{
    from: RuleEnd;
    to: RuleEnd;
    label: number;
    /** Only products whose name has one of these words. */
    onlyNamed?: string[];
  }>;
  labels: LabelStatement[];
};

let loading: Promise<DrugAllergyData> | undefined;

/** Reads the list that ships with the app, once. Nothing is sent. */
export function loadDrugAllergyData(): Promise<DrugAllergyData> {
  loading ??= fetch(DATA_URL)
    .then((response) => {
      if (!response.ok) throw new Error(`${response.status} ${DATA_URL}`);
      return response.json() as Promise<DrugAllergyData>;
    })
    .catch((error) => {
      // So that trying again does try again.
      loading = undefined;
      throw error;
    });
  return loading;
}

/** Must stay the same as `normalize` in scripts/drug-allergy/build.mjs. */
export function normalizeDrugText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}
