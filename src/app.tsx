import "@fontsource-variable/bricolage-grotesque";
import "./style.css";
import { StrictMode, useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { z } from "zod";
import city from "./city.json" with { type: "json" };
import {
  type Building,
  emissions,
  find,
  fine,
  type Index,
  index,
  limit,
  NONE,
  open,
  type Period,
  perWindow,
  pumpsNeeded,
  type Row,
  search,
  TYPES,
} from "./law.ts";

const FIRST: Row = [
  "30 Rockefeller Plaza",
  0,
  "10111",
  1939,
  [28, 1967140, 38, 342406, 11, 291809, 49, 136920, 10, 97974, 48, 27166, 34, 14632, 30, 2692],
  90096038,
  [7519, 0, 0, 0, 504],
  [23022, 23563, 25740, 26471],
  0,
];
const EXAMPLES = ["30 Rockefeller Plaza", "1535 Broadway", "55 Water Street", "1155 Avenue of the Americas", "86-02 Forest Parkway"];
const num = (v: number) => Math.round(v).toLocaleString("en-US");
const tons = (v: number) => (v < 100 ? (Math.round(v * 10) / 10).toLocaleString("en-US") : num(v));
const cash = (v: number) => `$${num(v)}`;
const Rows = z.array(
  z.tuple([z.string(), z.number(), z.string(), z.number(), z.array(z.number()), z.number(), z.array(z.number()), z.array(z.number()), z.number()]),
);

function App() {
  const [ix, setIx] = useState<Index | null>(null);
  const [failed, setFailed] = useState(false);
  const [row, setRow] = useState<Row>(FIRST);
  const [when, setWhen] = useState<Period>("2030");
  const [plan, setPlan] = useState(NONE);
  useEffect(() => {
    fetch("./buildings.json")
      .then((r) => r.json())
      .then((d) => {
        const rows = Rows.parse(d) as Row[];
        const i = index(rows);
        setIx(i);
        const asked = decodeURIComponent(location.hash.slice(1));
        const hit = asked && i.find((e) => `${e.row[0]}, ${e.row[2]}` === asked);
        if (hit) setRow(hit.row);
      })
      .catch(() => setFailed(true));
  }, []);
  const b = useMemo(() => open(row), [row]);
  const pick = (r: Row) => {
    setRow(r);
    setPlan(NONE);
    history.replaceState(null, "", `#${encodeURIComponent(`${r[0]}, ${r[2]}`)}`);
  };
  const cap = limit(b, when);
  const t = emissions(b, when, plan);
  const owed = fine(t, cap);
  const changed = plan.save > 0 || plan.pumps > 0;
  const headline = owed > 0 ? `${cash(owed)} a year` : "No carbon fine";
  const period = when === "now" ? "through 2029" : "from 2030";
  const line =
    owed > 0
      ? `That is what ${b.address} could owe the city ${period}. It ${changed ? "would release" : "releases"} ${tons(t)} tons of carbon a year against a limit of ${tons(cap)}.`
      : `${b.address} ${changed ? "would stay" : "is"} under its limit ${period}, with ${tons(cap - t)} tons a year to spare.`;
  return (
    <>
      <main>
        <div className="sky">
          <Finder ix={ix} failed={failed} onPick={pick} now={b} />
          <h1>{headline}</h1>
          <p className="lede" aria-live="polite">
            {line}
          </p>
          <fieldset className="choice">
            <legend>Which limit?</legend>
            <button type="button" aria-pressed={when === "now"} onClick={() => setWhen("now")}>
              2024 to 2029
            </button>
            <button type="button" aria-pressed={when === "2030"} onClick={() => setWhen("2030")}>
              2030 to 2034
            </button>
          </fieldset>
          {b.city && <p className="warn">This looks like a city-owned building. Those follow a different part of the law, so this fine would not apply.</p>}
        </div>
        <Facade tons={t} cap={cap} before={emissions(b, when)} />
      </main>
      <div className="street" />
      <Fix b={b} plan={plan} setPlan={setPlan} />
      <Peers b={b} ix={ix} />
      <Portfolio ix={ix} onPick={pick} />
      <Citywide />
      <footer>
        <p>
          Energy use comes from reports that owners filed with the city for 2025, published in{" "}
          <a href="https://data.cityofnewyork.us/d/5zyy-y8am">NYC Open Data</a>. The city has not checked every one, and some hold mistakes. Limits come from{" "}
          <a href="https://www.nyc.gov/assets/buildings/rules/1_RCNY_103-14.pdf">rule 103-14</a>.
        </p>
        <p>
          Buildings with rent-regulated or income-restricted homes, houses of worship and city property follow other rules or dates. Credits and offsets are
          left out. This is an estimate, not legal or engineering advice.
        </p>
        <p>
          By <a href="https://github.com/rbbtz">Rob Betz</a>. <a href="https://github.com/rbbtz/carbon-bill">See the code</a>.
        </p>
      </footer>
    </>
  );
}

function Finder({ ix, failed, onPick, now }: { ix: Index | null; failed: boolean; onPick: (r: Row) => void; now: Building }) {
  const [text, setText] = useState("");
  const [shown, setShown] = useState(false);
  const [at, setAt] = useState(0);
  const hits = useMemo(() => (ix && text.trim().length > 1 ? search(ix, text) : []), [ix, text]);
  const list = shown && hits.length > 0;
  const choose = (i: number) => {
    const h = hits[i];
    if (!h) return;
    onPick(h.row);
    setText("");
    setShown(false);
  };
  return (
    <div className="finder">
      <label htmlFor="q">Find a large New York building</label>
      <input
        id="q"
        role="combobox"
        aria-expanded={list}
        aria-controls="hits"
        aria-activedescendant={list ? `hit-${at}` : undefined}
        autoComplete="off"
        placeholder={now.address}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setShown(true);
          setAt(0);
        }}
        onFocus={() => setShown(true)}
        onBlur={() => setTimeout(() => setShown(false), 150)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") setAt(Math.min(hits.length - 1, at + 1));
          else if (e.key === "ArrowUp") setAt(Math.max(0, at - 1));
          else if (e.key === "Enter") choose(at);
          else if (e.key === "Escape") setShown(false);
          else return;
          e.preventDefault();
        }}
      />
      <div id="hits" role="listbox" aria-label="Buildings" hidden={!list}>
        {hits.map((h, i) => (
          // biome-ignore lint/a11y/useKeyWithClickEvents: the input handles the keys
          <div
            key={h.at}
            id={`hit-${i}`}
            role="option"
            tabIndex={-1}
            aria-selected={i === at}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => choose(i)}
          >
            <b>{h.row[0]}</b>
            <span>{[open(h.row).borough, h.row[2]].join(" ")}</span>
          </div>
        ))}
      </div>
      <p className="hint" role="status">
        {failed
          ? "The city file did not load. Reload the page to search."
          : !ix
            ? "Loading 25,000 buildings"
            : text.trim().length > 1 && !hits.length
              ? "No report found. The law covers buildings over 25,000 square feet."
              : `${now.borough}, ${now.zip}. ${now.year ? `Built ${now.year}. ` : ""}${num(now.area)} square feet, mostly ${TYPES[now.uses[0].type][0].toLowerCase()}.`}
      </p>
    </div>
  );
}

