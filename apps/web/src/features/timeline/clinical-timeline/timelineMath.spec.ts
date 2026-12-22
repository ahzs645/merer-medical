import { calendarTicks, DAY_MS, laneItems, nearestItem } from './timelineMath';
import type { TimelineLane } from './types';

const at = (y: number, m: number, d: number) => new Date(y, m - 1, d).getTime();

describe('calendarTicks', () => {
  it('puts year labels on 1 January', () => {
    const ticks = calendarTicks([at(2011, 5, 3), at(2026, 9, 1)], 6);
    expect(ticks.length).toBeGreaterThan(1);
    for (const tick of ticks) {
      const date = new Date(tick);
      expect([date.getMonth(), date.getDate()]).toEqual([0, 1]);
    }
  });

  it('puts month labels on the 1st and never exceeds what fits', () => {
    const ticks = calendarTicks([at(2025, 11, 20), at(2026, 12, 2)], 4);
    expect(ticks.length).toBeLessThanOrEqual(5);
    expect(ticks.every((tick) => new Date(tick).getDate() === 1)).toBe(true);
  });

  it('puts day labels at midnight, and copes with a single moment', () => {
    const from = at(2026, 3, 2) + 5 * 3600_000;
    for (const tick of calendarTicks([from, from + 20 * DAY_MS], 6)) {
      expect(new Date(tick).getHours()).toBe(0);
    }
    expect(calendarTicks([from, from], 6)).toEqual([from]);
  });
});

describe('nearestItem', () => {
  const lane: TimelineLane = {
    id: 'l',
    title: 'Glucose',
    kind: 'series',
    category: 'labs',
    series: [
      { t: at(2026, 1, 1), value: 5, display: '5 mmol/L' },
      { t: at(2026, 2, 1), value: 9, display: '9 mmol/L', abnormal: true },
    ],
    missingDates: [at(2026, 1, 10)],
  };

  it('finds the result under the pointer with its own date', () => {
    const item = nearestItem(laneItems(lane), at(2026, 1, 28), 7 * DAY_MS);
    expect(item).toMatchObject({ t: at(2026, 2, 1), value: '9 mmol/L' });
  });

  it('claims nothing where nothing was recorded', () => {
    expect(
      nearestItem(laneItems(lane), at(2026, 1, 20), 5 * DAY_MS),
    ).toBeUndefined();
  });

  it('counts anywhere along a bar as on it', () => {
    const items = [{ t: at(2020, 1, 1), end: at(2026, 1, 1), label: 'Asthma' }];
    expect(nearestItem(items, at(2023, 1, 1), DAY_MS)?.label).toBe('Asthma');
  });
});
