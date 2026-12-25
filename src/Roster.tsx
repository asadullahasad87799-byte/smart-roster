import { useState, useEffect, Fragment } from "react";
import {
  Users,
  Layers3,
  TriangleAlert,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChartNoAxesColumn,
  Grid2X2,
  CheckCircle2,
  Store,
  CalendarCheck2,
  ShieldCheck,
  SlidersHorizontal,
  X,
  CircleAlert,
  CalendarRange,
} from "lucide-react";
import { status } from "./engine.ts";
import type { Plan, Issue, Day } from "./engine.ts";
import {
  fmt,
  monthLabel,
  name,
  weekday,
  weekdays,
  nextMonth,
  ruleLabel,
} from "./model.ts";
import type { Employee, Rule } from "./model.ts";
import { Empty, Filter, Identity, SearchBox, colors } from "./ui.tsx";
import type { Common } from "./ui.tsx";

export const legend: Record<string, string> = {
  Day: "Full day",
  AM: "Morning",
  PM: "Afternoon",
  OFF: "Weekly off",
  PL: "Planned leave",
  CO: "Comp-off",
  PH: "Holiday",
  NA: "Unavailable",
  Free: "Standby",
};
export const today = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Kolkata",
}).format(new Date());
export type View = "Schedule" | "Coverage" | "Conflicts";
export type Scope = {
  query: string;
  pod: string;
  brand: string;
  process: string;
  employee: string;
};
export const all: Scope = {
  query: "",
  pod: "",
  brand: "",
  process: "",
  employee: "",
};
type Props = Common & {
  month: string;
  go: (m: string) => void;
  plan: Plan;
  view: View;
  setView: (v: View) => void;
  scope: Scope;
  setScope: (f: Scope) => void;
};

function pageSize() {
  return window.innerWidth < 540
    ? 4
    : window.innerWidth < 800
      ? 7
      : window.innerWidth < 1050
        ? 10
        : window.innerWidth < 1230
          ? 12
          : 14;
}

