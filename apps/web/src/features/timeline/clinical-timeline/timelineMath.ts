import type { TimelineLane } from './types';

export const DAY_MS = 86_400_000;

/** One thing in a lane that can be pointed at, tapped or stepped to. */
export interface LaneItem {
  t: number;
  end: number;
  label: string;
  value?: string;
  range?: string;
  abnormal?: boolean;
  amended?: boolean;
  missing?: boolean;
  ongoing?: boolean;
  detail?: string;
  rowIndex?: number;
}

/** Everything in a lane, oldest first. */
export function laneItems(lane: TimelineLane): LaneItem[] {
  const items: LaneItem[] = [
    ...(lane.series || []).map((point) => ({
      t: point.t,
      end: point.t,
      label: lane.title,
      value: point.display,
      range: point.range,
      abnormal: point.abnormal,
      amended: point.amended,
    })),
    ...(lane.missingDates || []).map((t) => ({
      t,
      end: t,
      label: lane.title,
      missing: true,
    })),
    ...(lane.durations || []).map((item) => ({
      t: item.start,
      end: Math.max(item.end, item.start),
      label: item.label,
      ongoing: item.ongoing,
      detail: item.detail,
      rowIndex: item.rowIndex,
    })),
    ...(lane.markers || []).map((marker) => ({
      t: marker.t,
      end: marker.t,
      label: marker.label,
      detail: marker.detail,
    })),
  ];
  return items.sort((a, b) => a.t - b.t);
}

/** The item closest to `t`, if one is within `reach`. A bar counts its length. */
export function nearestItem(
  items: LaneItem[],
  t: number,
  reach: number,
): LaneItem | undefined {
  const distance = (item: LaneItem) =>
    t < item.t ? item.t - t : t > item.end ? t - item.end : 0;
  let best: LaneItem | undefined;
  for (const item of items) {
    if (distance(item) > reach) continue;
    if (!best || distance(item) < distance(best)) best = item;
  }
  return best;
}

const MONTH_STEPS = [1, 2, 3, 6];
const YEAR_STEPS = [1, 2, 5, 10, 20, 50];

/**
 * Axis marks on dates people use: 1 January, the 1st of a month, midnight.
 * Evenly divided, a mark labelled "2021" could stand at August 2021, so a
 * result to its left looked as if it came from the year before.
 */
export function calendarTicks(
  [from, to]: [number, number],
  count: number,
): number[] {
  if (to <= from) return [from];
  const days = (to - from) / DAY_MS;
  const start = new Date(from);
  const next = (() => {
    if (days > 730) {
      const step =
        YEAR_STEPS.find((years) => days / (years * 365.25) <= count) ?? 100;
      const first = Math.floor(start.getFullYear() / step) * step;
      return (i: number) => new Date(first + i * step, 0, 1).getTime();
    }
    if (days > 90) {
      const step =
        MONTH_STEPS.find((months) => days / (months * 30.44) <= count) ?? 6;
      const first = Math.floor(start.getMonth() / step) * step;
      return (i: number) =>
        new Date(start.getFullYear(), first + i * step, 1).getTime();
    }
    const step = Math.max(1, Math.ceil(days / count));
    return (i: number) =>
      new Date(
        start.getFullYear(),
        start.getMonth(),
        start.getDate() + i * step,
      ).getTime();
  })();

  const ticks: number[] = [];
  for (let i = 0; next(i) <= to; i++) {
    if (next(i) >= from) ticks.push(next(i));
  }
  return ticks.length > 0 ? ticks : [from];
}
