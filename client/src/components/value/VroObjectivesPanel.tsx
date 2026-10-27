import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, ChevronDown, Dices, RotateCcw, SlidersHorizontal, Sparkles } from "lucide-react";
import { useCompanyConfig } from "@/lib/company-config-context";
import { tenantFetch } from "@/lib/queryClient";
import {
  aggregateVroObjectives, calculateVroAccountingImpact, calculateVroObjectiveProject,
  DEFAULT_VRO_ACCOUNTING_POLICY, valueForecastIndex, type VroAccountingPolicy, type VroObjectiveProject,
} from "@shared/vroObjectives";
import { ALLIANZ_VRO_CONFIG_ID } from "@shared/vroAgent";
import { formatCompactCurrency } from "@shared/compactCurrency";
import { buildVroServiceCatalog, type VroServiceCatalogEntry } from "@shared/vroServiceCatalog";
import { buildVroOeStrategyBridge } from "@shared/vroOeStrategyBridge";
import { unifiedWorkbenchRecordPath } from "@/lib/unifiedWorkbenchNavigation";
import { VroFocusBillingImport } from "./VroFocusBillingImport";
import "./vro-objectives-panel.css";

type AllianzReportMetric = {
  key: string;
  metric: string;
  description: string;
  current: number | null;
  target: number | null;
  baseline?: number;
  unit: string;
  direction?: "lower" | "higher";
  basis: string;
  sourceUrl?: string;
};
type AllianzReportObjective = {
  key: string;
  objective: string;
  fiscalYear: string;
  division?: string;
  metrics: AllianzReportMetric[];
};
export type VroObjectivesResponse = {
  configId: string;
  currency: "EUR";
  period: "Annual run-rate";
  projects: VroObjectiveProject[];
  coverage: { totalProjects: number; modeledProjects: number };
  reportObjectives: AllianzReportObjective[];
  underwritingBridge: {
    fiscalYear: string;
    operatingInsuranceRevenueEuros: number;
    claimsAndBenefitsEuros: number;
    operatingAcquisitionAndAdminEuros: number;
    netUnderwritingResultEuros: number;
    combinedRatioPercent: number;
    sourceLabel: string;
    sourceUrl: string;
  };
  coreRoeBridge: {
    fiscalYear: string;
    adjustedCoreNetIncomeEuros: number;
    adjustedEquityBeginningEuros: number;
    adjustedEquityEndingEuros: number;
    averageAdjustedEquityEuros: number;
    coreRoePercent: number;
    sourceLabel: string;
    sourceUrl: string;
  };
  inputBasis: {
    financial: string;
    operating: string;
    capitalizationYears: number;
    formula: string;
  };
};

type AllianzReportOkrLink = {
  objectiveId: string;
  objective: string;
  keyResultId: string;
  keyResult: string;
  fiscalYear: string;
  currentValue: string | null;
  targetValue: string | null;
  unit: string;
  lastMeasuredDate: string | null;
  sourceUrl: string | null;
  projectId: string;
  projectName: string;
  projectStatus: string;
  divisionId: string | null;
  valueStream: { id: string; name: string } | null;
  contribution: string;
};

type ObjectiveId = "financial" | "governance" | "quality" | "roi" | "strategy";
type ScenarioAnswer = { answer: string; references?: { label: string; href: string }[] };

function readPercent(value: number | null | undefined) {
  if (value == null) return "—";
  return `${new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 }).format(value)}%`;
}

function readRate(value: number) {
  return readPercent(value * 100);
}

function readCurrency(value: number | null | undefined, currency: string) {
  if (value == null) return "—";
  return formatCompactCurrency(value, currency);
}

function readEuroBillions(value: number) {
  return `€${new Intl.NumberFormat("en-US", { minimumFractionDigits: 3, maximumFractionDigits: 3 }).format(value / 1_000_000_000)}B`;
}

function readNumber(value: number | null | undefined, digits = 1) {
  if (value == null || !Number.isFinite(value)) return "—";
  return new Intl.NumberFormat(undefined, { maximumFractionDigits: digits }).format(value);
}

