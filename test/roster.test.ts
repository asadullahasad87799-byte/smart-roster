import { test } from "node:test";
import assert from "node:assert/strict";
import { sample } from "../src/seed.ts";
import {
  generate,
  scheduleDay,
  candidates,
  status,
  csv,
} from "../src/engine.ts";
import {
  datesIn,
  nextMonth,
  changeLeave,
  dayOff,
  eligible,
  key,
  required,
  weekday,
} from "../src/model.ts";
import type { State } from "../src/model.ts";
import { createWorkspace } from "../server.mjs";

const month = "2026-12",
  tue = month + "-08";
test("realistic assignments and stable demo counts", () => {
  const s = sample();
  assert.equal(s.employees.length, 40);
  assert.equal(s.pods.length, 5);
  for (const p of s.pods)
    assert.ok(s.employees.some((e) => e.pod === p.id && e.id === p.lead));
  const counts = s.brands.map(
    (b) =>
      new Set(s.rules.filter((r) => r.brand === b.id).flatMap((r) => r.primary))
        .size,
  );
  assert.equal(counts.filter((n) => n === 1).length, 20);
  assert.equal(counts.filter((n) => n === 3).length, 5);
  const p = generate(s, month);
  assert.deepEqual(
    [p.total, p.gaps, p.hard.length, p.issues.length, p.valid],
    [1560, 4, 4, 5, false],
  );
});
test("valid calendars over a leap year and year boundary", () => {
  assert.equal(datesIn("2028-02").length, 29);
  assert.equal(datesIn("2027-02").length, 28);
  assert.equal(nextMonth(month, 1), "2027-01");
  assert.equal(nextMonth("2027-01", -1), month);
});
test("specific dates override holiday closures, then weekday and baseline", () => {
  const r = sample().rules[2];
  assert.equal(required(r, "2026-12-06", false), 0);
  assert.equal(required(r, tue, true), 0);
  r.calendar = "daily";
  assert.equal(required(r, "2026-12-06", false), 1);
  assert.equal(required(r, tue, true), 0);
  r.calendar = "always";
  r.byDay[2] = 2;
  assert.equal(required(r, tue, true), 2);
  r.dates[tue] = 0;
  assert.equal(required(r, tue, true), 0);
  r.calendar = "standard";
  r.dates[tue] = 3;
  assert.equal(required(r, tue, true), 3);
});
test("every staffed seat satisfies hard constraints and no overlapping shifts", () => {
  const s = sample();
  for (const m of [month, "2027-01", "2028-02"]) {
    const p = generate(s, m);
    for (const d of p.days) {
      const seen = new Set();
      for (const a of d.seats) {
        if (!a.worker) continue;
        const e = a.worker,
          k = e.id + a.rule.shift;
        assert.ok(!seen.has(k));
        seen.add(k);
        assert.ok(eligible(e, a.rule));
        assert.ok([...a.rule.primary, ...a.rule.backups].includes(e.id));
        assert.equal(dayOff(s, e, d.date), null);
      }
      for (const r of s.rules)
        assert.equal(
          d.seats.filter((a) => a.rule === r).length,
          required(r, d.date, !!s.holidays[d.date]),
        );
    }
  }
});
test("a sole employee on leave creates two gaps, then restoring availability clears both", () => {
  const s = sample(),
    before = scheduleDay(s, tue);
  assert.equal(before.issues.length, 0);
  changeLeave(s, "e1", tue, tue, "PL");
  assert.equal(
    scheduleDay(s, tue).issues.filter((i) => i.kind === "gap").length,
    2,
  );
  changeLeave(s, "e1", tue, tue, "");
  assert.deepEqual(scheduleDay(s, tue), before);
});
test("an assigned backup takes both shifts when the sole owner is absent", () => {
  const s = sample();
  s.leave[key(tue, "e0")] = "PL";
  const d = scheduleDay(s, tue);
  assert.equal(d.issues.length, 0);
  assert.equal(d.jobs.get("e7")?.length, 2);
  assert.equal(status(s, s.employees[0], d), "PL");
});
test("one absence on a shared brand can be absorbed", () => {
  const s = sample(),
    day = "2026-12-14";
  assert.equal(s.leave[key(day, "e20")], "PL");
  assert.equal(scheduleDay(s, day).issues.length, 0);
});
test("working on preferred day is a warning, weekly off is mandatory", () => {
  const s = sample();
  assert.ok(
    scheduleDay(s, "2026-12-09").issues.some((i) => i.kind === "preference"),
  );
  assert.equal(status(s, s.employees[0], scheduleDay(s, "2026-12-06")), "OFF");
  s.leave[key("2026-12-06", "e0")] = "WORK";
  assert.equal(status(s, s.employees[0], scheduleDay(s, "2026-12-06")), "Day");
});
test("ranges across months are inclusive and removable", () => {
  const s = sample();
  changeLeave(s, "e3", "2026-12-31", "2027-01-02", "CO");
  for (const d of ["2026-12-31", "2027-01-01", "2027-01-02"])
    assert.equal(s.leave[key(d, "e3")], "CO");
  changeLeave(s, "e3", "2026-12-31", "2027-01-02", "");
  assert.ok(!s.leave[key("2027-01-01", "e3")]);
});
test("all demo gaps can be fixed without moving any existing assignment", () => {
  const s = sample();
  for (const i of generate(s, month).hard) {
    const d = scheduleDay(s, i.date),
      a = d.seats.find((t) => t.id === i.seat!.id)!;
    const choices = candidates(s, d, a);
    assert.ok(choices.length);
    if (i.date.endsWith("04")) assert.equal(choices[0].name, "Arjun Sen");
    s.pins[a.id] = choices[0].id;
    const after = scheduleDay(s, i.date);
    for (const before of d.seats.filter((t) => t.worker))
      assert.equal(
        before.worker!.id,
        after.seats.find((t) => t.id === before.id)!.worker!.id,
      );
  }
  const p = generate(s, month);
  assert.ok(p.valid);
  assert.equal(p.coverage, 100);
  assert.equal(p.issues[0].kind, "preference");
});
test("a duplicate override across brands blocks approval and never double books", () => {
  const s = sample(),
    d = scheduleDay(s, tue);
  const am = d.seats.filter((a) => a.rule.shift === "AM");
  s.pins[am[0].id] = "e0";
  s.pins[am[1].id] = "e0";
  const day = scheduleDay(s, tue);
  assert.match(day.issues[0].reason, /Already covering/);
  assert.equal(
    day.jobs.get("e0")?.filter((a) => a.rule.shift === "AM").length,
    1,
  );
});
test("changed calendars and absence invalidate old pins", () => {
  const s = sample(),
    seat = scheduleDay(s, tue).seats[0];
  s.pins[seat.id] = "e0";
  s.leave[key(tue, "e0")] = "NA";
  const d = scheduleDay(s, tue);
  assert.ok(!d.jobs.has("e0"));
  assert.ok(d.issues.some((i) => i.kind === "manual"));
  seat.rule.dates[tue] = 0;
  assert.match(scheduleDay(s, tue).issues[0].reason, /no longer exists/);
});
test("incompatible shift, missing skill and increased minimum are real shortages", () => {
  const s = sample(),
    r = s.rules[2];
  s.employees[1].shift = "PM";
  r.dates[tue] = 3;
  const d = scheduleDay(s, tue);
  assert.equal(d.issues.filter((i) => i.kind === "gap").length, 3);
  assert.match(d.issues[0].reason, /Outside shift/);
  s.employees[1].shift = "Both";
  s.employees[1].skills = [];
  assert.match(scheduleDay(s, tue).issues[0].reason, /Missing process skill/);
});
test("augmenting paths free a scarce employee for another brand", () => {
  const s = sample();
  s.rules = [s.rules[0], s.rules[2]];
  s.rules[0].primary = ["e0", "e1"];
  s.rules[0].backups = [];
  s.rules[1].primary = ["e0"];
  assert.deepEqual(
    scheduleDay(s, tue).seats.map((a) => a.worker?.id),
    ["e1", "e0"],
  );
  s.employees[0].prefer = weekday(tue);
  assert.equal(scheduleDay(s, tue).issues[0].kind, "preference");
  s.rules[1].backups = ["e2"];
  assert.ok(!scheduleDay(s, tue).jobs.has("e0"));
});
test("small random graphs agree with independent exhaustive search", () => {
  let seed = 81;
  function next() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  for (let n = 0; n < 80; n++) {
    const s: State = sample();
    s.rules = s.rules.filter((r) => r.process === "p0").slice(0, 4);
    s.employees = s.employees.slice(0, 4);
    s.employees.forEach((e) => (e.prefer = next() < 0.4 ? 2 : -1));
    for (const r of s.rules) {
      r.primary = [];
      r.backups = [];
      for (const e of s.employees)
        if (next() < 0.64) (next() < 0.5 ? r.primary : r.backups).push(e.id);
    }
    function optimum(i: number, ids: string[]): number {
      if (i === s.rules.length) return 0;
      const r = s.rules[i];
      return Math.min(
        100 + optimum(i + 1, ids),
        ...[...r.primary, ...r.backups]
          .filter((id) => !ids.includes(id))
          .map(
            (id) =>
              (s.employees.find((e) => e.id === id)!.prefer === 2 ? 5 : 0) +
              Number(r.backups.includes(id)) +
              optimum(i + 1, [...ids, id]),
          ),
      );
    }
    const actual = scheduleDay(s, tue).seats.reduce(
      (cost, a) =>
        cost +
        (!a.worker
          ? 100
          : (a.worker.prefer === 2 ? 5 : 0) +
            Number(a.rule.backups.includes(a.worker.id))),
      0,
    );
    assert.equal(actual, optimum(0, []));
  }
});
test("CSV includes gaps, quotes and formula-safe names", () => {
  const s = sample();
  s.employees[0].name = '=Test,"X"';
  const text = csv(s, generate(s, month));
  assert.match(text, /GAP/);
  assert.ok(text.includes(`"'=Test,""X"""`));
});
test("SQLite persists edits and rejects stale revisions", () => {
  const store = createWorkspace(":memory:");
  const initial = store.read();
  assert.equal(initial.version, 0);
  assert.equal(store.save(sample(), 0), true);
  assert.equal(store.save({}, 0), false);
  assert.deepEqual(store.read().state, sample());
  store.close();
});

