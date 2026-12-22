import { readFileSync } from 'fs';
import { join } from 'path';

import { type AllergyToCheck, checkAllergies } from './checkAllergies';
import { type DrugAllergyData, normalizeDrugText } from './drugAllergyData';
import { FAMILY_NAMES } from './familyNames';

const data: DrugAllergyData = JSON.parse(
  readFileSync(
    join(__dirname, '../../../assets/drug-allergy/drug-allergy.json'),
    'utf8',
  ),
);

const allergy = (name: string): AllergyToCheck => ({
  id: name,
  name,
  names: [name],
});
const check = (allergies: string[], medications: string[]) =>
  checkAllergies(
    allergies.map(allergy),
    medications.map((name) => ({ id: name, name, names: [name] })),
    data,
  );
/** "family:amoxicillin", or undefined when nothing came up. */
const match = (from: string, medication: string) => {
  const [finding] = check([from], [medication]).findings;
  return finding && `${finding.matches[0].kind}:${finding.matches[0].drug}`;
};

describe('checkAllergies, on the data that ships', () => {
  it.each([
    // The drug itself, by any of its names
    ['Penicillin V', 'Penicillin VK 500 MG tablet', 'same:penicillin V'],
    ['Aspirin', 'ASA 81 mg EC tablet', 'same:aspirin'],
    ['Codeine', 'TYLENOL WITH CODEINE NO. 3', 'same:codeine'],
    ['Acetaminophen', 'Percocet 5-325', 'same:acetaminophen'],
    [
      'Bactrim',
      'sulfamethoxazole-trimethoprim 800-160 mg',
      'same:sulfamethoxazole',
    ],
    ['Paracetamol', 'Tylenol Extra Strength', 'same:acetaminophen'],
    // The family, named on the allergy record
    ['PENICILLINS', 'Amoxicillin 500 MG Oral Capsule', 'family:amoxicillin'],
    ['PCN', 'Augmentin 875 mg', 'family:amoxicillin'],
    ['Penicillin', 'CLAVULIN 875', 'family:amoxicillin'],
    ['Sulfa drugs', 'Septra DS', 'family:sulfamethoxazole'],
    [
      'Sulfa (Sulfonamide Antibiotics)',
      'Bactrim DS',
      'family:sulfamethoxazole',
    ],
    ['NSAIDs', 'Naproxen 220 mg', 'family:naproxen'],
    ['Statins', 'Lipitor 20 mg', 'family:atorvastatin'],
    // The family, through one of its members
    ['Amoxicillin', 'ampicillin 250 mg', 'family:ampicillin'],
    ['Ibuprofen', 'Aspirin 81 mg', 'family:aspirin'],
    ['Local anesthetics', 'Xylocaine 2%', 'family:lidocaine'],
    ['Insulin', 'Lantus SoloStar', 'family:insulin glargine'],
    ['Aspirin', 'Pepto-Bismol', 'family:bismuth subsalicylate'],
    ['Codeine', 'Morphine sulfate ER 15 mg', 'family:morphine'],
    ['Lisinopril', 'Ramipril 5 mg', 'family:ramipril'],
    // Another family whose label brings this allergy up
    ['Penicillin G', 'Cephalexin 500 mg', 'related:cephalexin'],
    ['Keflex', 'Amoxil 500', 'related:amoxicillin'],
    ['Sulfa', 'hydroCHLOROthiazide 25 mg', 'related:hydrochlorothiazide'],
    ['Bactrim', 'Celebrex 200 mg', 'related:celecoxib'],
    ['Shellfish', 'Lovaza 1 g', 'related:omega-3 acid ethyl esters (USP)'],
    ['Peanut', 'Prometrium 100 mg', 'related:progesterone'],
    ['Milk protein', 'Advair Diskus 250-50', 'related:fluticasone'],
    ['Lisinopril', 'Entresto 24-26 mg', 'related:sacubitril'],
  ])('%s and %s', (from, medication, expected) => {
    expect(match(from, medication)).toBe(expected);
  });

  it.each([
    ['Penicillin', 'Azithromycin 250 mg'],
    ['Penicillin', 'Metformin 500 mg'],
    // The label only warns about the drug itself.
    ['Atorvastatin', 'Rosuvastatin 10 mg'],
    // The salt is not the medicine.
    ['Losartan potassium', 'Potassium chloride 20 mEq'],
    ['Potassium chloride', 'Losartan potassium 50 mg'],
    // Sulfa is not sulfate, sulfite or sulfur.
    ['Sulfa', 'Ferrous sulfate 325 mg'],
    ['Sulfites', 'Bactrim'],
    // Lactose is not milk protein, and is a filler this does not look at.
    ['Lactose', 'Advair Diskus 250-50'],
    // The inhaler that is not a dry powder has no milk protein.
    ['Milk protein', 'Advair HFA 115-21'],
    ['Milk protein', 'Fluticasone nasal spray'],
    ['Fish', 'Vitamin D 1000 units'],
    // Clavulanate and tazobactam are not penicillins.
    ['Penicillamine', 'Amoxicillin'],
  ])('%s and %s do not match', (from, medication) => {
    expect(match(from, medication)).toBeUndefined();
  });

  it('says when only some products with a name contain the drug', () => {
    const [finding] = check(['Aspirin'], ['Excedrin']).findings;
    expect(finding.matches[0]).toMatchObject({
      kind: 'same',
      drug: 'aspirin',
      drugVaries: true,
    });
    const [other] = check(['Excedrin'], ['Ibuprofen 200 mg']).findings;
    expect(other.matches[0]).toMatchObject({
      kind: 'family',
      drugVaries: false,
      allergyDrug: 'aspirin',
    });
  });

  it('keeps a brand with codeine apart from the one without', () => {
    expect(match('Codeine', 'Robaxacet-8')).toBe('same:codeine');
    expect(
      check(['Codeine'], ['Robaxacet']).findings[0].matches[0],
    ).toMatchObject({ drugVaries: true });
  });

  it('understands a medication written only as its family', () => {
    const [finding] = check(['Amoxicillin'], ['Penicillin 500 mg']).findings;
    expect(finding.matches[0]).toMatchObject({
      kind: 'family',
      family: 'penicillins',
      drug: undefined,
    });
  });

  it('gives one entry per medication and joins allergies with one reason', () => {
    const { findings } = check(
      ['PENICILLINS', 'PENICILLIN G', 'Clavulanic acid'],
      ['Amoxicillin-clavulanate 875-125', 'Amoxicillin-Clavulanate 875-125'],
    );
    expect(findings).toHaveLength(1);
    expect(
      findings[0].matches.map((m) => [m.kind, m.allergies.map((a) => a.name)]),
    ).toEqual([
      ['same', ['Clavulanic acid']],
      ['family', ['PENICILLINS', 'PENICILLIN G']],
    ]);
  });

  it('looks past a shared ingredient at the rest of a combination', () => {
    const [finding] = check(['Percocet'], ['Vicodin 5-300']).findings;
    expect(finding.matches.map((m) => [m.kind, m.drug])).toEqual([
      ['same', 'acetaminophen'],
      ['family', 'hydrocodone'],
    ]);
  });

  it('puts the most direct match first', () => {
    const { findings } = check(
      ['Penicillin', 'Naproxen'],
      ['Cephalexin 500 mg', 'Amoxicillin 500 mg', 'Aleve'],
    );
    expect(findings.map((f) => f.matches[0].kind)).toEqual([
      'same',
      'family',
      'related',
    ]);
  });

  it('lists what it could not look at', () => {
    expect(
      check(
        ['LATEX', 'STRAWBERRY EXTRACT', 'Penicillin', 'بنسلين'],
        ['Metformin', 'Grandma’s tonic'],
      ),
    ).toMatchObject({
      findings: [],
      allergiesChecked: ['Penicillin'],
      allergiesNotChecked: ['LATEX', 'STRAWBERRY EXTRACT', 'بنسلين'],
      medicationsChecked: ['Metformin'],
      medicationsNotChecked: ['Grandma’s tonic'],
    });
  });
});

