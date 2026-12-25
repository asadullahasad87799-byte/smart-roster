import { useState } from "react";
import { ChevronRight, CalendarDays, Pencil, Users } from "lucide-react";
import type { Common, Panel } from "./ui.tsx";
import { Identity, Add, SearchBox, Empty, Filter } from "./ui.tsx";
import { calendars, fmt, leaveTypes, name, weekdays } from "./model.ts";

export type Section = "Roster" | "Team" | "Brands & rules" | "Time off";
export function Directory({
  section,
  s,
  open,
  focus,
}: Common & { section: Section; focus: (id: string) => void }) {
  const [tab, select] = useState(0);
  const [q, search] = useState("");
  const [filter, setFilter] = useState("");
  const team = section === "Team",
    brands = section === "Brands & rules";
  const tabs = team
    ? ["Employees", "Pods"]
    : brands
      ? ["Staffing rules", "Brands", "Processes"]
      : ["Employee availability", "Public holidays"];
  const label = team
    ? ["employee", "pod"]
    : brands
      ? ["rule", "brand", "process"]
      : ["absence", "holiday"];
  const matches = (n: string) =>
    n.toLowerCase().includes(q.trim().toLowerCase());
  const headers = team
    ? tab
      ? ["Pod", "Lead", "Employees"]
      : ["Employee", "Pod", "Weekly off", "Shifts", "Schedule"]
    : brands
      ? tab
        ? [tab === 1 ? "Brand" : "Process", "Rules", "Primary employees"]
        : ["Brand", "Process", "Calendar", "Minimum", "Primary employees"]
      : tab
        ? ["Holiday", "Date"]
        : ["Employee", "Date", "Availability"];
  const rows: { fields: React.ReactNode[]; panel: Panel }[] = [];
  if (team && !tab) {
    for (const e of s.employees.filter(
      (e) => matches(e.name) && (!filter || filter === e.pod),
    ))
      rows.push({
        fields: [
          <Identity s={s} person={e} />,
          name(s.pods, e.pod),
          weekdays[e.off],
          e.shift === "Both" ? "AM + PM" : e.shift,
          <button className="link row" onClick={() => focus(e.id)}>
            <CalendarDays size={15} />
            Roster
          </button>,
        ],
        panel: { kind: "employee", id: e.id },
      });
  } else if (team) {
    for (const p of s.pods.filter((p) => matches(p.name)))
      rows.push({
        fields: [
          p.name,
          name(s.employees, p.lead),
          s.employees.filter((e) => e.pod === p.id).length,
        ],
        panel: { kind: "pod", id: p.id },
      });
  } else if (brands && !tab) {
    for (const r of s.rules.filter(
      (r) =>
        (!filter || r.brand === filter) &&
        matches(
          [
            name(s.brands, r.brand),
            name(s.processes, r.process),
            ...r.primary.map((id) => name(s.employees, id)),
          ].join(" "),
        ),
    )) {
      const special = Object.keys(r.dates).length + Object.keys(r.byDay).length;
      rows.push({
        fields: [
          name(s.brands, r.brand),
          name(s.processes, r.process) + " · " + r.shift,
          calendars[r.calendar],
          <span>
            {r.min}
            {special > 0 && <small>{special} overrides</small>}
          </span>,
          r.primary.map((id) => name(s.employees, id)).join(", ") ||
            "Unassigned",
        ],
        panel: { kind: "rule", id: r.id },
      });
    }
  } else if (brands) {
    for (const item of (tab === 1 ? s.brands : s.processes).filter((b) =>
      matches(b.name),
    )) {
      const rules = s.rules.filter(
        (r) => (tab === 1 ? r.brand : r.process) === item.id,
      );
      const owners = new Set(rules.flatMap((r) => r.primary));
      rows.push({
        fields: [item.name, rules.length, owners.size],
        panel: { kind: tab === 1 ? "brand" : "process", id: item.id },
      });
    }
  } else if (tab) {
    for (const [date, title] of Object.entries(s.holidays)
      .sort()
      .filter(([d, n]) => matches(n + " " + d)))
      rows.push({
        fields: [
          title,
          fmt(date, { day: "numeric", month: "short", year: "numeric" }),
        ],
        panel: { kind: "holiday", id: date },
      });
  } else {
    for (const [k, value] of Object.entries(s.leave).sort()) {
      const [date, id] = k.split("/");
      const e = s.employees.find((e) => e.id === id);
      if (!e || !matches(e.name + " " + date + " " + leaveTypes[value]))
        continue;
      rows.push({
        fields: [
          <Identity s={s} person={e} />,
          fmt(date, { day: "numeric", month: "short", year: "numeric" }),
          <span className={"tag " + value}>{leaveTypes[value]}</span>,
        ],
        panel: { kind: "absence", date, id },
      });
    }
  }
  return (
    <>
      <div className="between heading">
        <h1>{section}</h1>
        <Add onClick={() => open({ kind: label[tab] } as Panel)}>
          {label[tab] === "absence" ? "Set availability" : "Add " + label[tab]}
        </Add>
      </div>
      <section className="panel">
        <div className="tabs">
          {tabs.map((t, i) => (
            <button
              key={t}
              className={tab === i ? "on" : ""}
              onClick={() => {
                select(i);
                search("");
                setFilter("");
              }}
            >
              {t}
            </button>
          ))}
        </div>
        <div className="toolbar row">
          <SearchBox
            value={q}
            label={"Search " + tabs[tab].toLowerCase()}
            onChange={search}
          />
          {(team || brands) && !tab && (
            <Filter
              icon={<Users size={15} />}
              label={team ? "All pods" : "All brands"}
              list={team ? s.pods : s.brands}
              value={filter}
              onChange={setFilter}
            />
          )}
          <small>{rows.length} records</small>
        </div>
        {rows.length ? (
          <div className="directory">
            <table>
              <thead>
                <tr>
                  {headers.map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                  <th>Edit</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ fields, panel }, i) => (
                  <tr key={i}>
                    {fields.map((v, j) => (
                      <td key={j}>
                        {j ? (
                          v
                        ) : (
                          <button
                            className="basic full"
                            onClick={() => open(panel)}
                          >
                            {v}
                          </button>
                        )}
                      </td>
                    ))}
                    <td>
                      <button
                        className="icon"
                        aria-label={"Edit " + label[tab] + " " + (i + 1)}
                        onClick={() => open(panel)}
                      >
                        {brands ? (
                          <ChevronRight size={16} />
                        ) : (
                          <Pencil size={16} />
                        )}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty
            title="No records found"
            detail="Add a record or try another search."
          />
        )}
      </section>
    </>
  );
}