test("shared REST handlers read and update the same versioned workspace", async () => {
  const { server } = await import("../server.mjs");
  const { Readable } = await import("node:stream");
  const db = createWorkspace(":memory:");
  const app = server(db);
  function request(
    method: string,
    data?: unknown,
    origin = "http://local.test",
  ) {
    return new Promise<{ status: number; body: any }>((resolve) => {
      let status = 0;
      const req = Object.assign(
        Readable.from(data ? [Buffer.from(JSON.stringify(data))] : []),
        {
          url: "/api/workspace",
          method,
          headers: {
            origin,
            host: "local.test",
            "content-type": "application/json",
          },
        },
      );
      app.emit("request", req, {
        writeHead(code: number) {
          status = code;
        },
        end(body: string) {
          resolve({ status, body: JSON.parse(body) });
        },
      });
    });
  }
  const value = { version: 0, state: sample() };
  assert.equal((await request("GET")).body.version, 0);
  assert.equal(
    (await request("PUT", value, "http://external.test")).status,
    403,
  );
  assert.equal((await request("PUT", {})).status, 400);
  assert.equal((await request("PUT", value)).status, 200);
  assert.equal((await request("PUT", value)).status, 409);
  assert.deepEqual((await request("GET")).body, {
    version: 1,
    state: value.state,
  });
  const valid = sample();
  approve(valid, "2027-01");
  assert.equal(
    (await request("PUT", { state: valid, version: 1 })).status,
    200,
  );
  valid.leave[key("2027-01-05", "e1")] = "PL";
  assert.equal(
    (await request("PUT", { state: valid, version: 2 })).status,
    422,
  );
  assert.equal((await request("GET")).body.version, 2);
  db.close();
});

