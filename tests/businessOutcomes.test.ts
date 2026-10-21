import { test } from "node:test";
import assert from "node:assert/strict";
import { aggregateBusinessOutcomes } from "../server/businessOutcomes.ts";
import { registerBusinessOutcomesRoutes } from "../server/businessOutcomesRoutes.ts";

test("uses the explicit saved benefit percentage, median expected ROI, and real progress", () => {
  const result = aggregateBusinessOutcomes({
    configId: "tenant-a",
    asOf: "2025-01-01T00:00:00.000Z",
    metrics: [
      { id: "other", metricKey: "delivery", label: "Delivery", value: "99", unit: "%" },
      { id: "benefit", metricKey: "benefit_realization", label: "Benefit Realization", value: "46", unit: "%", targetValue: "60" },
    ],
    businessCases: [
      { id: "a", name: "A", expectedRoi: "10%" },
      { id: "b", name: "B", expectedRoi: "30%" },
      { id: "bad", name: "Bad", expectedRoi: "$4m" },
    ],
    okrs: [{
      id: "o1", objective: "Grow", overallProgress: "0",
      keyResults: [
        { id: "kr1", progress: "0" },
        { id: "kr2", progress: "80" },
      ],
    }],
    kpis: [],
  });

  assert.equal(result.configId, "tenant-a");
  assert.equal(result.cards[0].value, "46%");
  assert.equal(result.cards[0].rows[0].status, "at-risk");
  assert.equal(result.cards[1].value, "20%");
  assert.equal(result.cards[1].valueLabel, "median expected ROI");
  assert.equal(result.cards[2].value, "40%");
});

test("VRO presentation colors never become benefit targets", () => {
  for (const color of ["text-green-500", "-500", "60"]) {
    const card = aggregateBusinessOutcomes({
      configId: "tenant-a",
      metrics: [{
        id: `benefit-${color}`,
        metricKey: "benefit_realization",
        label: "Benefit Realization",
        value: "46",
        unit: "%",
        color,
      }],
      businessCases: [],
      okrs: [],
      kpis: [],
    }).cards[0];
    assert.equal(card.value, "46%");
    assert.equal(card.rows[0].target, undefined);
    assert.equal(card.rows[0].status, "not-set");
    assert.deepEqual(card.breakdown, []);
  }
});

test("does not replace absent benefit records with hardcoded screen-only values", () => {
  const card = aggregateBusinessOutcomes({
    configId: "tenant-a",
    metrics: [{
      id: "benefit-placeholder",
      metricKey: "benefit_realization",
      label: "Benefit Realization",
      value: "54",
      unit: "%",
      source: "White-label onboarding for Prudential Financial, Inc.",
    }],
    businessCases: [],
    okrs: [],
    kpis: [],
  }).cards[0];

  assert.equal(card.value, "Awaiting entry");
  assert.equal(card.rows.length, 0);
});

test("renders the stored benefit-capture metric directly", () => {
  const card = aggregateBusinessOutcomes({
    configId: "nextera",
    metrics: [{
      id: "stored-plan",
      metricKey: "dash-nextera-planned-benefit-capture",
      label: "Year 1 Benefit Capture Plan",
      value: "35",
      unit: "%",
      source: "Nextera synthetic planning rollup v1",
    }],
    businessCases: [],
    okrs: [],
    kpis: [],
  }).cards[0];
  assert.equal(card.value, "35%");
  assert.equal(card.valueLabel, "Year 1 benefit capture");
  assert.equal(card.detail, "Year 1 benefit capture across the portfolio.");
  assert.equal(card.rows[0].source, undefined);
});

test("does not sum or combine incompatible expected ROI units", () => {
  const card = aggregateBusinessOutcomes({
    configId: "tenant-a", metrics: [], okrs: [], kpis: [],
    businessCases: [
      { id: "percent", name: "Percent case", expectedRoi: "25%" },
      { id: "multiple", name: "Multiple case", expectedRoi: "1.5x" },
      { id: "missing", name: "Missing case", expectedRoi: null },
    ],
  }).cards[1];

  assert.equal(card.value, "2 cases");
  assert.equal(card.valueLabel, "with expected ROI");
  assert.deepEqual(card.rows.map((row) => row.value), ["25%", "1.5x"]);
});

test("preserves negative expected ROI rather than turning it positive", () => {
  const card = aggregateBusinessOutcomes({
    configId: "tenant-a", metrics: [], okrs: [], kpis: [],
    businessCases: [
      { id: "loss", name: "Loss case", expectedRoi: "-12%" },
      { id: "gain", name: "Gain case", expectedRoi: "2%" },
    ],
  }).cards[1];
  assert.equal(card.value, "-5%");
  assert.deepEqual(card.rows.map((row) => row.value), ["-12%", "2%"]);
});

