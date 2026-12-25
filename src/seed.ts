import { key } from "./model.ts";
import type { State, Rule, Employee } from "./model.ts";

const teams = [
  [
    "Orchid",
    "Ananya Rao",
    "Rohan Mehta",
    "Isha Kapoor",
    "Dev Sharma",
    "Priya Nair",
    "Kabir Shah",
    "Neha Iyer",
    "Arjun Sen",
  ],
  [
    "Cedar",
    "Aarav Gupta",
    "Maya Verma",
    "Zoya Khan",
    "Kunal Jain",
    "Diya Joshi",
    "Vivek Bose",
    "Tara Das",
    "Om Kulkarni",
  ],
  [
    "Coral",
    "Meera Pillai",
    "Nikhil Batra",
    "Sara Ali",
    "Aditya Singh",
    "Ira Roy",
    "Vihaan Patil",
    "Anika Menon",
    "Rahul Nath",
  ],
  [
    "Maple",
    "Akash Kumar",
    "Sneha Reddy",
    "Riya Malhotra",
    "Yash Soni",
    "Asha Paul",
    "Naina Gill",
    "Sahil Desai",
    "Joel Thomas",
  ],
  [
    "Indigo",
    "Sana Sheikh",
    "Dhruv Arora",
    "Pooja Mishra",
    "Raj Khanna",
    "Kavya Bansal",
    "Farah Ahmed",
    "Samir Rao",
    "Aditi Pandey",
  ],
];
const clients = [
  "Bloom & Co",
  "Urban Thread",
  "Terra Home",
  "Pureleaf",
  "Nova Fit",
  "Bean Circuit",
  "Alto Goods",
  "Solecraft",
  "Root Theory",
  "Mira Beauty",
  "Kora Studio",
  "Sunloom",
  "Luna Living",
  "Indie Pets",
  "Aster Skin",
  "Grainbox",
  "Oak & Ink",
  "Onward Gear",
  "Salt & Sage",
  "Threadline",
  "Fable Kids",
  "Nook Works",
  "Citrus Club",
  "Veda Tea",
  "Stride Lab",
];

export function sample(): State {
  const s: State = {
    employees: [],
    rules: [],
    pods: [],
    processes: ["Customer support", "Cart conversion", "Retention", "NDR"].map(
      (name, i) => ({ name, id: "p" + i }),
    ),
    brands: clients.map((name, i) => ({ id: "b" + i, name })),
    holidays: {
      "2026-12-25": "Christmas",
      "2027-01-01": "New Year’s Day",
      "2027-01-26": "Republic Day",
      "2027-08-15": "Independence Day",
      "2027-10-02": "Gandhi Jayanti",
      "2027-12-25": "Christmas",
    },
    leave: {},
    pins: {},
    finalized: [],
    generated: ["2026-12"],
    log: [],
  };
  teams.forEach(([label, ...people], i) => {
    const pod = "pod" + i;
    const who = (j: number) => "e" + (8 * i + j);
    s.pods.push({ id: pod, name: label, lead: who(0) });
    people.forEach((name, j) => {
      const e: Employee = {
        id: who(j),
        name,
        pod,
        shift: "Both",
        off: [0, 0, 0, 0, 2, 4, 6, 3][j],
        prefer: -1,
        skills: [],
      };
      if (j === 5) e.prefer = 3;
      if (j === 7) e.skills = ["p0", "p1", "p2", "p3"];
      s.employees.push(e);
    });
    function rule(
      b: number,
      p: number,
      shift: Rule["shift"],
      calendar: Rule["calendar"],
      primary: number[],
      backups: number[] = [],
      byDay: Rule["byDay"] = {},
    ) {
      const process = "p" + p;
      for (const j of [...primary, ...backups]) {
        const e = s.employees.find((e) => e.id === who(j))!;
        if (!e.skills.includes(process)) e.skills.push(process);
      }
      s.rules.push({
        id: "r" + s.rules.length,
        brand: "b" + (i * 5 + b),
        process,
        shift,
        calendar,
        min: 1,
        byDay,
        dates: {},
        primary: primary.map(who),
        backups: backups.map(who),
      });
    }
    // A cross-trained relief employee is distinct from a dedicated owner.
    for (let b = 0; b < 4; b++) {
      const backup = b === 0 ? [7] : [];
      rule(b, 0, "AM", b === 0 ? "always" : "standard", [b], backup);
      rule(
        b,
        1 + ((b + i) % 3),
        "PM",
        b === 0 ? "daily" : "standard",
        [b],
        backup,
      );
    }
    rule(4, 0, "AM", "always", [4, 5], [6, 7], { 1: 2, 5: 2 });
    rule(4, 2, "PM", "daily", [4, 5], [7]);
    rule(4, 3, "PM", "standard", [6], [7]);
  });
  const absences: [string, number, "PL" | "CO" | "NA"][] = [
    ["04", 1, "PL"],
    ["07", 6, "CO"],
    ["09", 4, "PL"],
    ["11", 13, "PL"],
    ["14", 20, "PL"],
    ["15", 0, "CO"],
    ["17", 26, "CO"],
    ["19", 12, "PL"],
    ["21", 37, "NA"],
    ["24", 36, "PL"],
    ["28", 30, "CO"],
  ];
  for (const [day, person, type] of absences)
    s.leave[key("2026-12-" + day, "e" + person)] = type;
  return s;
}
