import { buildDataset, importGrid, parseDelimited, suggestMapping } from "./parse";
import { AUTO_STORY } from "./document";
import { factsOf, findStories } from "./findings";
import { SEEDED_FIELDS, defaultSpec, uid, type ChartDoc, type ChartSpec } from "./types";

export interface Sample {
  id: string;
  name: string;
  blurb: string;
  /** Tab or semicolon separated text, exactly as it could be pasted. */
  text: string;
  /** Chart settings applied on top of the automatic mapping. Column numbers refer to `text`. */
  spec: Partial<ChartSpec>;
}

/** A small seeded generator so the exam scores are the same on every load. */
function scores(): string {
  let seed = 20261;
  const rand = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  const rows = ["Student\tScore"];
  for (let i = 1; i <= 120; i++) {
    const bell = (rand() + rand() + rand() + rand()) / 4;
    rows.push(`S${String(i).padStart(3, "0")}\t${Math.round(Math.min(100, Math.max(22, 30 + bell * 78)))}`);
  }
  return rows.join("\n");
}

/** Every figure below is made up for demonstration. */
export const SAMPLES: Sample[] = [
  {
    id: "umbrellas",
    name: "Umbrella sales",
    blurb: "Columns with a headline written from the data",
    text: `Month\tUmbrella sales
Jan\t42
Feb\t38
Mar\t45
Apr\t81
May\t88
Jun\t79
Jul\t92
Aug\t86`,
    spec: {
      type: "column",
      subtitle: "Umbrellas sold per month, Drizzle & Sons",
      source: "Source: sample data (fictional)",
      story: AUTO_STORY,
    },
  },
  {
    id: "revenue",
    name: "Monthly revenue by plan",
    blurb: "Line chart with dates and direct labels",
    text: `Month\tStarter\tTeam\tEnterprise
Jan 2025\t$12,400\t$18,900\t$9,200
Feb 2025\t$13,100\t$20,300\t$9,800
Mar 2025\t$13,900\t$22,800\t$11,500
Apr 2025\t$14,200\t$24,100\t$14,900
May 2025\t$15,800\t$26,700\t$17,300
Jun 2025\t$16,100\t$29,400\t$21,800
Jul 2025\t$16,900\t$31,200\t$24,600
Aug 2025\t$17,300\t$32,900\t$29,100
Sep 2025\t$18,800\t$35,600\t$33,700
Oct 2025\t$19,400\t$37,800\t$39,200
Nov 2025\t$20,900\t$41,300\t$44,800
Dec 2025\t$21,700\t$44,600\t$51,300`,
    spec: {
      type: "line",
      focus: { series: [3], keys: [] },
      title: "Enterprise overtook every other plan in 2025",
      subtitle: "Monthly recurring revenue by plan, US dollars",
      source: "Source: sample data (fictional)",
    },
  },
  {
    id: "bakery",
    name: "Bakery sales by product",
    blurb: "Sorted columns with value labels",
    text: `Product\tUnits sold
Sourdough loaf\t1,840
Croissant\t2,615
Cinnamon bun\t1,972
Baguette\t1,433
Seeded rye\t768
Almond tart\t1,120
Focaccia\t905`,
    spec: {
      type: "column",
      sort: "desc",
      focus: { series: [1], keys: ["Croissant"] },
      title: "Croissants are the best seller",
      subtitle: "Units sold in March, Harbour Street Bakery",
      source: "Source: sample data (fictional)",
    },
  },
  {
    id: "quarters",
    name: "Revenue, costs and margin",
    blurb: "Combo chart with a second axis",
    text: `Quarter\tRevenue\tCosts\tMargin
Q1 2024\t$412,000\t$318,000\t22.8%
Q2 2024\t$455,000\t$331,000\t27.3%
Q3 2024\t$498,000\t$352,000\t29.3%
Q4 2024\t$561,000\t$377,000\t32.8%
Q1 2025\t$540,000\t$389,000\t28.0%
Q2 2025\t$603,000\t$402,000\t33.3%
Q3 2025\t$655,000\t$421,000\t35.7%
Q4 2025\t$712,000\t$447,000\t37.2%`,
    spec: {
      type: "combo",
      series: [1, 2, 3],
      lineSeries: [3],
      secondAxis: true,
      title: "Margin climbed as revenue outpaced costs",
      subtitle: "Quarterly revenue and costs (bars) with operating margin (line)",
      source: "Source: sample data (fictional)",
      annotations: [{ id: "a1", kind: "point", category: "Q1 2025", series: 3, label: "Price cut" }],
    },
  },
  {
    id: "channels",
    name: "Where sign-ups come from",
    blurb: "Donut with labelled slices",
    text: `Channel\tSign-ups
Organic search\t4,280
Referrals\t2,150
Newsletter\t1,640
Paid social\t1,130
Events\t560
Partners\t410`,
    spec: {
      type: "donut",
      focus: { series: [1], keys: ["Organic search"] },
      title: "Search brings in four of every ten sign-ups",
      subtitle: "New accounts by acquisition channel, last 12 months",
      source: "Source: sample data (fictional)",
    },
  },
  {
    id: "campaigns",
    name: "Ad campaigns",
    blurb: "Bubble chart: spend, sign-ups and reach",
    text: `Campaign\tSpend\tSign-ups\tReach
Spring launch\t$4,200\t310\t182,000
Podcast spots\t$7,800\t420\t96,000
Search ads\t$12,500\t1,180\t240,000
Retargeting\t$3,100\t390\t58,000
Influencers\t$9,600\t510\t415,000
Billboards\t$15,000\t260\t620,000
Webinars\t$2,400\t275\t21,000
Newsletter swap\t$1,200\t160\t34,000
Video pre-roll\t$10,900\t640\t510,000
Trade show\t$13,400\t720\t44,000`,
    spec: {
      type: "bubble",
      x: 1,
      series: [2],
      size: 3,
      label: 0,
      focus: { series: [2], keys: ["Search ads"] },
      title: "Search ads brought in the most sign-ups",
      subtitle: "Spend against sign-ups per campaign. Bubble area shows reach.",
      source: "Source: sample data (fictional)",
      annotations: [{ id: "a1", kind: "line", axis: "value", value: "500", label: "Target" }],
    },
  },
  {
    id: "scores",
    name: "Exam scores",
    blurb: "Histogram of 120 results",
    text: scores(),
    spec: {
      type: "histogram",
      x: 0,
      series: [1],
      title: "Most students scored between 60 and 80",
      subtitle: "Distribution of final exam scores, 120 students",
      source: "Source: sample data (fictional)",
      annotations: [{ id: "a1", kind: "line", axis: "x", value: "50", label: "Pass mark" }],
    },
  },
  {
    id: "tickets",
    name: "Support tickets by day and time",
    blurb: "Heatmap table",
    text: `Day\tMorning\tMidday\tAfternoon\tEvening\tNight
Monday\t142\t188\t171\t96\t31
Tuesday\t128\t176\t165\t88\t27
Wednesday\t119\t169\t158\t91\t24
Thursday\t124\t172\t149\t85\t29
Friday\t111\t151\t127\t72\t33
Saturday\t48\t66\t59\t54\t38
Sunday\t39\t52\t47\t61\t42`,
    spec: {
      type: "heatmap",
      palette: "teals",
      title: "Midday on Mondays is the busiest time for support",
      subtitle: "Tickets opened per time slot, average week",
      source: "Source: sample data (fictional)",
    },
  },
  {
    id: "survey",
    name: "Survey answers",
    blurb: "100% stacked bars",
    text: `Statement\tAgree\tNeutral\tDisagree
I know what is expected of me\t412\t61\t27
My workload is manageable\t268\t117\t115
I get useful feedback\t301\t124\t75
I would recommend working here\t356\t92\t52
Meetings are a good use of time\t173\t141\t186`,
    spec: {
      type: "bar",
      stack: "percent",
      palette: "tealbrown",
      focus: { series: [], keys: ["Meetings are a good use of time"] },
      title: "Meetings are the weak spot",
      subtitle: "Staff survey, share of 500 answers per statement",
      source: "Source: sample data (fictional)",
    },
  },
  {
    id: "lunch",
    name: "Lunch on Harbour Street",
    blurb: "Slope chart: the same places in two years",
    text: `Place\tMarch 2024\tMarch 2025
Noodle bar\t1,120\t1,760
Salad counter\t1,480\t1,130
Sandwich van\t960\t1,240
Pie shop\t1,310\t1,390
Fish and chips\t1,650\t1,580
Soup kitchen\t540\t820`,
    spec: {
      type: "slope",
      focus: { series: [], keys: ["Noodle bar"] },
      title: "The noodle bar took over lunch",
      subtitle: "Lunches sold on Harbour Street",
      source: "Source: sample data (fictional)",
    },
  },
  {
    id: "budget",
    name: "Village fête accounts",
    blurb: "Waterfall: how gains and losses add up",
    text: `Item\tAmount
In the tin\t£420
Entry tickets\t£1,340
Cake stall\t£685
Raffle\t£510
Marquee hire\t-£980
Brass band\t-£350
Lost rabbit\t-£45`,
    spec: {
      type: "waterfall",
      title: "The marquee ate most of the ticket money",
      subtitle: "Village fête accounts, from the tin to the tin",
      source: "Source: sample data (fictional)",
      focus: { series: [1], keys: ["Marquee hire"] },
    },
  },
  {
    id: "shop",
    name: "A corner shop through the year",
    blurb: "Small multiples: one panel for each product",
    text: `Month\tIce cream\tUmbrellas\tSoup\tSun cream\tCandles\tGloves
Jan\t22\t61\t142\t4\t70\t88
Feb\t26\t58\t131\t6\t66\t74
Mar\t48\t72\t104\t15\t52\t41
Apr\t85\t90\t76\t38\t38\t17
May\t132\t64\t48\t79\t24\t5
Jun\t176\t45\t29\t124\t16\t2
Jul\t208\t38\t21\t158\t12\t1
Aug\t195\t43\t24\t149\t18\t2
Sep\t118\t69\t55\t62\t36\t12
Oct\t64\t94\t98\t18\t68\t43
Nov\t31\t88\t133\t5\t104\t81
Dec\t24\t66\t151\t3\t147\t96`,
    spec: {
      type: "multiples",
      title: "Everything has its season",
      subtitle: "Items sold per month in one corner shop",
      source: "Source: sample data (fictional)",
    },
  },
  {
    id: "meetings",
    name: "Meetings and decisions",
    blurb: "Scatter with a trend line and its equation",
    text: `Meeting\tMinutes\tDecisions
Stand-up\t10\t9
Coffee queue\t15\t8
Budget\t30\t7
Design review\t40\t7
Name of the boat\t45\t4
Hiring\t50\t6
Office plants\t60\t4
Strategy\t75\t3
Quarterly\t90\t3
Away day\t110\t1
Biscuit policy\t120\t2`,
    spec: {
      type: "scatter",
      x: 1,
      series: [2],
      label: 0,
      trend: "linear",
      title: "Longer meetings decide less",
      subtitle: "Length of a meeting in minutes against decisions made",
      source: "Source: sample data (fictional)",
    },
  },
  {
    id: "drinks",
    name: "Drinks through the day",
    blurb: "Stacked areas over the hours",
    text: `Hour\tCoffee\tTea\tLemonade
7\t62\t18\t0
8\t118\t31\t1
9\t104\t44\t3
10\t81\t52\t6
11\t60\t38\t14
12\t42\t26\t37
13\t49\t24\t58
14\t38\t33\t74
15\t31\t61\t81
16\t22\t72\t66
17\t12\t48\t43
18\t6\t21\t29`,
    spec: {
      type: "area",
      stack: "stacked",
      title: "Coffee opens the day, lemonade carries the afternoon",
      subtitle: "Cups and glasses sold per hour, harbour café",
      source: "Source: sample data (fictional)",
    },
  },
  {
    id: "europe",
    name: "European number format",
    blurb: "Semicolons and 1.234,5 decimals",
    text: `Region;Umsatz 2024;Umsatz 2025
Nord;1.284.500,50 €;1.412.300,75 €
Süd;986.200,00 €;1.105.840,20 €
West;1.540.110,25 €;1.498.760,00 €
Ost;742.905,80 €;861.330,40 €`,
    spec: {
      type: "column",
      title: "Drei von vier Regionen sind gewachsen",
      subtitle: "Umsatz nach Region. Values are read as 1.234,5 automatically.",
      source: "Source: sample data (fictional)",
      number: { decimals: "auto", separators: "1.234,5", prefix: "", suffix: "", compact: "auto" },
    },
  },
];

/** Builds a ready-to-edit chart from a sample. */
export function sampleDoc(sample: Sample): ChartDoc {
  const data = importGrid(parseDelimited(sample.text));
  const ds = buildDataset(data);
  data.seeded = data.cells.map((row) => row.map((v) => /^[^\d$]/u.test(v) && !/^S\d+$/.test(v)));
  const spec: ChartSpec = {
    ...defaultSpec(),
    ...suggestMapping(ds),
    ...sample.spec,
    seeded: Object.fromEntries(SEEDED_FIELDS.map((field) => [field, !!sample.spec[field]])),
    annotations: (sample.spec.annotations ?? []).map((a) => ({ ...a, seeded: true })),
  };
  if (spec.title) spec.checked = factsOf(spec.title, spec, ds, findStories(ds, spec));
  return { id: uid(), name: sample.name, seededName: true, updatedAt: Date.now(), data, spec };
}

export const findSample = (id: string | null | undefined) => SAMPLES.find((s) => s.id === id);
