import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

const dashboard = readFileSync("client/src/pages/dashboard.tsx", "utf8");
const recommendations = readFileSync("client/src/components/AIAgentRecommendation.tsx", "utf8");
const segment = readFileSync("client/src/pages/SegmentPage.tsx", "utf8");
const workbench = readFileSync("client/src/components/value/v2/UniversalValueWorkspaceV2.tsx", "utf8");
const mcpConfig = readFileSync("client/src/pages/MCPConfigPage.tsx", "utf8");
const pmoWorkspace = readFileSync("client/src/components/PMOProjectWorkspace.tsx", "utf8");
const helpMenu = readFileSync("client/src/components/HelpMenu.tsx", "utf8");
const drilldown = readFileSync("client/src/components/DrillDownDrawer.tsx", "utf8");
const aiRecommendations = readFileSync("client/src/components/AIRecommendations.tsx", "utf8");

test("dashboard search returns project links and supports Enter and Escape", () => {
  assert.match(dashboard, /onChange=\{\(event\) => \{\s*setSearchText\(event\.target\.value\)/);
  assert.match(dashboard, /role="listbox" aria-label="Project search results"/);
  assert.match(dashboard, /href=\{`\/project\/\$\{encodeURIComponent\(project\.id\)\}`\}/);
  assert.match(dashboard, /event\.key === "Enter" && searchResults\[0\]/);
  assert.match(dashboard, /event\.key === "Escape"/);
});

test("dashboard account actions open settings and invoke the real logout hook", () => {
  assert.match(dashboard, /const \{ logout, isLoggingOut \} = useAuth\(\)/);
  assert.match(dashboard, /onSelect=\{\(event\) => \{\s*event\.preventDefault\(\);\s*logout\(\);/);
  assert.doesNotMatch(dashboard, /menu-item-profile/);
});

test("notification routing never reports sent without a delivery callback", () => {
  assert.match(recommendations, /disabled=\{sent \|\| sending \|\| !onNotify\}/);
  assert.match(recommendations, /Notification delivery is not configured here\. Nothing was sent\./);
  assert.match(recommendations, /if \(result !== false\) \{[\s\S]*setSentNotifications/);
  assert.doesNotMatch(dashboard, /Notification sent to \$\{recipient\}/);
  assert.doesNotMatch(segment, /onNotify=\{\(alertId, recipient, channel\)/);
  assert.match(aiRecommendations, /navigator\.clipboard\.writeText\(draft\)/);
  assert.match(aiRecommendations, /Nothing was sent\./);
  assert.doesNotMatch(aiRecommendations, /Notification sent to \$\{opt\.recipient\}/);
});

test("V2 account control and legacy import entry point navigate to working screens", () => {
  assert.match(workbench, /aria-label="Open account settings"[\s\S]{0,180}setLocation\("\/settings\?from=value-office"\)/);
  assert.match(mcpConfig, /href="\/admin\/import-center"/);
  assert.doesNotMatch(mcpConfig, /Drop files here or click to upload/);
  assert.match(workbench, /const openKpiWorkspace = \(\) =>/);
  assert.match(workbench, /onClick=\{openKpiWorkspace\}/);
  assert.match(workbench, /const downloadProjectTemplate = \(kind: "sap" \| "ai"\)/);
  assert.match(workbench, /anchor\.download = .*plan\.md/);
  assert.match(workbench, /setLocation\(`\/product-management\?projectId=/);
  assert.match(workbench, /onClick=\{openInbox\}/);
  assert.match(drilldown, /onClick=\{\(\) => handleInternalNavigate\('risk-alert', alert\.id\)\}/);
});

test("PMO workspace controls have real outcomes and task errors are visible", () => {
  assert.match(pmoWorkspace, /fetch\('\/api\/agents\/tasks'/);
  assert.match(pmoWorkspace, /onClick=\{\(\) => void delegateAction\(action\)\}/);
  assert.match(pmoWorkspace, /onClick=\{\(\) => void createMitigation\(risk, idx\)\}/);
  assert.match(pmoWorkspace, /onClick=\{\(\) => downloadTemplate\(template\)\}/);
  assert.match(pmoWorkspace, /onClick=\{\(\) => void copyAlignmentDraft\(\)\}/);
  assert.match(pmoWorkspace, /onClick=\{\(\) => downloadAgenda\('Steering Committee Agenda'\)\}/);
  assert.match(pmoWorkspace, /toast\.error\('Could not delegate this action\.'/);
});

test("help documentation is explicitly unavailable rather than an inert active menu item", () => {
  assert.match(helpMenu, /data-testid="help-documentation" disabled/);
  assert.match(helpMenu, /Documentation link not configured/);
});
