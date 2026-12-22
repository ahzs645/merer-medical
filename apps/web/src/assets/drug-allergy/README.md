# Drug allergy data

`drug-allergy.json` is what the medication-allergy check on the Medications page
reads: drug and brand names with their ingredients, drug families, and what drug
labels say about people allergic to something else. The app loads it from its own
files and sends nothing anywhere.

It is generated. Do not edit it by hand; change `scripts/drug-allergy/families.mjs`
or `names.mjs` and run, from the repository root:

    node scripts/drug-allergy/build.mjs

The build stops if a label no longer contains the statement a rule relies on.
After a refresh, read the quotes in `labels`: a pattern can match a sentence that
does not support the rule.

Sources:

- RxNorm Current Prescribable Content and RxNav, US National Library of Medicine
  (ingredients, synonyms, US brand names). No licence required. This product uses
  publicly available data from the U.S. National Library of Medicine (NLM),
  National Institutes of Health, Department of Health and Human Services; NLM is
  not responsible for the product and does not endorse or recommend this or any
  other product.
- FDA Established Pharmacologic Classes and MED-RT chemical classes, through
  RxClass (family members). US government works.
- FDA drug labels, through openFDA (the quoted statements). Public domain. Each
  has the label's set id, which opens it on DailyMed.
- Drug Product Database, Health Canada (Canadian brand names). Contains
  information licensed under the Open Government Licence - Canada.

Members marked `add` in `families.mjs` are ones those classes leave out, mostly
medicines not sold in the US.
