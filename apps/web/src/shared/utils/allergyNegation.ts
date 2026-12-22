import { conceptCodes, firstText } from './fhirText';

/**
 * SNOMED concepts that record the *absence* of an allergy, or that no allergy
 * history was taken. Portals (Epic, Cerner) emit these as ordinary
 * AllergyIntolerance resources, so a naive list renders "No Known Allergies"
 * and three copies of "Not on File" as if the patient were allergic to them.
 *
 * They are real records and must not be dropped from the record set — but they
 * are statements *about* the allergy list, not allergens, so screens separate
 * them out (Allergies tab) or omit them entirely (emergency wallet card).
 */
export const ALLERGY_NEGATION_CODES = new Set([
  '716186003', // No known allergy
  '409137002', // No known drug allergy
  '428607008', // No known environmental allergy
  '429625007', // No known food allergy
  '428197003', // No known latex allergy
  '1631000175102', // Patient not asked
  '787923006', // Allergy status unknown
]);

/**
 * Text fallback for sources that send the negation as free text with no
 * SNOMED coding (common in C-CDA-derived and older DSTU2 feeds).
 */
const ALLERGY_NEGATION_TEXT =
  /^(no known|nka\b|none known|not on file|patient not asked|unknown|no allergies)/i;

/**
 * Why an allergy record no longer stands, or undefined if it does. DSTU2 says
 * so in `status`, R4 in `verificationStatus`.
 */
export function allergyWithdrawal(
  resource: Record<string, unknown>,
): 'ruled out' | 'entered in error' | undefined {
  const states = [
    resource['status'],
    ...conceptCodes(resource['verificationStatus']),
    firstText(resource['verificationStatus']),
  ].map((state) => String(state ?? '').toLowerCase());
  if (states.includes('refuted')) return 'ruled out';
  return states.includes('entered-in-error') ? 'entered in error' : undefined;
}

/**
 * True when an AllergyIntolerance resource records the absence of an allergy
 * or that no allergy history was taken, rather than an actual allergen.
 *
 * `name` is the already-resolved display name (DSTU2 keeps the allergen on
 * `substance`, R4 on `code`), so callers pass whatever they render.
 */
export function isAllergyNegation(
  resource: Record<string, unknown>,
  name: string,
): boolean {
  // An allergy that was ruled out is not one the patient has.
  if (allergyWithdrawal(resource)) return true;
  const codes = [
    ...conceptCodes(resource['substance']),
    ...conceptCodes(resource['code']),
  ];
  if (codes.some((code) => ALLERGY_NEGATION_CODES.has(code))) return true;
  return ALLERGY_NEGATION_TEXT.test(name.trim());
}

const NO_KNOWN_ALLERGY: Record<string, string> = {
  '716186003': 'No known allergies',
  '409137002': 'No known drug allergies',
  '428607008': 'No known environmental allergies',
  '429625007': 'No known food allergies',
  '428197003': 'No known latex allergy',
};

/**
 * The words to print when a record positively states there is no allergy, or
 * undefined. Narrower than {@link isAllergyNegation}: "Patient not asked" and
 * "Not on file" are negations of the *list*, not of the allergy, and the
 * statement keeps its scope — "no known food allergies" is not "none".
 */
export function statesNoKnownAllergy(
  resource: Record<string, unknown>,
  name: string,
): string | undefined {
  const withdrawn = [
    resource['status'],
    firstText(resource['clinicalStatus']),
    firstText(resource['verificationStatus']),
  ].some((value) =>
    /entered-in-error|refuted|inactive|resolved/i.test(String(value ?? '')),
  );
  if (withdrawn) return undefined;
  const code = [
    ...conceptCodes(resource['substance']),
    ...conceptCodes(resource['code']),
  ].find((candidate) => NO_KNOWN_ALLERGY[candidate]);
  if (code) return NO_KNOWN_ALLERGY[code];
  const text = name.trim();
  if (/^(nka|no known allerg(y|ies)|no allergies)\W*$/i.test(text)) {
    return 'No known allergies';
  }
  return /^no known\b/i.test(text) ? text : undefined;
}

/**
 * The same test, applied to a stored record rather than an already-resolved
 * name — which is what every counting screen actually has in hand.
 *
 * The rule above was only ever enforced where someone remembered to resolve
 * the display name first, so the three screens that count allergies disagreed:
 * the nav and the Allergies page said 6 while Summary and Export said 11, and
 * the five-record gap was records stating you have *no* allergy. Taking the
 * record here, and doing the name resolution in one place, is what keeps them
 * agreeing.
 */
export function isAllergyNegationRecord(
  resource: Record<string, unknown> | undefined | null,
  displayName?: string,
): boolean {
  if (!resource) return false;
  const name =
    displayName ||
    firstText(resource['substance']) ||
    firstText(resource['code']) ||
    '';
  return isAllergyNegation(resource, String(name));
}
