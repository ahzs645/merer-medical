import type { ClinicalDocument } from '../../../models/clinical-document/ClinicalDocument.type';
import {
  allergyWithdrawal,
  isAllergyNegation,
} from '../../../shared/utils/allergyNegation';
import { getAllergyIntoleranceDisplayName } from '../../../shared/utils/fhirAccessHelpers';
import { getFhirResource } from '../../../shared/utils/fhirResource';
import { conceptCodes, firstText } from '../../../shared/utils/fhirText';
import type { AllergyToCheck } from './checkAllergies';

type Reaction = {
  manifestation?: Array<{ text?: string }>;
  severity?: string;
  description?: string;
};

/** Every wording a coded name carries: its text and each code's display. */
function wordings(concept: unknown): string[] {
  const { text, coding } = (concept ?? {}) as {
    text?: string;
    coding?: Array<{ display?: string }>;
  };
  return [text, ...(coding ?? []).map(({ display }) => display)].filter(
    (value): value is string => Boolean(value),
  );
}

/**
 * The allergies that still stand, and how many records only say there is none.
 * Ruled-out, resolved and mistaken ones are left out.
 */
export function currentAllergies(docs: ClinicalDocument[]): {
  allergies: AllergyToCheck[];
  negationCount: number;
} {
  const allergies: AllergyToCheck[] = [];
  let negationCount = 0;

  for (const doc of docs) {
    const resource = getFhirResource<Record<string, unknown>>(doc) ?? {};
    const states = [
      resource['status'],
      firstText(resource['clinicalStatus']),
      ...conceptCodes(resource['clinicalStatus']),
    ].map((state) => String(state ?? '').toLowerCase());
    if (
      allergyWithdrawal(resource) ||
      states.some((state) => ['inactive', 'resolved'].includes(state))
    ) {
      continue;
    }

    const name =
      getAllergyIntoleranceDisplayName(doc) ||
      firstText(resource['code']) ||
      'Allergy';
    // "No Known Allergies" / "Not on File" are statements about the list, not
    // allergens. Next to PENICILLIN they read as more things to react to.
    if (isAllergyNegation(resource, name)) {
      negationCount += 1;
      continue;
    }
    const reactions = (resource['reaction'] as Reaction[] | undefined) ?? [];
    allergies.push({
      id: doc.id,
      name,
      names: [
        ...new Set([
          name,
          ...wordings(resource['code']),
          ...wordings(resource['substance']),
        ]),
      ],
      reaction: reactions
        .map(({ manifestation, severity, description }) =>
          [manifestation?.[0]?.text, severity, description]
            .filter(Boolean)
            .join(' - '),
        )
        .filter(Boolean)
        .join('; '),
    });
  }
  return { allergies, negationCount };
}
