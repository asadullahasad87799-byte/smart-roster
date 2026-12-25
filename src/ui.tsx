import { useEffect, useRef } from "react";
import type { ReactNode } from "react";
import { ChevronDown, X, Search, Plus, AlertTriangle } from "lucide-react";
import type { Employee, Named, State, Rule } from "./model.ts";
import { name } from "./model.ts";
import type { Day, Seat, Issue } from "./engine.ts";

export type Panel =
  | { kind: "summary"; day: Day }
  | { kind: "compare" }
  | { kind: "day"; person: Employee; day: Day }
  | { kind: "seat"; day: Day; seat: Seat }
  | { kind: "coverage"; day: Day; rule: Rule }
  | {
      kind: "employee" | "pod" | "brand" | "process" | "rule" | "holiday";
      id?: string;
      brandId?: string;
    }
  | { kind: "absence"; date?: string; id?: string }
  | {
      kind:
        "generate" | "help" | "account" | "reset" | "month" | "final" | "log";
    }
  | { kind: "issue"; issue: Issue };
export type Edit = (
  description: string,
  update: (s: State) => void,
  keep?: boolean,
) => void;
export type Common = { s: State; edit: Edit; open: (p: Panel | null) => void };
export const colors = [
  "violet",
  "azure",
  "apricot",
  "pink",
  "mint",
  "sky",
  "rose",
  "sand",
];
export function Avatar({ person }: { person: Named }) {
  const idx = Number(person.id.replace(/\D/g, "").slice(0, 4)) % colors.length;
  return (
    <span className={"avatar " + colors[idx]}>
      {person.name
        .split(/\s+/)
        .slice(0, 2)
        .map((n) => n[0])
        .join("")
        .toUpperCase()}
    </span>
  );
}
export function affiliation(s: State, id: string) {
  const brands = [
    ...new Set(
      s.rules.filter((r) => r.primary.includes(id)).map((r) => r.brand),
    ),
  ];
  return brands.length
    ? brands.map((b) => name(s.brands, b)).join(", ")
    : s.rules.some((r) => r.backups.includes(id))
      ? "Relief specialist"
      : "No assignment";
}
export function Identity({ s, person }: { s: State; person: Employee }) {
  const detail = affiliation(s, person.id);
  return (
    <span className="row identity">
      <Avatar person={person} />
      <span>
        <strong>{person.name}</strong>
        <small title={detail}>{detail}</small>
      </span>
    </span>
  );
}
export function Filter({
  label,
  value,
  onChange,
  list,
  icon,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  list: Named[];
  icon?: ReactNode;
}) {
  return (
    <label className={"filter row " + (value ? "selected" : "")}>
      {icon}
      <span>{value ? name(list, value) : label}</span>
      <ChevronDown size={15} />
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">{label}</option>
        {list.map((i) => (
          <option key={i.id} value={i.id}>
            {i.name}
          </option>
        ))}
      </select>
    </label>
  );
}
export function SearchBox({
  value,
  onChange,
  label = "Search employees",
}: {
  value: string;
  onChange: (v: string) => void;
  label?: string;
}) {
  return (
    <div className="search row">
      <Search size={17} />
      <input
        type="search"
        aria-label={label}
        placeholder={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}
export function Dialog({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      el.close();
      document.body.style.overflow = "";
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="drawer">
        <div className="between dtitle">
          <h2>{title}</h2>
          <button
            type="button"
            className="icon"
            aria-label="Close"
            onClick={close}
          >
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
export function Empty({
  title,
  detail,
  action,
  onClick,
}: {
  title: string;
  detail?: string;
  action?: string;
  onClick?: () => void;
}) {
  return (
    <div className="empty">
      <h3>{title}</h3>
      {detail && <p>{detail}</p>}
      {action && (
        <button className="btn" onClick={onClick}>
          {action}
        </button>
      )}
    </div>
  );
}
export function Add({
  children,
  onClick,
}: {
  children: ReactNode;
  onClick: () => void;
}) {
  return (
    <button className="btn primary" onClick={onClick}>
      <Plus size={18} />
      {children}
    </button>
  );
}
export function Alert({ children }: { children: ReactNode }) {
  return (
    <div className="warning row">
      <AlertTriangle size={18} />
      <div>{children}</div>
    </div>
  );
}
export function Options({ list }: { list: Named[] }) {
  return (
    <>
      {list.map((i) => (
        <option value={i.id} key={i.id}>
          {i.name}
        </option>
      ))}
    </>
  );
}
export function ConfirmDelete({
  onClick,
  label = "Remove",
}: {
  onClick: () => void;
  label?: string;
}) {
  return (
    <button
      type="button"
      onClick={() => {
        if (
          confirm(
            label +
              " this record? You can undo this change from the confirmation message.",
          )
        )
          onClick();
      }}
      className="link danger"
    >
      {label}
    </button>
  );
}
