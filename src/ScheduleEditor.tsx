import { approve } from "./approvals.ts";
import { useState } from "react";
import {
  CheckCircle2,
  ChevronRight,
  LockKeyhole,
  Sparkles,
} from "lucide-react";
import type { Plan, Day, Seat } from "./engine.ts";
import { candidates, scheduleDay, status, generate } from "./engine.ts";
import {
  dayOff,
  fmt,
  key,
  leaveTypes,
  monthLabel,
  name,
  ruleLabel,
  shortShift,
  weekday,
  weekdays,
} from "./model.ts";
import type { Employee, Leave, Rule } from "./model.ts";
import { Alert, Identity, Empty } from "./ui.tsx";
import type { Common, Panel } from "./ui.tsx";
import { legend } from "./Roster.tsx";

type Props = Common & {
  panel: Panel;
  month: string;
  plan: Plan;
  review: () => void;
  go: (m: string) => void;
};

function DayEditor({
  s,
  day,
  person,
  edit,
  open,
}: Common & { day: Day; person: Employee }) {
  const date = day.date;
  const code = key(date, person.id);
  const [choice, choose] = useState<Leave | "">(s.leave[code] || "");
  const draft = structuredClone(s);
  if (choice) draft.leave[code] = choice;
  else delete draft.leave[code];
  const after = scheduleDay(draft, date);
  const jobs = after.jobs.get(person.id) ?? [];
  const dirty = choice !== (s.leave[code] || "");
  const related = after.issues.filter(
    (i) =>
      i.person?.id === person.id ||
      i.seat?.rule.primary.includes(person.id) ||
      !day.issues.some((t) => t.kind === i.kind && t.seat?.id === i.seat?.id),
  );
  const off = dayOff(draft, person, date);
  const worked = day.jobs.get(person.id) ?? [];
  return (
    <>
      <div className="stack">
        <Identity s={s} person={person} />
        <p>
          {weekdays[weekday(date)]},{" "}
          {fmt(date, { day: "numeric", month: "long", year: "numeric" })}
          {s.holidays[date] ? " · " + s.holidays[date] : ""}
        </p>
        <label>
          Availability
          <select
            value={choice}
            onChange={(e) => choose(e.target.value as Leave | "")}
          >
            <option value="">
              Use weekly schedule (
              {person.off === weekday(date) ? "off" : "available"})
            </option>
            {Object.entries(leaveTypes).map(([v, t]) => (
              <option key={v} value={v}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <div className="row">
          <span className={"cell " + status(draft, person, after)}>
            {status(draft, person, after)}
          </span>
          <strong>{legend[status(draft, person, after)]}</strong>
        </div>
        {jobs.map((j) => (
          <button
            key={j.id}
            className="item between"
            disabled={dirty}
            onClick={() => open({ kind: "seat", seat: j, day })}
          >
            <span>
              <strong>{ruleLabel(s, j.rule)}</strong>
              <small>
                {shortShift(j.rule.shift)} IST {j.pinned ? "· Manual" : ""}
              </small>
            </span>
            <ChevronRight size={17} />
          </button>
        ))}
        {!jobs.length && !off && (
          <p>No required shift assigned. Available for backup.</p>
        )}
        <h3>{dirty ? "Impact if saved" : "Coverage impact"}</h3>
        {worked.map((j) => {
          const sub = after.seats.find((a) => a.id === j.id)?.worker;
          if (!sub || sub.id === person.id) return null;
          return (
            <div key={j.id} className="success">
              {sub.name} takes over {ruleLabel(s, j.rule)}.
            </div>
          );
        })}
        {related.length ? (
          related.map((i, index) => (
            <Alert key={index}>
              <strong>{i.title}</strong>
              <small>{i.reason}</small>
              {!dirty && i.kind === "gap" && (
                <button
                  className="link"
                  onClick={() => open({ kind: "seat", day, seat: i.seat! })}
                >
                  Find backup
                </button>
              )}
              {!dirty && i.kind === "manual" && (
                <button
                  className="link"
                  onClick={() => open({ kind: "issue", issue: i })}
                >
                  Review override
                </button>
              )}
            </Alert>
          ))
        ) : (
          <div className="success row">
            <CheckCircle2 size={17} />
            No conflicts for this employee.
          </div>
        )}
        <small>
          {after.issues.filter((i) => i.kind !== "preference").length} blocking
          conflicts across the team on {fmt(date)}.
        </small>
        {!dirty && (
          <button
            className="link"
            onClick={() => open({ kind: "absence", date, id: person.id })}
          >
            Change multiple dates
          </button>
        )}
      </div>
      <div className="actions">
        <button className="btn" onClick={() => open(null)}>
          Close
        </button>
        <button
          className="btn primary"
          disabled={!dirty}
          onClick={() =>
            edit(person.name + " · " + fmt(date) + " updated", (data) => {
              data.leave = draft.leave;
            })
          }
        >
          Save changes
        </button>
      </div>
    </>
  );
}

function SeatEditor({
  s,
  seat,
  day,
  edit,
  open,
}: Common & { seat: Seat; day: Day }) {
  const [id, choose] = useState("");
  const r = seat.rule;
  const possible = candidates(s, day, seat);
  const d = seat.date;
  const affected = day.issues.find((i) => i.kind === "gap" && i.seat === seat);
  const selected = possible.find((e) => e.id === id);
  return (
    <>
      <div className="stack">
        <div>
          <h3>{ruleLabel(s, r)}</h3>
          <p>
            {fmt(d)} · {shortShift(r.shift)} IST
          </p>
        </div>
        {seat.worker && (
          <div className="item">
            <small>Current assignment {seat.pinned ? "· Manual" : ""}</small>
            <Identity s={s} person={seat.worker} />
          </div>
        )}
        {affected && <Alert>{affected.reason}</Alert>}
        {s.pins[seat.id] && (
          <button
            className="link"
            onClick={() =>
              edit("Automatic assignment restored", (data) => {
                delete data.pins[seat.id];
              })
            }
          >
            Clear manual override
          </button>
        )}
        <div>
          <h3>Available backups ({possible.length})</h3>
          <p>
            Only people with the right skill and a free {r.shift} shift are
            shown. Confirm brand training before assigning.
          </p>
        </div>
        {!possible.length && (
          <Empty
            title="No qualified backup is free"
            detail="Review time off or adjust staffing for this shift."
            action="Edit staffing rule"
            onClick={() => open({ kind: "rule", id: r.id })}
          />
        )}
        {possible.map((e) => (
          <label
            className={"item choice row " + (e.id === id ? "chosen" : "")}
            key={e.id}
          >
            <input
              type="radio"
              name="cover"
              checked={e.id === id}
              onChange={() => choose(e.id)}
            />
            <span>
              <strong>{e.name}</strong>
              <small>
                {name(s.pods, e.pod)} pod ·{" "}
                {r.primary.includes(e.id)
                  ? "Primary"
                  : r.backups.includes(e.id)
                    ? "Assigned backup"
                    : "Qualified substitute"}
                {e.prefer === weekday(d) ? " · Prefers off" : ""}
              </small>
            </span>
          </label>
        ))}
      </div>
      <div className="actions">
        <button className="btn" onClick={() => open(null)}>
          Cancel
        </button>
        <button
          className="btn primary"
          disabled={!selected}
          onClick={() =>
            edit(
              selected!.name + " assigned · " + fmt(d) + " " + r.shift,
              (data) => {
                data.pins[seat.id] = id;
              },
            )
          }
        >
          Assign {r.shift} shift
        </button>
      </div>
    </>
  );
}

function Coverage({ s, day, rule, open }: Common & { day: Day; rule: Rule }) {
  const seats = day.seats.filter((a) => a.rule === rule);
  return (
    <div className="stack">
      <h3>{ruleLabel(s, rule)}</h3>
      <p>
        {fmt(day.date)} · {shortShift(rule.shift)} IST ·{" "}
        {seats.length
          ? seats.filter((a) => a.worker).length +
            " of " +
            seats.length +
            " staffed"
          : "Closed"}
      </p>
      {seats.map((a) => (
        <button
          className="item between"
          key={a.id}
          onClick={() => open({ kind: "seat", seat: a, day })}
        >
          {a.worker ? (
            <Identity person={a.worker} s={s} />
          ) : (
            <strong className="danger">Unfilled · Find backup</strong>
          )}
          <ChevronRight size={16} />
        </button>
      ))}
      <button
        className="btn"
        onClick={() => open({ kind: "rule", id: rule.id })}
      >
        Edit operating rule
      </button>
    </div>
  );
}

export function ScheduleEditor(props: Props) {
  const { panel, month, s, plan, review, open, edit, go } = props;
  const [clear, change] = useState(false);
  const [target, setTarget] = useState(month);
  if (panel.kind === "day") return <DayEditor {...props} {...panel} />;
  if (panel.kind === "seat") return <SeatEditor {...props} {...panel} />;
  if (panel.kind === "coverage") return <Coverage {...props} {...panel} />;
  if (panel.kind === "issue")
    return (
      <div className="stack">
        <Alert>{panel.issue.reason}</Alert>
        <button
          className="btn primary"
          onClick={() =>
            edit("Override removed", (data) => {
              delete data.pins[panel.issue.pin!];
            })
          }
        >
          Clear override
        </button>
      </div>
    );
  if (panel.kind === "month")
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          go(target);
          open(null);
        }}
      >
        <div className="stack">
          <label>
            Roster month
            <input
              type="month"
              required
              min="2000-01"
              max="2099-12"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
            />
          </label>
          <button className="btn primary">View month</button>
        </div>
      </form>
    );
  if (panel.kind === "generate") {
    const draft = structuredClone(s);
    const pins = Object.keys(s.pins).filter((k) => k.startsWith(target + "-"));
    if (clear) for (const k of pins) delete draft.pins[k];
    const valid = /^(20\d\d)-(0[1-9]|1[012])$/.test(target);
    const result = valid ? generate(draft, target) : null;
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!result) return;
          edit(
            monthLabel(target) +
              " generated · " +
              result.hard.length +
              " conflicts",
            (data) => {
              data.pins = draft.pins;
              data.generated = [...new Set([...data.generated, target])];
              data.finalized = data.finalized.filter((m) => m !== target);
            },
            true,
          );
          go(target);
        }}
      >
        <div className="stack">
          <label>
            Roster month
            <input
              type="month"
              min="2000-01"
              max="2099-12"
              value={target}
              required
              onChange={(e) => setTarget(e.target.value)}
            />
          </label>
          <p>
            Recalculate all shifts using current assignments, holidays, approved
            leave and weekly offs. Each month has a live preview before
            generation.
          </p>
          {pins.length > 0 && (
            <label className="check row">
              <input
                type="checkbox"
                checked={clear}
                onChange={(e) => change(e.target.checked)}
              />
              Clear {pins.length} manual overrides this month
            </label>
          )}
          {result && (
            <div className="item stack compact">
              <h3>Generation preview</h3>
              <div className="between">
                Employees <strong>{s.employees.length}</strong>
              </div>
              <div className="between">
                Shifts covered{" "}
                <strong>
                  {result.total - result.gaps} / {result.total}
                </strong>
              </div>
              <div className="between">
                Preference exceptions{" "}
                <strong>{result.issues.length - result.hard.length}</strong>
              </div>
              {result.valid ? (
                <div className="success">All required shifts covered.</div>
              ) : (
                <Alert>
                  {result.unconfigured.length
                    ? "Add operating rules for all brands before finalizing."
                    : result.total
                      ? result.hard.length +
                        " blocking conflicts. You can generate a draft and review them."
                      : "No active shifts for this month."}
                </Alert>
              )}
            </div>
          )}
        </div>
        <div className="actions">
          <button className="btn" type="button" onClick={() => open(null)}>
            Cancel
          </button>
          <button className="btn primary" disabled={!result?.total}>
            <Sparkles size={16} />
            Generate roster
          </button>
        </div>
      </form>
    );
  }
  const approved = s.finalized.includes(month);
  return (
    <div className="stack">
      <h3>{monthLabel(month)}</h3>
      {approved ? (
        <p>
          This roster passed validation. Reopen to return it to draft status.
        </p>
      ) : plan.unconfigured.length ? (
        <>
          <Alert>
            {plan.unconfigured.map((b) => b.name).join(", ")} · Missing staffing
            rules.
          </Alert>
          <button className="btn primary" onClick={review}>
            Review conflicts
          </button>
        </>
      ) : !plan.total ? (
        <Alert>Add active coverage rules first.</Alert>
      ) : !plan.valid ? (
        <>
          <Alert>
            Resolve {plan.hard.length} blocking conflicts before finalizing.
          </Alert>
          <button className="btn primary" onClick={review}>
            Review conflicts
          </button>
        </>
      ) : (
        <>
          <p>
            All {plan.total} shifts are covered. {plan.issues.length} preference
            exceptions remain. Finalizing records approval here. It does not
            send notifications.
          </p>
          <p>
            An edit reopens a month if its approved schedule changes. You can
            compare the draft with the last approved copy.
          </p>
        </>
      )}
      {(approved || plan.valid) && (
        <button
          className="btn primary"
          onClick={() =>
            edit(
              monthLabel(month) + (approved ? " reopened" : " finalized"),
              (data) => {
                data.generated = [...new Set([...data.generated, month])];
                if (approved)
                  data.finalized = data.finalized.filter((m) => m !== month);
                else approve(data, month);
              },
              true,
            )
          }
        >
          <LockKeyhole size={16} />
          {approved ? "Reopen roster" : "Finalize roster"}
        </button>
      )}
    </div>
  );
}