describe('the data that ships', () => {
  it('spells every name the way the app looks it up', () => {
    const keys = [data.names, data.varies, data.terms].flatMap(Object.keys);
    expect(keys.filter((key) => normalizeDrugText(key) !== key)).toEqual([]);
    expect(keys.length).toBeGreaterThan(15000);
  });

  it('has a name on screen for every family', () => {
    expect(data.families.map(({ id }) => id).sort()).toEqual(
      Object.keys(FAMILY_NAMES).sort(),
    );
  });

  it('only points at drugs, families, substances and labels that exist', () => {
    const drugs = [
      ...Object.values(data.names).flat(),
      ...Object.values(data.varies).flat(),
      ...data.families.flatMap(({ members }) => members),
      ...data.related.flatMap(({ from, to }) => [from.drug, to.drug]),
    ].filter((drug): drug is number => drug !== undefined);
    expect(drugs.every((drug) => Boolean(data.drugs[drug]))).toBe(true);

    const ids = new Set([
      ...data.families.map(({ id }) => id),
      ...Object.values(data.terms).flat(),
    ]);
    data.related.forEach(({ from, to, label }) => {
      [from.family, from.substance, to.family].forEach(
        (id) => id && expect(ids).toContain(id),
      );
      expect(data.labels[label].quote).not.toBe('');
      expect(data.labels[label].setId).toMatch(/^[0-9a-f-]{36}$/);
    });
  });
});
