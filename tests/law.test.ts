import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import city from "../src/city.json" with { type: "json" };
import { type Building, emissions, find, fine, index, limit, open, perWindow, pumpsNeeded, type Row, search, TYPES } from "../src/law.ts";

const rows = JSON.parse(readFileSync("public/buildings.json", "utf8")) as Row[];
const ix = index(rows);
const homes = TYPES.findIndex((t) => t[0] === "Multifamily Housing");
const make = (area: number, power: number, gas: number): Building =>
  open(["1 Test Street", 1, "11238", 1930, [homes, area], power, [gas, 0, 0, 0, 0], [0, 0, 0, 0], 0]);

/** A worked example published by The HVAC Brief: 100,000 square feet of apartments with a gas boiler. */
describe("a published worked example", () => {
  const b = make(100_000, 398_000, 5440);
  it("matches the limits", () => {
    expect(limit(b, "now")).toBeCloseTo(675, 1);
    expect(limit(b, "2030")).toBeCloseTo(334.7, 1);
  });
  it("matches the emissions", () => {
    expect(emissions(b, "now")).toBeCloseTo(403.9, 1);
    expect(emissions(b, "2030")).toBeCloseTo(346.6, 1);
  });
  it("matches the 2030 fine to within its rounding", () => {
    expect(Math.abs(fine(emissions(b, "2030"), limit(b, "2030")) - 3206)).toBeLessThan(15);
  });
  it("matches the building after a full move to heat pumps", () => {
    expect(emissions(b, "2030", { save: 0, pumps: 1 })).toBeCloseTo(131.7, 0);
  });
});

describe("plans", () => {
  it("finds the smallest heat pump share that clears the limit", () => {
    const b = make(100_000, 398_000, 5440);
    const need = pumpsNeeded(b, 0) as number;
    expect(emissions(b, "2030", { save: 0, pumps: need })).toBeLessThanOrEqual(limit(b, "2030"));
    expect(emissions(b, "2030", { save: 0, pumps: need - 0.02 })).toBeGreaterThan(limit(b, "2030"));
  });
  it("says none is needed, or that none is enough", () => {
    expect(pumpsNeeded(make(100_000, 1000, 10), 0)).toBe(0);
    expect(pumpsNeeded(make(30_000, 9_000_000, 10), 0)).toBeNull();
  });
  it("never fines a building under its limit", () => {
    expect(fine(10, 20)).toBe(0);
  });
});

describe("search", () => {
  it("reads an address the way people type it", () => {
    for (const q of ["30 rockefeller plaza", "30 Rockefeller Plz", "30 rocke"]) expect(search(ix, q)[0].row[0]).toBe("30 Rockefeller Plaza");
    expect(search(ix, "1155 ave of the americas")[0].row[0]).toBe("1155 Avenue of the Americas");
  });
  it("does not match a pasted address to a different street number", () => {
    expect(find(ix, "99999 Broadway")).toBeNull();
    expect(find(ix, "")).toBeNull();
  });
});

describe("the city file", () => {
  it("holds only buildings the law could cover", () => {
    expect(rows.length).toBeGreaterThan(25_000);
    for (const r of rows) {
      const b = open(r);
      expect(b.area).toBeGreaterThan(24_990);
      expect(b.power).toBeGreaterThan(0);
      expect(b.uses.every((u) => TYPES[u.type])).toBe(true);
    }
  });
  it("agrees with the citywide count on the page", () => {
    const mine = rows.map(open).filter((b) => !b.city);
    expect(mine).toHaveLength(city.count);
    // Fuel is stored in whole thousands of kBtu, so a building on the line can tip either way.
    const over = mine.filter((b) => emissions(b, "2030") > limit(b, "2030")).length;
    expect(Math.abs(over - city.over30)).toBeLessThan(15);
  });
});

it("draws each building with a sensible number of windows", () => {
  for (const t of [30, 334, 13_501, 46_558]) {
    expect(t / perWindow(t)).toBeLessThanOrEqual(120);
    expect(t / perWindow(t)).toBeGreaterThan(20);
  }
});
