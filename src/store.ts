import { openDB } from "idb";
import { revalidate } from "./approvals.ts";
import { sample } from "./seed.ts";
import type { State } from "./model.ts";

type Version = { state: State; version: number };
export const central = !!document.querySelector('meta[name="roster-api"]');
const local = central
  ? null
  : openDB("rosterlane", 1, {
      upgrade(db) {
        db.createObjectStore("workspace");
      },
    });
export async function read(): Promise<Version> {
  const version = await loadWorkspace();
  // Earlier demo versions stored only approval flags.
  if (version.state.finalized.some((m) => !version.state.approvedRows?.[m])) {
    const migrated = structuredClone(version.state);
    revalidate(version.state, migrated);
    return { ...version, state: migrated };
  }
  return version;
}
async function loadWorkspace(): Promise<Version> {
  if (local)
    return (
      (await (await local).get("workspace", "current")) ?? {
        state: sample(),
        version: 0,
      }
    );
  const r = await fetch("/api/workspace");
  if (!r.ok) throw Error("Could not load your workspace");
  const data = await r.json();
  return { state: data.state ?? sample(), version: data.version };
}
export async function save(state: State, version: number) {
  const changed = "Edited in another tab. Reload before making more changes.";
  if (local) {
    const t = (await local).transaction("workspace", "readwrite");
    if (((await t.store.get("current"))?.version ?? 0) !== version)
      throw Error(changed);
    await t.store.put({ state, version: version + 1 }, "current");
    await t.done;
    return;
  }
  const res = await fetch("/api/workspace", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ state, version }),
  });
  if (res.status === 409) throw Error(changed);
  if (res.status === 422)
    throw Error("Approval rejected. Reload and review the affected roster.");
  if (res.status === 413)
    throw Error("This workspace exceeds the shared server’s 10 MB limit.");
  if (!res.ok) throw Error("Unable to save. Check the server and try again.");
}