/** Each window is a fixed amount of carbon. Lights over the limit turn coral. */
function Facade({ tons: t, cap, before }: { tons: number; cap: number; before: number }) {
  const most = Math.max(before, cap);
  const each = perWindow(most);
  const n = Math.ceil(most / each - 0.001);
  const cols = n > 84 ? 9 : n > 50 ? 8 : n > 24 ? 6 : 4;
  const rows = Math.ceil(n / cols);
  const lit = Math.round(t / each);
  const ok = Math.round(cap / each);
  const over = Math.max(t > cap ? 1 : 0, lit - ok);
  const spare = Math.max(0, ok - lit);
  const label = `${lit} windows are lit, ${tons(each)} tons of carbon each. ${over ? `${over} are over the limit.` : `${spare} more could light up before the limit.`}`;
  const s = 10;
  const g = 4;
  const w = cols * (s + g) + g;
  const h = rows * (s + g) + g;
  // Fill from the ground up.
  const panes = Array.from({ length: rows * cols }, (_, i) => ({
    x: g + (i % cols) * (s + g),
    y: g + (rows - 1 - Math.floor(i / cols)) * (s + g),
    kind: i < lit - over ? "lit" : i < lit ? "over" : i < ok ? "spare" : "off",
  }));
  return (
    <figure className="facade">
      <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={label} preserveAspectRatio="xMidYMax meet">
        <rect width={w} height={h} fill="#253122" />
        {panes.map((p) => (
          <rect key={`${p.x}-${p.y}`} className={p.kind} x={p.x} y={p.y} width={s} height={s} />
        ))}
      </svg>
      <figcaption>
        <span className="key">
          <i className="k-lit" /> Within the limit
        </span>
        {over > 0 && (
          <span className="key">
            <i className="k-over" /> Over it
          </span>
        )}
        {spare > 0 && (
          <span className="key">
            <i className="k-spare" /> Room to spare
          </span>
        )}
        <span>
          One window is {tons(each)} {each === 1 ? "ton" : "tons"} a year
        </span>
      </figcaption>
    </figure>
  );
}

