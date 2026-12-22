# Interface review, seventh pass — screens that disagree with each other

> **Status:** findings 1–11 are fixed. The tables under "Screens that contradict
> each other" and "Smaller" are still open, apart from anything pass 8 notes.
> See [pass 8](./interface-review-2026-12-pass-8.md).

Companion to [`interface-review-2026-09-pass-6.md`](./interface-review-2026-09-pass-6.md)
and the [November mobile passes](./mobile-design-pass-2026-11-08/README.md).
Layout is in good shape on both sizes. What this pass found is mostly content:
statements the records do not support, several of them on the pages meant to be
handed to someone else.

**Setup:** production build at `493c661`, served locally. All routes in `/demo`
at 390 × 844 (touch) and 1440 × 900, then the real app from an empty database:
profile, adding, deleting, export and re-import. Every page was read again in
the `America/Vancouver` time zone and compared with UTC.

## What came back clean

| Probe                                             | Result                      |
| ------------------------------------------------- | --------------------------- |
| Sideways overflow, 48 addresses × 2 sizes         | 0                           |
| Page errors and failed requests                   | 0                           |
| Contrast (axe, WCAG A/AA), 48 addresses × 2 sizes | 0 violations                |
| Unit tests, type check                            | 1,082 pass; clean           |
| Mobile browser suite, 3 phone sizes               | 45 of 45 pass               |
| Double-tapping Save                               | one record                  |
| Delete, with confirmation                         | works                       |
| Export a package, import it into a fresh browser  | the added record comes back |

`eslint` reports 35 errors, all stylistic (empty test stubs, redundant type
annotations, needless escapes).

---

## Could mislead someone about their health

### 1. The wallet card says "No known allergies" when nothing is recorded

A new, empty profile prints **Allergies: No known allergies**, next to
"Conditions: None recorded". In a clinic the first phrase means somebody asked.
Here nobody has.

**Fix:** "None recorded", unless a no-known-allergy record exists; the page
already recognises those. `features/wallet-card/WalletCardTab.tsx:434`

### 2. The visit packet drops records without saying so

Every section stops at eight. The demo has 13 conditions, 12 of them active;
the packet's "Active problems" lists 8 and leaves out **asthma** and
**pulmonary tuberculosis**. The same limit applies to allergies and medications.
The section is headed as if complete.

**Fix:** no limit on conditions, medications or allergies; "8 of 20 shown"
elsewhere. `features/visit-prep/utils/packetBuilder.ts:41`

### 3. "Not detected" is printed under "Abnormal labs"

A result flagged "Not detected" matches the word `detected` in the abnormal
test. Entered by hand as an HIV antibody result, it appears in the packet's
Abnormal labs section. By the same rule, "Not positive" would match too.

The packet also trusts a source's flag over the range it prints beside it:
"A/G ratio 2.1 | High | Reference: 1.2 - 2.2", "Vitamin D 32.2 | Low |
Reference: 30.0 - 100.0". And it prints raw criticality codes (`CRITL`, `CRITH`).

**Fix:** test for negation first; when flag and range disagree, show both facts
or neither; translate the codes. `packetBuilder.ts:216`

### 4. Vaccines are filed under the wrong disease

Vaccines are grouped by matching words in their names.

| Recorded as                                | Filed under      | Effect                                          |
| ------------------------------------------ | ---------------- | ----------------------------------------------- |
| _Haemophilus influenzae_ type b (Hib)      | Influenza        | Flu reads "Up to date"; the flu reminder goes   |
| DTaP                                       | none             | Not counted toward tetanus/diphtheria/pertussis |
| Polio, rotavirus, RSV, HepA, HepB, MenACWY | none             | Pooled with every other unmatched vaccine       |
| DTP-Hib-HepB                               | Hepatitis B only | Other components lost                           |

Everything unmatched shares one row, titled with the newest dose's name. In the
demo that row reads **"Cholera — 6 doses"**; five of the six are DTaP. In the
real app one DTaP and one polio dose read "DTaP — 2 doses".

Health maintenance has its own keyword list and makes the same Hib mistake.

**Fix:** group by CVX code, which these records carry, and let a combined
vaccine count toward each component. Keep names as the fallback. Give each
unmatched vaccine its own row.
`packages/immunization-forecast/src/vaccineGroups.ts` (submodule),
`features/immunizations/components/ImmunizationByTypePanel.tsx`,
`features/health-maintenance/rules.ts`

### 5. One dose marks a vaccine series complete

One HPV, one hepatitis B and one meningococcal dose each read **Complete** in
Health maintenance. The meningococcal card says so directly above "with a
booster at 16". The Immunizations page, on the same records, shows HPV as
"Upcoming".

**Fix:** take vaccine status from the forecast the Immunizations page uses.
`features/health-maintenance/rules.ts`, `evaluateReminder`

---

## Dates and times

### 6. New entries default to UTC, not your clock

| At this moment in Vancouver | The form offers                                            |
| --------------------------- | ---------------------------------------------------------- |
| 9:00 pm, Dec 22             | Add record: **Dec 23**                                     |
| 2:00 pm, Dec 22             | Trackers: **9:00 pm**, and that is what is saved and shown |

