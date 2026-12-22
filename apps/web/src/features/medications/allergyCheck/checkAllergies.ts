import { type DrugAllergyData, normalizeDrugText } from './drugAllergyData';

export type AllergyToCheck = {
  id: string;
  name: string;
  /** The name and any other wording on the record. */
  names: string[];
  reaction?: string;
};

export type MedicationToCheck = { id: string; name: string; names: string[] };

export type AllergyMatch = {
  /**
   * `same`: the medication contains the drug the allergy names. `family`: it
   * contains one of the family. `related`: a label mentions this allergy.
   */
  kind: 'same' | 'family' | 'related';
  /** The drug in the medication; missing if it only names a family. */
  drug?: string;
  /** Only some products with this name contain it. */
  drugVaries: boolean;
  /** Set when only some products named in the allergy contain the drug. */
  allergyDrug?: string;
  family?: string;
  /** Position in the data's `labels`. */
  label?: number;
  allergies: AllergyToCheck[];
};

export type AllergyCheckResult = {
  /** One entry per medication, the most direct match first. */
  findings: Array<{ medication: MedicationToCheck; matches: AllergyMatch[] }>;
  allergiesChecked: string[];
  /** Not a medicine, a family or a substance this check has rules for. */
  allergiesNotChecked: string[];
  medicationsChecked: string[];
  medicationsNotChecked: string[];
};

type Recognised = {
  drugs: Set<number>;
  varies: Set<number>;
  terms: Set<string>;
};

/** The longest name in the data is five words. */
const MAX_NAME_WORDS = 6;

/** In "losartan potassium" the second word is not a medicine of its own. */
const SALTS = new Set([
  'sodium',
  'potassium',
  'calcium',
  'magnesium',
  'zinc',
  'aluminum',
  'lithium',
  'iron',
]);

const has = <T>(record: Record<string, T>, key: string) =>
  Object.prototype.hasOwnProperty.call(record, key);

const list = (value: number | number[] | undefined): number[] =>
  value === undefined ? [] : Array.isArray(value) ? value : [value];

/** Whole names only, the longest first: "penicillin G" before "penicillin". */
function recognise(
  names: string[],
  data: DrugAllergyData,
  terms: Record<string, string[]>,
): Recognised {
  const found: Recognised = {
    drugs: new Set(),
    varies: new Set(),
    terms: new Set(),
  };
  for (const name of names) {
    const words = normalizeDrugText(name).split(' ');
    let anyInName = false;
    let position = 0;
    while (position < words.length) {
      let used = 0;
      for (
        let length = Math.min(MAX_NAME_WORDS, words.length - position);
        length > 0 && !used;
        length -= 1
      ) {
        const phrase = words.slice(position, position + length).join(' ');
        if (anyInName && SALTS.has(phrase)) continue;
        const isTerm = has(terms, phrase);
        if (isTerm) terms[phrase].forEach((id) => found.terms.add(id));
        const drugs = has(data.names, phrase) ? list(data.names[phrase]) : [];
        const varies = has(data.varies, phrase)
          ? list(data.varies[phrase])
          : [];
        drugs.forEach((drug) => found.drugs.add(drug));
        varies.forEach((drug) => found.varies.add(drug));
        if (isTerm || drugs.length + varies.length > 0) used = length;
      }
      anyInName ||= used > 0;
      position += used || 1;
    }
  }
  found.drugs.forEach((drug) => found.varies.delete(drug));
  return found;
}

type PartialMatch = Pick<AllergyMatch, 'kind' | 'family' | 'label'> & {
  drug?: number;
  allergyDrug?: number;
};