function Fix({ b, plan, setPlan }: { b: Building; plan: typeof NONE; setPlan: (p: typeof NONE) => void }) {
  const cap = limit(b, "2030");
  const now = fine(emissions(b, "2030"), cap);
  const then = fine(emissions(b, "2030", plan), cap);
  const need = pumpsNeeded(b, plan.save);
  const fuel = b.fuels.slice(0, 4).reduce((a, v) => a + v, 0);
  const cut = Math.ceil((1 - cap / emissions(b, "2030")) * 100);
  let advice = "This building already meets the 2030 limit, so the city would have nothing to fine.";
  if (now > 0 && then === 0) advice = `This plan clears the limit and avoids ${cash(now * 5)} over the five years to 2034.`;
  else if (now > 0 && !fuel) advice = `This building reports no fuel or steam, so heat pumps would not help. Using ${cut}% less energy would clear the limit.`;
  else if (now > 0 && need !== null)
    advice = `Moving ${Math.round(need * 100)}% of its fuel and steam use to heat pumps${plan.save ? ", on top of these savings," : ""} would clear the limit.`;
  else if (now > 0) advice = `Heat pumps alone would not clear the limit. Using ${cut}% less energy would.`;
  return (
    <section className="fix" aria-labelledby="fix">
      <div>
        <h2 id="fix">
          {now === 0 ? "Already under" : then === 0 ? "That would do it" : then < now ? `${cash(now - then)} less a year` : "What would clear it?"}
        </h2>
        <p className="lede" aria-live="polite">
          {advice}
        </p>
      </div>
      <div className="levers">
        <label className="slider">
          <span>Use less energy overall</span>
          <b>{Math.round(plan.save * 100)}%</b>
          <input type="range" min={0} max={50} value={Math.round(plan.save * 100)} onChange={(e) => setPlan({ ...plan, save: Number(e.target.value) / 100 })} />
        </label>
        <label className="slider">
          <span>Move fuel and steam to heat pumps</span>
          <b>{Math.round(plan.pumps * 100)}%</b>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(plan.pumps * 100)}
            disabled={!fuel}
            onChange={(e) => setPlan({ ...plan, pumps: Number(e.target.value) / 100 })}
          />
        </label>
        <div className="row">
          {now > 0 && need !== null && need > 0 && then > 0 && (
            <button type="button" className="main" onClick={() => setPlan({ ...plan, pumps: need })}>
              Try {Math.round(need * 100)}% heat pumps
            </button>
          )}
          {now > 0 && need === null && then > 0 && cut <= 50 && (
            <button type="button" className="main" onClick={() => setPlan({ save: cut / 100, pumps: 0 })}>
              Try {cut}% less energy
            </button>
          )}
          <button type="button" onClick={() => setPlan(NONE)} disabled={!plan.save && !plan.pumps}>
            Start over
          </button>
        </div>
        <p className="fine">
          The windows above change with the plan. It assumes heat pumps that give 2.5 units of heat for each unit of power, and boilers that are 80% efficient.
        </p>
      </div>
    </section>
  );
}

