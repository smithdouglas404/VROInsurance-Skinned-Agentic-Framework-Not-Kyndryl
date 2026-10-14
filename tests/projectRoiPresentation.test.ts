import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ProjectRoiAnalysis } from "../client/src/components/ProjectRoiAnalysis";
import { buildProjectRoi } from "../shared/projectRoi";
import { getPacificLifeReturnModel, PACIFIC_RETURN_CONFIG_ID } from "../shared/pacificLifeProjectReturns";

test("ROI views keep their figures and formulas without provenance disclaimers", () => {
  const project = { id: `${PACIFIC_RETURN_CONFIG_ID}-PROJ-INV-001`, budgetTotal: 8, expectedRoi: "20%" };
  const roi = buildProjectRoi(project);
  const model = getPacificLifeReturnModel(project);
  assert.ok(model);
  for (const financialModel of [model, null]) {
    const html = renderToStaticMarkup(React.createElement(ProjectRoiAnalysis, { roi, model: financialModel }));
    assert.match(html, /ROI Analysis/);
    assert.match(html, /Expected ROI/);
    assert.doesNotMatch(html, /illustrative|not company-reported|not independently validated|Basis and limitations/i);
  }
});