export async function loadObjectives(configId: string): Promise<VroObjectivesResponse> {
  const response = await tenantFetch("/api/vro-objectives", {
    headers: { "x-config-id": configId },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || `Request failed (${response.status})`);
  if (body.configId !== configId) throw new Error("The VRO objectives belong to another company.");
  if (!body || !Array.isArray(body.projects) || !Array.isArray(body.reportObjectives))
    throw new Error("The VRO objectives response was incomplete.");
  if (body.underwritingBridge?.fiscalYear !== "2025" || !Number.isFinite(body.underwritingBridge?.combinedRatioPercent))
    throw new Error("The Property-Casualty underwriting bridge was incomplete.");
  if (body.coreRoeBridge?.fiscalYear !== "2025" || !Number.isFinite(body.coreRoeBridge?.coreRoePercent))
    throw new Error("The Group Core RoE bridge was incomplete.");
  return body as VroObjectivesResponse;
}

async function loadAllianzReportLinks(configId: string): Promise<AllianzReportOkrLink[]> {
  const response = await tenantFetch("/api/allianz/report-okr-links", {
    headers: { "x-config-id": configId },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || `Request failed (${response.status})`);
  if (body.configId !== configId || !Array.isArray(body.links))
    throw new Error("The Group objective links belong to another company or are incomplete.");
  return body.links as AllianzReportOkrLink[];
}

export function VroObjectivesPanel({ workbench = false }: { workbench?: boolean } = {}) {
  const company = useCompanyConfig();
  const configId = company.id;
  const [openObjective, setOpenObjective] = useState<ObjectiveId | null>(null);
  const [scenarioProjectId, setScenarioProjectId] = useState("");
  const [scenarioAutomation, setScenarioAutomation] = useState<number | null>(null);
  const [scenarioCashConversion, setScenarioCashConversion] = useState<number | null>(null);
  const [scenarioAnswer, setScenarioAnswer] = useState<ScenarioAnswer | null>(null);
  const [scenarioError, setScenarioError] = useState("");
  const [scenarioPending, setScenarioPending] = useState(false);
  const [accountingPolicy, setAccountingPolicy] = useState<VroAccountingPolicy>(DEFAULT_VRO_ACCOUNTING_POLICY);

  const objectivesQuery = useQuery({
    queryKey: ["vro-objectives", configId],
    enabled: !!configId,
    queryFn: () => loadObjectives(configId),
    staleTime: 30_000,
    refetchInterval: 30_000,
  });
  const reportLinksQuery = useQuery({
    queryKey: ["allianz-report-okr-links", configId],
    enabled: configId === ALLIANZ_VRO_CONFIG_ID,
    queryFn: () => loadAllianzReportLinks(configId),
    staleTime: 30_000,
    refetchInterval: 30_000,
  });
  const projects = objectivesQuery.data?.projects ?? [];
  const currency = objectivesQuery.data?.currency ?? "EUR";
  const totals = useMemo(() => aggregateVroObjectives(projects), [projects]);
  const aiProjects = useMemo(() => projects.filter(p => p.aiEnabled || p.technologyEnabled), [projects]);
  const aiTotals = useMemo(() => aggregateVroObjectives(aiProjects), [aiProjects]);
  const serviceCatalog = useMemo(
    () => buildVroServiceCatalog(projects, accountingPolicy),
    [projects, accountingPolicy],
  );
  const oeStrategyBridge = useMemo(
    () => buildVroOeStrategyBridge(projects, accountingPolicy),
    [projects, accountingPolicy],
  );
  const accountingImpact = useMemo(
    () => calculateVroAccountingImpact(projects, accountingPolicy),
    [projects, accountingPolicy],
  );

  useEffect(() => {
    setOpenObjective(null);
    setScenarioProjectId("");
    setScenarioAutomation(null);
    setScenarioCashConversion(null);
    setScenarioAnswer(null);
    setScenarioError("");
  }, [configId, objectivesQuery.data]);

  useEffect(() => {
    setAccountingPolicy(DEFAULT_VRO_ACCOUNTING_POLICY);
  }, [configId]);

  const selectedScenarioProject = projects.find(project => project.projectId === scenarioProjectId) ?? projects[0];
  const scenarioProject = useMemo(() => {
    if (!selectedScenarioProject) return null;
    return {
      ...selectedScenarioProject,
      automationRate: scenarioAutomation ?? selectedScenarioProject.automationRate,
      cashConversionRate: scenarioCashConversion ?? selectedScenarioProject.cashConversionRate,
    };
  }, [selectedScenarioProject, scenarioAutomation, scenarioCashConversion]);
  const scenarioTotals = useMemo(() => scenarioProject
    ? aggregateVroObjectives(projects.map(project => project.projectId === scenarioProject.projectId ? scenarioProject : project))
    : null, [projects, scenarioProject]);
  const scenarioValueIndex = useMemo(() => {
    if (!selectedScenarioProject || !scenarioProject) return null;
    return valueForecastIndex(
      calculateVroObjectiveProject(selectedScenarioProject).netContributionEuros,
      calculateVroObjectiveProject(scenarioProject).netContributionEuros,
    );
  }, [selectedScenarioProject, scenarioProject]);

  const objectives = useMemo(() => {
    const linkedProjects = projects.filter(project => project.cases.length > 0).length;
    const caseCount = new Set(projects.flatMap(project => project.cases.map((item: { id: string }) => item.id))).size;
    const totalProjects = objectivesQuery.data?.coverage.totalProjects ?? projects.length;
    const coverage = totalProjects ? (linkedProjects / totalProjects) * 100 : 0;
    const opProfitTarget = objectivesQuery.data?.reportObjectives
      .find(objective => objective.key === "growth-outlook-2026")?.metrics
      .find(metric => metric.key === "operating-profit");
    const opProfitTargetEuros = opProfitTarget?.target == null ? null : opProfitTarget.target * 1_000_000_000;
    const contributionShare = opProfitTargetEuros
      ? totals.netContributionEuros / opProfitTargetEuros * 100
      : null;
    return [
      {
        id: "financial" as const,
        index: "01",
        title: "Financial Benefit Delivery",
        description: "Cash savings, released capacity and vendor-spend reduction.",
        value: readCurrency(
          totals.cashSavingsEuros + totals.vendorSavingsEuros + totals.directCashSavingsEuros - totals.contractDeviationEuros,
          currency,
        ),
        secondary: totals.contractDeviationEuros !== 0
          ? `${readNumber(totals.capacityFte)} FTE capacity · ${readCurrency(totals.contractDeviationEuros, currency)} rate-card deviation`
          : `${readNumber(totals.capacityFte)} FTE capacity · ${readCurrency(totals.vendorSavingsEuros, currency)} vendor savings`,
        footnote: "Capacity conversion, vendor savings and direct contribution reconcile to the linked project models.",
      },
      {
        id: "governance" as const,
        index: "02",
        title: "Business Case Governance",
        description: "Project coverage against linked cases.",
        value: `${readPercent(coverage)} coverage`,
        secondary: `${linkedProjects} of ${totalProjects} projects linked · ${caseCount} distinct cases`,
        footnote: "Open any linked case to review its current record.",
      },
      {
        id: "quality" as const,
        index: "03",
        title: "Operational Quality Oversight",
        description: "SLA and quality performance across service operations.",
        value: readPercent(totals.slaAchievementPercent),
        secondary: `${readPercent(totals.qualityAchievementPercent)} quality achievement`,
        footnote: "Achievement values are calculated from the objective project inputs.",
      },
      {
        id: "roi" as const,
        index: "04",
        title: "AI & Digital Technology ROI",
        description: "Technology investment, automation and unit economics.",
        value: readPercent(aiTotals.roiPercent),
        secondary: `Year 1 cash ROI · ${readCurrency(aiTotals.unitCostEuros, currency)} per work unit · baseline ${readCurrency(aiTotals.baselineUnitCostEuros, currency)}`,
        footnote: `${aiProjects.length} AI and digital projects · first-year cash ROI after launch.`,
      },
      {
        id: "strategy" as const,
        index: "05",
        title: "Group Strategy Alignment",
        description: "Project portfolio contribution mapped to growth, margin expansion and capital efficiency.",
        value: readCurrency(totals.netContributionEuros, currency),
        secondary: `${readPercent(contributionShare)} of FY2026 Group operating-profit outlook · ${readCurrency(totals.investmentEuros, currency)} invested`,
        footnote: opProfitTarget?.description || "Review Group results and connected work.",
      },
    ];
  }, [projects, totals, aiProjects, aiTotals, currency, objectivesQuery.data?.coverage.totalProjects, objectivesQuery.data?.reportObjectives]);

  const resetScenario = () => {
    setScenarioAutomation(null);
    setScenarioCashConversion(null);
    setScenarioAnswer(null);
    setScenarioError("");
  };

  const askAboutScenario = async (candidate: VroObjectiveProject) => {
    if (!selectedScenarioProject || scenarioPending) return;
    const baseline = calculateVroObjectiveProject(selectedScenarioProject).netContributionEuros;
    const result = calculateVroObjectiveProject(candidate);
    const after = valueForecastIndex(baseline, result.netContributionEuros);
    if (after == null) {
      setScenarioError("This project needs a positive baseline contribution before the agent can compare the scenario.");
      return;
    }
    if (Math.abs(after - 100) < 8) {
      setScenarioError("Change the scenario enough to request an agent analysis.");
      return;
    }
    setScenarioPending(true);
    setScenarioError("");
    setScenarioAnswer(null);
    try {
      const response = await tenantFetch("/api/vro-portfolio/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-config-id": configId },
        body: JSON.stringify({
          question: `Assess this isolated what-if for ${candidate.name}. Explain the value-driver movement, cash and capacity trade-offs, quality guardrails, and the next evidence or human review needed before adopting any change. Do not describe it as an approval or realized outcome.`,
          projectIds: [candidate.projectId],
          simulation: {
            seed: Math.floor(Math.random() * 0x1_0000_0000),
            eventId: crypto.randomUUID(),
            projectId: candidate.projectId,
            metric: "Value forecast index",
            unit: "index",
            before: 100,
            after,
            current: 100,
            decision: "no-review-required",
            inputs: {
              automationRatePct: Math.round(candidate.automationRate * 1000) / 10,
              cashConversionRatePct: Math.round(candidate.cashConversionRate * 1000) / 10,
              scenarioContributionEuros: result.netContributionEuros,
            },
          },
        }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || `Request failed (${response.status})`);
      if (typeof body.answer !== "string") throw new Error("The agent returned no scenario analysis.");
      setScenarioAnswer({ answer: body.answer, references: Array.isArray(body.references) ? body.references : [] });
    } catch (error) {
      setScenarioError(error instanceof Error ? error.message : "Scenario analysis failed.");
    } finally {
      setScenarioPending(false);
    }
  };

  const randomizeAndAnalyze = async () => {
    if (!selectedScenarioProject || scenarioPending) return;
    const baselineProjectValue = calculateVroObjectiveProject(selectedScenarioProject).netContributionEuros;
    if (baselineProjectValue <= 0) {
      setScenarioError("This project needs a positive baseline contribution before the agent can compare the scenario.");
      return;
    }
    let candidate: VroObjectiveProject | null = null;
    for (let attempt = 0; attempt < 30; attempt++) {
      const next: VroObjectiveProject = {
        ...selectedScenarioProject,
        automationRate: Math.round(Math.random() * 100) / 100,
        cashConversionRate: Math.round(Math.random() * 100) / 100,
      };
      const index = valueForecastIndex(baselineProjectValue, calculateVroObjectiveProject(next).netContributionEuros);
      if (index != null && Math.abs(index - 100) >= 8) {
        candidate = next;
        break;
      }
    }
    if (!candidate) {
      setScenarioError("No material scenario change was generated. Try again.");
      return;
    }
    setScenarioAutomation(candidate.automationRate);
    setScenarioCashConversion(candidate.cashConversionRate);
    await askAboutScenario(candidate);
  };

  return (
    <section className="vro-objectives" aria-labelledby="vro-objectives-heading" data-testid="vro-objectives-panel">
      <header className="vro-objectives__header">
        <div>
          <p className="vro-objectives__eyebrow">VRO governance · {objectivesQuery.data?.period ?? "Annual run-rate"}</p>
          <h2 id="vro-objectives-heading">Five objectives, one value view</h2>
          <p>Review the project inputs behind each objective, then test a local operating scenario.</p>
        </div>
        {objectivesQuery.data && <span className="vro-objectives__scope">
          {objectivesQuery.data.coverage.totalProjects} projects included
        </span>}
        {objectivesQuery.data && <button type="button" className="vro-objectives__text-link" onClick={() => {
          const panel = document.getElementById("vro-planning-workbook");
          for (let parent = panel?.parentElement; parent; parent = parent.parentElement) {
            if (parent instanceof HTMLDetailsElement) parent.open = true;
          }
          panel?.scrollIntoView({ behavior: "smooth", block: "start" });
        }}>Excel data &amp; template</button>}
      </header>

      {objectivesQuery.isLoading ? (
        <div className="vro-objectives__skeleton" role="status" aria-label="Loading VRO objectives">
          {[0, 1, 2, 3, 4].map(item => <div className="vro-objectives__skeleton-item" key={item} />)}
        </div>
      ) : objectivesQuery.isError ? (
        <div className="vro-objectives__error" role="alert">
          <div><strong>VRO objectives could not be loaded.</strong><p>{objectivesQuery.error.message}</p></div>
          <button type="button" onClick={() => void objectivesQuery.refetch()}>Retry</button>
        </div>
      ) : projects.length === 0 ? (
        <div className="vro-objectives__empty">
          <strong>No objective projects are available for this tenant.</strong>
          <p>The governance view will appear when project inputs are available.</p>
        </div>
      ) : (
        <>
          <div className="vro-objectives__grid">
            {objectives.map(objective => {
              const expanded = openObjective === objective.id;
              const detailId = `vro-objective-detail-${objective.id}`;
              return <article className={`vro-objective${expanded ? " is-open" : ""}`} key={objective.id}>
                <button
                  type="button"
                  className="vro-objective__trigger"
                  data-testid={`vro-objective-card-${objective.id}`}
                  aria-expanded={expanded}
                  aria-controls={detailId}
                  onClick={() => setOpenObjective(expanded ? null : objective.id)}
                >
                  <span className="vro-objective__topline"><span>{objective.index} / 05</span><ChevronDown size={16} /></span>
                  <span className="vro-objective__title">{objective.title}</span>
                  <span className="vro-objective__description">{objective.description}</span>
                  <strong className="vro-objective__value">{objective.value}</strong>
                  <span className="vro-objective__secondary">{objective.secondary}</span>
                  <span className="vro-objective__footnote">{objective.footnote}</span>
                </button>
              </article>;
            })}
          </div>

          {openObjective && <ObjectiveDetail
            objectiveId={openObjective}
            projects={openObjective === "roi" ? aiProjects : projects}
            currency={currency}
            totals={openObjective === "roi" ? aiTotals : totals}
            inputBasis={objectivesQuery.data!.inputBasis}
            period={objectivesQuery.data!.period}
            id={`vro-objective-detail-${openObjective}`}
            workbench={workbench}
          />}

          {openObjective === "strategy" && <GroupStrategyAlignment
            objectives={objectivesQuery.data!.reportObjectives}
            links={reportLinksQuery.data ?? []}
            loading={reportLinksQuery.isLoading}
            error={reportLinksQuery.error instanceof Error ? reportLinksQuery.error.message : ""}
            retry={() => void reportLinksQuery.refetch()}
          />}

          <ValueDriverTree
            totals={totals}
            currency={currency}
            configId={configId}
            projects={projects}
            serviceCatalog={serviceCatalog}
            oeStrategyBridge={oeStrategyBridge}
            accountingPolicy={accountingPolicy}
            accountingImpact={accountingImpact}
            onAccountingPolicyChange={setAccountingPolicy}
            underwritingBridge={objectivesQuery.data!.underwritingBridge}
            coreRoeBridge={objectivesQuery.data!.coreRoeBridge}
            groupOperatingProfitMetric={objectivesQuery.data!.reportObjectives
              .find(objective => objective.key === "profitable-growth")?.metrics
              .find(metric => metric.key === "operating-profit") ?? null}
            groupCoreRoeMetric={objectivesQuery.data!.reportObjectives
              .find(objective => objective.key === "profitable-growth")?.metrics
              .find(metric => metric.key === "core-roe") ?? null}
            pcOperatingProfitMetric={objectivesQuery.data!.reportObjectives
              .find(objective => objective.key === "underwriting")?.metrics
              .find(metric => metric.key === "pc-operating-profit") ?? null}
            operatingProfitTargetEuros={objectivesQuery.data!.reportObjectives
              .find(objective => objective.key === "growth-outlook-2026")?.metrics
              .find(metric => metric.key === "operating-profit")?.target == null
                ? null
                : objectivesQuery.data!.reportObjectives.find(objective => objective.key === "growth-outlook-2026")!
                  .metrics.find(metric => metric.key === "operating-profit")!.target! * 1_000_000_000}
          />
          <details className="vro-scenario-toggle">
            <summary><SlidersHorizontal size={16} /><strong>What-if scenario</strong><span>Vary automation and cash conversion</span><ChevronDown size={16} /></summary>
          <section className="vro-scenario" aria-labelledby="vro-scenario-heading">
            <div className="vro-scenario__heading">
              <div className="vro-scenario__icon"><SlidersHorizontal size={17} /></div>
              <div>
                <p className="vro-objectives__eyebrow">What-if analysis</p>
                <h3 id="vro-scenario-heading">Test one project’s operating assumptions</h3>
                <p>Changes stay in this scenario and do not alter approved project data.</p>
              </div>
            </div>
            <div className="vro-scenario__controls">
              <label className="vro-scenario__select">
                <span>Project</span>
                <select
                  value={selectedScenarioProject?.projectId ?? ""}
                  onChange={event => {
                    setScenarioProjectId(event.target.value);
                    setScenarioAutomation(null);
                    setScenarioCashConversion(null);
                    setScenarioAnswer(null);
                    setScenarioError("");
                  }}
                >
                  {projects.map(project => <option key={project.projectId} value={project.projectId}>{project.name}</option>)}
                </select>
              </label>
              <ScenarioSlider
                label="Automation rate"
                value={(scenarioAutomation ?? selectedScenarioProject?.automationRate ?? 0) * 100}
                min={0}
                max={100}
                onChange={value => { setScenarioAutomation(value / 100); setScenarioAnswer(null); setScenarioError(""); }}
              />
              <ScenarioSlider
                label="Cash conversion rate"
                value={(scenarioCashConversion ?? selectedScenarioProject?.cashConversionRate ?? 0) * 100}
                min={0}
                max={100}
                onChange={value => { setScenarioCashConversion(value / 100); setScenarioAnswer(null); setScenarioError(""); }}
              />
            </div>
            {scenarioProject && scenarioTotals && <div className="vro-scenario__result">
              <div>
                <span>Project net contribution</span>
                <strong>{readCurrency(calculateVroObjectiveProject(scenarioProject).netContributionEuros, currency)}</strong>
              </div>
              <div>
                <span>Portfolio net contribution</span>
                <strong>{readCurrency(scenarioTotals.netContributionEuros, currency)}</strong>
              </div>
              <div>
                <span>Project capacity</span>
                <strong>{readNumber(calculateVroObjectiveProject(scenarioProject).capacityFte)} FTE</strong>
              </div>
              <button type="button" className="vro-scenario__reset" onClick={resetScenario}>
                <RotateCcw size={14} /> Reset sliders
              </button>
            </div>}
            {scenarioProject && <div className="vro-scenario__actions">
              <button type="button" className="vro-scenario__analyze" disabled={scenarioPending} onClick={() => void randomizeAndAnalyze()}>
                <Dices size={15} /> {scenarioPending ? "Analyzing…" : "Simulate & analyze"}
              </button>
              <button type="button" className="vro-scenario__secondary" disabled={scenarioPending} onClick={() => void askAboutScenario(scenarioProject)}>
                <Sparkles size={15} /> Analyze current scenario
              </button>
              {scenarioValueIndex == null && <span className="vro-scenario__hint">A positive baseline is needed for a value comparison.</span>}
            </div>}
            {scenarioError && <p className="vro-scenario__error" role="alert">{scenarioError}</p>}
            {scenarioAnswer && <section className="vro-scenario__answer" aria-live="polite">
              <h4>Agent analysis</h4>
              <p>{scenarioAnswer.answer}</p>
              {!!scenarioAnswer.references?.length && <div className="vro-scenario__references">
                {scenarioAnswer.references.map(reference => <Link key={`${reference.href}-${reference.label}`} href={reference.href}>{reference.label}<ArrowUpRight size={12} /></Link>)}
              </div>}
            </section>}
          </section>
          </details>
        </>
      )}
    </section>
  );
}

function ObjectiveDetail({
  objectiveId,
  projects,
  currency,
  totals,
  inputBasis,
  period,
  id,
  workbench,
}: {
  objectiveId: ObjectiveId;
  projects: VroObjectiveProject[];
  currency: string;
  totals: ReturnType<typeof aggregateVroObjectives>;
  inputBasis: VroObjectivesResponse["inputBasis"];
  period: string;
  id: string;
  workbench: boolean;
}) {
  const heading = {
    financial: "Financial benefit inputs and contributors",
    governance: "Project and case coverage",
    quality: "Operational quality inputs",
    roi: "Return and unit-cost inputs",
    strategy: "Contribution and investment inputs",
  }[objectiveId];
  const formulas: Record<ObjectiveId, string[]> = {
    financial: [
      `Cash savings: ${readCurrency(totals.cashSavingsEuros, currency)}`,
      `Vendor savings: ${readCurrency(totals.vendorSavingsEuros, currency)}`,
      `Capacity value: ${readCurrency(totals.capacityValueEuros, currency)} across ${readNumber(totals.capacityFte)} FTE`,
      `Direct cash contribution: ${readCurrency(totals.directCashSavingsEuros, currency)}`,
      `Contract deviation: ${readCurrency(totals.contractDeviationEuros, currency)}`,
    ],
    governance: [
      `Project coverage: projects with linked cases ÷ all company projects`,
      `Distinct linked cases: ${totals.caseCount} across ${totals.projectCount} projects`,
    ],
    quality: [
      `SLA achievement: ${readPercent(totals.slaAchievementPercent)}`,
      `Quality achievement: ${readPercent(totals.qualityAchievementPercent)}`,
    ],
    roi: [
      `First-year cash ROI: ${readPercent(totals.roiPercent)}; launch timing and the approved cash-conversion basis are retained, with investment charged once.`,
      `Unit cost: ${readCurrency(totals.unitCostEuros, currency)} per work unit (mixed work) · baseline: ${readCurrency(totals.baselineUnitCostEuros, currency)}`,
    ],
    strategy: [
      `Net operating contribution: ${readCurrency(totals.netContributionEuros, currency)}`,
      `Investment: ${readCurrency(totals.investmentEuros, currency)} · technology run: ${readCurrency(totals.techRunEuros, currency)} · amortization: ${readCurrency(totals.amortizationEuros, currency)}`,
    ],
  };

  return <section className="vro-objective-detail" id={id} aria-labelledby={`${id}-heading`}>
    <div className="vro-objective-detail__header">
      <div><p className="vro-objectives__eyebrow">Calculation detail</p><h3 id={`${id}-heading`}>{heading}</h3></div>
      <p>{period} · All project values below are inputs to the shared objective calculation.</p>
    </div>
    <div className="vro-objective-detail__formula">
      <strong>Objective roll-up</strong>
      <p>Each total is calculated from the contributing projects below. A project and a linked Business Case are counted once, even when they appear in several views.</p>
      <p><strong>Financial inputs:</strong> {inputBasis.financial}. <strong>Operating inputs:</strong> {inputBasis.operating}. Capitalization period: {inputBasis.capitalizationYears} years.</p>
      <p><strong>Contribution formula:</strong> {inputBasis.formula}. Unconverted capacity is not counted as cash contribution.</p>
      <ul>{formulas[objectiveId].map(item => <li key={item}>{item}</li>)}</ul>
      <details className="vro-objective-detail__equations">
        <summary>Project calculation formulas</summary>
        <ul>
          <li>Capacity FTE = baseline FTE − required FTE; required FTE = annual volume × (1 − automation rate) × manual minutes ÷ 60 ÷ hours per FTE.</li>
          <li>Capacity value = capacity FTE × FTE cost; cash savings = capacity value × cash conversion rate.</li>
          <li>Vendor savings = vendor baseline − vendor spend; contract deviation = vendor spend − contracted vendor.</li>
          <li>Net contribution = cash savings + vendor savings − technology run cost − amortization.</li>
          <li>Unit cost = operating expense ÷ annual volume (€/work unit, mixed work).</li>
          <li>First-year full-run-rate cash ROI = (cash savings + vendor savings − technology run cost − upfront investment) ÷ upfront investment.</li>
        </ul>
      </details>
    </div>
    <div className="vro-objective-detail__projects">
      {projects.map(project => {
        const result = calculateVroObjectiveProject(project);
        return <article className="vro-project" key={project.projectId}>
          <header className="vro-project__header">
            <div><Link href={workbench
              ? unifiedWorkbenchRecordPath("project", project.projectId)
              : `/project/${encodeURIComponent(project.projectId)}`} className="vro-project__link">{project.name}<ArrowUpRight size={14} /></Link>
              <p>{project.divisionId
                ? <Link href={workbench
                  ? "/value-office?tab=program"
                  : `/division/${encodeURIComponent(project.divisionId)}`}>{project.divisionName || "View business segment"}</Link>
                : "Enterprise"}{project.valueStreamId ? " · Value stream linked" : ""}</p>
            </div>
            <span>{project.cases.length} linked {project.cases.length === 1 ? "case" : "cases"}</span>
          </header>
          {project.cases.length > 0 && <ul className="vro-project__cases" aria-label={`Cases linked to ${project.name}`}>
            {project.cases.map((item: { id: string; name: string }) => <li key={item.id}>
              <Link href={workbench
                ? `/value-office?tab=business-cases&case=${encodeURIComponent(item.id)}`
                : `/dashboard?tab=business-cases&case=${encodeURIComponent(item.id)}`}>{item.name}<ArrowUpRight size={12} /></Link>
            </li>)}
          </ul>}
          {project.cases.length === 0 && <p className="vro-project__no-cases">Managed as a segment project.</p>}
          <details className="vro-project__inputs">
            <summary>Project inputs and calculated outputs</summary>
            <div className="vro-project__input-grid">
              <InputGroup title="Operating assumptions" items={[
                ["Annual volume", readNumber(project.annualVolume, 2)],
                ["Automation rate", readRate(project.automationRate)],
                ["Baseline automation", readRate(project.baselineAutomationRate)],
                ["Minutes per manual unit", readNumber(project.minutesPerManualUnit, 2)],
                ["Hours per FTE", readNumber(project.hoursPerFte, 2)],
                ["Cost per FTE", readCurrency(project.costPerFte, currency)],
                ["Cash conversion", readRate(project.cashConversionRate)],
              ]} />
              <InputGroup title="Financial and delivery inputs" items={[
                ["Investment", readCurrency(project.investmentEuros, currency)],
                ["Annual technology run", readCurrency(project.annualTechRunEuros, currency)],
                ["Cash conversion basis", project.cashConversionBasis === "net-capacity" ? "Net operating capacity" : "Gross operating capacity"],
                ["First-year operating months", readNumber(Math.max(0, 12 - (project.monthsToLaunch ?? 0)))],
                ["First-year cash", readCurrency(result.firstYearCashEuros, currency)],
                ["Annual amortization", readCurrency(project.annualAmortizationEuros, currency)],
                ["Vendor baseline", readCurrency(project.vendorBaselineEuros, currency)],
                ["Vendor spend", readCurrency(project.vendorSpendEuros, currency)],
                ["Contracted vendor", readCurrency(project.contractedVendorEuros, currency)],
                ["SLA actual / target", `${readNumber(project.slaHours, 2)} / ${readNumber(project.slaTargetHours, 2)} hours`],
                ["Quality actual / target", `${readPercent(project.qualityPercent)} / ${readPercent(project.qualityTargetPercent)}`],
              ]} />
            </div>
            <InputGroup title="Project outputs from the objective model" items={[
              ["Capacity", `${readNumber(result.capacityFte)} FTE`],
              ["Capacity value", readCurrency(result.capacityValueEuros, currency)],
              ["Cash savings", readCurrency(result.cashSavingsEuros, currency)],
              ["Vendor savings", readCurrency(result.vendorSavingsEuros, currency)],
              ["Direct cash contribution", readCurrency(result.directCashSavingsEuros, currency)],
              ["Contract deviation", readCurrency(result.contractDeviationEuros, currency)],
              ["Net contribution", readCurrency(result.netContributionEuros, currency)],
              ["ROI", readPercent(result.roiPercent)],
              ["Unit cost / baseline (€/work unit, mixed work)", `${readCurrency(result.unitCostEuros, currency)} / ${readCurrency(result.baselineUnitCostEuros, currency)}`],
              ["FTE required", readNumber(result.fteRequired)],
              ["Operating expense", readCurrency(result.opexEuros, currency)],
            ]} />
          </details>
        </article>;
      })}
    </div>
    <p className="vro-objective-detail__finance-note">Review operating inputs above. <Link href={workbench ? "/value-office?tab=value" : "/value-operations"}>Open Value monitoring for benefit adoption and Finance reviews.</Link></p>
  </section>;
}

function InputGroup({ title, items }: { title: string; items: [string, string][] }) {
  return <section className="vro-input-group">
    <h5>{title}</h5>
    <dl>{items.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
  </section>;
}

function ScenarioSlider({ label, value, min, max, onChange }: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}) {
  return <label className="vro-scenario__slider">
    <span><span>{label}</span><strong>{readPercent(value)}</strong></span>
    <input type="range" min={min} max={max} step="0.5" value={value} onChange={event => onChange(Number(event.target.value))} />
  </label>;
}

function GroupStrategyAlignment({ objectives, links, loading, error, retry }: {
  objectives: AllianzReportObjective[];
  links: AllianzReportOkrLink[];
  loading: boolean;
  error: string;
  retry: () => void;
}) {
  const groups = [
    { id: "growth", title: "Growth", note: "Group earnings, customer growth and the FY2026 outlook." },
    { id: "margin", title: "Margin Expansion", note: "Property-Casualty underwriting results and ratios." },
    { id: "capital", title: "Capital Efficiency", note: "Returns, asset-management efficiency and solvency." },
  ];
  const metrics = groups.map(group => {
    const items = objectives.flatMap(objective => objective.metrics.flatMap(metric => {
      const capitalMeasure = objective.key === "capital-resilience" || objective.key === "asset-management" ||
        metric.key === "core-roe" || metric.key === "solvency";
      const groupId = objective.key === "underwriting" ? "margin" : capitalMeasure ? "capital" : "growth";
      if (groupId !== group.id) return [];
      const objectiveId = `${ALLIANZ_VRO_CONFIG_ID}-annual-report-okr-${objective.key}`;
      const keyResultId = `${objectiveId}-${metric.key}`;
      const work = [...new Map(links.filter(link => link.keyResultId === keyResultId)
        .map(link => [link.projectId, link])).values()];
      return [{ objective, metric, work }];
    }));
    return { ...group, items };
  });
  return <section className="vro-group-alignment" aria-labelledby="vro-group-alignment-heading" data-testid="vro-group-alignment">
    <header className="vro-group-alignment__header">
      <div><p className="vro-objectives__eyebrow">Group results and outlook</p>
        <h3 id="vro-group-alignment-heading">Strategy linked to operating work</h3></div>
      <span>FY2025 results · FY2026 outlook</span>
    </header>
    {loading ? <p role="status" className="vro-group-alignment__state">Loading linked projects and Value Streams…</p> :
      error ? <p role="alert" className="vro-group-alignment__state">{error} <button type="button" onClick={retry}>Retry</button></p> :
        <div className="vro-group-alignment__grid">
          {metrics.map(group => <article className="vro-group-alignment__group" key={group.id}>
            <h4>{group.title}</h4><p>{group.note}</p>
            <div className="vro-group-alignment__items">
              {group.items.map(({ objective, metric, work }) => {
                const priorYearBenchmark = /FY2024 (?:benchmark|comparison|comparator)/i.test(metric.description);
                const targetLabel = objective.fiscalYear === "2026" ? "FY2026 target" :
                  priorYearBenchmark ? "FY2024 comparator" : `${objective.fiscalYear} target`;
                const currentValue = reportMetricValue(metric.current, metric.unit);
                const targetValue = reportMetricValue(metric.target, metric.unit);
                return <details className="vro-group-alignment__metric" data-testid={`vro-group-metric-${metric.key}`} key={metric.key}>
                  <summary><span><strong>{metric.metric}</strong>
                    <small>{currentValue === "—" ? targetLabel : `FY${objective.fiscalYear} result`} · {currentValue === "—" ? targetValue : currentValue}</small></span>
                    <ChevronDown size={15} /></summary>
                  <div className="vro-group-alignment__metric-detail">
                    {metric.current != null && metric.target != null && <span>{targetLabel}: {targetValue}</span>}
                    <p>{metric.description}</p>
                    <span>{work.length} linked projects</span>
                    {work.length > 0 && <ul>{work.slice(0, 4).map(project => <li key={project.projectId}>
                      <strong>{project.projectName}</strong>
                      <small>{project.valueStream?.name || "Project"} · {project.contribution}</small>
                    </li>)}</ul>}
                    {work.length > 4 && <small>+{work.length - 4} more linked projects</small>}
                    {metric.sourceUrl && <a href={metric.sourceUrl} target="_blank" rel="noreferrer">Open report source <ArrowUpRight size={12} /></a>}
                  </div>
                </details>;
              })}
            </div>
          </article>)}
        </div>}
  </section>;
}

function reportMetricValue(value: number | null, unit: string) {
  if (value == null) return "—";
  if (unit === "EUR bn") return `€${new Intl.NumberFormat("en-US", { maximumFractionDigits: 3 }).format(value)}B`;
  if (unit === "EUR") return new Intl.NumberFormat(undefined, {
    style: "currency", currency: "EUR", maximumFractionDigits: 2,
  }).format(value);
  if (unit === "%") return readPercent(value);
  return `${readNumber(value, 2)} ${unit}`;
}

function ValueDriverTree({
  totals, currency, configId, projects, serviceCatalog, oeStrategyBridge, accountingPolicy, accountingImpact, onAccountingPolicyChange,
  underwritingBridge, coreRoeBridge, groupOperatingProfitMetric, groupCoreRoeMetric,
  pcOperatingProfitMetric, operatingProfitTargetEuros,
}: {
  totals: ReturnType<typeof aggregateVroObjectives>;
  currency: string;
  configId: string;
  projects: VroObjectiveProject[];
  serviceCatalog: VroServiceCatalogEntry[];
  oeStrategyBridge: ReturnType<typeof buildVroOeStrategyBridge>;
  accountingPolicy: VroAccountingPolicy;
  accountingImpact: ReturnType<typeof calculateVroAccountingImpact>;
  onAccountingPolicyChange: (policy: VroAccountingPolicy) => void;
  underwritingBridge: VroObjectivesResponse["underwritingBridge"];
  coreRoeBridge: VroObjectivesResponse["coreRoeBridge"];
  groupOperatingProfitMetric: AllianzReportMetric | null;
  groupCoreRoeMetric: AllianzReportMetric | null;
  pcOperatingProfitMetric: AllianzReportMetric | null;
  operatingProfitTargetEuros: number | null;
}) {
  const driverTreeRef = useRef<HTMLDetailsElement>(null);
  const serviceMapRef = useRef<HTMLDetailsElement>(null);
  const targetShare = operatingProfitTargetEuros
    ? totals.netContributionEuros / operatingProfitTargetEuros * 100
    : null;
  const openExcelPanel = () => {
    if (driverTreeRef.current) driverTreeRef.current.open = true;
    if (serviceMapRef.current) serviceMapRef.current.open = true;
    window.setTimeout(() => document.getElementById("vro-planning-workbook")?.scrollIntoView({ behavior: "smooth", block: "start" }), 0);
  };
  return <details ref={driverTreeRef} className="vro-driver-tree" data-testid="vro-value-driver-tree">
    <summary><span><span className="vro-objectives__eyebrow">Value driver tree</span><strong>Group financial goals → project drivers</strong></span><ChevronDown size={17} /></summary>
    <div className="vro-driver-tree__body">
      <p className="vro-driver-tree__caveat">Trace Group measures to the projects and operating inputs that support them. Project contribution stays separate from Group results.</p>
      <section className="vro-accounting-model" aria-labelledby="vro-accounting-model-title" data-testid="vro-accounting-model">
        <div>
          <h3 id="vro-accounting-model-title">Financial model assumptions</h3>
          <p>Adjust capitalization and tax inputs to see their effect on the portfolio. Run costs and vendor charges stay in operating expense; unconverted capacity is not cash.</p>
        </div>
        <div className="vro-accounting-model__controls">
          <label>
            <span>Capitalizable implementation share <strong>{accountingPolicy.capitalizableImplementationPercent}%</strong></span>
            <input aria-label="Capitalizable implementation share" type="range" min="0" max="100" step="5"
              value={accountingPolicy.capitalizableImplementationPercent}
              onChange={event => onAccountingPolicyChange({
                ...accountingPolicy, capitalizableImplementationPercent: Number(event.target.value),
              })} />
          </label>
          <label>
            <span>Amortization period <strong>{accountingPolicy.capitalizationYears} years</strong></span>
            <select aria-label="Amortization period" value={accountingPolicy.capitalizationYears}
              onChange={event => onAccountingPolicyChange({
                ...accountingPolicy, capitalizationYears: Number(event.target.value),
              })}>
              {Array.from({ length: 20 }, (_, index) => index + 1).map(years =>
                <option value={years} key={years}>{years} years</option>)}
            </select>
          </label>
          <label>
            <span>Effective tax rate <strong>{accountingPolicy.effectiveTaxRatePercent}%</strong></span>
            <input aria-label="Effective tax rate" type="range" min="0" max="60" step="1"
              value={accountingPolicy.effectiveTaxRatePercent}
              onChange={event => onAccountingPolicyChange({
                ...accountingPolicy, effectiveTaxRatePercent: Number(event.target.value),
              })} />
          </label>
        </div>
        <div className="vro-accounting-model__results" aria-live="polite">
          <span>Annual amortization<strong>{readCurrency(accountingImpact.annualAmortizationEuros, currency)}</strong></span>
          <span>Pre-tax contribution<strong>{readCurrency(accountingImpact.pretaxContributionEuros, currency)}</strong></span>
          <span>Tax effect<strong>−{readCurrency(accountingImpact.taxEffectEuros, currency)}</strong></span>
          <span>After-tax contribution<strong>{readCurrency(accountingImpact.afterTaxContributionEuros, currency)}</strong></span>
        </div>
        <p className="vro-accounting-model__note">The tax effect is applied only to positive contribution; no tax benefit is assumed for a loss. These controls change this view's scenario, not saved project or Finance records.</p>
      </section>
      <div className="vro-driver-tree__group-target">
        <span><strong>Allianz Group Operating Profit</strong><small>FY2026 outlook</small></span>
        <strong>{readCurrency(operatingProfitTargetEuros, currency)}</strong>
        {groupOperatingProfitMetric?.current != null && <small data-testid="vro-group-operating-profit">
          FY2025 result: {reportMetricValue(groupOperatingProfitMetric.current, groupOperatingProfitMetric.unit)}
        </small>}
        <small>Portfolio contribution: {readCurrency(totals.netContributionEuros, currency)} · {readPercent(targetShare)} of outlook</small>
      </div>
      {pcOperatingProfitMetric?.current != null && <div className="vro-driver-tree__segment-result" data-testid="vro-pc-operating-profit">
        <span><strong>Property-Casualty operating profit</strong><small>FY2025 segment result</small></span>
        <strong>{reportMetricValue(pcOperatingProfitMetric.current, pcOperatingProfitMetric.unit)}</strong>
        {pcOperatingProfitMetric.sourceUrl && <a href={pcOperatingProfitMetric.sourceUrl} target="_blank" rel="noreferrer">Official source</a>}
      </div>}
      <div className="vro-driver-tree__underwriting">
        <strong>Property-Casualty underwriting bridge · FY{underwritingBridge.fiscalYear}</strong>
        <span>Operating insurance revenue − (claims and benefits + operating acquisition and administrative expenses)</span>
        <div className="vro-driver-tree__underwriting-inputs">
          <span>Operating insurance revenue<strong>{readCurrency(underwritingBridge.operatingInsuranceRevenueEuros, currency)}</strong></span>
          <span>Claims and benefits<strong>−{readCurrency(underwritingBridge.claimsAndBenefitsEuros, currency)}</strong></span>
          <span>Operating acquisition and administration<strong>−{readCurrency(underwritingBridge.operatingAcquisitionAndAdminEuros, currency)}</strong></span>
          <span>Underwriting result<strong>{readCurrency(underwritingBridge.netUnderwritingResultEuros, currency)}</strong></span>
        </div>
        <div className="vro-driver-tree__underwriting-roots">
          <span>Combined ratio<strong>{readPercent(underwritingBridge.combinedRatioPercent)}</strong></span>
          {groupCoreRoeMetric?.current != null && <span data-testid="vro-group-core-roe">
            Group core RoE<strong>{reportMetricValue(groupCoreRoeMetric.current, groupCoreRoeMetric.unit)}</strong>
            <small>{readEuroBillions(coreRoeBridge.adjustedCoreNetIncomeEuros)} ÷ average equity {readEuroBillions(coreRoeBridge.averageAdjustedEquityEuros)}; year-end equity {readEuroBillions(coreRoeBridge.adjustedEquityBeginningEuros)} → {readEuroBillions(coreRoeBridge.adjustedEquityEndingEuros)}</small>
          </span>}
        </div>
        <a href={underwritingBridge.sourceUrl} target="_blank" rel="noreferrer">{underwritingBridge.sourceLabel}</a>
        <a href={coreRoeBridge.sourceUrl} target="_blank" rel="noreferrer">{coreRoeBridge.sourceLabel}</a>
      </div>
      <div className="vro-driver-tree__root">
        <span>Project portfolio operating-profit contribution</span>
        <strong>{readCurrency(totals.netContributionEuros, currency)}</strong>
      </div>
      <div className="vro-driver-tree__branch">
        <article className="vro-driver-tree__node">
          <strong>Released capacity & cash conversion</strong>
          <span>{readCurrency(totals.cashSavingsEuros, currency)} cash savings · {readCurrency(totals.capacityValueEuros, currency)} capacity value</span>
          <ul><li>Automation rate and baseline automation</li><li>Annual work volume and manual minutes per unit</li><li>Hours per FTE and FTE cost</li><li>Cash conversion rate</li></ul>
        </article>
        <article className="vro-driver-tree__node">
          <strong>Vendor pricing</strong>
          <span>{readCurrency(totals.vendorSavingsEuros, currency)} savings{totals.contractDeviationEuros ? ` · ${readCurrency(totals.contractDeviationEuros, currency)} contract deviation` : ""}</span>
          <ul><li>Vendor baseline and current spend</li><li>Contracted vendor pricing</li></ul>
        </article>
        {totals.directCashSavingsEuros !== 0 && <article className="vro-driver-tree__node">
          <strong>Direct cash contribution</strong>
          <span>{readCurrency(totals.directCashSavingsEuros, currency)} from partner contribution and avoided overtime</span>
          <ul><li>Contribution pool and workload drivers</li><li>Tracked separately from released capacity</li></ul>
        </article>}
        <article className="vro-driver-tree__node">
          <strong>Technology costs</strong>
          <span>{readCurrency(totals.techRunEuros + totals.amortizationEuros, currency)} annual cost</span>
          <button type="button" className="vro-objectives__text-link" onClick={openExcelPanel}>Excel planning workbook</button>
          <ul><li>Annual technology run cost</li><li>Annual amortization</li><li>Investment and annual operating expense</li></ul>
        </article>
        <article className="vro-driver-tree__node">
          <strong>Service quality & unit economics</strong>
          <span>{readPercent(totals.slaAchievementPercent)} SLA · {readPercent(totals.qualityAchievementPercent)} quality attainment</span>
          <ul><li>Claims processing speed against SLA</li><li>Service quality guardrails</li><li>Unit operating cost per work unit: {readCurrency(totals.unitCostEuros, currency)}</li></ul>
        </article>
      </div>
      <div className="vro-driver-tree__leaves">
        <span>SLA attainment: {readPercent(totals.slaAchievementPercent)}</span>
        <span>Quality attainment: {readPercent(totals.qualityAchievementPercent)}</span>
        <span>Annual volume: project-level input</span>
      </div>
      <details ref={serviceMapRef} className="vro-service-catalog" data-testid="vro-service-catalog">
        <summary><span><strong>Service map</strong><small>ITIL service value chain · {serviceCatalog.length} service groups · {serviceCatalog.reduce((count, item) => count + item.projects.length, 0)} linked projects</small></span><ChevronDown size={16} /></summary>
        <VroFocusBillingImport configId={configId} projects={projects} />
        {serviceCatalog.length === 0 ? <p>No service records are available.</p> : (
          <div className="vro-driver-tree__branch">
            {serviceCatalog.map(service => <article className="vro-driver-tree__node" key={service.id}>
              <strong>{service.name}</strong>
              <span>{service.operatingEntity} · {service.serviceHub} · {service.provider}</span>
              <p>{service.purpose}</p>
              <span>{readCurrency(service.annualTechnologyCostEuros, currency)} annual technology cost</span>
              <ul>
                <li>ITIL activities: {service.itilActivities.join(" · ")}</li>
                {service.projects.map(project => <li key={project.id}>
                  {project.name} · {readCurrency(project.annualTechnologyCostEuros, currency)}
                  {project.workloadUnits.map(unit => ` · ${readCurrency(unit.costPerUnitEuros, currency)} / ${unit.unit}`).join("")}
                  {project.slaHours !== undefined && project.slaTargetHours !== undefined
                    ? ` · SLA ${readNumber(project.slaHours, 1)} / ${readNumber(project.slaTargetHours, 1)} hours` : ""}
                  {project.qualityPercent !== undefined && project.qualityTargetPercent !== undefined
                    ? ` · quality ${readPercent(project.qualityPercent)} / ${readPercent(project.qualityTargetPercent)}` : ""}
                  {project.businessCases.length ? ` · case: ${project.businessCases.map(item => item.name).join(", ")}` : ""}
                </li>)}
              </ul>
            </article>)}
          </div>
        )}
      </details>
      <details className="vro-service-catalog" data-testid="vro-oe-strategy-bridge">
        <summary><span><strong>Operating entity strategy targets</strong><small>Growth · Margin Expansion · Capital Efficiency</small></span><ChevronDown size={16} /></summary>
        <p className="vro-accounting-model__note">Each operating entity rolls up its linked project inputs. Targets use the investment and operating-expense denominators shown here.</p>
        <div className="vro-driver-tree__branch">
          {oeStrategyBridge.map(entity => <article className="vro-driver-tree__node" key={entity.divisionId}>
            <strong>{entity.operatingEntity}</strong>
            <span>{entity.projectCount} linked projects · {readCurrency(entity.investmentDenominator, currency)} investment · {readCurrency(entity.operatingExpenseDenominator, currency)} annual operating expense</span>
            <ul>
              <li>Growth: {readCurrency(entity.growth.currentEuros, currency)} first-year cash / {readCurrency(entity.growth.targetEuros, currency)} target ({readPercent(entity.growth.targetPercent)} of investment)</li>
              <li>Margin expansion: {readCurrency(entity.margin.currentEuros, currency)} pre-tax contribution / {readCurrency(entity.margin.targetEuros, currency)} target ({readPercent(entity.margin.targetPercent)} of operating expense)</li>
              <li>Capital efficiency: {readCurrency(entity.capital.currentEuros, currency)} after-tax contribution / {readCurrency(entity.capital.targetEuros, currency)} target ({readPercent(entity.capital.targetPercent)} of investment)</li>
            </ul>
          </article>)}
        </div>
      </details>
    </div>
  </details>;
}