function Peers({ b, ix }: { b: Building; ix: Index | null }) {
  const main = b.uses[0].type;
  const mine = emissions(b, "2030") / b.area;
  const stats = useMemo(() => {
    if (!ix) return null;
    const v = ix
      .filter((e) => e.row[4][0] === main)
      .map((e) => {
        const o = open(e.row);
        return emissions(o, "2030") / o.area;
      })
      .sort((x, y) => x - y);
    return v.length > 20 ? v : null;
  }, [ix, main]);
  if (!stats) return <section className="peers" />;
  const worse = Math.round((100 * stats.filter((v) => v < mine).length) / stats.length);
  const top = stats[Math.floor(stats.length * 0.97)];
  const BINS = 40;
  const bins = new Array(BINS).fill(0);
  for (const v of stats) if (v < top) bins[Math.floor((v / top) * BINS)]++;
  const high = Math.max(...bins);
  const me = Math.min(BINS - 1, Math.floor((mine / top) * BINS));
  const cap = TYPES[main][2] / top;
  const bars = bins.map((n, i) => ({ x: i * 10, h: (n / high) * 150, kind: i === me ? "me" : (i + 0.5) / BINS > cap ? "bad" : "good" }));
  const name = TYPES[main][0].toLowerCase();
  const [a, z0] = [b.history[0], b.history[3]];
  const change = a > 0 && z0 > 0 ? Math.round((100 * (z0 - a)) / a) : null;
  return (
    <section className="peers" aria-labelledby="peers">
      <div>
        <h2 id="peers">{worse >= 50 ? `More carbon than ${worse}% of its kind` : `Less carbon than ${100 - worse}% of its kind`}</h2>
        <p className="lede">
          Compared with {num(stats.length)} buildings that are mostly {name}, for each square foot.
          {change !== null &&
            Math.abs(change) < 80 &&
            ` Its own carbon has ${Math.abs(change) < 2 ? "barely moved" : change < 0 ? `fallen ${-change}%` : `risen ${change}%`} since 2022.`}
        </p>
      </div>
      <figure>
        <svg viewBox="0 0 400 180" role="img" aria-label={`Most buildings of this kind cluster at the lower end. This one is ahead of ${worse}% of them.`}>
          {bars.map((r) => (
            <rect key={r.x} x={r.x} y={160 - r.h} width="9" height={r.h} className={r.kind} />
          ))}
          <path d={`M${me * 10 + 4.5} 164l8 14h-16z`} />
        </svg>
        <figcaption>
          <span className="key">
            <i className="k-lit" /> Under the 2030 limit for {name}
          </span>
          <span className="key">
            <i className="k-over" /> Over it
          </span>
          <span className="key">
            <i className="k-me" /> This building
          </span>
          <span>The highest 3% are off the chart.</span>
        </figcaption>
      </figure>
    </section>
  );
}

