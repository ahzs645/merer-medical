import { evaluateReminder, MAINTENANCE_RULES } from './rules';

const now = new Date('2026-12-22T12:00:00');
const rule = (id: string) => {
  const found = MAINTENANCE_RULES.find((entry) => entry.id === id);
  if (!found) throw new Error(id);
  return found;
};

describe('evaluateReminder for a vaccine series', () => {
  it('does not call one dose of a series complete', () => {
    for (const id of ['hpv', 'hepb', 'meningococcal']) {
      const reminder = evaluateReminder(
        rule(id),
        { lastDate: '2025-03-01', doseCount: 1, ageAtFirstDose: 12 },
        now,
      );
      expect(reminder.status).toBe('due');
      expect(reminder.summary).toMatch(/^1 of [23] doses recorded/);
    }
  });

  it('counts by the age the series was started', () => {
    const status = (id: string, doseCount: number, ageAtFirstDose: number) =>
      evaluateReminder(
        rule(id),
        { lastDate: '2025-03-01', doseCount, ageAtFirstDose },
        now,
      ).status;
    expect(status('hpv', 2, 12)).toBe('complete');
    expect(status('hpv', 2, 16)).toBe('due');
    expect(status('hpv', 3, 16)).toBe('complete');
    expect(status('meningococcal', 1, 17)).toBe('complete');
    expect(status('hepb', 3, 0)).toBe('complete');
  });
});
