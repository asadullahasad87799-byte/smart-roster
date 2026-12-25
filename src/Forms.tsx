import { impact } from "./impact.ts";
import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import {
  calendars,
  changeLeave,
  fmt,
  key,
  leaveTypes,
  monthLabel,
  name,
  weekdays,
} from "./model.ts";
import type { Employee, Leave, Rule, Named, State } from "./model.ts";
import { Options, ConfirmDelete, Alert } from "./ui.tsx";
import type { Panel, Common } from "./ui.tsx";

type Props = Common & { panel: Panel; month: string };
const uid = () => crypto.randomUUID();
function Days() {
  return (
    <>
      {weekdays.map((v, i) => (
        <option value={i} key={i}>
          {v}
        </option>
      ))}
    </>
  );
}
function toggle(ids: string[], id: string) {
  return ids.includes(id) ? ids.filter((i) => i !== id) : [...ids, id];
}
const dateBounds = { min: "2000-01-01", max: "2099-12-31" };
export default function Forms({ panel, s, open, edit, month }: Props) {
  const id = "id" in panel ? panel.id : undefined;
  const kind = panel.kind;
  const date = panel.kind === "absence" ? panel.date : undefined;
  const found = s.rules.find((r) => r.id === id);
  const user = s.employees.find((e) => e.id === id);
  const pod = s.pods.find((p) => p.id === id);
  const list =
    kind === "brand"
      ? s.brands
      : kind === "process"
        ? s.processes
        : kind === "pod"
          ? s.pods
          : s.employees;
  const [err, error] = useState("");
  const [title, setTitle] = useState(
    kind === "holiday"
      ? s.holidays[id || ""] || ""
      : list.find((x) => x.id === id)?.name || "",
  );
  const [lead, setLead] = useState(pod?.lead || "");
  const [e, employee] = useState<Employee>(
    () =>
      user ?? {
        name: "",
        id: uid(),
        off: 0,
        prefer: -1,
        shift: "Both",
        pod: s.pods[0]?.id || "",
        skills: [],
      },
  );
  const [r, rule] = useState<Rule>(
    () =>
      found ?? {
        id: uid(),
        brand: ("brandId" in panel && panel.brandId) || s.brands[0]?.id || "",
        process: s.processes[0]?.id || "",
        primary: [],
        backups: [],
        min: 1,
        calendar: "standard",
        byDay: {},
        dates: {},
        shift: "AM",
      },
  );
  const [extra, pick] = useState("");
  const start = date || (kind === "holiday" && id) || month + "-01";
  const [from, setFrom] = useState(start);
  const [to, setTo] = useState(start);
  const [person, choose] = useState(id || s.employees[0]?.id || "");
  const [type, select] = useState<Leave | "">(
    (date && id ? s.leave[key(date, id)] : null) || "PL",
  );
  const assigned = s.rules.filter(
    (r) => r.primary.includes(e.id) || r.backups.includes(e.id),
  );
  const manages = s.pods.some((p) => p.lead === id);
  const pinned = id && Object.values(s.pins).includes(id);
  const locked =
    kind === "employee" && (manages || pinned)
      ? "Change this employee’s lead role or manual shifts before removing them."
      : kind === "pod" && s.employees.some((e) => e.pod === id)
        ? "Move employees to another pod before removing this one."
        : (kind === "brand" && s.rules.some((r) => r.brand === id)) ||
            (kind === "process" && s.rules.some((r) => r.process === id))
          ? "Remove the linked staffing rules first."
          : "";
  function remove() {
    if (!id || locked) return;
    edit("Record removed", (data) => {
      if (kind === "holiday") delete data.holidays[id];
      if (kind === "absence" && date) delete data.leave[key(date, id)];
      if (kind === "brand")
        data.brands = data.brands.filter((x) => x.id !== id);
      if (kind === "process") {
        data.processes = data.processes.filter((x) => x.id !== id);
        for (const x of data.employees)
          x.skills = x.skills.filter((v) => v !== id);
      }
      if (kind === "pod") data.pods = data.pods.filter((x) => x.id !== id);
      if (kind === "employee") {
        data.employees = data.employees.filter((x) => x.id !== id);
        for (const a of data.rules) {
          a.primary = a.primary.filter((v) => v !== id);
          a.backups = a.backups.filter((v) => v !== id);
        }
        for (const k in data.leave)
          if (k.endsWith("/" + id)) delete data.leave[k];
      }
      if (kind === "rule") {
        data.rules = data.rules.filter((a) => a.id !== id);
        for (const k in data.pins)
          if (k.split("/")[1] === id) delete data.pins[k];
      }
    });
  }
  const [preview, setPreview] = useState<ReturnType<typeof impact> | null>(
    null,
  );
  function submit(check = false) {
    error("");
    const apply = (message: string, update: (s: State) => void) => {
      if (!check) return edit(message, update);
      const next = structuredClone(s);
      update(next);
      setPreview(impact(s, next, kind, month));
    };
    const clean = title.trim();
    if (kind === "rule") {
      if (!r.brand || !r.process)
        return error("Create a brand and a process first.");
      if (
        s.rules.some(
          (a) =>
            a.id !== id &&
            a.brand === r.brand &&
            a.process === r.process &&
            a.shift === r.shift,
        )
      )
        return error(
          "This shift already has a rule. Edit its minimum or assignments instead.",
        );
      if (extra)
        return error("Add the selected date override or clear the date.");
      if (
        found &&
        Object.keys(s.pins).some((k) => k.split("/")[1] === id) &&
        (r.process !== found.process ||
          r.brand !== found.brand ||
          r.shift !== found.shift)
      )
        return error(
          "Clear manual assignments before changing the brand, process or shift.",
        );
      apply("Staffing rule saved", (data) => {
        if (id) data.rules[data.rules.findIndex((x) => x.id === id)] = r;
        else data.rules.push(r);
        for (const a of data.employees)
          if (
            [...r.primary, ...r.backups].includes(a.id) &&
            !a.skills.includes(r.process)
          )
            a.skills.push(r.process);
      });
    } else if (kind === "absence") {
      if (!person) return error("Add an employee first.");
      if (from > to || Date.parse(to) - Date.parse(from) > 365 * 86400000)
        return error("Choose a range of 1 to 366 days.");
      apply(name(s.employees, person) + " · availability updated", (data) => {
        if (date && id) delete data.leave[key(date, id)];
        changeLeave(data, person, from, to, type);
      });
    } else {
      if (!clean) return error("Please enter a name.");
      if (kind === "holiday") {
        if (id !== from && s.holidays[from])
          return error("There is already a holiday on that date.");
        apply("Holiday calendar updated", (data) => {
          if (id) delete data.holidays[id];
          data.holidays[from] = clean;
        });
        return;
      }
      if (
        list.some(
          (x) => x.id !== id && x.name.toLowerCase() === clean.toLowerCase(),
        )
      )
        return error("That name already exists. Use a unique label.");
      if (kind === "employee" && (!e.pod || !e.skills.length))
        return error("Choose a pod and at least one skill.");
      if (kind === "pod" && !lead) return error("Select a pod lead.");
      const record = { id: id || uid(), name: clean };
      apply(clean + " saved", (data) => {
        function upsert<T extends Named>(items: T[], value: T) {
          const i = items.findIndex((x) => x.id === value.id);
          if (i === -1) items.push(value);
          else items[i] = value;
        }
        if (kind === "brand") upsert(data.brands, record);
        if (kind === "process") upsert(data.processes, record);
        if (kind === "employee") upsert(data.employees, { ...e, name: clean });
        if (kind === "pod") {
          upsert(data.pods, { ...record, lead });
          data.employees.find((x) => x.id === lead)!.pod = record.id;
        }
      });
    }
  }
  function number(value: number, update: (v: number) => void, min = 0) {
    return (
      <input
        type="number"
        min={min}
        max={100}
        required
        value={Number.isNaN(value) ? "" : value}
        onChange={(a) => update(a.target.valueAsNumber)}
      />
    );
  }
  return (
    <form
      onChange={() => {
        setPreview(null);
        error("");
      }}
      onSubmit={(ev) => {
        ev.preventDefault();
        submit();
      }}
    >
      <div className="stack">
        {kind !== "rule" && kind !== "absence" && (
          <label>
            {kind === "employee" ? "Full name" : "Name"}
            <input
              required
              maxLength={60}
              value={title}
              onChange={(ev) => setTitle(ev.target.value)}
            />
          </label>
        )}
        {kind === "pod" && (
          <>
            <label>
              Pod lead
              <select
                required
                value={lead}
                onChange={(ev) => setLead(ev.target.value)}
              >
                <option value="">Select employee</option>
                <Options
                  list={s.employees.filter(
                    (x) => !s.pods.some((p) => p.id !== id && p.lead === x.id),
                  )}
                />
              </select>
            </label>
            <small>
              The selected employee joins this pod. A lead can manage one pod.
            </small>
          </>
        )}
        {kind === "employee" && (
          <>
            <label>
              Pod
              <select
                disabled={manages}
                required
                value={e.pod}
                onChange={(a) => employee({ ...e, pod: a.target.value })}
              >
                <Options list={s.pods} />
              </select>
            </label>
            {manages && (
              <small>
                Choose another pod lead before moving this employee.
              </small>
            )}
            <div className="two">
              <label>
                Weekly off
                <select
                  value={e.off}
                  onChange={(a) => employee({ ...e, off: +a.target.value })}
                >
                  <Days />
                </select>
              </label>
              <label>
                Preferred day off
                <select
                  value={e.prefer}
                  onChange={(a) => employee({ ...e, prefer: +a.target.value })}
                >
                  <option value={-1}>None</option>
                  <Days />
                </select>
              </label>
            </div>
            <label>
              Shift availability
              <select
                value={e.shift}
                onChange={(a) =>
                  employee({ ...e, shift: a.target.value as Employee["shift"] })
                }
              >
                <option value="Both">AM and PM</option>
                <option>AM</option>
                <option>PM</option>
              </select>
            </label>
            <strong>Process skills</strong>
            <div className="choices">
              {s.processes.map((p) => (
                <label className="row check" key={p.id}>
                  <input
                    type="checkbox"
                    checked={e.skills.includes(p.id)}
                    onChange={() =>
                      employee({ ...e, skills: toggle(e.skills, p.id) })
                    }
                  />
                  {p.name}
                </label>
              ))}
            </div>
            {assigned.length > 0 && (
              <>
                <strong>Assignments</strong>
                <small>
                  Change primary and backup assignments in Brands &amp; rules.
                  Removing a required skill makes this person ineligible.
                </small>
                {assigned.map((a) => (
                  <div className="between" key={a.id}>
                    <span>
                      {name(s.brands, a.brand)} · {a.shift}
                    </span>
                    <small>
                      {name(s.processes, a.process)} ·{" "}
                      {a.primary.includes(e.id) ? "Primary" : "Backup"}
                    </small>
                  </div>
                ))}
              </>
            )}
          </>
        )}
        {kind === "holiday" && (
          <label>
            Date
            <input
              type="date"
              value={from}
              required
              {...dateBounds}
              onChange={(a) => setFrom(a.target.value)}
            />
          </label>
        )}
        {kind === "absence" && (
          <>
            <label>
              Employee
              <select
                value={person}
                required
                onChange={(a) => choose(a.target.value)}
              >
                <Options list={s.employees} />
              </select>
            </label>
            <div className="two">
              <label>
                From
                <input
                  type="date"
                  value={from}
                  required
                  {...dateBounds}
                  onChange={(a) => {
                    setFrom(a.target.value);
                    if (a.target.value > to || to === from)
                      setTo(a.target.value);
                  }}
                />
              </label>
              <label>
                Through
                <input
                  type="date"
                  value={to}
                  required
                  {...dateBounds}
                  min={from}
                  onChange={(a) => setTo(a.target.value)}
                />
              </label>
            </div>
            <label>
              Availability
              <select
                value={type}
                onChange={(a) => select(a.target.value as Leave | "")}
              >
                <option value="">Use weekly schedule</option>
                {Object.entries(leaveTypes).map(([v, t]) => (
                  <option key={v} value={v}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
            <p>
              Applies to every date in the range, replacing existing exceptions.
              Leave and comp-offs are treated as approved.
            </p>
          </>
        )}
        {kind === "rule" && (
          <>
            <label>
              Brand
              <select
                required
                value={r.brand}
                onChange={(a) => rule({ ...r, brand: a.target.value })}
              >
                <Options list={s.brands} />
              </select>
            </label>
            <label>
              Process
              <select
                required
                value={r.process}
                onChange={(a) => rule({ ...r, process: a.target.value })}
              >
                <Options list={s.processes} />
              </select>
            </label>
            <div className="two">
              <label>
                Shift (IST)
                <select
                  value={r.shift}
                  onChange={(a) =>
                    rule({ ...r, shift: a.target.value as Rule["shift"] })
                  }
                >
                  <option value="AM">AM · 10–2</option>
                  <option value="PM">PM · 3–7</option>
                </select>
              </label>
              <label>
                Minimum staff{number(r.min, (v) => rule({ ...r, min: v }), 1)}
              </label>
            </div>
            <label>
              Operating calendar
              <select
                value={r.calendar}
                onChange={(a) =>
                  rule({ ...r, calendar: a.target.value as Rule["calendar"] })
                }
              >
                {Object.entries(calendars).map(([k, t]) => (
                  <option key={k} value={k}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
            <div>
              <h3>Weekday minimums</h3>
              <small>
                Blank uses the default on open days. Zero closes that shift.
              </small>
            </div>
            <div className="week">
              {weekdays.map((w, i) => (
                <label key={i}>
                  {w}
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={r.byDay[i] ?? ""}
                    placeholder="–"
                    onChange={(a) => {
                      const byDay = { ...r.byDay };
                      if (a.target.value === "") delete byDay[i];
                      else byDay[i] = +a.target.value;
                      rule({ ...r, byDay });
                    }}
                  />
                </label>
              ))}
            </div>
            <div>
              <h3>Date exceptions</h3>
              <small>
                A specific date overrides the calendar, even on holidays.
              </small>
            </div>
            {Object.entries(r.dates).map(([d, n]) => (
              <div className="row" key={d}>
                <label>
                  {fmt(d, { year: "numeric", month: "short", day: "numeric" })}
                  {number(n, (v) =>
                    rule({ ...r, dates: { ...r.dates, [d]: v } }),
                  )}
                </label>
                <button
                  type="button"
                  className="icon"
                  aria-label="Remove date"
                  onClick={() => {
                    const dates = { ...r.dates };
                    delete dates[d];
                    rule({ ...r, dates });
                  }}
                >
                  <Trash2 size={17} />
                </button>
              </div>
            ))}
            <div className="row">
              <input
                type="date"
                aria-label="Specific date"
                {...dateBounds}
                value={extra}
                onChange={(a) => pick(a.target.value)}
              />
              <button
                className="btn"
                type="button"
                disabled={
                  !extra ||
                  extra in r.dates ||
                  extra < dateBounds.min ||
                  extra > dateBounds.max
                }
                onClick={() => {
                  rule({ ...r, dates: { ...r.dates, [extra]: r.min } });
                  pick("");
                }}
              >
                <Plus size={15} />
                Add date
              </button>
            </div>
            <div>
              <h3>Assignments</h3>
              <small>
                Assigning someone confirms their training and adds this process
                to their skills. A backup is eligible when a primary is
                unavailable.
              </small>
            </div>
            <div className="choices assign">
              {[...s.employees]
                .sort(
                  (a, b) =>
                    Number(
                      [
                        ...(found?.primary ?? []),
                        ...(found?.backups ?? []),
                      ].includes(b.id),
                    ) -
                    Number(
                      [
                        ...(found?.primary ?? []),
                        ...(found?.backups ?? []),
                      ].includes(a.id),
                    ),
                )
                .map((p) => (
                  <label className="between" key={p.id}>
                    {p.name}
                    <select
                      aria-label={p.name + " assignment"}
                      value={
                        r.primary.includes(p.id)
                          ? "primary"
                          : r.backups.includes(p.id)
                            ? "backups"
                            : ""
                      }
                      onChange={(a) => {
                        const primary = r.primary.filter((k) => k !== p.id),
                          backups = r.backups.filter((k) => k !== p.id);
                        if (a.target.value === "primary") primary.push(p.id);
                        if (a.target.value === "backups") backups.push(p.id);
                        rule({ ...r, primary, backups });
                      }}
                    >
                      <option value="">None</option>
                      <option value="primary">Primary</option>
                      <option value="backups">Backup</option>
                    </select>
                  </label>
                ))}
            </div>
          </>
        )}
        {id && locked && <small>{locked}</small>}
        {id && !locked && kind === "employee" && assigned.length > 0 && (
          <small>
            Removing the employee also removes their assignments and date
            exceptions.
          </small>
        )}
        {id && kind === "rule" && (
          <small>
            Removing a rule also clears its manual overrides across all months.
          </small>
        )}
        {["rule", "employee", "absence", "holiday"].includes(kind) && (
          <>
            <button
              type="button"
              className="btn"
              onClick={(event) => {
                if (event.currentTarget.form?.reportValidity()) submit(true);
              }}
            >
              Check coverage impact
            </button>
            {preview && (
              <div className="item stack compact" role="status">
                <h3>
                  {kind === "absence" || kind === "holiday"
                    ? preview.dates.length + " changed dates"
                    : monthLabel(month)}
                </h3>
                <small>Preview of unsaved changes across all pods</small>
                {[
                  [preview.opened, "New conflicts"],
                  [preview.resolved, "Resolved conflicts"],
                  [preview.reassigned, "Shift replacements"],
                ].map(([items, label]) => {
                  const details = items as string[];
                  return (
                    <div key={String(label)}>
                      <strong
                        className={
                          items === preview.opened && details.length
                            ? "danger"
                            : ""
                        }
                      >
                        {String(label)} ({details.length})
                      </strong>
                      {details.slice(0, 5).map((x, i) => (
                        <small key={i}>{x}</small>
                      ))}
                      {details.length > 5 && (
                        <small>Showing the first five results.</small>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
        {s.finalized.length > 0 && (
          <Alert>
            Only months whose approved schedules change will reopen.
          </Alert>
        )}
      </div>
      {err && <Alert>{err}</Alert>}
      <div className="actions">
        {id && !locked && <ConfirmDelete onClick={remove} />}
        <button className="btn" type="button" onClick={() => open(null)}>
          Cancel
        </button>
        <button className="btn primary">Save changes</button>
      </div>
    </form>
  );
}
