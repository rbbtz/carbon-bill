/**
 * The arithmetic of New York City's Local Law 97.
 * Limits and factors come from the city rule 1 RCNY 103-14 and Administrative Code 28-320.3.1.1.
 */
import types from "./types.json" with { type: "json" };

export type Period = "now" | "2030";
/** Property type, 2024 to 2029 limit and 2030 to 2034 limit, both in metric tons of CO2e per square foot. */
export const TYPES = types as [string, number, number][];
export const FINE = 268;

/** Metric tons of CO2e for each unit of energy. Fuels and steam are per thousand kBtu, power is per kWh. */
export const FACTORS = {
  power: { now: 0.000288962, "2030": 0.000145 },
  gas: { now: 0.05311, "2030": 0.05311 },
  oil2: { now: 0.07421, "2030": 0.07421 },
  oil4: { now: 0.07529, "2030": 0.07529 },
  steam: { now: 0.04493, "2030": 0.0432 },
  diesel: { now: 0.07421, "2030": 0.07421 },
} as const;
export const FUELS = ["gas", "oil2", "oil4", "steam", "diesel"] as const;

/** One row of the city data file. See tools/build.py for how it is made. */
export type Row = [
  address: string,
  borough: number,
  zip: string,
  year: number,
  uses: number[],
  power: number,
  fuels: number[],
  history: number[],
  city: number,
];
export const BOROUGHS = ["Manhattan", "Brooklyn", "Queens", "Bronx", "Staten Island"];

export type Building = {
  address: string;
  borough: string;
  zip: string;
  year: number;
  uses: { type: number; area: number }[];
  area: number;
  power: number;
  fuels: number[];
  history: number[];
  city: boolean;
};

export function open(r: Row): Building {
  const uses = [];
  for (let i = 0; i < r[4].length; i += 2) uses.push({ type: r[4][i], area: r[4][i + 1] });
  return {
    address: r[0],
    borough: BOROUGHS[r[1]] ?? "New York",
    zip: r[2],
    year: r[3],
    uses,
    area: uses.reduce((a, u) => a + u.area, 0),
    power: r[5],
    fuels: r[6],
    history: r[7],
    city: r[8] === 1,
  };
}
export const limit = (b: Pick<Building, "uses">, p: Period) => b.uses.reduce((a, u) => a + u.area * TYPES[u.type][p === "now" ? 1 : 2], 0);

export type Plan = {
  /** Share of all energy use removed, 0 to 1. */ save: number /** Share of fuel and steam use moved to heat pumps, 0 to 1. */;
  pumps: number;
};
export const NONE: Plan = { save: 0, pumps: 0 };
/** Heat pumps deliver about 2.5 units of heat for each unit of power. Boilers deliver about 0.8 for each unit of fuel. */
export const PUMP = 2.5;
export const BOILER = 0.8;
const KBTU_PER_KWH = 3.412;

export function emissions(b: Pick<Building, "power" | "fuels">, p: Period, plan: Plan = NONE) {
  const keep = 1 - plan.save;
  let kwh = b.power * keep;
  let tons = 0;
  FUELS.forEach((f, i) => {
    const used = b.fuels[i] * keep;
    // Diesel mostly runs generators, so it stays.
    const moved = f === "diesel" ? 0 : used * plan.pumps;
    tons += (used - moved) * FACTORS[f][p];
    kwh += (moved * 1000 * (f === "steam" ? 1 : BOILER)) / PUMP / KBTU_PER_KWH;
  });
  return tons + kwh * FACTORS.power[p];
}
export const fine = (tons: number, cap: number) => Math.max(0, tons - cap) * FINE;

/** The smallest heat pump share that gets the building under its 2030 limit, or null if none does. */
export function pumpsNeeded(b: Building, save: number): number | null {
  const cap = limit(b, "2030");
  const over = (x: number) => emissions(b, "2030", { save, pumps: x }) - cap;
  if (over(0) <= 0) return 0;
  if (over(1) > 0) return null;
  // The total is a straight line in the share, so two points are enough.
  return Math.min(1, Math.ceil((over(0) / (over(0) - over(1))) * 100) / 100);
}

const SAME: Record<string, string> = {
  st: "street",
  ave: "avenue",
  av: "avenue",
  blvd: "boulevard",
  pl: "place",
  rd: "road",
  pkwy: "parkway",
  dr: "drive",
  sq: "square",
  e: "east",
  w: "west",
  n: "north",
  s: "south",
  ln: "lane",
  ter: "terrace",
  ct: "court",
  plz: "plaza",
  first: "1",
  second: "2",
  third: "3",
  fourth: "4",
  fifth: "5",
  sixth: "6",
  seventh: "7",
  eighth: "8",
  ninth: "9",
  tenth: "10",
};
export function words(s: string) {
  return s
    .toLowerCase()
    .replace(/(\d)(st|nd|rd|th)\b/g, "$1")
    .replace(/[^a-z0-9-]+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean)
    .map((w) => SAME[w] ?? w);
}
export type Index = { row: Row; at: number; w: string[]; key: string }[];
export const index = (rows: Row[]): Index =>
  rows.map((row, at) => {
    const w = words(row[0]);
    return { row, at, w: [...w, (BOROUGHS[row[1]] ?? "").toLowerCase(), row[2]], key: w.join(" ") };
  });
/** Finds buildings whose address holds every word typed. The last word may be unfinished. */
export function search(ix: Index, text: string, most = 8) {
  const q = words(text).filter((w) => !["ny", "new", "york", "nyc"].includes(w));
  if (!q.length) return [];
  const last = q[q.length - 1];
  const key = q.join(" ");
  const out = ix.filter((e) => q.every((w, i) => (i === q.length - 1 && w === last ? e.w.some((x) => x.startsWith(w)) : e.w.includes(w))));
  const rank = (e: Index[number]) => (e.key === key ? 0 : e.key.startsWith(key) ? 1 : e.w[0] === q[0] ? 2 : 3);
  return out.sort((a, b) => rank(a) - rank(b) || a.key.length - b.key.length || a.key.localeCompare(b.key)).slice(0, most);
}
/** One building for one pasted line, but only when the street number agrees. */
export function find(ix: Index, line: string) {
  const hit = search(ix, line.split(",")[0], 1)[0];
  return hit && hit.w[0] === words(line)[0] ? hit : null;
}

/** A round number of tons for each window, so the building has about a hundred of them. */
export function perWindow(tons: number) {
  for (const k of [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000]) if (tons / k <= 120) return k;
  return 2000;
}
