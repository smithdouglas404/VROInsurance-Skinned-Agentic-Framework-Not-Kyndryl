import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { hasVroAgentReviewFlag, latestSavedVroAnalysis, previewSavedVroAnalysis } from "../client/src/lib/valueOfficeDashboard";

const cockpit = readFileSync("client/src/pages/ValueOfficeWorkspace.tsx", "utf8");
const portfolioHook = readFileSync("client/src/hooks/useVroPortfolio.ts", "utf8");
const sourceAttachment = readFileSync(
  "attached_assets/Pasted-Here-is-a-complete-production-ready-React-dashboard-com_1792968440616.txt",
  "utf8",
);

test("VRO Agent notes and attention flags use the latest persisted analysis only", () => {
  const notes = [
    { id: "old", eventId: "event-old", at: "2026-10-01T00:00:00.000Z", text: "Requires follow-up.", error: null },
    { id: "new", eventId: "event-new", at: "2026-10-02T00:00:00.000Z", text: "Baseline confirmed.", error: null },
  ];
  assert.equal(latestSavedVroAnalysis(notes)?.id, "new");
  assert.equal(hasVroAgentReviewFlag(latestSavedVroAnalysis(notes)), false);
  assert.equal(hasVroAgentReviewFlag({ ...notes[0], text: "CRITICAL: review needed." }), true);
  assert.equal(hasVroAgentReviewFlag({ ...notes[0], error: "Analysis failed." }), false,
    "a failed analysis is not presented as an AI risk flag");
  assert.equal(previewSavedVroAnalysis("## Heading\n\n**Fact**\n- Next step"), "Heading\n\nFact\n• Next step");
  assert.equal(previewSavedVroAnalysis("A saved note that is longer than its visible summary.", 12), "A saved note…");
});

test("cockpit adapts the supplied dashboard behavior to tenant API state without fixture or socket data", () => {
  assert.match(sourceAttachment, /vro-value-updated/);
  assert.match(sourceAttachment, /ai-notes-updated/);
  assert.match(cockpit, /\/api\/value-operations/);
  assert.match(cockpit, /latestSavedVroAnalysis\(opState\?\.analyses\)/);
  assert.match(cockpit, /opState\?\.events/);
  assert.match(cockpit, /vroPortfolioTotals\(portfolio\)/);
  assert.match(cockpit, /data-testid="vro-live-kpi-cards"/);
  assert.match(cockpit, /data-testid="vro-agent-review-flag"/);
  assert.match(portfolioHook, /refetchInterval:\s*15000/);
  assert.doesNotMatch(cockpit, /socket\.io-client|vro-value-updated|ai-notes-updated/,
    "no event bridge or fabricated socket payload is introduced in the client");
  assert.doesNotMatch(cockpit, /FNOL AI Claims Automation|9876543210|1,200,000/,
    "hardcoded sample values are not presented as tenant data");
});