function matchPair(
  allergy: Recognised,
  medication: Recognised,
  medicationWords: Set<string>,
  data: DrugAllergyData,
): PartialMatch[] {
  // What is certain comes before what only some products contain.
  const allergyDrugs = [...allergy.drugs, ...allergy.varies];
  const allDrugs = [...medication.drugs, ...medication.varies];

  const same = allDrugs.find((drug) => allergyDrugs.includes(drug));
  if (same === undefined) {
    const looser = matchLoosely(allDrugs, allergyDrugs);
    return looser ? [looser] : [];
  }
  // Percocet and Vicodin share acetaminophen, but that is not all: what else
  // is in the medication can still be a relative of the rest of the allergy.
  const looser = matchLoosely(
    allDrugs.filter((drug) => !allergyDrugs.includes(drug)),
    allergyDrugs,
  );
  return [
    { kind: 'same', drug: same, allergyDrug: same },
    ...(looser?.drug === undefined ? [] : [looser]),
  ];

  function matchLoosely(
    medicationDrugs: number[],
    allergyDrugs: number[],
  ): PartialMatch | undefined {
    for (const family of data.families) {
      const drug = medicationDrugs.find((id) => family.members.includes(id));
      // "Penicillin 500 mg" names no particular penicillin.
      if (drug === undefined && !medication.terms.has(family.id)) continue;
      if (allergy.terms.has(family.id)) {
        return { kind: 'family', drug, family: family.id, label: family.label };
      }
      // One member says something about the rest only where a label says so.
      if (family.label === undefined) continue;
      const allergyDrug = allergyDrugs.find((id) =>
        family.members.includes(id),
      );
      if (allergyDrug !== undefined) {
        return {
          kind: 'family',
          drug,
          family: family.id,
          label: family.label,
          allergyDrug,
        };
      }
    }

    const membersOf = (id: string) =>
      data.families.find((family) => family.id === id)?.members ?? [];
    for (const { from, to, label, onlyNamed } of data.related) {
      if (onlyNamed && !onlyNamed.some((word) => medicationWords.has(word))) {
        continue;
      }
      const targets = to.family ? membersOf(to.family) : [to.drug];
      const drug = medicationDrugs.find((id) => targets.includes(id));
      const isInFamily = Boolean(to.family && medication.terms.has(to.family));
      if (drug === undefined && !isInFamily) continue;
      const named = from.family ?? from.substance;
      if (named && allergy.terms.has(named)) {
        return { kind: 'related', drug, label };
      }
      const sources = from.family ? membersOf(from.family) : [from.drug];
      const allergyDrug = allergyDrugs.find((id) => sources.includes(id));
      if (allergyDrug !== undefined) {
        return { kind: 'related', drug, label, allergyDrug };
      }
    }
    return undefined;
  }
}

const KIND_ORDER = { same: 0, family: 1, related: 2 };

/** Compares every medication with every allergy, on this device. */
export function checkAllergies(
  allergies: AllergyToCheck[],
  medications: MedicationToCheck[],
  data: DrugAllergyData,
): AllergyCheckResult {
  const knownAllergies = allergies.map((allergy) => ({
    allergy,
    recognised: recognise(allergy.names, data, data.terms),
  }));
  const isKnown = ({ drugs, varies, terms }: Recognised) =>
    drugs.size + varies.size + terms.size > 0;

  const result: AllergyCheckResult = {
    findings: [],
    allergiesChecked: [],
    allergiesNotChecked: [],
    medicationsChecked: [],
    medicationsNotChecked: [],
  };
  const addOnce = (names: string[], name: string) => {
    if (!names.some((n) => n.toLowerCase() === name.toLowerCase())) {
      names.push(name);
    }
  };
  for (const { allergy, recognised } of knownAllergies) {
    addOnce(
      isKnown(recognised)
        ? result.allergiesChecked
        : result.allergiesNotChecked,
      allergy.name,
    );
  }

  // A medication can be written as its family, but "fish" or "egg" in a
  // medication's name is not the allergen.
  const familyIds = new Set(data.families.map(({ id }) => id));
  const familyTerms = Object.fromEntries(
    Object.entries(data.terms).filter(([, ids]) =>
      ids.every((id) => familyIds.has(id)),
    ),
  );

  // Two portals often list the same prescription.
  const seen = new Set<string>();
  for (const medication of medications) {
    const key = medication.names.map(normalizeDrugText).join('|');
    if (seen.has(key)) continue;
    seen.add(key);

    const recognised = recognise(medication.names, data, familyTerms);
    addOnce(
      isKnown(recognised)
        ? result.medicationsChecked
        : result.medicationsNotChecked,
      medication.name,
    );
    const words = new Set(
      medication.names.flatMap((name) => normalizeDrugText(name).split(' ')),
    );

    const matches = new Map<string, AllergyMatch>();
    for (const { allergy, recognised: allergen } of knownAllergies) {
      for (const found of matchPair(allergen, recognised, words, data)) {
        const allergyVaries =
          found.allergyDrug !== undefined &&
          allergen.varies.has(found.allergyDrug);
        const reason = [
          found.kind,
          found.drug,
          found.family,
          found.label,
          allergyVaries && found.allergyDrug,
        ].join('|');
        const match = matches.get(reason);
        if (match) {
          match.allergies.push(allergy);
          continue;
        }
        matches.set(reason, {
          kind: found.kind,
          drug: found.drug === undefined ? undefined : data.drugs[found.drug],
          drugVaries:
            found.drug !== undefined && recognised.varies.has(found.drug),
          allergyDrug: allergyVaries
            ? data.drugs[found.allergyDrug as number]
            : undefined,
          family: found.family,
          label: found.label,
          allergies: [allergy],
        });
      }
    }
    if (matches.size > 0) {
      result.findings.push({
        medication,
        matches: [...matches.values()].sort(
          (a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind],
        ),
      });
    }
  }
  result.findings.sort(
    (a, b) => KIND_ORDER[a.matches[0].kind] - KIND_ORDER[b.matches[0].kind],
  );
  return result;
}
