# FHIR export

**Export records → FHIR Bundle** writes one person's records as a FHIR R4
(4.0.1) collection Bundle. The code is in
`apps/web/src/features/record-export/fhir/`.

## Stored as received, converted on the way out

Records are kept exactly as they arrived: DSTU2 or R4 from portals, and one
loose shape for entries typed here. The screens read all of these. Nothing
stored is rewritten; `buildR4Bundle` converts a copy at export time, so records
saved years ago export correctly too.

- `buildR4Bundle.ts`: the Patient (from the profile), links between records,
  and files placed inside their `DocumentReference`.
- `toR4Resource.ts`: one converter per resource type. Anything R4 has no
  element for is kept as a note or in the narrative, not dropped.
- `r4Values.ts`: shared pieces such as dates, units and narrative.
- `r4Elements.json`: the elements each R4 type allows, generated from HL7's
  4.0.1 StructureDefinitions.

Ids are derived from the stored ones, so exporting twice gives the same ids.

## What to know before relying on it

- **Typed medications say taking, stopped or planned**, because the form now
  asks. Ones typed before it did still say `unknown`. A typed allergy's reaction
  and severity are exported too.
- **Trackers are not included.** They are app data, not FHIR; the encrypted
  package has them.
- **It is not a backup.** The app cannot restore from it. Use the encrypted
  package (`.emrpkg`).
- **Codes are passed through, not checked.** Validation ran without a
  terminology server, so no record left the machine.

## Checking a change

Download a bundle from a running build and give it to
[HL7's validator](https://github.com/hapifhir/org.hl7.fhir.core/releases):

```bash
java -jar validator_cli.jar bundle.json -version 4.0.1 -tx n/a
```

The demo should report no errors (December 2026: 0, down from 927).
