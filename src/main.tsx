import { useMemo, useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  CalendarRange,
  Users,
  Layers3,
  CalendarClock,
  ChevronDown,
  Download,
  Sparkles,
  CircleHelp,
  Check,
  X,
  RotateCcw,
  History,
  ClipboardCheck,
  Database,
  ShieldCheck,
} from "lucide-react";
import "@fontsource-variable/inter/index.css";
import "./style.css";
import { central, read, save } from "./store.ts";
import { sample } from "./seed.ts";
import { monthLabel } from "./model.ts";
import type { State } from "./model.ts";
import { generate, csv } from "./engine.ts";
import { Dialog } from "./ui.tsx";
import type { Edit, Panel } from "./ui.tsx";
import Roster, { all } from "./Roster.tsx";
import type { View } from "./Roster.tsx";
import { Directory } from "./Directory.tsx";
import type { Section } from "./Directory.tsx";
import { ScheduleEditor } from "./ScheduleEditor.tsx";
import { Comparison, DaySummary, downloadCsv } from "./Review.tsx";
import { revalidate } from "./approvals.ts";
import Forms from "./Forms.tsx";

const nav: [Section, typeof Users][] = [
  ["Roster", CalendarRange],
  ["Team", Users],
  ["Brands & rules", Layers3],
  ["Time off", CalendarClock],
];
const titles: Record<Panel["kind"], string> = {
  summary: "Daily overview",
  compare: "Changes since approval",
  day: "Edit schedule",
  seat: "Assign shift",
  coverage: "Daily coverage",
  employee: "Employee",
  brand: "Brand",
  pod: "Pod",
  process: "Process",
  rule: "Staffing rule",
  holiday: "Public holiday",
  absence: "Employee availability",
  generate: "Generate roster",
  month: "Select month",
  issue: "Manual override",
  help: "Roster guide",
  reset: "Restore sample data",
  account: "Workspace",
  log: "Change history",
  final: "Roster approval",
};
type Notice = { message: string; undo?: State; alert?: boolean };
function App({ initial, version }: { initial: State; version: number }) {
  const [s, set] = useState(initial);
  const [revision, setRevision] = useState(version);
  const [section, navigate] = useState<Section>("Roster");
  const [view, setView] = useState<View>("Schedule");
  const [month, setMonth] = useState("2026-12");
  const [scope, setScope] = useState(all);
  const [panel, open] = useState<Panel | null>(null);
  const [notice, notify] = useState<Notice | null>(null);
  const [saving, busy] = useState(false);
  const plan = useMemo(() => generate(s, month), [s, month]);
  const approved = s.finalized.includes(month);
  useEffect(() => {
    if (notice && !notice.alert) {
      const timer = setTimeout(() => notify(null), 8500);
      return () => clearTimeout(timer);
    }
  }, [notice]);
  function go(m: string) {
    setMonth(m);
    navigate("Roster");
    setView("Schedule");
    setScope(all);
  }
  function review() {
    open(null);
    navigate("Roster");
    setScope(all);
    setView("Conflicts");
  }
  async function commit(next: State, message: string, undo?: State) {
    if (saving) return;
    busy(true);
    try {
      await save(next, revision);
      set(next);
      setRevision(revision + 1);
      open(null);
      notify({ message, undo });
    } catch (err) {
      notify({ message: String(err), alert: true });
      open(null);
    } finally {
      busy(false);
    }
  }
  const edit: Edit = (description, update, keep = false) => {
    const data = structuredClone(s);
    update(data);
    const reopened = keep ? [] : revalidate(s, data);
    const note = reopened.length
      ? " · Reopened " + reopened.map(monthLabel).join(", ")
      : "";
    data.log = [
      new Date().toLocaleString("en-GB") + " · " + description + note,
      ...s.log,
    ].slice(0, 50);
    const difference = generate(data, month).hard.length - plan.hard.length;
    const delta =
      difference && !keep
        ? " · " +
          (difference > 0 ? "+" : "") +
          difference +
          " conflicts in " +
          monthLabel(month)
        : "";
    void commit(data, description + delta + note, s);
  };
  function download() {
    downloadCsv(
      csv(s, plan),
      "roster-" + month + (approved ? "-final" : "-draft") + ".csv",
    );
    notify({ message: "Full company roster exported · " + monthLabel(month) });
  }
  const common = { s, open, edit };
  const storage = central
    ? "Shared SQLite workspace"
    : "Sample workspace · Saved in this browser";
  const content =
    panel &&
    (() => {
      switch (panel.kind) {
        case "summary":
          return <DaySummary {...common} day={panel.day} />;
        case "compare":
          return <Comparison {...common} plan={plan} month={month} />;
        case "account":
          return (
            <div className="stack">
              <h3>Operations manager</h3>
              <p>{storage}. Use fictional data only.</p>
              <button className="btn" onClick={() => open({ kind: "log" })}>
                <History />
                Change history
              </button>
              <button className="btn" onClick={() => open({ kind: "final" })}>
                <ClipboardCheck />
                Review approval
              </button>
              <button className="btn" onClick={() => open({ kind: "reset" })}>
                <RotateCcw />
                Restore sample data
              </button>
            </div>
          );
        case "reset":
          return (
            <div className="stack">
              <p>
                Replace all edits, approvals and time off with the original
                fictional team and December 2026 schedule?
              </p>
              <button
                className="btn primary"
                onClick={() => {
                  void commit(sample(), "Sample restored", s);
                  go("2026-12");
                }}
              >
                Restore sample data
              </button>
            </div>
          );
        case "log":
          return (
            <div className="stack">
              <p>Latest 50 changes · times shown in your local time zone</p>
              {s.log.length ? (
                s.log.map((item, i) => (
                  <div key={i} className="item">
                    {item}
                  </div>
                ))
              ) : (
                <small>No edits recorded.</small>
              )}
            </div>
          );
        case "help":
          return (
            <div className="stack guide">
              <h3>Try a staffing change</h3>
              <p>
                In the December 2026 sample, select Ananya Rao on 8 Dec. Choose
                Planned leave. The preview shows who can take over before you
                save.
              </p>
              <p>
                Next, open Conflicts. Rohan Mehta is on leave on 4 Dec. Select
                Find backup for each Urban Thread shift. Arjun Sen can cover
                both.
              </p>
              <button
                className="btn primary"
                onClick={() => {
                  go("2026-12");
                  open(null);
                }}
              >
                Show December roster
              </button>
              <h3>Reading the schedule</h3>
              <p>
                Day covers both shifts. AM is 10 am to 2 pm and PM is 3 pm to 7
                pm IST. A dash means standby. A red outline marks a coverage
                issue. An underlined shift is a manual assignment.
              </p>
              <p>
                Select a date heading for a daily staff list. Dates with
                uncovered shifts have a red underline. Choose an employee’s name
                for their schedule. Brand and process filters dim unrelated
                work. Coverage shows assigned staff against each minimum.
                Company totals and the CSV always include the whole month.
              </p>
              <h3>After approval</h3>
              <p>
                If an edit changes an approved schedule, the month reopens.
                Select Compare changes to see who moved or export the last
                approved version.
              </p>
              <h3>Planning a month</h3>
              <p>
                Configure skills in Team and allocate primaries or backups in
                Brands &amp; rules. Weekly offs block assignments. Preferences
                can yield to coverage. Use Time off to record approved changes.
              </p>
              <p>
                Previews update immediately. Generate a draft and clear any
                blocking conflicts to finalize. Approvals are recorded in the
                workspace. No email is sent.
              </p>
              <button className="btn" onClick={() => open({ kind: "reset" })}>
                Restore sample data
              </button>
            </div>
          );
        case "employee":
        case "pod":
        case "brand":
        case "process":
        case "rule":
        case "holiday":
        case "absence":
          return <Forms {...common} month={month} panel={panel} />;
        default:
          return (
            <ScheduleEditor
              {...common}
              month={month}
              panel={panel}
              plan={plan}
              go={go}
              review={review}
            />
          );
      }
    })();
  return (
    <>
      <header>
        <div className="shell navbar">
          <button className="brand row basic" onClick={() => go(month)}>
            <img src="./mark.svg" alt="" />
            Rosterlane
          </button>
          <nav>
            {nav.map(([n, Icon]) => (
              <button
                key={n}
                className={section === n ? "on" : ""}
                aria-current={section === n ? "page" : undefined}
                onClick={() => navigate(n)}
              >
                <Icon size={18} />
                {n}
              </button>
            ))}
          </nav>
          <div className="row account">
            <button
              className="icon"
              aria-label="Roster guide"
              onClick={() => open({ kind: "help" })}
            >
              <CircleHelp size={20} />
            </button>
            <button
              className="basic profile row"
              aria-label="Workspace settings"
              onClick={() => open({ kind: "account" })}
            >
              <span className="avatar mint">OM</span>
              <span>Ops Manager</span>
              <ChevronDown size={15} />
            </button>
          </div>
        </div>
      </header>
      <main className="shell">
        {section === "Roster" ? (
          <>
            <div className="between heading">
              <div className="row">
                <h1>Monthly roster</h1>
                <span className={"badge " + (approved ? "mint" : "")}>
                  {approved ? <Check size={14} /> : <span />}
                  {approved
                    ? "Finalized"
                    : s.generated.includes(month)
                      ? "Draft"
                      : "Preview"}
                </span>
              </div>
              <div className="row">
                <button className="btn" onClick={download}>
                  <Download size={17} />
                  Export CSV
                </button>
                <button
                  className="btn primary"
                  onClick={() => open({ kind: "generate" })}
                >
                  <Sparkles size={17} />
                  Generate roster
                </button>
              </div>
            </div>
            <Roster
              {...common}
              view={view}
              setView={setView}
              month={month}
              go={setMonth}
              plan={plan}
              scope={scope}
              setScope={setScope}
            />
          </>
        ) : (
          <Directory
            {...common}
            section={section}
            key={section}
            focus={(id) => {
              go(month);
              setScope({ ...all, employee: id });
            }}
          />
        )}
        <footer className="between">
          <span className="row">
            <Database size={14} />
            {storage}
          </span>
          <button className="basic row" onClick={() => open({ kind: "log" })}>
            <History size={15} />
            Change history
          </button>
        </footer>
      </main>
      {panel && (
        <Dialog
          key={panel.kind}
          close={() => open(null)}
          title={titles[panel.kind]}
        >
          {content}
        </Dialog>
      )}
      {notice && (
        <div className="toast row" role="status">
          <ShieldCheck size={18} />
          <span>{notice.message}</span>
          {notice.undo && (
            <button onClick={() => commit(notice.undo!, "Change undone")}>
              Undo
            </button>
          )}
          <button aria-label="Dismiss" onClick={() => notify(null)}>
            <X size={16} />
          </button>
        </div>
      )}
    </>
  );
}
const root = createRoot(document.getElementById("root")!);
read()
  .then(({ state, version }) =>
    root.render(<App initial={state} version={version} />),
  )
  .catch(() =>
    root.render(
      <div className="empty">
        <h2>Couldn’t open your workspace</h2>
        <p>Check your connection and allow browser storage.</p>
        <button className="btn" onClick={() => location.reload()}>
          Try again
        </button>
      </div>,
    ),
  );
