export type Id = string;
export type Shift = "AM" | "PM";
export const shifts: Shift[] = ["AM", "PM"];
export const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const calendars = {
  always: "Every day, including holidays",
  daily: "Daily except holidays",
  standard: "Closed Sundays & holidays",
};
export const leaveTypes = {
  PL: "Planned leave",
  CO: "Comp-off",
  NA: "Unavailable",
  OFF: "Weekly off",
  WORK: "Available (override off)",
};
export type Leave = keyof typeof leaveTypes;
export type Named = { id: Id; name: string };
export type Employee = Named & {
  pod: Id;
  off: number;
  prefer: number;
  skills: Id[];
  shift: "Both" | Shift;
};
export type Pod = Named & { lead: Id };
export type Rule = {
  id: Id;
  brand: Id;
  process: Id;
  shift: Shift;
  calendar: keyof typeof calendars;
  min: number;
  byDay: Record<number, number>;
  dates: Record<string, number>;
  primary: Id[];
  backups: Id[];
};
// The last accepted employee-day rows are kept independently of the editable draft.
export type ApprovedRows = Record<string, string[]>;
export type State = {
  employees: Employee[];
  pods: Pod[];
  brands: Named[];
  processes: Named[];
  rules: Rule[];
  holidays: Record<string, string>;
  leave: Record<string, Leave>;
  pins: Record<string, Id>;
  finalized: string[];
  approvedRows?: Record<string, ApprovedRows>;
  generated: string[];
  log: string[];
};
export const key = (date: string, id: Id) => date + "/" + id;
export const slotKey = (date: string, rule: Id, seat: number) =>
  key(date, rule) + "/" + seat;
export const weekday = (date: string) =>
  new Date(date + "T12:00:00Z").getUTCDay();
const formats = new Map<string, Intl.DateTimeFormat>();
export function fmt(
  date: string,
  format: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" },
) {
  const k = JSON.stringify(format);
  let formatter = formats.get(k);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-GB", {
      ...format,
      timeZone: "UTC",
    });
    formats.set(k, formatter);
  }
  return formatter.format(
    new Date((date.length === 7 ? date + "-01" : date) + "T12:00:00Z"),
  );
}
export const monthLabel = (month: string) =>
  fmt(month, { month: "long", year: "numeric" });
export function datesIn(month: string) {
  const [year, num] = month.split("-").map(Number);
  const days = new Date(Date.UTC(year, num, 0)).getUTCDate();
  return Array.from(
    { length: days },
    (_, i) => month + "-" + String(i + 1).padStart(2, "0"),
  );
}
export function nextMonth(month: string, delta: number) {
  const [year, num] = month.split("-").map(Number);
  return new Date(Date.UTC(year, num - 1 + delta, 1)).toISOString().slice(0, 7);
}
export function name(list: Named[], id: Id) {
  return list.find((i) => i.id === id)?.name || "Unassigned";
}
export function required(rule: Rule, date: string, holiday: boolean) {
  if (date in rule.dates) return rule.dates[date];
  const day = weekday(date);
  if (rule.calendar !== "always" && holiday) return 0;
  if (rule.calendar === "standard" && day === 0) return 0;
  return rule.byDay[day] ?? rule.min;
}
export function dayOff(state: State, employee: Employee, date: string) {
  const status = state.leave[key(date, employee.id)];
  if (status === "WORK") return null;
  return status || (weekday(date) === employee.off ? "OFF" : null);
}
export const ruleLabel = (s: State, r: Rule) =>
  name(s.brands, r.brand) + " · " + name(s.processes, r.process);
export const shortShift = (shift: Shift) =>
  shift === "AM" ? "10 am – 2 pm" : "3 pm – 7 pm";
export function eligible(e: Employee, r: Rule) {
  return (
    (e.shift === "Both" || e.shift === r.shift) && e.skills.includes(r.process)
  );
}
export function changeLeave(
  s: State,
  person: string,
  from: string,
  to: string,
  value: Leave | "",
) {
  const cursor = new Date(from + "T12:00:00Z");
  for (
    let d = from;
    d <= to;
    cursor.setUTCDate(cursor.getUTCDate() + 1),
      d = cursor.toISOString().slice(0, 10)
  ) {
    if (value) s.leave[key(d, person)] = value;
    else delete s.leave[key(d, person)];
  }
}
