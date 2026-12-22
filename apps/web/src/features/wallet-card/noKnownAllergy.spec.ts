import { statesNoKnownAllergy } from '../../shared/utils/allergyNegation';

const coded = (code: string, extra = {}) => ({
  code: { coding: [{ code }] },
  ...extra,
});

describe('statesNoKnownAllergy', () => {
  it('speaks only for a record that states it, in that record’s scope', () => {
    expect(statesNoKnownAllergy(coded('716186003'), '')).toBe(
      'No known allergies',
    );
    expect(statesNoKnownAllergy(coded('429625007'), '')).toBe(
      'No known food allergies',
    );
    expect(statesNoKnownAllergy({}, 'NKA')).toBe('No known allergies');
    expect(statesNoKnownAllergy({}, 'No known drug allergies')).toBe(
      'No known drug allergies',
    );
  });

  it('stays silent when nobody asked, or the statement was withdrawn', () => {
    expect(statesNoKnownAllergy({}, 'Not on File')).toBeUndefined();
    expect(statesNoKnownAllergy(coded('1631000175102'), '')).toBeUndefined();
    expect(statesNoKnownAllergy(coded('787923006'), 'Unknown')).toBeUndefined();
    expect(
      statesNoKnownAllergy(
        coded('716186003', { verificationStatus: 'entered-in-error' }),
        '',
      ),
    ).toBeUndefined();
  });
});
