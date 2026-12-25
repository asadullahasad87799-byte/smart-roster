import {
  dayOff,
  key,
  eligible,
  leaveTypes,
  name,
  required,
  ruleLabel,
  shifts,
  slotKey,
  weekday,
  datesIn,
} from "./model.ts";
import type { State, Rule, Employee, Shift, ApprovedRows } from "./model.ts";

export type Seat = {
  id: string;
  date: string;
  rule: Rule;
  worker?: Employee;
  pinned?: boolean;
  error?: string;
};
export type Issue = {
  kind: "gap" | "manual" | "preference";
  date: string;
  title: string;
  reason: string;
  seat?: Seat;
  person?: Employee;
  pin?: string;
};
export type Day = {
  date: string;
  seats: Seat[];
  jobs: Map<string, Seat[]>;
  issues: Issue[];
};
export type Plan = ReturnType<typeof generate>;

type Edge = { to: number; reverse: number; cost: number; open: boolean };

// A unit-capacity residual graph. Reverse edges allow a previous assignment
// to move when that is the only way to cover a later seat.
function match(seats: Seat[], staff: Employee[], day: number) {
  const source = seats.length + staff.length,
    sink = source + 1;
  const graph: Edge[][] = Array.from({ length: sink + 1 }, () => []);
  function connect(a: number, b: number, cost: number) {
    const edge = { to: b, reverse: graph[b].length, cost, open: true };
    graph[b].push({
      to: a,
      reverse: graph[a].length,
      cost: -cost,
      open: false,
    });
    graph[a].push(edge);
    return edge;
  }
  const choices: { seat: Seat; person: Employee; edge: Edge }[] = [];
  staff.forEach((_, j) => connect(seats.length + j, sink, 0));
  seats.forEach((seat, i) => {
    connect(source, i, 0);
    staff.forEach((person, j) => {
      const primary = seat.rule.primary.includes(person.id);
      if (!primary && !seat.rule.backups.includes(person.id)) return;
      if (!eligible(person, seat.rule)) return;
      // A preference outweighs every possible backup penalty for this shift.
      const cost =
        (person.prefer === day ? staff.length + 1 : 0) + (primary ? 0 : 1);
      choices.push({ seat, person, edge: connect(i, seats.length + j, cost) });
    });
  });
  while (true) {
    const dist = Array(graph.length).fill(Infinity);
    const prev: { node: number; edge: Edge }[] = [];
    const queue = [source],
      queued = new Set(queue);
    dist[source] = 0;
    for (let i = 0; i < queue.length; i++) {
      const node = queue[i];
      queued.delete(node);
      for (const edge of graph[node]) {
        if (!edge.open || dist[edge.to] <= dist[node] + edge.cost) continue;
        dist[edge.to] = dist[node] + edge.cost;
        prev[edge.to] = { node, edge };
        if (!queued.has(edge.to)) {
          queue.push(edge.to);
          queued.add(edge.to);
        }
      }
    }
    if (!prev[sink]) break;
    for (let node = sink; node !== source;) {
      const step = prev[node];
      step.edge.open = false;
      graph[node][step.edge.reverse].open = true;
      node = step.node;
    }
  }
  for (const { seat, person, edge } of choices)
    if (!edge.open) seat.worker = person;
}

export function unavailable(
  s: State,
  e: Employee,
  date: string,
  r: Rule,
  jobs: Map<string, Seat[]>,
  except?: string,
) {
  const off = dayOff(s, e, date);
  if (off) return leaveTypes[off];
  if (e.shift !== "Both" && e.shift !== r.shift)
    return "Outside shift availability";
  if (!e.skills.includes(r.process)) return "Missing process skill";
  const busy = jobs
    .get(e.id)
    ?.find((j) => j.rule.shift === r.shift && j.id !== except);
  if (busy) return "Already covering " + ruleLabel(s, busy.rule);
  return "";
}

