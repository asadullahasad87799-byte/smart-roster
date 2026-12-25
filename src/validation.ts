import { calendars, leaveTypes, shifts } from "./model.ts";
import type { State, Named } from "./model.ts";
const dictionary = (v: unknown) =>
  !!v && typeof v === "object" && !Array.isArray(v);
const bounded = (v: number, min: number, max: number) =>
  Number.isInteger(v) && v >= min && v <= max;
const month = (m: string) => /^20\d\d-(0[1-9]|1[0-2])$/.test(m);
const date = (d: string) =>
  d.length === 10 &&
  month(d.slice(0, 7)) &&
  Number.isFinite(Date.parse(d)) &&
  new Date(d).toISOString().slice(0, 10) === d;
const ids = (list: Named[]) => new Set(list.map((item) => item.id));
const id = (v: string) =>
  typeof v === "string" && /^[a-zA-Z0-9_-]{1,80}$/.test(v);
const label = (v: string) =>
  typeof v === "string" && v.trim().length > 0 && v.length <= 60;
// Fail closed on invalid shapes, missing foreign keys and impossible demand.
export function validWorkspace(s: State) {
  try {
    const lists = [s.employees, s.brands, s.processes, s.pods];
    if (
      !lists.every(
        (l) =>
          Array.isArray(l) &&
          l.every((v) => id(v.id) && label(v.name)) &&
          ids(l).size === l.length,
      )
    )
      return false;
    const staff = ids(s.employees),
      brands = ids(s.brands),
      processes = ids(s.processes),
      pods = ids(s.pods);
    if (
      !s.pods.every((p) =>
        s.employees.some((e) => e.id === p.lead && e.pod === p.id),
      )
    )
      return false;
    if (
      !s.employees.every(
        (e) =>
          pods.has(e.pod) &&
          bounded(e.off, 0, 6) &&
          bounded(e.prefer, -1, 6) &&
          ["Both", ...shifts].includes(e.shift) &&
          Array.isArray(e.skills) &&
          e.skills.every((k) => processes.has(k)),
      )
    )
      return false;
    const seen = new Set(),
      combinations = new Set();
    for (const r of s.rules) {
      const combination = [r.brand, r.process, r.shift].join("/");
      if (
        !id(r.id) ||
        seen.has(r.id) ||
        combinations.has(combination) ||
        !brands.has(r.brand) ||
        !processes.has(r.process) ||
        !Object.hasOwn(calendars, r.calendar) ||
        !shifts.includes(r.shift) ||
        !bounded(r.min, 1, 100)
      )
        return false;
      seen.add(r.id);
      combinations.add(combination);
      if (
        !Array.isArray(r.primary) ||
        !Array.isArray(r.backups) ||
        ![...r.primary, ...r.backups].every((i) => staff.has(i)) ||
        !dictionary(r.byDay) ||
        !Object.entries(r.byDay).every(
          ([day, n]) => /^[0-6]$/.test(day) && bounded(n, 0, 100),
        ) ||
        !dictionary(r.dates) ||
        !Object.entries(r.dates).every(
          ([d, n]) => date(d) && bounded(n, 0, 100),
        )
      )
        return false;
    }
    if (
      s.approvedRows !== undefined &&
      (!dictionary(s.approvedRows) ||
        !Object.entries(s.approvedRows).every(
          ([m, rows]) =>
            month(m) &&
            dictionary(rows) &&
            Object.values(rows).every(
              (row) =>
                Array.isArray(row) &&
                row.length === 8 &&
                row.every((v) => typeof v === "string"),
            ),
        ))
    )
      return false;
    return (
      Array.isArray(s.rules) &&
      Array.isArray(s.log) &&
      s.log.every((v) => typeof v === "string") &&
      [s.generated, s.finalized].every(
        (arr) =>
          Array.isArray(arr) &&
          arr.every(month) &&
          new Set(arr).size === arr.length,
      ) &&
      dictionary(s.holidays) &&
      Object.entries(s.holidays).every(([d, v]) => date(d) && label(v)) &&
      dictionary(s.leave) &&
      Object.entries(s.leave).every(
        ([k, v]) =>
          date(k.slice(0, 10)) &&
          k[10] === "/" &&
          staff.has(k.slice(11)) &&
          Object.hasOwn(leaveTypes, v),
      ) &&
      dictionary(s.pins) &&
      Object.entries(s.pins).every(
        ([k, e]) =>
          date(k.slice(0, 10)) &&
          k[10] === "/" &&
          k.split("/").length === 3 &&
          seen.has(k.split("/")[1]) &&
          /^\d+$/.test(k.split("/")[2]) &&
          staff.has(e),
      )
    );
  } catch {
    return false;
  }
}
