# Interface review, eighth pass — phone, desktop and FHIR

> **Status:** the FHIR section and all twenty numbered findings are fixed, and
> the redesign ideas are built. What is left is listed under
> [What is left](#what-is-left).

Follows [pass 7](./interface-review-2026-12-pass-7.md), whose eleven numbered
findings are fixed. Three separate reviews were run on the build before those
fixes: phone (390 × 844 touch, with 320 × 640, landscape and Arabic), desktop
(1440 × 900, with 1024, 1920 and 200% zoom), and FHIR (HL7's official
validator). Each defect below was reproduced in the running app.

## FHIR: fixed

| Was                                                                               | Now                                             |
| --------------------------------------------------------------------------------- | ----------------------------------------------- |
| "FHIR Bundle (R4)": 343 of 343 demo entries invalid, 927 errors                   | 0 errors; also 0 for every type typed by hand   |
| No Patient; 350 of 548 references led nowhere; files were raw text                | Patient, working links, files in their document |
| Choosing that export under "Import old JSON backup" **erased the database**       | Refused, and a restore that fails is undone     |
| One plain-text DSTU2 note left Medications on "Loading…" for good                 | Read                                            |
| Allergies a doctor had ruled out were listed as real                              | Listed apart; off the wallet card and packet    |
| A code picked for a typed medication or vaccine was ignored                       | Used                                            |
| DSTU2 visits had raw HTML as their title and no class or reason                   | Shown                                           |
| Undated records read "Jan 1, 1970"                                                | Period start if there is one, otherwise undated |
| Summary counted refused vaccines; the printed summary was always dated Jun 9 2026 | Left out; today's date                          |

See [FHIR export](./fhir-export.md) for how it works and its limits.

## Do first: safety and privacy (fixed)

1. **Medications claims checks that do not happen.** "Checked against your
   allergies and for interactions", but there is no allergy check (amoxicillin
   beside a penicillin allergy: no warning) and interaction checks are off by
   default without saying so. _Correct the sentence, and show "Interaction
   checks are off. Turn on"._ `features/medications/MedicationsTab.tsx`
2. **The interaction checker misses warfarin with aspirin**, because its data
   says "acetylsalicylic acid", and it warned about drugs not on the list. _Add
   the other names; match ingredients only; name the person's own medication._
   `features/medications/interactions/`
3. **A typed passphrase can be ignored.** With "Encrypt export" unticked the
   passphrase box still accepts typing, and the file is readable by anyone.
   _Show the box only when encrypting, and say which kind was saved._
   `features/settings/components/UserDataSettingsGroup.tsx`
4. **"Local only: no data leaves your device" is shown while medication names go
   to RxNav**, a US government service, when interaction checks are on. "Direct
   portal sync" is also always "Active". _Make the lookup its own choice; show
   one current mode._ `features/settings/components/PrivacyModesCard.tsx`
5. **On a phone with the keyboard open, the first tap on Save does nothing.**
   The bars come back as the field loses focus and the button moves from under
   the finger. No error, nothing saved. Shown with a simulated keyboard in
   Chromium; needs checking on a real iPhone and Android phone.
   `shared/hooks/useSoftKeyboardOpen.ts`
6. **Search says a recorded allergy does not exist.** "Penicillin" and "latex"
   find nothing for records without a stored name. Search also cannot find the
   wallet card, health maintenance, growth charts or export.
   `shared/components/useRecordSearch.ts`, `CommandPalette.tsx`
7. **A medication you type is filed as "Planned"**, status unknown, and the
   allergy form has no reaction or severity. _Ask "Taking now / Stopped /
   Planned"; add reaction and severity._ `features/manual-entry/`
8. **The printed visit packet garbles values**: "4.8 5.6 %", "Ng/ML". The
   downloads are right. It also has no date of birth.
   `features/visit-prep/components/PacketSection.tsx`

## Next: wrong or misleading (fixed)

9. **Clinical timeline shows values under a day they were not taken**, and
   tapping a point on a phone hides its value.
   `features/timeline/clinical-timeline/ClinicalTimeline.tsx`
10. **Labs say "In range" when the lab gave no range.**
    `features/labs/components/LabsTable.tsx`
11. **Emergency information goes nowhere.** Blood type, contact and critical
    notes from Sharing never reach the wallet card.
12. **Arabic scrambles doses and values** ("capsule 1 time each day … 1"), and
    several labels stay English. _Isolate record text with `<bdi>`._
13. **Vital signs save blank, or as words** ("seventy bpm").
14. **Imported clinical documents repeat one table up to six times** and push the
    page to 512 px on a 390 px screen.
15. **Results on a desktop: clicking a lower row looks dead**, because the detail
    opens about 2,000 px up. `features/results/ResultsTab.tsx`
16. **Ctrl+P prints one page** of any record list and drops the rest.
17. **Some documents say "no embedded file"** while hiding the finding they hold.
18. **No way to add a second person.** `AddUserModal.tsx` exists but nothing
    opens it.
19. **Tapping an insurance plan on a phone seems to do nothing**; the details
    change below the list.
20. **Record menus stay open** behind a cancelled Edit or Delete.

## What we would redesign (built)

- **Add-record forms, for a thumb and a keyboard.** Name first (it is about
  ninth for a vital), technical fields behind "More details", a number pad for
  numbers, no reference range on social history, and return to that record's
  list after saving.
- **Make "needs attention" lead somewhere.** Alerts says "all caught up" while
  Health maintenance lists overdue items. "7 need attention" on Results should
  be a filter. "Needs review" on Medications should say what to review.
- **Give empty pages the same three ways to start** everywhere: connect, import,
  add by hand. Timeline and Labs offer only a portal.
- **No dead ends.** Goals, referrals, care plans, procedures and providers should
  open like conditions do.
- **Two page widths, lined up with the title,** instead of four centred ones.
- **Trackers need Edit**, not only Delete.

## Found while fixing

- **A lab's history showed today's value on every past date.** On Summary and in
  an opened report, "Show as a list" printed the newest result beside each date.
  The graph was right. Fixed. `ObservationResultRow.tsx`
- **"Bookmarked Labs" listed readings nobody had bookmarked**: every typed one.
  Fixed. `SummaryTab.tsx`
- **A clinical document's Problems table also appeared under Encounters.** Fixed.
  `parseCCDA.tsx`
- The timeline's side list filed undated records under 1970. Fixed.

## What is left

- **Medications are still not checked against allergies.** The page now says so.
  A real check needs a drug-to-allergen source and is a separate piece of work.
- **Arabic:** values, doses and record names no longer scramble, but some
  sentences, search hints and dates are still in English.
- **Printing** a list prints all of it. Charts keep their on-screen size.
- The first tap on Save (5) was checked with a simulated keyboard only.

## Leave alone

Lab detail, the Records hub and add picker, the allergy strip on Medications, the
dental overview and tooth chart, the delete confirmation, tracker Undo, keyboard
use of the command palette, and 200% zoom.

## Not covered

Real phones, screen readers, live portal sign-in and sync, switching between two
people, and slow or failing networks.
