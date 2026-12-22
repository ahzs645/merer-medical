# Medication-allergy check

The Medications page compares every current medication with every standing
allergy. It is always on, runs on the device, works offline and sends nothing
anywhere, so it has no setting. The same check speaks up while a medication or
an allergy is being typed (it never blocks saving), and the Allergies page links
to it when something came up.

## What it reports

| Shown as      | Means                                                               | Example                    |
| ------------- | ------------------------------------------------------------------- | -------------------------- |
| Same medicine | The medication contains a drug the allergy names                    | Percocet, acetaminophen    |
| Same family   | It contains one of the family the allergy names, or belongs to      | amoxicillin, "penicillins" |
| Label warning | A US drug label brings this allergy up for a drug of another family | cephalexin, penicillin     |

An allergy to one drug only extends to its family where a label says it matters
for the rest. An allergy to one statin says nothing here about the others; an
allergy written as "statins" covers them all.

Every family rule and every label warning carries the sentence it rests on, the
date of the label and a link to it on DailyMed.

## What it does not do

- It looks at active ingredients, not fillers (lactose, gelatin, dyes, gluten).
- It has no rules for most foods and materials. These are listed by name under
  the result, as are medications it does not recognize.
- It does not weigh how likely or how serious a reaction is. "Label warning"
  covers anything from a contraindication to "not known"; the quote says which.
- Labels are US ones. Another country's label can differ.
- Allergies and medications written in another script are not recognized, and are
  listed as such.
- Finding nothing is reported as "no match", never as safe.

It is not a medical device and no clinician has reviewed the rules.

## Where it is

- `apps/web/src/features/medications/allergyCheck/`: the matcher
  (`checkAllergies.ts`), the row on the Medications page and the notice in the forms. Both only say
  that something came up and what could not be checked; the reasons, the label
  quotes and the limits open in a sheet (`AllergyCheckDetails.tsx`).
- `apps/web/src/assets/drug-allergy/`: the generated data, its sources and their
  terms.
- `scripts/drug-allergy/`: how the data is made. Families, rules and the label
  pattern each one needs are in `families.mjs`; extra names in `names.mjs`.

Labels change and drugs are added, so the data goes out of date. Its date is
shown under every result. To refresh it, run the build script, read the changed
quotes, and run `checkAllergies.spec.ts`, which uses the data that ships.