function Portfolio({ ix, onPick }: { ix: Index | null; onPick: (r: Row) => void }) {
  const [text, setText] = useState(EXAMPLES.join("\n"));
  const lines = useMemo(
    () =>
      text
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean)
        .slice(0, 200),
    [text],
  );
  const found = useMemo(() => {
    if (!ix) return [];
    const seen = new Set<number>();
    return lines
      .map((l) => ({ line: l, hit: find(ix, l) }))
      .filter((x) => x.hit && !seen.has(x.hit.at) && seen.add(x.hit.at))
      .map(({ hit }) => {
        const row = (hit as Index[number]).row;
        const b = open(row);
        const t = emissions(b, "2030");
        const c = limit(b, "2030");
        return {
          row,
          b,
          now: b.city ? 0 : fine(emissions(b, "now"), limit(b, "now")),
          later: b.city ? 0 : fine(t, c),
          cut: t > c && !b.city ? (t - c) / t : 0,
        };
      })
      .sort((a, b) => b.later - a.later);
  }, [ix, lines]);
  const lost = ix ? lines.filter((l) => !find(ix, l)) : [];
  const total = found.reduce((a, r) => a + r.later, 0);
  const download = () => {
    const q = (s: string) => `"${s.replace(/"/g, '""')}"`;
    const csv = [
      "Address,Borough,ZIP,Square feet,Fine a year through 2029,Fine a year from 2030,Cut needed by 2030",
      ...found.map((r) => [q(r.b.address), r.b.borough, r.b.zip, r.b.area, Math.round(r.now), Math.round(r.later), `${Math.round(r.cut * 100)}%`].join(",")),
    ].join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = "carbon-bills.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  return (
    <section className="folio" aria-labelledby="folio">
      <h2 id="folio">{found.length ? `These ${found.length} buildings: ${cash(total)} a year from 2030` : "Check a whole portfolio"}</h2>
      <div className="cols">
        <label>
          <span>Paste addresses, one on each line</span>
          <textarea rows={8} value={text} spellCheck={false} onChange={(e) => setText(e.target.value)} />
          {lost.length > 0 && (
            <small role="status">
              No report found for {lost.slice(0, 3).join("; ")}
              {lost.length > 3 ? ` and ${lost.length - 3} more` : ""}.
            </small>
          )}
        </label>
        {/* biome-ignore lint/a11y/noNoninteractiveTabindex: a wide table has to scroll by keyboard */}
        <section className="scroll" aria-label="Fines for each building" tabIndex={0}>
          <table>
            <thead>
              <tr>
                <th scope="col">Building</th>
                <th scope="col">Now</th>
                <th scope="col">From 2030</th>
                <th scope="col">Cut needed</th>
              </tr>
            </thead>
            <tbody>
              {found.map((r) => (
                <tr key={`${r.row[0]}${r.row[2]}${r.row[5]}`}>
                  <th scope="row">
                    <button
                      type="button"
                      className="link"
                      onClick={() => {
                        onPick(r.row);
                        scrollTo({ top: 0 });
                      }}
                    >
                      {r.b.address}
                    </button>
                  </th>
                  <td>{r.b.city ? "Other rules" : r.now ? cash(r.now) : "None"}</td>
                  <td className={r.later ? "owe" : ""}>{r.later ? cash(r.later) : "None"}</td>
                  <td>{r.cut ? `${Math.max(1, Math.round(r.cut * 100))}%` : "None"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {found.length > 0 && (
            <button type="button" onClick={download}>
              Save as a spreadsheet
            </button>
          )}
        </section>
      </div>
    </section>
  );
}

function Citywide() {
  const share = Math.round((100 * city.over30) / city.count);
  return (
    <section className="city" aria-labelledby="city">
      <h2 id="city">{share}% of large buildings are over their 2030 limit</h2>
      <p className="lede">
        {num(city.over30)} of {num(city.count)} would owe a fine if nothing changed and the main rules applied to all of them. City-owned buildings are left
        out. Half of those fines would be under {cash(city.median)} a year. Today {num(city.over24)} are over.
      </p>
      <ul>
        {city.types.map(([name, n, over]) => {
          const p = Math.round((100 * (over as number)) / (n as number));
          return (
            <li key={name}>
              <span>{name}</span>
              <span className="bar" style={{ ["--v" as string]: `${p}%` }}>
                {p}%
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

createRoot(document.getElementById("root") as HTMLElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
