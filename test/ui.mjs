// Exercise the built React application without a browser or remote services.
import { JSDOM } from "jsdom";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import "fake-indexeddb/auto";

const bundled = process.argv.includes("--bundle");
const html = readFileSync(
  bundled ? "release/Rosterlane.html" : "dist/index.html",
  "utf8",
);
const dom = new JSDOM(html, { url: "https://example.test/" });
const { window } = dom;
const doc = window.document;
Object.assign(globalThis, {
  window,
  document: doc,
  HTMLElement: window.HTMLElement,
  location: window.location,
  MutationObserver: window.MutationObserver,
});
window.HTMLDialogElement.prototype.showModal = function () {
  this.setAttribute("open", "");
};
window.HTMLDialogElement.prototype.close = function () {
  this.removeAttribute("open");
};
const find = (label, selector = "button", base = doc) =>
  [...base.querySelectorAll(selector)].find(
    (b) =>
      b.getAttribute("aria-label") === label ||
      b.textContent.trim() === label ||
      b.title === label,
  );
const pause = () => new Promise((resolve) => setTimeout(resolve, 40));
async function until(fn, description) {
  for (let i = 0; i < 60; i++) {
    const el = fn();
    if (el) return el;
    await pause();
  }
  throw Error(
    "Missing " + description + " in " + doc.body.textContent.slice(0, 320),
  );
}
async function click(label, base = doc) {
  const el =
    typeof label === "string"
      ? await until(() => find(label, "button", base), label)
      : label;
  assert.ok(el && !el.disabled, String(label));
  el.click();
  await pause();
}
function dayButton(person, date) {
  return [...doc.querySelectorAll("button.cell")].find((a) =>
    a.title.startsWith(person + " · " + date + " · "),
  );
}
if (bundled) {
  assert.equal(doc.querySelector("script[src],link[rel=stylesheet]"), null);
  const source = doc.querySelector("script").textContent;
  await import(
    "data:text/javascript;base64," + Buffer.from(source).toString("base64")
  );
} else
  await import("../dist/" + doc.querySelector("script").getAttribute("src"));
await until(() => dayButton("Ananya Rao", "8 Dec"), "the December roster");
assert.ok(doc.body.textContent.includes("99.7%"));
const active = () => doc.querySelector("dialog");
await click("Daily overview · 4 Dec");
assert.match(active().textContent, /2 unfilled shifts/);
assert.match(active().textContent, /Urban Thread/);
await click([...active().querySelectorAll(".switches button")].at(2));
assert.match(active().textContent, /Rohan Mehta/);
await click("Close");
console.log("Pass: daily overview, gaps and approved absences");
await click(dayButton("Ananya Rao", "8 Dec"));
const select = active().querySelector("select");
select.value = "PL";
select.dispatchEvent(new window.Event("change", { bubbles: true }));
await pause();
assert.match(active().textContent, /Arjun Sen takes over/);
await click("Save changes");
await until(
  () => dayButton("Ananya Rao", "8 Dec").textContent === "PL",
  "saved leave",
);
await click("Undo");
await until(
  () => dayButton("Ananya Rao", "8 Dec").textContent === "Day",
  "restored availability",
);
console.log("Pass: employee drawer, live backup preview, leave save and undo");
await click("Finalize");
await click("Review conflicts");
for (let i = 0; i < 4; i++) {
  await click("Find backup");
  await click(active().querySelector("input[type=radio]"));
  await click(active().querySelector(".primary"));
  await until(() => !active(), "saved manual assignment");
}
await until(
  () => doc.body.textContent.includes("All required shifts covered"),
  "no hard conflicts",
);
await click("Finalize");
await click("Finalize roster");
await until(() => doc.body.textContent.includes("Finalized"), "approved state");
console.log(
  "Pass: blocked approval, four qualified substitutes, final approval",
);
await click("Schedule");
await click(dayButton("Ananya Rao", "8 Dec"));
const leave = active().querySelector("select");
leave.value = "PL";
leave.dispatchEvent(new window.Event("change", { bubbles: true }));
await pause();
await click("Save changes");
await click("Compare changes");
assert.match(active().textContent, /2 employee-day records/);
assert.match(active().textContent, /Arjun Sen/);
assert.match(active().textContent, /Ananya Rao/);
await click("Close");
await click("Undo");
await until(
  () => doc.querySelector(".badge").textContent === "Finalized",
  "restored approved state",
);
console.log(
  "Pass: comparison against an approved roster, including both changed workers",
);
await click("Coverage");
await click(doc.querySelector("button.cell"));
assert.match(active().textContent, /staffed/);
await click("Close");
await click("Later days");
await click("Next month");
await until(
  () => doc.body.textContent.includes("January 2027"),
  "month switch",
);
assert.equal(find("Coverage").getAttribute("aria-pressed"), "true");
await click("Generate roster");
await click("Generate roster", active());
await until(() => !active(), "generated draft");
assert.equal(doc.querySelector(".badge").textContent, "Draft");
console.log("Pass: coverage details, pagination and month generation");
for (const [label, add] of [
  ["Team", "Add employee"],
  ["Brands & rules", "Add rule"],
  ["Time off", "Set availability"],
]) {
  await click(label);
  await click(add);
  assert.ok(active().querySelector("form"));
  await click("Cancel");
}
console.log("Pass: staff, rules and availability forms");
await click("Set availability");
await click("Check coverage impact");
assert.match(active().textContent, /New conflicts/);
assert.match(active().textContent, /Shift replacements/);
await click("Cancel");
await click("Brands & rules");
await click("Brands");
await click("Add brand");
const input = active().querySelector("input");
Object.getOwnPropertyDescriptor(
  window.HTMLInputElement.prototype,
  "value",
).set.call(input, "Evergreen Goods");
input.dispatchEvent(new window.Event("input", { bubbles: true }));
await pause();
await click("Save changes");
await until(() => !active(), "new brand saved");
await click("Roster");
await click(doc.querySelector(".metric.review"));
assert.match(doc.body.textContent, /Evergreen Goods has no staffing rules/);
await click("Add rule");
assert.equal(
  active().querySelector("select").selectedOptions[0].textContent,
  "Evergreen Goods",
);
await click("Cancel");
console.log("Pass: unsaved impact check and missing brand rule recovery");
window.close();
process.exit(0);
