import { forecastImmunizations } from '@mere/immunization-forecast';

import { classifyVaccine, forecastVaccineNames } from './vaccineClassification';

const cvx = (code: string) => [{ system: 'http://hl7.org/fhir/sid/cvx', code }];

describe('classifyVaccine', () => {
  it.each([
    ['Haemophilus influenzae type b (Hib)', ['hib']],
    ['H. influenzae type b', ['hib']],
    ['Influenza, seasonal, injectable', ['influenza']],
    ['Flu shot', ['influenza']],
    ['Influenza H1N1 2009', ['other:influenza h1n1 2009']],
    ['DTaP', ['dtap']],
    ['Tdap', ['tdap-td']],
    ['Diphtheria, tetanus and acellular pertussis', ['dtap']],
    ['Tetanus, reduced diphtheria and acellular pertussis', ['tdap-td']],
    ['IPV', ['polio']],
    ['HepB', ['hepatitis-b']],
    ['Hep A', ['hepatitis-a']],
    ['Hepatitis A and B', ['hepatitis-b', 'hepatitis-a']],
    ['Varivax', ['varicella']],
    ['Varicella-zoster (Shingrix)', ['zoster']],
    ['MenACWY', ['meningococcal']],
    ['Meningococcal B (Bexsero)', ['meningococcal-b']],
    ['DTP-Hib-Hep B', ['dtap', 'hib', 'hepatitis-b']],
    ['Rotavirus', ['rotavirus']],
    ['Cholera', ['cholera']],
    ['Acme Ltd vaccine', ['other:acme ltd vaccine']],
  ])('files %s under %j', (name, expected) => {
    expect(classifyVaccine({ name })).toEqual(expected);
  });

  it('believes the CVX code over the wording', () => {
    expect(
      classifyVaccine({ name: 'Influenza-like', codings: cvx('48') }),
    ).toEqual(['hib']);
    expect(classifyVaccine({ name: 'Vaxelis', codings: cvx('146') })).toEqual([
      'dtap',
      'polio',
      'hib',
      'hepatitis-b',
    ]);
  });

  it('does not let a Hib dose satisfy the flu forecast', () => {
    const forecast = (name: string) =>
      forecastImmunizations({
        country: 'CA',
        now: new Date('2026-12-22'),
        immunizations: forecastVaccineNames(classifyVaccine({ name })).map(
          (vaccineName) => ({ vaccineName, date: '2026-10-01' }),
        ),
      }).recommendations.find((r) => r.rule.vaccineGroup === 'influenza')
        ?.status;
    expect(forecast('Haemophilus influenzae type b (Hib)')).toBe('due');
    expect(forecast('Influenza, seasonal')).toBe('complete');
  });
});
