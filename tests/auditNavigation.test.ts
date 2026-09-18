import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  legacyProjectRedirectPath,
  projectDetailPath,
} from "../client/src/lib/projectNavigation";
import { safeExternalHref } from "../client/src/lib/externalLinks";

const readClient = (name: string) =>
  readFileSync(new URL(`../client/src/${name}`, import.meta.url), "utf8");

test("canonical project paths keep unknown ids in one URL-escaped segment", () => {
  assert.equal(projectDetailPath("ordinary-id"), "/project/ordinary-id");
  assert.equal(
    projectDetailPath("unknown/id ?#% ü"),
    "/project/unknown%2Fid%20%3F%23%25%20%C3%BC",
  );
});

test("legacy plural project details preserve query strings and canonicalize safely", () => {
  assert.equal(
    legacyProjectRedirectPath("unknown%2Fid%20%3F", "?tab=risks&from=queue"),
    "/project/unknown%2Fid%20%3F?tab=risks&from=queue",
  );
  assert.equal(
    legacyProjectRedirectPath("bad%escape", "not-a-query"),
    "/project/bad%25escape",
  );
});

test("all seven audited handlers across the four agent screens use canonical routing", () => {
  const expectations = [
    ["pages/dashboard-tmo.tsx", 2],
    ["pages/dashboard-okr.tsx", 2],
    ["pages/dashboard-risk.tsx", 2],
    ["pages/dashboard-governance.tsx", 1],
  ] as const;

  for (const [file, expectedHandlers] of expectations) {
    const source = readClient(file);
    assert.equal(
      source.match(/navigate\(projectDetailPath\(/g)?.length ?? 0,
      expectedHandlers,
      file,
    );
    assert.doesNotMatch(source, /navigate\(`\/projects\/\$\{/);
  }

  const app = readClient("App.tsx");
  assert.match(app, /path="\/projects\/:id"/);
  assert.match(app, /legacyProjectRedirectPath\(params\.id, window\.location\.search\)/);
});

test("external citation URLs accept only HTTP(S), with accessible new-tab labels", () => {
  assert.equal(
    safeExternalHref("https://www.pacificlife.com/report.pdf"),
    "https://www.pacificlife.com/report.pdf",
  );
  assert.equal(safeExternalHref("javascript:alert(1)"), null);
  assert.equal(safeExternalHref("#"), null);
  assert.equal(safeExternalHref("not a URL"), null);

  const strategyPanel = readClient("components/ReStrategyBriefPanel.tsx");
  const commentary = readClient("components/agent-first/AgentCommentary.tsx");
  for (const source of [strategyPanel, commentary]) {
    assert.match(source, /rel="noopener noreferrer"/);
    assert.match(source, /opens in a new tab/);
  }
  assert.match(strategyPanel, /source link unavailable/);
  assert.match(strategyPanel, /availabilityNote/);
});

test("dashboard footer has no placeholder privacy destination", () => {
  const dashboard = readClient("pages/dashboard.tsx");
  assert.doesNotMatch(dashboard, /href="#"[^>]*>Privacy Policy/);
});