import {
  approve,
  revalidate,
  validApprovals,
  changesSince,
} from "../src/approvals.ts";
import { impact } from "../src/impact.ts";
import { validWorkspace } from "../src/validation.ts";
import { rosterRows } from "../src/engine.ts";

test("a dated change keeps February approved and preserves the January baseline", () => {
  const s = sample();
  approve(s, "2027-01");
  approve(s, "2027-02");
  const draft = structuredClone(s);
  draft.leave[key("2027-01-05", "e1")] = "PL";
  assert.ok(!validApprovals(draft));
  assert.deepEqual(revalidate(s, draft), ["2027-01"]);
  assert.deepEqual(draft.finalized, ["2027-02"]);
  assert.equal(validApprovals(draft), true);
  assert.deepEqual(s.approvedRows, draft.approvedRows);
  const diff = changesSince(
    draft.approvedRows!["2027-01"],
    rosterRows(draft, generate(draft, "2027-01")),
  );
  assert.equal(diff.length, 1);
  assert.equal(diff[0].person, "Rohan Mehta");
  assert.deepEqual(
    diff[0].fields.map((f) => f.field),
    ["Status", "AM", "PM"],
  );
  assert.throws(() => approve(draft, "2027-01"));
});

test("approval detects changed assignments even at 100 percent coverage", () => {
  const s = sample();
  approve(s, "2027-01");
  const draft = structuredClone(s);
  draft.leave[key("2027-01-05", "e0")] = "PL";
  assert.ok(generate(draft, "2027-01").valid);
  assert.ok(!validApprovals(draft));
  assert.deepEqual(revalidate(s, draft), ["2027-01"]);
  approve(draft, "2027-01");
  assert.ok(validApprovals(draft));
});
test("brands without staffing rules block approvals and appear in exports", () => {
  const s = sample();
  s.brands.push({ id: "new", name: "Fresh Goods" });
  const p = generate(s, "2027-02");
  assert.equal(p.unconfigured.length, 1);
  assert.equal(p.valid, false);
  assert.match(csv(s, p), /Fresh Goods has no staffing rule/);
});
test("shared input checks reject dangling references, duplicate rules and bad demand", () => {
  const s = sample();
  assert.ok(validWorkspace(s));
  s.rules[0].dates[tue] = -1;
  assert.ok(!validWorkspace(s));
  s.rules[0].dates[tue] = 2;
  s.rules[0].primary.push("removed");
  assert.ok(!validWorkspace(s));
  s.rules[0].primary.pop();
  s.rules.push({ ...s.rules[0], id: "duplicate" });
  assert.ok(!validWorkspace(s));
});
test("impact preview separates new gaps from replacements for a leave range", () => {
  const s = sample();
  const draft = structuredClone(s);
  changeLeave(draft, "e0", "2026-12-08", "2026-12-09", "PL");
  const result = impact(s, draft, "absence", month);
  assert.equal(result.dates.length, 2);
  assert.equal(result.reassigned.length, 2);
  assert.equal(result.opened.length, 2);
  assert.match(result.opened[0], /9 Dec 2026/);
  assert.match(result.reassigned[0], /Arjun Sen replaces Ananya Rao/);
});
test("a zero net change still shows which brand gained and lost cover", () => {
  const s = sample();
  const d = structuredClone(s);
  delete d.leave[key("2026-12-04", "e1")];
  d.leave[key("2026-12-04", "e2")] = "PL";
  const result = impact(s, d, "absence", month);
  assert.equal(result.opened.length, 2);
  assert.equal(result.resolved.length, 2);
  assert.match(result.opened[0], /Terra Home/);
  assert.match(result.resolved[0], /Urban Thread/);
});