test("customer result is direction-aware and never averages unlike units", () => {
  const card = aggregateBusinessOutcomes({
    configId: "tenant-a", metrics: [], businessCases: [], okrs: [],
    kpis: [
      { id: "retention", name: "Customer retention", currentValue: "94", targetValue: "92", unit: "%", improvementDirection: "higher" },
      { id: "resolution", name: "Customer resolution time", currentValue: "5", targetValue: "3", unit: "days", improvementDirection: "lower" },
      { id: "financial", name: "Revenue", currentValue: "500", targetValue: "400", unit: "$m" },
    ],
  }).cards[3];

  assert.equal(card.value, "1/2");
  assert.equal(card.valueLabel, "customer KPIs at target");
  assert.equal(card.rows.find((row) => row.id === "retention")?.status, "on-track");
  assert.equal(card.rows.find((row) => row.id === "resolution")?.status, "at-risk");
  assert.equal(card.rows.some((row) => row.id === "financial"), false);
});

test("report-backed customer loyalty KPIs show distinct actuals, targets, periods, and sources", () => {
  const card = aggregateBusinessOutcomes({
    configId: "allianz",
    metrics: [],
    businessCases: [],
    okrs: [],
    kpis: [
      {
        id: "dnps-loyalty-leader",
        name: "Digital Net Promoter Score — Loyalty Leader share",
        description: "Share of business segments classified as Loyalty Leaders on dNPS.",
        category: "Customer Loyalty",
        currentValue: "70",
        targetValue: "50",
        unit: "%",
        improvementDirection: "higher",
        reportingPeriod: "FY2025",
        dataSource: "Allianz Group Annual Report 2025, Board of Management target table.",
        dataSourceUrl: "https://www.allianz.com/annual-report-2025.pdf",
      },
      {
        id: "nps-market-outperformance",
        name: "Business segments outperforming local markets on NPS",
        category: "Customer Loyalty",
        currentValue: "79",
        unit: "%",
        reportingPeriod: "FY2025",
        dataSource: "Allianz Group Annual Report 2025, Executive Summary.",
        dataSourceUrl: "https://www.allianz.com/annual-report-2025.pdf",
      },
    ],
  }).cards[3];

  assert.equal(card.value, "1/1");
  assert.equal(card.valueLabel, "customer KPIs at target");
  assert.equal(card.breakdown.find((item) => item.label === "Customer KPIs")?.value, "2");
  assert.deepEqual(card.rows.map((row) => row.id), ["dnps-loyalty-leader", "nps-market-outperformance"]);
  assert.equal(card.rows[0].value, "70%");
  assert.equal(card.rows[0].target, "50%");
  assert.equal(card.rows[0].status, "on-track");
  assert.equal(card.rows[0].source?.href, "https://www.allianz.com/annual-report-2025.pdf");
  assert.equal(card.rows[1].value, "79%");
  assert.equal(card.rows[1].target, undefined);
  assert.equal(card.rows[1].status, "not-set");
  assert.equal(card.rows[1].source?.href, "https://www.allianz.com/annual-report-2025.pdf");
  assert.match(card.detail, /FY2025/);
});

test("source-backed division goals score target attainment and retain actuals with no disclosed target", () => {
  const source = "Allianz Group Annual Report 2025";
  const url = "https://www.allianz.com/annual-report-2025.pdf";
  const card = aggregateBusinessOutcomes({
    configId: "allianz",
    metrics: [],
    businessCases: [],
    kpis: [],
    okrs: [{
      id: "division-okr-am",
      configId: "allianz",
      objective: "Asset Management — operating profit and net inflows",
      href: "/division/asset-management",
      reportingPeriod: "FY2025",
      dataSource: source,
      dataSourceUrl: url,
      keyResults: [
        {
          id: "am-profit",
          metricName: "Operating profit",
          currentValue: "3345",
          targetValue: "3300",
          unit: "EUR mn",
          improvementDirection: "higher",
          progressBasis: "target-attainment",
          reportingPeriod: "FY2025",
          dataSource: source,
          dataSourceUrl: url,
        },
        {
          id: "am-inflows",
          metricName: "Third-party net inflows",
          currentValue: "139.3",
          targetValue: null,
          unit: "EUR bn",
          reportingPeriod: "FY2025",
          dataSource: source,
          dataSourceUrl: url,
        },
      ],
    }],
  }).cards[2];

  assert.equal(card.value, "101.4%");
  assert.equal(card.valueLabel, "average report-backed target attainment");
  assert.equal(card.comparison?.period, "FY2025");
  assert.equal(card.comparison?.baseline, "Not reported (not used for target attainment)");
  assert.equal(card.comparison?.current, "101.4% target attainment");
  assert.match(card.comparison?.note || "", /does not imply baseline-to-target progress/);
  assert.equal(card.rows[0].href, "/division/asset-management");
  assert.equal(card.rows[0].source?.href, url);
  assert.equal(card.rows[0].children?.[0].value, "101.4%");
  assert.equal(card.rows[0].children?.[1].value, "139.3 EUR bn");
  assert.equal(card.rows[0].children?.[1].target, undefined);
  assert.equal(card.rows[0].children?.[1].comparison?.target, "Awaiting entry");
  assert.match(card.rows[0].children?.[1].comparison?.variance || "", /source does not state a target/);
});

