import assert from "node:assert/strict";
import test from "node:test";
import { readStoredExecutiveSections } from "../server/storedExecutiveInsight";

test("historical executive sections retain saved copy, project links and KPI values", () => {
  const result = readStoredExecutiveSections({
    keyRisks: JSON.stringify([{projectId: "bupa-project", risk: "Review claims journey", note: "Owner review pending."}]),
    opportunities: JSON.stringify(["Validate project ownership."]),
    recommendations: JSON.stringify(["Confirm accountable sponsors."]),
    kpiHighlights: JSON.stringify([{label: "Tenant project records", value: 16, source: "Modeled planning records."}]),
  });
  assert.equal(result.keyRisks[0].title, "Review claims journey");
  assert.equal(result.keyRisks[0].impact, "Owner review pending.");
  assert.equal(result.keyRisks[0].linkedProjectId, "bupa-project");
  assert.equal(result.opportunities[0].title, "Validate project ownership.");
  assert.equal(result.recommendations[0].action, "Confirm accountable sponsors.");
  assert.equal(result.kpiHighlights[0].name, "Tenant project records");
  assert.equal(result.kpiHighlights[0].delta, "16 · Modeled planning records.");
});

test("current executive section fields and evidence remain unchanged", () => {
  const risk = {title:"Risk", impact:"Impact", mitigation:"Mitigation", severity:"high", evidenceId:"source-1", sources:[{url:"https://example.org"}]};
  const result = readStoredExecutiveSections({
    keyRisks: JSON.stringify([risk]), opportunities:"[]", recommendations:"[]",
    kpiHighlights:JSON.stringify([{name:"Delivery", delta:"Recorded value", status:"on-track"}]),
  });
  assert.deepEqual(result.keyRisks[0], {...risk, linkedProjectId:undefined});
  assert.deepEqual(result.kpiHighlights[0], {name:"Delivery", delta:"Recorded value", status:"on-track"});
});

test("malformed stored sections fail explicitly", () => {
  assert.throws(() => readStoredExecutiveSections({keyRisks:"{}", opportunities:"[]", recommendations:"[]", kpiHighlights:"[]"}), /must be an array/);
});
