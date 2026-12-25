# Rosterlane

[Open the live roster](https://rosterlane-ops.simmyyy56.chatgpt.site/) · [Approach note](APPROACH.md) · [Two-minute walkthrough](#reviewer-walkthrough)

No login is required. Each reviewer gets a separate workspace in their browser.

A monthly roster planner for customer operations. An operations manager can configure coverage, change availability, inspect every staffing decision, assign qualified replacements and export the full month. All names and staffing arrangements are fictional.

**Start with December 2026.** The sample has 40 employees, five pods, 25 brands, four processes and 55 operating rules. Four of 1,560 required person-shifts are purposely uncovered. The distinction between a missing worker and an overridden preference is visible in **Conflicts**.

## Offline demo

Open [the standalone app file](docs/index.html), choose **Download raw file**, then open the downloaded HTML in Chrome or Edge. The sample data is fictional and no login is required. Follow the [reviewer walkthrough](#reviewer-walkthrough) or read the [approach note](APPROACH.md).

## Run it

Use Node.js 24 LTS and npm. No API keys, environment variables or external database setup are required.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. The static demo uses IndexedDB on the current browser and origin. No login is required. **Ops Manager → Restore sample data** resets this workspace.

| Command | Result |
| --- | --- |
| `npm test` | Scheduling, sample invariants, CSV, storage and API tests |
| `npm run test:ui` | Type-check, production build and DOM tests with simulated IndexedDB |
| `npm run build` | Create a static site in `dist/` for any HTTPS static host |
| `npm run bundle` | Create `release/Rosterlane.html` with embedded assets for a portable demo |
| `npm run build && npm start` | Serve a shared SQLite workspace at http://127.0.0.1:3000 |

The optional Node server provides a central store for trusted local users. Multiple browsers connected to this server share the same versioned workspace. It creates `data/roster.sqlite` on first run. GET and PUT on `/api/workspace` read and update the state. Stale writes return HTTP 409. Refresh to get the latest changes. The server validates relationships and demand limits, regenerates finalized months and rejects missing or inconsistent approvals with HTTP 422. The server binds to loopback and has no user authentication. The shared request size limit is 10 MB. Keep it private and use fictional data. The static build intentionally isolates reviewers from each other.

## Reviewer walkthrough

1. In **Schedule**, open **Ananya Rao** on **8 Dec**. Choose **Planned leave**. Arjun Sen, the assigned backup, can take both Bloom & Co shifts. Save, then use **Undo** to restore the starting case.
2. On **4 Dec**, Rohan Mehta is already on leave. **Coverage → All brands → Urban Thread** shows **0/1** for both customer support and retention. Clear filters. Try **Finalize** to see the approval block.
3. Under **Conflicts**, select **Find backup**. Confirm Arjun Sen for each Urban Thread shift. He can work AM and PM because the windows are disjoint. Fill the two remaining Onward Gear gaps on **17 Dec** with the suggested qualified substitutes.
4. The company now has **100%** coverage. Kabir Shah's preference exception on **9 Dec** is visible. The manager can finalize and export the company CSV.
5. After approval, repeat the 8 Dec leave change. **Compare changes** lists the affected employees and the original assignments. **Export last approval** saves the earlier CSV. Undo the change to return to the approved plan.
6. For a fresh plan choose **Generate roster** and change the month. To change demand, use **Brands & rules**, edit a staffing rule and set a higher minimum for a particular date. The affected draft recalculates.

Select a date heading to see who is working, on standby or off across the company. Select a pod to see its lead and employees. Select an employee name to focus on their month. Use the date controls to page through the month. Brand and process filters display eligible employees and dim unrelated duties. **Coverage** always counts all assigned staff for matching rules. The summary, export and approval apply to the full company month.

## How I think about the design

### 1. How are the relationships modeled?

Each employee belongs to one pod. Each pod references an employee as lead. A staffing rule connects one brand, process and shift to a calendar, demand and lists of primaries and backups. The lists permit many-to-many allocations without duplicating people. Skills and shift availability belong to the employee. Date exceptions and one-day assignments are keyed by stable IDs. See [the model](src/model.ts) and [sample data](src/seed.ts).

### 2. How is the roster generated and checked?

Each unit of a rule's minimum becomes one required seat. For each date and shift the planner rechecks manual assignments, then connects remaining seats to eligible employees. A person can fill at most one seat in that shift. A min-cost maximum flow solver finds the largest possible matching, then minimizes preference exceptions and use of backups. Reverse edges let it move an earlier assignment to avoid leaving a scarce skill uncovered. It recalculates the month from the same inputs after edits. See [the solver](src/engine.ts).

A seat is either assigned to an eligible person or explicitly vacant. The plan records blocked candidates and reasons. Approval requires at least one rule per brand, at least one required seat, zero unfilled seats and zero invalid overrides. The tests compare the matcher with exhaustive enumeration on 80 small graphs and check all allocations across three months.

### 3. How are single-owner and shared brands different?

Twenty brands have one dedicated owner each. Five have three primary employees each with overlapping support skills and separate afternoon responsibilities. Five additional relief specialists support multiple accounts. Backup eligibility does not change the owner count. The same algorithm handles both patterns by matching people to required seats, never simply counting names at a brand.

### 4. What if the only employee is unavailable?

Every affected rule loses that employee as a candidate. Approved backups are considered automatically. Without one, each unfilled shift is shown separately. The manager can approve a one-day substitute with the right process skill and a free shift after confirming brand training. The 4 Dec and 8 Dec examples demonstrate both outcomes.

### 5. How are conflicting requirements and shortages handled?

Weekly offs, approved absence, shift limits, skills and one job per window are hard constraints. A required shift wins over a preferred day off. When a hard constraint prevents coverage, the system leaves an explicit gap. A now-invalid manual assignment is ignored and flagged even if another employee fills its seat. The manager can clear it or change the rule. Soft exceptions remain visible after approval.

### 6. What is automatic, and what stays with a person?

The app automates eligibility checks, matching, revalidation, substitute ranking and reporting. A manager owns demand, skills, approved absence, off-day exceptions, cross-brand substitutions and final approval. A free person with a process skill may still need client-specific training. The planner cannot infer that approval from a calendar.

### 7. What if the team and brand count doubled?

At 80 employees and 50 brands I would measure generation time and rendering separately, index eligibility by process and shift, and recompute only affected dates. I would move matching into a worker if it blocked interaction. For concurrent users I would normalize employee, rule, absence and plan tables, then use per-month versions so two managers can edit different months without a conflict.

### 8. What would I improve with another week?

I would implement an immutable archive of every approval, sign-off by pod leads and server-enforced roles. Next I would add a cross-day optimizer for consecutive-day limits and fair weekend rotation. Those rules couple days together, so independent matching alone would be insufficient.

## Checking the impact of changes

Choose **Check coverage impact** in the employee, staffing rule, availability or holiday form before saving. Availability and holiday previews inspect all changed dates. Employee and rule previews cover the selected month. The report separates new conflicts, resolved conflicts and reassignments. This catches situations where total gaps stay constant while one client loses coverage and another gains it.

[Approval comparison](src/approvals.ts) uses the date and employee ID to compare exported fields. [The API](server.mjs) recalculates a roster before accepting it as finalized. Unsatisfied drafts can be saved for later review.

## Assumptions and boundaries

- All dates are local operating dates in India. AM runs 10 am to 2 pm and PM runs 3 pm to 7 pm IST. A full day contains both shifts. An employee can cover different brands in different shifts.
- A specific date overrides the operating calendar, including closures. Otherwise the calendar decides whether the shift opens, then weekday minimums override the default. Holidays are configurable sample dates, not an official calendar.
- Weekly offs are fixed unless a manager records an explicit availability override. Preferences are penalties per worked shift. The algorithm staffs the minimum. Spare employees are marked standby. There is no automatic rotation or overtime balancing.
- A valid manual assignment is fixed before optimization and can constrain the remaining solution. Automatic candidates are limited to assigned primaries and backups. Suggestions outside those lists require a one-day manager decision.
- A live preview exists for every month. Generate records a draft and can clear just that month's manual decisions. Finalize saves the last approved employee-day rows for that month. After a scheduling edit the planner rechecks approved months. Only changed or invalid months reopen automatically. The old copy remains available for comparison until the next approval. The change history keeps 50 entries. No notifications are sent.
- AI assistance was used for implementation, test design and documentation. Scheduling is deterministic and does not call an AI service.

[Short approach note](APPROACH.md) · [Automated tests](test/roster.test.ts) · [Interface checks](test/ui.mjs)

## Prebuilt reviewer copy

The included `docs/index.html` is a standalone build. To publish on GitHub Pages, choose the main branch and the /docs folder under Settings > Pages. After changing the source, run `npm run bundle` and copy `release/Rosterlane.html` to `docs/index.html` before deploying again. Run `node test/ui.mjs --bundle` to test the generated standalone file.
