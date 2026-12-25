import { useState } from "react";
import { ChevronRight, Download } from "lucide-react";
import type { Day, Plan } from "./engine.ts";
import { rosterRows, status, encodeCsv } from "./engine.ts";
import { changesSince } from "./approvals.ts";
import { name, fmt, ruleLabel, monthLabel } from "./model.ts";
import { SearchBox, Alert, Avatar } from "./ui.tsx";
import type { Common } from "./ui.tsx";
import { legend } from "./Roster.tsx";

export function DaySummary({ day, s, open }: Common & { day: Day }) {
  const [term, query] = useState("");
  const [tab, select] = useState(0);
  const missing = day.seats.filter((j) => !j.worker);
  const staff = s.employees.map((person) => {
    const jobs = day.jobs.get(person.id) ?? [];
    return { person, jobs, code: status(s, person, day) };
  });
  const groups = [
    staff.filter((v) => v.jobs.length),
    staff.filter((v) => v.code === "Free"),
    staff.filter((v) => !v.jobs.length && v.code !== "Free"),
  ];
  const visible = groups[tab].filter(({ person, jobs }) =>
    [
      person.name,
      name(s.pods, person.pod),
      ...jobs.map((j) => ruleLabel(s, j.rule)),
    ]
      .join(" ")
      .toLowerCase()
      .includes(term.toLowerCase().trim()),
  );
  return (
    <div className="stack overview">
      <div>
        <h3>
          {fmt(day.date, {
            weekday: "long",
            day: "numeric",
            month: "long",
            year: "numeric",
          })}
        </h3>
        <p>
          {s.holidays[day.date] ? s.holidays[day.date] + " · " : ""}All pods ·{" "}
          {day.seats.length - missing.length} of {day.seats.length} shifts
          covered
        </p>
      </div>
      {missing.length > 0 && (
        <Alert>
          <strong>
            {missing.length} unfilled{" "}
            {missing.length === 1 ? "shift" : "shifts"}
          </strong>
          {missing.map((a) => (
            <button
              key={a.id}
              className="link row"
              onClick={() => open({ kind: "seat", day, seat: a })}
            >
              {a.rule.shift} · {ruleLabel(s, a.rule)}
              <ChevronRight size={14} />
            </button>
          ))}
        </Alert>
      )}
      {day.issues
        .filter((i) => i.kind === "manual")
        .map((i) => (
          <button
            className="link danger"
            key={i.pin}
            onClick={() => open({ kind: "issue", issue: i })}
          >
            {i.title}
          </button>
        ))}
      <div className="switches">
        {["Working", "Standby", "Off"].map((t, i) => (
          <button key={t} aria-pressed={tab === i} onClick={() => select(i)}>
            {t} {groups[i].length}
          </button>
        ))}
      </div>
      <SearchBox
        value={term}
        label="Search employees, pods or duties"
        onChange={query}
      />
      <div>
        {visible.map(({ person, jobs, code }) => (
          <button
            key={person.id}
            className="duty row full"
            onClick={() => open({ kind: "day", person, day })}
          >
            <Avatar person={person} />
            <span>
              <strong>{person.name}</strong>
              <small>
                {name(s.pods, person.pod)} pod · {legend[code]}
              </small>
              {[...jobs]
                .sort((a, b) => a.rule.shift.localeCompare(b.rule.shift))
                .map((j) => (
                  <small key={j.id}>
                    <b>{j.rule.shift}</b> · {ruleLabel(s, j.rule)}
                  </small>
                ))}
            </span>
            <ChevronRight size={16} />
          </button>
        ))}
        {!visible.length && <p>No matching employees.</p>}
      </div>
    </div>
  );
}
export function Comparison({
  s,
  month,
  plan,
}: Common & { month: string; plan: Plan }) {
  const past = s.approvedRows?.[month];
  const [term, query] = useState("");
  if (!past)
    return <p className="inset">No previous approval for this month.</p>;
  const changes = changesSince(past, rosterRows(s, plan));
  const filtered = changes.filter((c) =>
    (
      c.person +
      " " +
      c.date +
      " " +
      fmt(c.date) +
      " " +
      c.fields.map((f) => f.old + " " + f.next).join(" ")
    )
      .toLowerCase()
      .includes(term.toLowerCase().trim()),
  );
  return (
    <div className="stack overview">
      <h3>{monthLabel(month)}</h3>
      <p>
        {changes.length} employee-day records differ from the last approval. The
        next approval replaces that copy.
      </p>
      <button
        className="btn"
        onClick={() =>
          downloadCsv(
            encodeCsv(Object.values(past)),
            "roster-" + month + "-last-approved.csv",
          )
        }
      >
        <Download />
        Export last approval
      </button>
      <SearchBox
        label="Search names, dates or assignments"
        value={term}
        onChange={query}
      />
      {filtered.slice(0, 75).map((change) => (
        <div key={change.id} className="item">
          <strong>
            {fmt(change.date)} · {change.person}
          </strong>
          {change.fields.map(({ field, old, next }) => (
            <div key={field} className="difference">
              <small>{field}</small>
              <span>{old || "—"}</span>
              <b>{next || "—"}</b>
            </div>
          ))}
        </div>
      ))}
      {filtered.length > 75 && (
        <small>
          Showing 75 of {filtered.length}. Narrow the search to see other
          records.
        </small>
      )}
      {!filtered.length && <small>No matching changes.</small>}
    </div>
  );
}
export function downloadCsv(data: string, filename: string) {
  const blob = new Blob(["\ufeff", data], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