export default function Roster({
  s,
  open,
  plan,
  month,
  go,
  view,
  setView,
  scope,
  setScope,
}: Props) {
  const [size, setSize] = useState(pageSize);
  const [offset, position] = useState(0);
  const [folded, fold] = useState<string[]>([]);
  const [filters, toggle] = useState(false);
  useEffect(() => {
    const resize = () => setSize(pageSize());
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  useEffect(() => {
    position(0);
    fold([]);
  }, [month]);
  const start = Math.min(offset, Math.max(0, plan.days.length - size));
  const days = plan.days.slice(start, start + size);
  const prev = () =>
    position(Math.max(0, (Math.ceil(start / size) - 1) * size));
  const next = () =>
    position(
      Math.min(plan.days.length - size, (Math.floor(start / size) + 1) * size),
    );
  const { pod, query, brand, process, employee } = scope;
  function change(patch: Partial<Scope>) {
    setScope({ ...scope, ...patch });
    fold([]);
  }
  const applies = (r: Rule) =>
    (!brand || r.brand === brand) && (!process || r.process === process);
  const owns = (e: Employee, r: Rule) =>
    r.primary.includes(e.id) || r.backups.includes(e.id);
  const relevant = (e: Employee) =>
    (!pod || pod === e.pod) &&
    (!employee || employee === e.id) &&
    e.name.toLowerCase().includes(query.trim().toLowerCase());
  const manual = (e: Employee, r: Rule) =>
    plan.days.some((d) => d.jobs.get(e.id)?.some((j) => j.rule.id === r.id));
  const rules = s.rules.filter(
    (r) =>
      applies(r) &&
      (!(pod || query || employee) ||
        s.employees.some((e) => relevant(e) && (owns(e, r) || manual(e, r)))),
  );
  const people = s.employees.filter(
    (e) =>
      relevant(e) &&
      (!(brand || process) || rules.some((r) => owns(e, r) || manual(e, r))),
  );
  const issues = plan.issues.filter((i) => {
    if (i.kind === "preference")
      return (
        people.includes(i.person!) &&
        (!(brand || process) ||
          plan.days
            .find((d) => d.date === i.date)
            ?.jobs.get(i.person!.id)
            ?.some((j) => applies(j.rule)))
      );
    if (i.seat) return rules.includes(i.seat.rule);
    return (
      !Object.values(scope).some(Boolean) ||
      (!!i.person && people.includes(i.person))
    );
  });
  const hard = issues.filter((i) => i.kind !== "preference");
  const soft = issues.filter((i) => i.kind === "preference");
  const active = Object.values(scope).some(Boolean);
  const countOwners = s.brands.filter(
    (b) =>
      new Set(s.rules.filter((r) => r.brand === b.id).flatMap((r) => r.primary))
        .size === 1,
  ).length;
  const cards = [
    {
      label: "Employees",
      number: s.employees.length,
      sub: s.pods.length + " pods",
      icon: Users,
      tone: "violet",
    },
    {
      label: "Brands",
      number: s.brands.length,
      sub: countOwners + " single-owner",
      icon: Store,
      tone: "azure",
    },
    {
      label: "Shift coverage",
      number: plan.total
        ? (plan.gaps === 0 ? "100" : Math.min(99.9, plan.coverage).toFixed(1)) +
          "%"
        : "—",
      sub:
        (plan.total - plan.gaps).toLocaleString("en-US") +
        " / " +
        plan.total.toLocaleString("en-US"),
      icon: ShieldCheck,
      tone: "mint",
    },
    {
      label: "Conflicts",
      number: plan.hard.length + plan.unconfigured.length,
      sub:
        plan.hard.length || plan.unconfigured.length ? "Review" : "All clear",
      icon:
        plan.hard.length || plan.unconfigured.length
          ? TriangleAlert
          : CheckCircle2,
      tone: plan.hard.length || plan.unconfigured.length ? "peach" : "mint",
    },
  ];
  function showIssues(list: Issue[]) {
    return list.map((i, idx) => {
      const seat = i.seat;
      const day = plan.days.find((d) => d.date === i.date)!;
      const count = day.seats.filter((a) => a.rule === seat?.rule);
      return (
        <div className="issue" key={idx}>
          <div className="issueDate">
            {fmt(i.date, { weekday: "short", day: "numeric", month: "short" })}
            <small>{seat ? seat.rule.shift : "Preference"}</small>
          </div>
          <div>
            <strong>{i.title}</strong>
            <small>{i.reason}</small>
          </div>
          {i.kind === "gap" && (
            <span className="tag peach">
              {count.filter((a) => a.worker).length} / {count.length} staffed
            </span>
          )}
          <button
            className="btn sm"
            onClick={() =>
              open(
                i.kind === "manual"
                  ? { kind: "issue", issue: i }
                  : seat
                    ? { kind: "seat", seat, day }
                    : { kind: "day", person: i.person!, day },
              )
            }
          >
            {i.kind === "gap" ? "Find backup" : "Review"}
          </button>
        </div>
      );
    });
  }
  function employeeRow(e: Employee) {
    return (
      <tr key={e.id}>
        <th scope="row">
          <button
            className="basic full"
            title="View employee schedule"
            onClick={() => change({ employee: employee ? "" : e.id })}
          >
            <Identity s={s} person={e} />
          </button>
        </th>
        {days.map((d) => {
          const val = status(s, e, d);
          const gap = d.issues.some(
            (i) =>
              i.kind !== "preference" &&
              (i.person?.id === e.id || i.seat?.rule.primary.includes(e.id)),
          );
          const myJobs = d.jobs.get(e.id) ?? [];
          const muted =
            (brand || process) &&
            myJobs.length &&
            !myJobs.some((j) => applies(j.rule));
          const txt = [
            e.name,
            fmt(d.date),
            legend[val],
            ...myJobs.map((j) => j.rule.shift + " " + ruleLabel(s, j.rule)),
            s.holidays[d.date],
            gap ? "Coverage conflict" : "",
          ]
            .filter(Boolean)
            .join(" · ");
          return (
            <td className={dayClass(d)} key={d.date}>
              <button
                aria-label={txt}
                title={txt}
                className={
                  "cell " +
                  val +
                  (gap ? " problem" : "") +
                  (muted ? " muted" : "") +
                  (myJobs.some((j) => j.pinned) ? " pinned" : "")
                }
                onClick={() => open({ kind: "day", person: e, day: d })}
              >
                {val === "Free" ? "—" : val}
              </button>
            </td>
          );
        })}
      </tr>
    );
  }
  const dayClass = (d: Day) =>
    (d.date === today ? "today " : "") +
    (weekday(d.date) === 0 ? "sunday " : "") +
    (s.holidays[d.date] ? "holiday" : "");
  const empty = (
    <Empty
      title="No matching schedules"
      detail="Try another name or change your filters."
      action="Clear filters"
      onClick={() => change(all)}
    />
  );
  return (
    <>
      <section className="metrics" aria-label="Company totals">
        {cards.map(({ icon: Icon, label, tone, number, sub }, idx) => {
          const content = (
            <>
              <span className={"metricIcon " + tone}>
                <Icon size={23} />
              </span>
              <div>
                <div className="metricLabel">{label}</div>
                <div className="values">
                  <b>{number}</b>
                  <span>
                    {sub}
                    {idx === 3 && <ChevronRight size={15} />}
                  </span>
                </div>
              </div>
            </>
          );
          return idx === 3 ? (
            <button
              key={idx}
              className="metric review"
              onClick={() => {
                change(all);
                setView("Conflicts");
              }}
            >
              {content}
            </button>
          ) : (
            <div key={idx} className="metric">
              {content}
            </div>
          );
        })}
      </section>
      <section className="panel">
        <div className="between tabhead">
          <div className="tabs">
            {(["Schedule", "Coverage", "Conflicts"] as const).map((v, i) => {
              const Icon = [Grid2X2, ChartNoAxesColumn, CircleAlert][i];
              return (
                <button
                  key={v}
                  aria-pressed={view === v}
                  onClick={() => setView(v)}
                  className={view === v ? "on" : ""}
                >
                  <Icon size={17} />
                  {v}
                  {i === 2 && hard.length + plan.unconfigured.length > 0 && (
                    <span className="count">
                      {hard.length + plan.unconfigured.length}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <div className="row monthnav">
            <button
              className="icon"
              aria-label="Previous month"
              disabled={month === "2000-01"}
              onClick={() => go(nextMonth(month, -1))}
            >
              <ChevronLeft />
            </button>
            <button
              className="basic row month"
              onClick={() => open({ kind: "month" })}
            >
              <CalendarDays size={17} />
              {monthLabel(month)}
              <ChevronDown size={14} />
            </button>
            <button
              className="icon"
              aria-label="Next month"
              disabled={month === "2099-12"}
              onClick={() => go(nextMonth(month, 1))}
            >
              <ChevronRight />
            </button>
            <button
              className="btn sm"
              onClick={() => {
                const m = today.slice(0, 7);
                go(m);
                setTimeout(
                  () =>
                    position(Math.floor((+today.slice(8) - 1) / size) * size),
                  50,
                );
              }}
            >
              Today
            </button>
          </div>
        </div>
        <div className="toolbar row">
          <SearchBox value={query} onChange={(q) => change({ query: q })} />
          <button className="mobilebtn btn" onClick={() => toggle(!filters)}>
            <SlidersHorizontal size={15} />
            Filters
          </button>
          <div className={"scope row " + (filters ? "shown" : "")}>
            <Filter
              label="All pods"
              value={pod}
              onChange={(v) => change({ pod: v })}
              list={s.pods}
              icon={<Users size={16} />}
            />
            <Filter
              label="All brands"
              value={brand}
              onChange={(v) => change({ brand: v })}
              list={s.brands}
              icon={<Store size={16} />}
            />
            <Filter
              label="All processes"
              value={process}
              onChange={(v) => change({ process: v })}
              list={s.processes}
              icon={<Layers3 size={16} />}
            />
          </div>
          {active && (
            <button
              className="icon"
              aria-label="Clear filters"
              title="Clear filters"
              onClick={() => change(all)}
            >
              <X />
            </button>
          )}
          {view !== "Conflicts" && (
            <div className="range row">
              <span>
                {+days[0].date.slice(-2)} – {fmt(days.at(-1)!.date)}
              </span>
              <div className="row">
                <button
                  className="icon"
                  aria-label="Earlier days"
                  disabled={start === 0}
                  onClick={prev}
                >
                  <ChevronLeft />
                </button>
                <button
                  className="icon"
                  aria-label="Later days"
                  disabled={start + size >= plan.days.length}
                  onClick={next}
                >
                  <ChevronRight />
                </button>
              </div>
            </div>
          )}
        </div>
        {s.approvedRows?.[month] && !s.finalized.includes(month) && (
          <div className="focus changes between">
            <span>Draft · Last approved copy available</span>
            <button className="link" onClick={() => open({ kind: "compare" })}>
              Compare changes
            </button>
          </div>
        )}
        {employee && (
          <div className="focus between">
            <strong>
              {name(s.employees, employee)} ·{" "}
              {plan.days.filter((d) => d.jobs.has(employee)).length} workdays
              this month
            </strong>
            <button className="link" onClick={() => change({ employee: "" })}>
              All employees
            </button>
          </div>
        )}
        {view === "Conflicts" ? (
          <div className="conflicts">
            {plan.unconfigured.map((b) => (
              <div key={b.id} className="between inset">
                <strong>{b.name} has no staffing rules</strong>
                <button
                  className="btn sm"
                  onClick={() => open({ kind: "rule", brandId: b.id })}
                >
                  Add rule
                </button>
              </div>
            ))}
            <div className="sectiontitle row">
              <TriangleAlert size={18} />
              Unresolved shifts and overrides ({hard.length})
            </div>
            {hard.length ? (
              showIssues(hard)
            ) : (
              <Empty
                title={
                  active
                    ? "No matching conflicts"
                    : plan.total
                      ? "All required shifts covered"
                      : "No staffing rules for this month"
                }
                detail={
                  active
                    ? "Clear filters to review the whole team."
                    : plan.unconfigured.length
                      ? "Complete the missing staffing rules to finalize."
                      : plan.total
                        ? "You can finalize this roster."
                        : "Add an active staffing rule before finalizing."
                }
              />
            )}
            <div className="sectiontitle row">
              <CalendarRange size={18} />
              Preferences ({soft.length}) · Non-blocking
            </div>
            {soft.length ? (
              showIssues(soft)
            ) : (
              <p className="inset">No preference exceptions.</p>
            )}
          </div>
        ) : !(view === "Schedule" ? people : rules).length ? (
          empty
        ) : (
          <div className="scrollgrid" key={view + month}>
            <table className="grid">
              <colgroup>
                <col className="first" />
                {days.map((d) => (
                  <col key={d.date} />
                ))}
              </colgroup>
              <thead>
                <tr>
                  <th>
                    {view === "Schedule" ? "Employee" : "Brand & process"}{" "}
                    <span className="n">
                      {view === "Schedule" ? people.length : rules.length}
                    </span>
                  </th>
                  {days.map((d) => (
                    <th
                      key={d.date}
                      scope="col"
                      title={s.holidays[d.date] || fmt(d.date)}
                      className={dayClass(d)}
                    >
                      <button
                        type="button"
                        aria-label={"Daily overview · " + fmt(d.date)}
                        title={
                          "View all staff · " +
                          (s.holidays[d.date] || fmt(d.date))
                        }
                        className={
                          "dateHeader" +
                          (d.issues.some((i) => i.kind !== "preference")
                            ? " gapDate"
                            : "")
                        }
                        onClick={() => open({ kind: "summary", day: d })}
                      >
                        <span>{weekdays[weekday(d.date)]}</span>
                        <b>{+d.date.slice(8)}</b>
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {view === "Schedule"
                  ? s.pods.map((p, i) => {
                      const group = people.filter((e) => e.pod === p.id);
                      if (!group.length) return null;
                      const closed = folded.includes(p.id);
                      return (
                        <Fragment key={p.id}>
                          <tr className="group">
                            <th colSpan={days.length + 1}>
                              <button
                                className="basic row"
                                aria-expanded={!closed}
                                onClick={() =>
                                  fold(
                                    closed
                                      ? folded.filter((k) => k !== p.id)
                                      : [...folded, p.id],
                                  )
                                }
                              >
                                <ChevronDown
                                  size={16}
                                  className={closed ? "turn" : ""}
                                />
                                <span className={"dot " + colors[i % 8]} />
                                <strong>{p.name} pod</strong>
                                <span className="n">{group.length}</span>
                                <span className="lead">
                                  Lead · {name(s.employees, p.lead)}
                                </span>
                              </button>
                            </th>
                          </tr>
                          {!closed && group.map(employeeRow)}
                        </Fragment>
                      );
                    })
                  : rules.map((r) => (
                      <tr key={r.id}>
                        <th>
                          <button
                            className="basic details"
                            onClick={() => open({ kind: "rule", id: r.id })}
                          >
                            <strong>{name(s.brands, r.brand)}</strong>
                            <small>
                              {name(s.processes, r.process)} · {r.shift}
                            </small>
                          </button>
                        </th>
                        {days.map((d) => {
                          const slots = d.seats.filter((j) => j.rule === r),
                            filled = slots.filter((j) => j.worker);
                          const info =
                            ruleLabel(s, r) +
                            " · " +
                            fmt(d.date) +
                            " · " +
                            (slots.length
                              ? filled.length +
                                "/" +
                                slots.length +
                                " staffed · " +
                                filled.map((j) => j.worker!.name).join(", ")
                              : "Closed");
                          return (
                            <td key={d.date} className={dayClass(d)}>
                              <button
                                title={info}
                                aria-label={info}
                                className={
                                  "cell " +
                                  (!slots.length
                                    ? "OFF"
                                    : slots.length === filled.length
                                      ? "Day"
                                      : "problem")
                                }
                                onClick={() =>
                                  open({ kind: "coverage", day: d, rule: r })
                                }
                              >
                                {slots.length
                                  ? filled.length + "/" + slots.length
                                  : "—"}
                              </button>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="between bottom">
          <div className="legend row">
            {view === "Schedule"
              ? Object.entries(legend).map(([k, v]) => (
                  <span key={k}>
                    <b className={k}>{k === "Free" ? "—" : k}</b>
                    {v}
                  </span>
                ))
              : view === "Coverage"
                ? "Each cell shows staffed / required. A dash means closed."
                : "Resolve blocking conflicts to finalize the month."}
          </div>
          <button className="btn sm" onClick={() => open({ kind: "final" })}>
            <CalendarCheck2 size={16} />
            {s.finalized.includes(month) ? "Reopen" : "Finalize"}
          </button>
        </div>
      </section>
    </>
  );
}
