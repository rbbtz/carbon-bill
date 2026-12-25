# Carbon Bill

**Look up a large New York building and see what its emissions could cost from 2030.**

[Open the live page](https://rbbtz.github.io/carbon-bill/)

[![Test and publish](https://github.com/rbbtz/carbon-bill/actions/workflows/deploy.yml/badge.svg)](https://github.com/rbbtz/carbon-bill/actions/workflows/deploy.yml)

![A dark building with pale yellow and coral windows beside the headline $720,910 a year](public/screenshot.png)

## The problem

New York City limits how much carbon a large building can release. Owners who go over pay $268 for each extra ton, every year. The limits are loose until 2029 and drop sharply in 2030.

An owner can read the law and still not know their number. It depends on the mix of uses in the building, each kind of fuel and two sets of rules.

## What it does

- **One building:** type an address and see the yearly fine, now and from 2030.
- **A plan:** cut energy use or move heating to heat pumps, and see what clears the limit.
- **A comparison:** see how the building ranks against others of its kind.
- **A portfolio:** paste a list of addresses, get every fine and save a spreadsheet.

## What the data shows

64% of the 24,206 large buildings I could check would be over their 2030 limit at last year's energy use. Today it is 11%. Half of the 2030 fines would be under $19,814 a year.

This leaves out city-owned buildings that I could identify. It assumes the main rules apply to every other building, which overstates the total.

## Who it is for

- **A property manager** who has to budget for dozens of buildings.
- **A co-op or condo board member** who heard about the law and wants a number.
- **A climate tech company** looking for buildings that need its product most.

## Decisions worth explaining

- **The fine is the headline.** Tons mean little to a board. Dollars a year go straight into a budget.
- **It gives the smallest step that works.** The page works out the share of heat pumps, or the energy cut, that just clears the limit.
- **It says when the answer does not apply.** City-owned buildings follow other rules, and the page says so when it can tell.
- **It leaves out bad reports.** I dropped 1,043 reports with energy use that cannot be right, such as an office using almost none.
- **The city file ships with the page.** Search works without a server, and it does not send the address you type anywhere.

## How the design works

Carbon is the light in the windows. Each window is a fixed number of tons. Pale yellow is allowed, coral is over the limit, and a plan turns windows off one by one.

The colors come from one set in _A Dictionary of Color Combinations_, which Sanzo Wada began in the 1930s. Every project of mine uses the same set.

## How I checked it

The tests repeat [a worked example published by The HVAC Brief](https://thehvacbrief.com/local-law-97/) for a 100,000 square foot apartment building. The limits, the emissions, the fine and the heat pump result all match.

## How it works

1. [`tools/build.py`](tools/build.py) downloads the city's energy reports for 2022 to 2025 and cleans them.
2. [`tools/limits.csv`](tools/limits.csv) holds the limit for each of 60 property types from city rule 1 RCNY 103-14.
3. [`src/law.ts`](src/law.ts) does the math and the address search.
4. [`src/app.tsx`](src/app.tsx) draws the page.

## Limits

- Owners file the energy reports themselves, and the city has not checked every one.
- Buildings with rent-regulated or income-restricted homes and houses of worship follow other rules or dates. The data does not say which ones those are.
- Credits, offsets and good faith relief are left out.
- About a quarter of the reports list no energy use, so those buildings are missing.
- This is an estimate, not legal or engineering advice. Nobody has tested it with owners yet.

## Built with

| Part                            | Tool                                                                 |
| ------------------------------- | -------------------------------------------------------------------- |
| Interface                       | React 19 and TypeScript                                              |
| Checks on the data file         | Zod                                                                  |
| Data cleaning                   | Python, with no packages                                             |
| Build                           | Vite 8                                                               |
| Unit tests                      | Vitest                                                               |
| Browser and accessibility tests | Playwright and axe                                                   |
| Code style                      | Biome                                                                |
| Publishing                      | GitHub Actions, which releases the page only after every test passes |

## Run it

Needs Node 22 or later.

```
npm install
npm run dev
```

```
npm run lint
npm test
npm run build
npm run e2e
```

## About

I'm [Rob Betz](https://github.com/rbbtz), a product manager in Brooklyn. More of my projects are on [my GitHub profile](https://github.com/rbbtz).

Energy data comes from [NYC Open Data](https://data.cityofnewyork.us/d/5zyy-y8am). MIT License.
