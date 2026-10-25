import { useEffect, useRef } from "react";
import cockpitSource from "../../../../../../attached_assets/value-realization-secondary-screens_(1)_1792944419704.html?raw";
import "./StakeholderCockpit.css";

type PriorDestination = "workflow" | "archive";

const additions = String.raw`
<style id="vro-cockpit-additions">
  .metric-explain {
    display: inline-block;
    margin-top: 6px;
    padding: 0;
    color: #1769e0;
    background: transparent;
    border: 0;
    font: 600 11px/1.35 Inter, sans-serif;
    text-align: left;
    cursor: pointer;
  }
  .metric-explain:hover { text-decoration: underline; }
  .metric-explain:focus-visible {
    outline: 2px solid #1769e0;
    outline-offset: 3px;
    border-radius: 3px;
  }
  .audit-context {
    margin-top: 18px;
    padding: 14px;
    color: #31445d;
    background: #f5f8fc;
    border: 1px solid #dbe5f0;
    border-radius: 10px;
  }
  .audit-context h3 { margin: 0 0 7px; font-size: 13px; color: #10233f; }
  .audit-context p { margin: 0; font-size: 12px; line-height: 1.6; }
  .audit-fields { display: grid; gap: 9px; margin-top: 14px; }
  .audit-fields > div {
    padding: 10px 12px;
    background: #fff;
    border: 1px solid #e1e8f0;
    border-radius: 8px;
  }
  .audit-fields dt {
    margin-bottom: 4px;
    color: #697a90;
    font-size: 10px;
    font-weight: 650;
    letter-spacing: .04em;
    text-transform: uppercase;
  }
  .audit-fields dd { margin: 0; color: #203650; font-size: 12px; line-height: 1.5; }
  .audit-source-detail {
    margin-top: 14px;
    padding: 12px;
    color: #31445d;
    background: #fbfcfe;
    border: 1px solid #e1e8f0;
    border-radius: 8px;
    font-size: 11px;
    line-height: 1.55;
    white-space: pre-wrap;
  }
  .vro-extended-destinations { margin-top: 14px; }
  .vro-extended-destinations .nav-item { width: 100%; }
  .audit-close {
    position: sticky;
    top: 0;
    float: right;
    z-index: 1;
    padding: 7px 11px;
    color: #17365c;
    background: #fff;
    border: 1px solid #d7e0ea;
    border-radius: 7px;
    cursor: pointer;
  }
</style>
<script id="vro-cockpit-additions">
(() => {
  const screenContexts = {
    portfolio: {
      title: "Portfolio map",
      label: "Portfolio",
      signal: "The portfolio screen shows a 31% Claims concentration against a 25% watch threshold, plus a €0.9M overlap outside reconciled roll-up.",
      next: "Inspect the overlap node and trace the linked investments before considering a portfolio action."
    },
    investments: {
      title: "Investment cases",
      label: "Investments",
      signal: "The investment screen reports five cases at a decision gate and twelve low-confidence cases. Its rows distinguish approved spend, forecast value, integrity and attribution.",
      next: "Open an investment case to review its approval, forecast and evidence context. Spend holds remain a human decision."
    },
    outcomes: {
      title: "Outcomes",
      label: "Outcomes",
      signal: "This view compares observed outcomes with the approved trajectory and calls out causal uncertainty, such as adoption below plan and an aging climate baseline.",
      next: "Review the named outcome, comparison target and evidence caveat together; observed movement is not automatically attributed value."
    },
    benefits: {
      title: "Benefits register",
      label: "Benefits",
      signal: "This is the canonical benefit layer: claims, baselines, owners and attribution are separate so that overlapping claims are not silently added together.",
      next: "Open a benefit dossier to inspect its stated value range, integrity, owner and attribution confidence."
    },
    evidence: {
      title: "Evidence library",
      label: "Evidence",
      signal: "The screen reports 82% coverage, six stale sources and three conflicts. Its dossiers distinguish approved finance actuals, operational telemetry and model output.",
      next: "Inspect source lineage and freshness. Conflicts and stale evidence should remain visible rather than be presented as reconciled value."
    },
    decisions: {
      title: "Decisions",
      label: "Decisions",
      signal: "This queue presents proposed trade-offs with consequences, evidence and accountable approvers. Suggested holds and scenarios are not approvals.",
      next: "Review the decision memo and its linked evidence; an authorized person retains the approval."
    },
    governance: {
      title: "Governance",
      label: "Governance",
      signal: "The screen presents control coverage, agent permissions, evaluation status and exceptions as one assurance view.",
      next: "Inspect an exception's owner and evidence, then route remediation through the existing human approval process."
    }
  };

  const currentRoute = () => {
    const key = location.hash.replace(/^#/, "");
    return Object.prototype.hasOwnProperty.call(screenContexts, key) ? key : "portfolio";
  };
  const safeText = (value) => String(value || "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
  const currentTitle = () => document.querySelector(".page-title")?.textContent?.trim() || screenContexts[currentRoute()].title;
  function installExtendedNavigation() {
    const sidebar = document.querySelector(".sidebar");
    if (!sidebar || sidebar.querySelector("[data-vro-extended-nav]")) return;
    const group = document.createElement("div");
    group.className = "nav-group vro-extended-destinations";
    group.dataset.vroExtendedNav = "true";
    group.innerHTML =
      '<div class="nav-label">More destinations</div>' +
      '<button class="nav-item" type="button" data-vro-destination="workflow"><span class="nav-icon">↗</span><span>Opportunity → project flow</span></button>' +
      '<button class="nav-item" type="button" data-vro-destination="archive"><span class="nav-icon">▤</span><span>Earlier uploaded screens</span></button>';
    group.querySelectorAll("[data-vro-destination]").forEach((button) => {
      button.addEventListener("click", () => {
        window.parent.postMessage({
          type: "allianz-vro-destination",
          destination: button.dataset.vroDestination
        }, "*");
      });
    });
    const footer = sidebar.querySelector(".sidebar-foot");
    sidebar.insertBefore(group, footer || null);
  }

  function updateAgentContext() {
    installExtendedNavigation();
    const context = screenContexts[currentRoute()];
    document.querySelectorAll('[data-action="open-agent"]').forEach((button) => {
      button.setAttribute("aria-label", "Ask about " + context.title);
      button.title = "Open contextual review for " + context.title;
      const contextualLabel = "✦ Ask " + context.label;
      if (button.textContent?.trim() !== contextualLabel) button.textContent = contextualLabel;
    });
    const drawer = document.querySelector("#agent-backdrop .drawer");
    if (!drawer) return;
    drawer.setAttribute("aria-label", "Contextual value review · " + context.title);
    const heading = drawer.querySelector("h2");
    const intro = drawer.querySelector(":scope > p");
    if (heading) heading.textContent = "Review · " + context.title;
    if (intro) intro.textContent = "Context from this screen's supplied example. Recommendations are prompts for review, not live agent findings or approvals.";
    const oldCards = [...drawer.querySelectorAll(".drawer-card")];
    if (oldCards.length >= 2) {
      oldCards[0].innerHTML = '<span class="badge violet">SCREEN SIGNAL</span><p><b>' + safeText(context.signal) + '</b></p><div class="tiny" style="margin-top:8px">Read from the current screen · source-system linkage is not included in this prototype.</div>';
      oldCards[1].innerHTML = '<span class="badge amber">HUMAN REVIEW</span><p>' + safeText(context.next) + '</p>';
    }
  }

  function openAudit(button) {
    const metric = button.dataset.metric || "Number";
    const value = button.dataset.value || "Not stated";
    const sourceCard = button.closest("tr") || button.closest(".kpi, .outcome-card, .map-node, .card, .signal-row, .driver") || button.parentElement;
    const nearbyContext = (sourceCard?.innerText || "").replace(/Explain this number\s*→?/gi, "").trim().slice(0, 520);
    const pageMeta = document.querySelector(".page-meta")?.textContent?.trim() || "No timestamp appears on this screen.";
    const pageHeading = currentTitle();
    const details = document.getElementById("detail-content");
    const backdrop = document.getElementById("detail-backdrop");
    if (!details || !backdrop) return;
    const trigger = button.element;
    const detailRef = trigger?.closest?.("[data-detail-type][data-detail-id]")
      || trigger?.closest?.("tr")?.querySelector?.("[data-detail-type][data-detail-id]")
      || trigger?.parentElement?.querySelector?.("[data-detail-type][data-detail-id]");
    const originalOpenDetail = window.openDetail;
    let sourceDetailText = "";
    if (detailRef && typeof originalOpenDetail === "function") {
      originalOpenDetail(detailRef.dataset.detailType, detailRef.dataset.detailId);
      sourceDetailText = details.innerText?.trim() || "";
    }
    const sourceLines = sourceDetailText.split(/\n/).map((line) => line.trim()).filter(Boolean);
    const findSourceLine = (pattern) => sourceLines.find((line) => pattern.test(line)) || "";
    const suppliedLine = (line, fallback = "Unavailable in the supplied screen for this number.") => line || fallback;
    const clickedHeader = button.dataset.metric || "";
    const rowHeader = /·\s*([^·]+)$/.exec(clickedHeader)?.[1]?.trim() || "";
    const shownInTable = (header) => header && rowHeader.toLowerCase() === header.toLowerCase() ? value : "";
    const attributedRange = findSourceLine(/attributed value range/i);
    const forecastValue = findSourceLine(/forecast value/i);
    const sourceMetricLine = findSourceLine(/cost \/ claim|conversion rate|expected loss|hours \/ case|operating expense|metric:/i);
    const lineageLines = [...(details.querySelectorAll(".lineage-node") || [])].map((item) => item.textContent.trim()).filter(Boolean);
    const timelineLines = [...(details.querySelectorAll(".drawer-timeline p") || [])].map((item) => item.textContent.trim()).filter(Boolean);
    const relevantDetail = sourceDetailText && !/number explanation/i.test(sourceDetailText)
      ? sourceDetailText
      : "";
    const auditRows = [
      ["Metric and scope", nearbyContext || suppliedLine(sourceMetricLine)],
      ["Calculation / formula", suppliedLine(findSourceLine(/formula|calculation method|numerator|denominator/i), "Unavailable in the supplied screen. No formula is stated.")],
      ["Baseline and target", suppliedLine(findSourceLine(/baseline|target/i))],
      ["Observed value", suppliedLine(shownInTable("Observed") || findSourceLine(/observed|actual movement|actual value/i))],
      ["Gross claimed / approved investment", suppliedLine(shownInTable("Claimed") || shownInTable("Approved") || findSourceLine(/gross claim|gross value|approved spend|approved claim|investment committed|claimed value/i))],
      ["Attributed value", suppliedLine(shownInTable("Attributed range") || attributedRange || findSourceLine(/attributed value|attribution range/i))],
      ["Forecast value", suppliedLine(shownInTable("Forecast value") || forecastValue)],
      ["Attribution confidence", suppliedLine(findSourceLine(/attribution confidence|confidence/i))],
      ["Linked investments, cases and projects", suppliedLine(lineageLines.length ? lineageLines.join(" → ") + " (lineage shown in the supplied detail; no live project-link record is connected)." : findSourceLine(/linked investment|project id|business case/i))],
      ["Assumptions and uncertainty", suppliedLine(findSourceLine(/assumption|assumed|scenario|directional|uncertainty|downside|upside/i))],
      ["Source record and freshness", suppliedLine(findSourceLine(/source|refreshed|freshness|last successful refresh/i))],
      ["Validation and approver", suppliedLine(findSourceLine(/approved|approval|controller|finance review|approver|human review/i))],
      ["Validation history and changes over time", suppliedLine(timelineLines.join(" · ") || findSourceLine(/history|changed|variance|review opened|raised/i))]
    ];
    details.innerHTML =
      '<button class="audit-close" type="button" aria-label="Close number explanation">Close</button>' +
      '<div class="eyebrow">Number explanation · ' + safeText(pageHeading) + '</div>' +
      '<h2>' + safeText(metric) + '</h2>' +
      '<div class="detail-value">' + safeText(value) + '</div>' +
      '<div class="audit-context"><h3>What the supplied screen supports</h3><p>' + safeText(nearbyContext || "No supporting detail is shown beside this number.") + '</p></div>' +
      '<dl class="audit-fields">' + auditRows.map(([label, detail]) =>
        '<div><dt>' + safeText(label) + '</dt><dd>' + safeText(detail) + '</dd></div>'
      ).join("") + '</dl>' +
      '<div class="audit-source-detail"><b>Reporting label shown in source:</b> ' + safeText(pageMeta) +
      (relevantDetail ? '<br><br><b>Supplied linked detail:</b><br>' + safeText(relevantDetail.slice(0, 1600)) : '') + '</div>' +
      '<p class="tiny" style="margin-top:14px">Prototype boundary · This is the supplied illustrative screen, not an Allianz system-of-record value. Live value requires linked source evidence and the defined calculation.</p>';
    const closeButton = details.querySelector(".audit-close");
    closeButton?.addEventListener("click", () => {
      backdrop.classList.remove("open");
      backdrop.setAttribute("aria-hidden", "true");
    });
    backdrop.classList.add("open");
    backdrop.setAttribute("aria-hidden", "false");
  }

  function addExplainLinks() {
    const metrics = document.querySelectorAll(".kpi-value, .outcome-number, .node-value, .detail-value, .score, .health-score, table td.nowrap");
    metrics.forEach((element) => {
      if (element.dataset.explainAdded === "true") return;
      element.dataset.explainAdded = "true";
      if (element.matches("td.nowrap") && !/[€£$]|\d+%/.test(element.textContent.trim())) return;
      const targetCard = element.closest(".kpi, .outcome-card");
      const container = targetCard || element.closest(".card") || element.parentElement;
      const existingExplain = container?.querySelector("button") && [...container.querySelectorAll("button")].find((button) =>
        /explain this number|score breakdown/i.test(button.textContent || "")
      );
      if (existingExplain) {
        existingExplain.dataset.auditMetric = container?.querySelector(".kpi-label, .tiny, h2, h3")?.textContent?.trim() || "Displayed value";
        existingExplain.dataset.auditValue = element.textContent.trim();
        return;
      }
      const tableCell = element.closest("td");
      const tableRow = element.closest("tr");
      const tableHeaders = [...(element.closest("table")?.querySelectorAll("thead th") || [])];
      const tableHeader = tableCell && tableRow
        ? tableHeaders[Array.from(tableRow.children).indexOf(tableCell)]?.textContent?.trim()
        : "";
      const label = element.closest(".kpi")?.querySelector(".kpi-label")?.textContent?.trim()
        || element.closest(".outcome-card")?.querySelector("h3")?.textContent?.trim()
        || element.closest("[data-portfolio-node]")?.querySelector("b")?.textContent?.trim()
        || (tableRow ? [tableRow.querySelector("td strong")?.textContent?.trim(), tableHeader].filter(Boolean).join(" · ") : "")
        || element.closest(".card")?.querySelector(".tiny")?.textContent?.trim()
        || element.closest(".card")?.querySelector(".card-title, .card-subtitle, h2, h3")?.textContent?.trim()
        || "Displayed value";
      const explain = document.createElement("span");
      explain.className = "metric-explain";
      explain.setAttribute("role", "button");
      explain.setAttribute("tabindex", "0");
      explain.setAttribute("aria-label", "Explain " + label + ": " + element.textContent.trim());
      explain.textContent = "Explain this number →";
      explain.dataset.auditMetric = label;
      explain.dataset.auditValue = element.textContent.trim();
      explain.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        openAudit({ dataset: { metric: explain.dataset.auditMetric, value: explain.dataset.auditValue }, closest: (selector) => element.closest(selector), parentElement: element.parentElement, element });
      });
      explain.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          event.stopPropagation();
          explain.click();
        }
      });
      const lastContextElement = targetCard?.querySelector(".kpi-note")
        || targetCard?.querySelector(".progress")
        || targetCard?.querySelector(".outcome-meta");
      if (lastContextElement) {
        lastContextElement.insertAdjacentElement("afterend", explain);
      } else {
        element.insertAdjacentElement("afterend", explain);
      }
    });
  }

  document.addEventListener("click", (event) => {
    const button = event.target.closest?.('button[data-action="toast"]');
    if (!button || !/explain this number|score breakdown/i.test(button.textContent || "")) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const details = document.getElementById("detail-content");
    const siblingMetric = button.parentElement?.querySelector(".kpi-value, .outcome-number, .node-value, .detail-value, .score, .health-score");
    openAudit({
      dataset: { metric: button.dataset.auditMetric || "Displayed value", value: button.dataset.auditValue || siblingMetric?.textContent?.trim() || "Not stated" },
      closest: (selector) => button.closest(selector),
      parentElement: button.parentElement,
      element: button
    });
    if (details) details.setAttribute("data-explanation-source", "original supplied screen control");
  }, true);
  document.addEventListener("click", (event) => {
    if (event.target.closest?.('[data-action="open-agent"]')) updateAgentContext();
  }, true);
  document.addEventListener("keydown", (event) => {
    if (event.target.closest?.('[data-action="open-agent"]') && (event.key === "Enter" || event.key === " ")) updateAgentContext();
  }, true);
  window.addEventListener("hashchange", updateAgentContext);
  const app = document.getElementById("app");
  if (app) {
    const observer = new MutationObserver(() => {
      installExtendedNavigation();
      addExplainLinks();
      updateAgentContext();
    });
    observer.observe(app, { childList: true, subtree: true });
  }
  addExplainLinks();
  updateAgentContext();
})();
</script>`;

const cockpitDocument = cockpitSource
  .replace("</head>", additions.split("<script id=\"vro-cockpit-additions\">")[0] + "</head>")
  .replace("</body>", additions.slice(additions.indexOf("<script id=\"vro-cockpit-additions\">")) + "</body>");

export function StakeholderCockpit({ onNavigate }: { onNavigate: (destination: PriorDestination) => void }) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const onNavigateRef = useRef(onNavigate);
  onNavigateRef.current = onNavigate;

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.source !== frameRef.current?.contentWindow || event.data?.type !== "allianz-vro-destination") return;
      if (event.data.destination === "workflow" || event.data.destination === "archive") {
        onNavigateRef.current(event.data.destination);
      }
    };
    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, []);

  return (
    <main className="stakeholder-cockpit">
      <iframe
        ref={frameRef}
        className="stakeholder-cockpit__frame"
        title="Enterprise Value Realization Cockpit · seven governed views"
        srcDoc={cockpitDocument}
        sandbox="allow-scripts allow-forms allow-modals"
      />
    </main>
  );
}