export function scheduleDay(s: State, date: string): Day {
  const seats: Seat[] = [],
    issues: Issue[] = [],
    jobs = new Map<string, Seat[]>();
  const day = weekday(date);
  const add = (seat: Seat, e: Employee) =>
    jobs.set(e.id, [...(jobs.get(e.id) ?? []), seat]);
  for (const rule of s.rules) {
    const n = required(rule, date, !!s.holidays[date]);
    for (let i = 0; i < n; i++)
      seats.push({ id: slotKey(date, rule.id, i), date, rule });
  }
  // A manager can approve a qualified substitute for just one seat.
  // Recheck saved decisions after every edit. A stale override never counts.
  for (const [id, person] of Object.entries(s.pins)) {
    if (!id.startsWith(date + "/")) continue;
    const seat = seats.find((a) => a.id === id);
    const e = s.employees.find((p) => p.id === person);
    const error = !seat
      ? "This coverage slot no longer exists"
      : !e
        ? "Employee removed"
        : unavailable(s, e, date, seat.rule, jobs);
    if (error || !e || !seat) {
      if (seat) seat.error = error;
      issues.push({
        kind: "manual",
        date,
        pin: id,
        seat,
        person: e,
        title: "Invalid override · " + (e?.name ?? "Removed employee"),
        reason:
          error +
          (seat
            ? " · " + ruleLabel(s, seat.rule) + " (" + seat.rule.shift + ")"
            : "") +
          ". Clear the override to use automatic staffing.",
      });
      continue;
    }
    seat.worker = e;
    seat.pinned = true;
    add(seat, e);
  }
  for (const shift of shifts) {
    const vacant = seats.filter((x) => !x.worker && x.rule.shift === shift);
    const available = s.employees.filter(
      (e) =>
        !dayOff(s, e, date) &&
        !jobs.get(e.id)?.some((j) => j.rule.shift === shift),
    );
    match(vacant, available, day);
    for (const seat of vacant) if (seat.worker) add(seat, seat.worker);
  }
  for (const seat of seats.filter((x) => !x.worker)) {
    const r = seat.rule;
    const reasons = [...r.primary, ...r.backups].map((id) => {
      const e = s.employees.find((p) => p.id === id);
      return e
        ? e.name +
            " · " +
            (unavailable(s, e, date, r, jobs) || "No remaining capacity")
        : "Employee removed";
    });
    issues.push({
      kind: "gap",
      date,
      seat,
      title: ruleLabel(s, r),
      reason:
        reasons.join(". ") ||
        "No employee is assigned to this process. Add a primary or approve a substitute.",
    });
  }
  for (const e of s.employees)
    if (e.prefer === day && jobs.has(e.id))
      issues.push({
        kind: "preference",
        date,
        person: e,
        title: e.name + " prefers this day off",
        reason:
          "Scheduled for " +
          jobs
            .get(e.id)!
            .map((j) => ruleLabel(s, j.rule))
            .join(", ") +
          ". Coverage takes priority over a preference.",
      });
  return { date, seats, jobs, issues };
}

export function generate(s: State, month: string) {
  const days = datesIn(month).map((date) => scheduleDay(s, date));
  const issues = days.flatMap((d) => d.issues);
  const seats = days.flatMap((d) => d.seats);
  const gaps = seats.filter((x) => !x.worker).length;
  const hard = issues.filter((i) => i.kind !== "preference");
  const unconfigured = s.brands.filter(
    (b) => !s.rules.some((r) => r.brand === b.id),
  );
  return {
    unconfigured,
    days,
    issues,
    hard,
    gaps,
    total: seats.length,
    coverage: seats.length ? (100 * (seats.length - gaps)) / seats.length : 100,
    valid: hard.length === 0 && seats.length > 0 && !unconfigured.length,
  };
}

export function candidates(s: State, d: Day, seat: Seat) {
  function rank(e: Employee) {
    const r = seat.rule;
    return (
      (r.primary.includes(e.id) ? 0 : r.backups.includes(e.id) ? 1 : 2) +
      (e.prefer === weekday(d.date) ? 5 : 0) +
      (r.primary.some(
        (id) => s.employees.find((x) => x.id === id)?.pod === e.pod,
      )
        ? 0
        : 0.5)
    );
  }
  return s.employees
    .filter(
      (e) =>
        e.id !== seat.worker?.id &&
        !unavailable(s, e, d.date, seat.rule, d.jobs, seat.id),
    )
    .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
}

export function status(s: State, e: Employee, d: Day) {
  const off = dayOff(s, e, d.date);
  if (off) return off;
  const jobs = d.jobs.get(e.id) ?? [];
  if (jobs.length === 2) return "Day";
  if (jobs.length) return jobs[0].rule.shift;
  if (s.holidays[d.date]) return "PH";
  return "Free";
}
export const columns = [
  "Date",
  "Pod",
  "Employee",
  "Status",
  "AM",
  "PM",
  "Holiday",
  "Notes",
];
export function rosterRows(s: State, plan: Plan): ApprovedRows {
  const rows: ApprovedRows = {};
  for (const d of plan.days) {
    for (const e of s.employees) {
      const job = (shift: Shift) =>
        d.jobs.get(e.id)?.find((x) => x.rule.shift === shift);
      rows[key(d.date, e.id)] = [
        d.date,
        name(s.pods, e.pod),
        e.name,
        status(s, e, d),
        ...shifts.map((t) => {
          const j = job(t);
          return j ? ruleLabel(s, j.rule) + (j.pinned ? " (manual)" : "") : "";
        }),
        s.holidays[d.date] ?? "",
        d.issues
          .filter((i) => i.person?.id === e.id)
          .map((i) => i.title)
          .join(" | "),
      ];
    }
  }
  return rows;
}

export function csv(s: State, plan: Plan) {
  const roster = rosterRows(s, plan);
  const rows: string[][] = [];
  for (const d of plan.days) {
    for (const e of s.employees) rows.push(roster[key(d.date, e.id)]);
    for (const i of d.issues.filter((i) => i.kind !== "preference"))
      rows.push([
        d.date,
        "",
        "",
        i.kind === "gap" ? "GAP" : "INVALID",
        ...shifts.map((t) => (i.seat?.rule.shift === t ? i.title : "")),
        "",
        i.reason,
      ]);
  }

  for (const b of plan.unconfigured)
    rows.push([
      "",
      "",
      "",
      "MISSING RULE",
      "",
      "",
      "",
      b.name + " has no staffing rule",
    ]);
  return encodeCsv(rows);
}

export function encodeCsv(rows: string[][]) {
  const quote = (v: string) =>
    '"' + (/^[\s]*[=+@-]/.test(v) ? "'" : "") + v.replaceAll('"', '""') + '"';
  return [columns, ...rows].map((row) => row.map(quote).join(",")).join("\r\n");
}
