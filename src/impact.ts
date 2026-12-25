import { scheduleDay } from "./engine.ts";
import { datesIn, fmt, ruleLabel } from "./model.ts";
import type { State } from "./model.ts";

export function changedDates<T extends string>(
  before: Record<string, T>,
  after: Record<string, T>,
) {
  const dates = new Set<string>();
  for (const k of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (before[k] !== after[k]) dates.add(k.slice(0, 10));
  }
  return [...dates].sort();
}

// Daily comparisons avoid hiding a new gap behind another resolved on the same date.
export function impact(s: State, next: State, kind: string, month: string) {
  const dates =
    kind === "absence"
      ? changedDates(s.leave, next.leave)
      : kind === "holiday"
        ? changedDates(s.holidays, next.holidays)
        : datesIn(month);
  const opened: string[] = [],
    resolved: string[] = [],
    reassigned: string[] = [];
  for (const date of dates) {
    const before = scheduleDay(s, date);
    const after = scheduleDay(next, date);
    const key = (d: typeof before) =>
      new Map(
        d.issues
          .filter((i) => i.kind !== "preference")
          .map((i) => [
            i.kind + "/" + (i.pin ?? i.seat?.id),
            fmt(date, { day: "numeric", month: "short", year: "numeric" }) +
              " · " +
              (i.seat?.rule.shift ?? "") +
              " · " +
              i.title,
          ]),
      );
    const old = key(before),
      current = key(after);
    for (const [k, v] of current) if (!old.has(k)) opened.push(v);
    for (const [k, v] of old) if (!current.has(k)) resolved.push(v);
    const original = new Map(before.seats.map((x) => [x.id, x.worker]));
    for (const seat of after.seats) {
      const prior = original.get(seat.id);
      if (prior && seat.worker && prior.id !== seat.worker.id) {
        reassigned.push(
          fmt(date) +
            " · " +
            seat.rule.shift +
            " · " +
            ruleLabel(next, seat.rule) +
            " · " +
            seat.worker.name +
            " replaces " +
            prior.name,
        );
      }
    }
  }
  return { opened, resolved, reassigned, dates };
}