Every tracker entry left on its default is wrong by the UTC offset. Add record
is a day ahead every evening in the Americas, and a day behind each morning in
Asia and Oceania.

**Fix:** format local time. `features/trackers/TrackerEntrySheet.tsx:26`,
`features/manual-entry/hooks/useManualRecordForm.ts:379`. The dental "due" check
does the same at `features/dental/utils/dentalClinicalModels.ts:433`.

### 7. A date of birth can move by a day

Birthdays are stored as a moment (midnight where they were typed). The demo's
Feb 23, 2012 was typed in Eastern time; in Vancouver, Settings and the wallet
card both show **Feb 22, 2012**. Entering and reading in one zone is fine, so
this appears after a move, or when a package is opened by family elsewhere.

Clinical dates shift the same way. Labs dated Jan 1, 2023 read Dec 31, 2022,
and move to a different year on the timeline.

**Fix:** store birthdays as plain `YYYY-MM-DD`; for clinical timestamps, show
the calendar day the source wrote.

---

## Things that do not work as offered

### 8. "Log record" does not clear the blood pressure reminder

The blood pressure, lipid and BMI reminders open the **lab** form with the name
left blank, because the lab form ignores the title in the link. The reminders
look for LOINC codes, which a hand-typed entry does not have. Only blood
pressure was tested to the end: saving one returns you to "Blood pressure check — No record found". Using Vitals
and its Blood pressure button does not clear it either, and neither do the two
readings in the demo's Trackers.

**Fix:** open the vital form for blood pressure and BMI; attach LOINC codes to
the quick templates in `manualRecordTypes.ts`; count tracker vitals.

### 9. Gender is a free-text box that only accepts two answers

"F" is saved and printed on the wallet card, but growth charts and Health
maintenance still ask you to add a gender. Nothing says which words work.

**Fix:** a select with an optional self-described value.

### 10. The profile form requires an email address

The app is local and the email goes nowhere, but without it the form does not
save, so the birth date that immunization and reminder pages ask for cannot be
stored either. The "Last name" label is also not connected to its field
(`htmlFor="lastName"`, `id="last-name"`), and the email field does not bring up
the email keyboard. `features/settings/components/EditUserModalForm.tsx`

### 11. Back throws away a half-filled record

The add-record page has no guard: type a name, press Back, and it is gone. The
pop-up version of the same form does ask first.

---

## Screens that contradict each other

| #   | One screen                                                       | Another                                                                          |
| --- | ---------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| 12  | Insurance: NorthBridge Dental, **Inactive** (ended Jun 30, 2026) | Dental → Records & claims: same plan, **Active**                                 |
| 13  | Dental: "Last X-rays or scans **Mar 20, 2026**"                  | That record is a signed **consent form**. The last scan was Mar 14               |
| 14  | Providers: "No place is named on any record yet"                 | Records say "From Oak Valley Community Hospital", "From Smiles Family Dentistry" |
| 15  | Glasses prescription: "No change from the previous prescription" | It is the first one; there is no previous                                        |
| 16  | Eye exams: column says **OD** (right eye)                        | The values beside it cover both eyes                                             |
| 17  | Dental to-do: "Endodontic referral tooth 30"                     | The line under it: "Tooth 46". Same tooth, two numbering systems, neither named  |

---

## Smaller

- **Every page is titled "Mere"** in the browser tab, history and bookmarks.
  WCAG 2.4.2. The route announcer already knows each page's name.
- **Eye exam table on a phone** squeezes five columns into 390 px, so one
  refraction runs ten lines. It also prints code names: `visualAcuity`, `iop`.
- **Seven identical "Care plan · Active · Apr 1, 2023" rows**, with nothing to
  tell them apart.
- **Search is literal.** "flu shot", "dentist" and the misspelling "penicilin"
  find nothing; "blood pressure" finds the Trackers page but not a reading.
- **Visits and Procedures have no Add button**, though both can be added and
  their neighbours have one.
- **A condition added by hand is always "Unknown" status**; the form has no
  status field, so the Active count stays at 0.
- **Dates in the future are accepted** without comment (tested with 2099).
- **The Timeline's scroll-to-top button has no name** for screen readers, and
  seven list pages scroll in a container the keyboard cannot reach.
- **Summary's first card** sits flush under the header with its top edge hidden.
- **Health maintenance on a phone**: "Log record" touches the line above it.

## Suggested order

1. §1, §2 and §3: small changes to the two pages people hand to a clinician.
2. §6: two lines, and wrong data is being saved until it is done.
3. §4 and §5 together. The matcher lives in the submodule.
4. §8 to §10, which decide whether the reminder pages can be used at all.
5. §7 needs a migration for stored birthdays, so it wants its own change.
6. The contradictions, then the smaller list.

## Not covered

A headless browser is not a phone: real keyboards, VoiceOver and TalkBack, and
Safari still need a device. Portal sign-in and sync were not exercised, and
Arabic was not re-checked in this pass.
