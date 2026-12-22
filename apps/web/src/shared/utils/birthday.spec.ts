import { ageInYears, birthDay } from './birthday';
import { dayToTimestamp } from './localDate';

describe('birthDay', () => {
  it('keeps a plain day as it is', () => {
    expect(birthDay('2012-02-23')).toBe('2012-02-23');
  });

  // Local midnight on 23 Feb, as the old form stored it from each zone.
  it.each([
    ['Honolulu', '2012-02-23T10:00:00.000Z'],
    ['Vancouver', '2012-02-23T08:00:00.000Z'],
    ['Toronto', '2012-02-23T05:00:00.000Z'],
    ['London', '2012-02-23T00:00:00.000Z'],
    ['Paris', '2012-02-22T23:00:00.000Z'],
    ['Delhi', '2012-02-22T18:30:00.000Z'],
    ['Tokyo', '2012-02-22T15:00:00.000Z'],
    ['Auckland', '2012-02-22T11:00:00.000Z'],
  ])('recovers the day entered in %s', (_zone, stored) => {
    expect(birthDay(stored)).toBe('2012-02-23');
  });

  it('has nothing to say about a missing or unreadable date', () => {
    expect(birthDay(undefined)).toBeUndefined();
    expect(birthDay('soon')).toBeUndefined();
  });
});

describe('ageInYears', () => {
  it('turns over on the birthday, not the day before', () => {
    expect(ageInYears('2012-02-23', new Date(2026, 1, 22))).toBe(13);
    expect(ageInYears('2012-02-23', new Date(2026, 1, 23))).toBe(14);
  });
});

describe('dayToTimestamp', () => {
  it.each(['Pacific/Honolulu', 'America/Vancouver', 'Pacific/Auckland'])(
    'is still the same day in %s',
    (timeZone) => {
      const shown = new Intl.DateTimeFormat('en-CA', { timeZone }).format(
        new Date(dayToTimestamp('2026-01-15')),
      );
      expect(shown).toBe('2026-01-15');
    },
  );
});
