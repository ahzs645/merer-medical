import { allergyWithdrawal, isAllergyNegation } from './allergyNegation';

describe('allergies that no longer stand', () => {
  it.each([
    ['DSTU2 refuted', { status: 'refuted' }, 'ruled out'],
    [
      'R4 refuted',
      { verificationStatus: { coding: [{ code: 'refuted' }] } },
      'ruled out',
    ],
    [
      'R4 mistake',
      { verificationStatus: { coding: [{ code: 'entered-in-error' }] } },
      'entered in error',
    ],
    ['confirmed', { status: 'confirmed' }, undefined],
    ['resolved', { status: 'resolved' }, undefined],
  ])('%s', (_name, resource, expected) => {
    expect(allergyWithdrawal(resource)).toBe(expected);
    expect(isAllergyNegation(resource, 'Penicillin')).toBe(Boolean(expected));
  });
});
