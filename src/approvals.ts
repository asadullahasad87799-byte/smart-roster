import type { State, ApprovedRows } from "./model.ts";
import { generate, rosterRows, columns } from "./engine.ts";

// Compare by employee ID and date. Reordering the directory is not a roster edit.
export function changesSince(before: ApprovedRows, after: ApprovedRows) {
  const changes = [];
  for (const id of new Set([...Object.keys(before), ...Object.keys(after)])) {
    const previous = before[id],
      current = after[id];
    const fields = columns.flatMap((field, idx) => {
      const old = previous?.[idx] ?? "",
        next = current?.[idx] ?? "";
      return old === next ? [] : [{ field, old, next }];
    });
    if (fields.length)
      changes.push({
        id,
        date: (current ?? previous)[0],
        person: (current ?? previous)[2],
        fields,
      });
  }
  return changes.sort(
    (a, b) => a.date.localeCompare(b.date) || a.person.localeCompare(b.person),
  );
}

export function approve(s: State, month: string) {
  const plan = generate(s, month);
  if (!plan.valid)
    throw Error("Resolve coverage and setup issues before approving.");
  s.generated = [...new Set([...s.generated, month])];
  s.finalized = [...new Set([...s.finalized, month])];
  s.approvedRows ??= {};
  s.approvedRows[month] = rosterRows(s, plan);
}

// Migrate older workspaces that recorded only a month marker.
// Retain the accepted rows for comparison even if an edit has reopened the month.
export function revalidate(previous: State, next: State) {
  const reopened: string[] = [];
  next.finalized = previous.finalized.filter((month) => {
    const old =
      previous.approvedRows?.[month] ??
      rosterRows(previous, generate(previous, month));
    next.approvedRows ??= {};
    next.approvedRows[month] = old;
    const plan = generate(next, month);
    if (plan.valid && !changesSince(old, rosterRows(next, plan)).length)
      return true;
    reopened.push(month);
    return false;
  });
  return reopened;
}

export function validApprovals(s: State) {
  return s.finalized.every((month) => {
    if (!s.generated.includes(month) || !s.approvedRows?.[month]) return false;
    const plan = generate(s, month);
    return (
      plan.valid &&
      !changesSince(s.approvedRows[month], rosterRows(s, plan)).length
    );
  });
}