test("customer planning KPIs remain visible without a modeled-versus-actual filter", () => {
  const planningKpi = {
    id: "modeled-milestone",
    name: "Customer milestone completion",
    description: "Planning KPI calculated from project milestones.",
    category: "Customer",
    currentValue: "50",
    targetValue: "100",
    unit: "%",
    dataSource: "Nextera planning",
  };
  const onlyPlanning = aggregateBusinessOutcomes({
    configId: "tenant-a", metrics: [], businessCases: [], okrs: [], kpis: [planningKpi],
  }).cards[3];
  assert.equal(onlyPlanning.value, "0/1");
  assert.equal(onlyPlanning.valueLabel, "customer KPIs at target");
  assert.equal(onlyPlanning.breakdown.find((item) => item.label === "Customer KPIs")?.value, "1");
  assert.equal(onlyPlanning.rows.length, 1);

  const withAnotherKpi = aggregateBusinessOutcomes({
    configId: "tenant-a", metrics: [], businessCases: [], okrs: [],
    kpis: [
      planningKpi,
      { id: "nps", name: "Customer satisfaction", currentValue: "82", targetValue: "80", unit: "points" },
    ],
  }).cards[3];
  assert.equal(withAnotherKpi.value, "1/2");
  assert.deepEqual(withAnotherKpi.rows.map((row) => row.id), ["nps", "modeled-milestone"]);
});

test("customer headline has stable outcome priority across KPI and VRO inputs", () => {
  const card = aggregateBusinessOutcomes({
    configId: "tenant-a",
    businessCases: [],
    okrs: [],
    metrics: [
      { id: "service", metricKey: "customer_service_time", label: "Customer service time", value: "4", unit: "hours" },
      { id: "satisfaction", metricKey: "customer_satisfaction", label: "Customer Satisfaction", value: "88", unit: "%" },
    ],
    kpis: [
      { id: "retention", name: "Customer Retention", currentValue: "93", targetValue: null, unit: "%" },
    ],
  }).cards[3];

  assert.equal(card.value, "88%");
  assert.equal(card.valueLabel, "Customer Satisfaction");
  assert.deepEqual(card.rows.map((row) => row.id), ["satisfaction", "retention", "service"]);
});

test("bare monetary customer result with no recorded scale remains a row and uses count headline", () => {
  const card = aggregateBusinessOutcomes({
    configId: "tenant-a", metrics: [], businessCases: [], okrs: [],
    kpis: [{
      id: "benefits",
      name: "Promised Benefits Delivered",
      category: "Customer",
      description: "Customer commitments fulfilled",
      currentValue: "25",
      targetValue: "Not disclosed",
      unit: "USD",
    }],
  }).cards[3];

  assert.equal(card.value, "1");
  assert.equal(card.valueLabel, "customer outcome tracked");
  assert.equal(card.rows[0].value, "25 USD");
});

test("explicitly scaled monetary customer result may be the sole outcome headline", () => {
  const card = aggregateBusinessOutcomes({
    configId: "tenant-a", metrics: [], businessCases: [], okrs: [],
    kpis: [{
      id: "benefits",
      name: "Promised Benefits Delivered",
      category: "Customer",
      description: "Customer commitments fulfilled",
      currentValue: "$25B",
      targetValue: "Not disclosed",
      unit: "USD",
      reportingPeriod: "2025",
    }],
  }).cards[3];

  assert.equal(card.value, "$25B");
  assert.equal(card.valueLabel, "promised benefits delivered");
  assert.equal(card.rows[0].value, "$25B");
  assert.match(card.detail, /for 2025/);
});

