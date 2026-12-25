# Rosterlane — approach note

A process can be uncovered even when somebody at the brand is working. The planner therefore represents demand as the number of people required for a particular brand, process, date and shift. It builds availability independently from the employee’s weekly off, approved exceptions, skills and shift limits.

The React and TypeScript client expands minimums into individual seats. For each shift, a maximum matching fills as many seats as possible. Costs favor honoring preferences and using primaries, in that order. A manager’s valid one-day assignment is fixed before matching. Automatic alternatives stay within the approved pool. Suggestions outside it require a manager to confirm training. The algorithm never assigns an absent person to hide a shortage.

On 4 December, the sole Urban Thread employee is on leave. Two separate gaps appear. Assigning one available substitute to the morning fixes only customer support. Retention remains open until the afternoon is staffed. This is the key check behind the coverage view and the approval gate.

The demo uses browser storage for isolated reviews. The optional shared Node API stores the workspace in SQLite, checks versions and revalidates approvals. If a change alters an approved month, the manager can compare it with the last approved roster and export that copy. With two non-overlapping shifts and fixed weekly offs, each shift can be solved independently. Fair weekend rotations and rest periods across shifts would require a longer planning horizon.