test("generic delivery cycle time is not substituted for a customer service outcome", () => {
  const card = aggregateBusinessOutcomes({
    configId: "tenant-a",
    metrics: [{ id: "cycle", metricKey: "cycle_time", label: "Cycle Time", value: "30", unit: "days" }],
    businessCases: [],
    okrs: [],
    kpis: [],
  }).cards[3];
  assert.equal(card.value, "Awaiting entry");
  assert.equal(card.rows.length, 0);
  assert.equal(card.rows.some((row) => row.id === "cycle"), false);
});

test("empty inputs do not fabricate dashboard outcome values", () => {
  const result = aggregateBusinessOutcomes({
    configId: "empty", metrics: [], businessCases: [], okrs: [], kpis: [],
  });
  assert.equal(result.cards.length, 4);
  assert.deepEqual(result.cards.map((card) => card.value), ["Awaiting entry", "Awaiting entry", "Awaiting entry", "Awaiting entry"]);
  assert.ok(result.cards.every((card) => !/synthetic/i.test(card.valueLabel)));
  assert.ok(result.cards.every((card) => card.rows.length === 0));
});

test("business outcomes request resolves and passes one tenant scope to every read", async () => {
  let handler: ((req: any, res: any) => Promise<void>) | undefined;
  const app = {
    get(path: string, callback: typeof handler) {
      if (path === "/api/business-outcomes") handler = callback;
    },
  };
  const calls: unknown[][] = [];
  const storage = {
    async getVroMetrics(...args: unknown[]) { calls.push(["metrics", ...args]); return []; },
    async getBusinessCases(...args: unknown[]) { calls.push(["cases", ...args]); return []; },
    async getOkrsWithKeyResults(...args: unknown[]) { calls.push(["okrs", ...args]); return []; },
    async getKpis(...args: unknown[]) { calls.push(["kpis", ...args]); return []; },
    async getProjects(...args: unknown[]) { calls.push(["projects", ...args]); return []; },
    async getDivisions(...args: unknown[]) { calls.push(["divisions", ...args]); return [{ id: "division-b", name: "Asset Management" }]; },
    async getDivisionOkrs(...args: unknown[]) {
      calls.push(["division-okrs", ...args]);
      return [{
        id: "division-okr-b",
        divisionId: "division-b",
        configId: "tenant-b",
        objective: "Report-backed goal",
        keyResults: JSON.stringify([{
          result: "Reported actual",
          progress: 3,
          target: 2,
          unit: "score",
          progressReported: true,
          period: "FY2025",
          source: "Annual report",
          sourceUrl: "https://example.com/report.pdf",
        }]),
      }];
    },
  };
  registerBusinessOutcomesRoutes(app as any, {
    storage: storage as any,
    async getExplicitRequestConfigId(req) {
      assert.equal(req.headers?.["x-config-id"], "tenant-b");
      return "tenant-b";
    },
  });
  let body: any;
  await handler?.(
    { headers: { "x-config-id": "tenant-b" } },
    { json(value: any) { body = value; }, status() { throw new Error("unexpected error"); } },
  );

  assert.equal(body.configId, "tenant-b");
  assert.deepEqual(calls, [
    ["metrics", undefined, "tenant-b"],
    ["cases", "tenant-b"],
    ["okrs", "tenant-b"],
    ["kpis", undefined, undefined, "tenant-b"],
    ["projects", "tenant-b"],
    ["divisions", "tenant-b"],
    ["division-okrs", "division-b"],
  ]);
  assert.equal(body.cards[2].value, "150%");
});

test("business outcomes rejects missing or invalid tenant scope before all data reads", async () => {
  let handler: ((req: any, res: any) => Promise<void>) | undefined;
  const app = { get(path: string, callback: typeof handler) { if (path === "/api/business-outcomes") handler = callback; } };
  let reads = 0;
  const storage = {
    async getVroMetrics() { reads++; return []; },
    async getBusinessCases() { reads++; return []; },
    async getOkrsWithKeyResults() { reads++; return []; },
    async getKpis() { reads++; return []; },
    async getProjects() { reads++; return []; },
    async getDivisions() { reads++; return []; },
    async getDivisionOkrs() { reads++; return []; },
  };
  registerBusinessOutcomesRoutes(app as any, {
    storage: storage as any,
    async getExplicitRequestConfigId() {
      throw new Error("A valid x-config-id tenant header is required");
    },
  });

  for (const headers of [{}, { "x-config-id": "unknown" }]) {
    let status = 200;
    let body: any;
    const response = {
      status(value: number) { status = value; return response; },
      json(value: any) { body = value; },
    };
    await handler?.({ headers }, response);
    assert.equal(status, 400);
    assert.deepEqual(body, { error: "A valid tenant scope is required" });
  }
  assert.equal(reads, 0);
});