import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { JSDOM, VirtualConsole } from "jsdom";
import { renderEccCapabilitiesDashboard } from "../server/eccDashboard";
import { valueSkillAsEccCatalogEntry } from "../shared/eccSkillFormat";
import type { ValueSkill } from "../shared/valueOperations";

test("ECC source dashboard renders its installed catalog UI", () => {
  const html = renderEccCapabilitiesDashboard();

  assert.match(html, /<title>ECC Capabilities<\/title>/);
  assert.match(html, /panel-skills/);
  assert.match(html, /panel-commands/);
  assert.match(html, /showTab\('skills', document\.querySelector/);
  assert.match(html, /ecc-dashboard-allianz\.js/);
  assert.ok(html.length > 100_000, "expected the full bundled capability catalog");
});

test("existing Allianz skill versions render as ECC skill documents with their case links", () => {
  const skill: ValueSkill = {
    id: "skill-v2",
    skillId: "opportunity-discovery",
    version: 2,
    name: "Opportunity discovery",
    description: "Assess a project opportunity using evidence and business context.",
    instructions: "Separate supplied evidence from assumptions and ask focused follow-up questions.",
    segmentIds: ["Property-Casualty"],
    projectTypes: ["traditional"],
    triggers: ["investment"],
    dependencies: ["source-evidence"],
    rules: { materialChangePct: 10, minimumProgressPct: 70, notifyOnDeliveryRisk: true },
    fixtures: [{ name: "Missing evidence", baseline: 0, target: 100, previous: 0, current: 0, material: false, atRisk: true }],
    author: "owner",
    createdAt: "2026-10-25T12:00:00.000Z",
    changeReason: "Add source evidence checks",
    skillKind: "opportunity-product",
  };
  const entry = valueSkillAsEccCatalogEntry({
    skill,
    isActive: true,
    hasNewerVersion: false,
    caseLinks: [{
      caseId: "case-1",
      name: "Climate risk proposition",
      stage: "business-case",
      phase: "business-case",
      href: "/dashboard?tab=business-cases&view=value-pipeline&case=case-1",
      projectId: "project-1",
      projectName: "Climate platform",
      projectHref: "/project/project-1",
      executions: [{
        id: "event-1", at: "2026-10-25T12:10:00.000Z", type: "case_review",
        summary: "Validated the evidence package.", status: "completed",
        reviews: [{ id: "review-1", kind: "executive", status: "pending", title: "Executive review" }],
      }],
    }],
    lastTest: { passed: true, at: "2026-10-25T12:10:00.000Z" },
  });
  assert.match(entry.b, /content_sha256: "[a-f0-9]{64}"/);
  assert.match(entry.b, /source: "Allianz/);
  const html = renderEccCapabilitiesDashboard([entry]);

  assert.match(html, /allianz-opportunity-discovery-v2/);
  assert.match(html, /Linked opportunities and Business Cases/);
  assert.match(html, /Climate risk proposition — business-case/);
  assert.match(entry.b, /Execution History/);
  assert.match(entry.b, /Executive review \(pending\)/);
  assert.match(html, /Evaluation Fixtures/);
  assert.match(html, /Latest Test/);
});

test("ECC embeds tenant skill data safely in its inline script", () => {
  const skill: ValueSkill = {
    id: "skill-xss",
    skillId: "safe-skill",
    version: 1,
    name: "Safe skill",
    description: "</script><script>alert(1)</script>",
    instructions: "Treat source text as data: </script><script>alert(1)</script>",
    segmentIds: [],
    projectTypes: [],
    triggers: ["measurement"],
    dependencies: [],
    rules: { materialChangePct: 10, minimumProgressPct: 70, notifyOnDeliveryRisk: true },
    fixtures: [
      { name: "One", baseline: 0, target: 1, previous: 0, current: 0, material: false, atRisk: false },
      { name: "Two", baseline: 0, target: 1, previous: 0, current: 1, material: false, atRisk: false },
    ],
    author: "owner",
    createdAt: "2026-10-25T12:00:00.000Z",
    changeReason: "Test escaping",
    skillKind: "general",
  };
  const entry = valueSkillAsEccCatalogEntry({
    skill, isActive: false, hasNewerVersion: false, caseLinks: [],
  });
  const html = renderEccCapabilitiesDashboard([entry]);

  assert.doesNotMatch(html, /<\/script><script>alert\(1\)<\/script>/);
  assert.match(html, /\\u003c\/script\\u003e/);
});

test("ECC skill form evaluates follow-ups before saving a database draft", async () => {
  const virtualConsole = new VirtualConsole();
  const jsdomErrors: Error[] = [];
  virtualConsole.on("jsdomError", error => {
    if (!error.message.includes("navigation to another Document")) jsdomErrors.push(error);
  });
  const dom = new JSDOM(
    '<div id="app"><div id="panel-skills" class="panel active"><div class="filters"></div></div></div>',
    { url: "http://127.0.0.1/ecc-dashboard?configId=allianz", runScripts: "outside-only",
      pretendToBeVisual: true, virtualConsole },
  );
  const { window } = dom;
  const template = {
    skillKind: "opportunity-product",
    name: "Opportunity planning",
    description: "Assess opportunities with evidence and clear outcomes.",
    instructions: "Separate evidence from assumptions and ask focused questions.",
    triggers: ["investment"],
    dependencies: [],
    rules: { materialChangePct: 10, minimumProgressPct: 70, notifyOnDeliveryRisk: true },
    fixtures: [
      { name: "Missing evidence", baseline: 0, target: 100, previous: 0, current: 0, material: false, atRisk: true },
      { name: "Progressing", baseline: 0, target: 100, previous: 70, current: 75, material: false, atRisk: false },
    ],
    profile: {
      owner: "VRO", agent: "Opportunity Agent", value: "Improve opportunity quality",
      inputs: ["Problem statement"], outputs: ["Review findings"], controls: ["Human approval"],
      tools: [], references: [], opportunityTypes: [], regulatoryTags: [],
      reviewerResponsibilities: ["A person reviews the recommendation."],
      strengths: ["Structured assessment"], limitations: ["Does not approve investment"],
    },
  };
  Object.defineProperty(window, "__ALLIANZ_SKILL_TEMPLATES", {
    value: { "opportunity-product": template, "business-case": template, general: template },
  });
  Object.defineProperty(window.crypto, "randomUUID", {
    value: () => "11111111-1111-4111-8111-111111111111",
  });
  window.HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute("open", ""); };
  window.alert = () => undefined;

  let submittedCommand: Record<string, unknown> | null = null;
  Object.defineProperty(window, "fetch", {
    value: async (path: string, init: { body?: string } = {}) => {
      if (path === "/api/value-operations/skills/evaluate") {
        const draft = JSON.parse(init.body || "{}");
        return new Response(JSON.stringify({
          summary: "The skill is ready for human review.",
          gaps: [],
          followUpQuestions: draft.authoringAnswers?.some((answer: { answer: string }) => answer.answer.trim())
            ? [] : ["What evidence supports the expected benefit?"],
        }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      if (path === "/api/value-operations/commands") {
        submittedCommand = JSON.parse(init.body || "{}");
        return new Response(JSON.stringify({ state: { version: 2, skills: [] } }), {
          status: 200, headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify({
        canEdit: true, canAdmin: true,
        state: { version: 1, skills: [], activeSkills: {}, tests: [], skillHistory: [] },
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    },
  });
  const extension = readFileSync(new URL("../client/public/ecc-dashboard-allianz.js", import.meta.url), "utf8");
  window.eval(extension);
  const wait = () => new Promise(resolve => setTimeout(resolve, 10));
  await wait();

  const create = [...window.document.querySelectorAll("button")].find(button => button.textContent === "Create skill");
  assert.ok(create, "authorized editor sees the create action");
  create.click();
  const dialog = window.document.querySelector("dialog");
  assert.ok(dialog?.hasAttribute("open"), "create form opens");
  const note = dialog.querySelector<HTMLInputElement>('[data-field="note"]');
  assert.ok(note);
  note.value = "Create an opportunity intake skill";
  [...dialog.querySelectorAll("button")].find(button => button.textContent === "Evaluate draft")?.click();
  await wait();
  const answer = dialog.querySelector<HTMLTextAreaElement>('[data-question-index="0"]');
  assert.ok(answer, "evaluation follow-up is shown");
  answer.value = "Use the uploaded source documents";
  answer.dispatchEvent(new window.Event("input", { bubbles: true }));
  [...dialog.querySelectorAll("button")].find(button => button.textContent === "Evaluate draft")?.click();
  await wait();
  const save = [...dialog.querySelectorAll("button")].find(button => button.textContent === "Save version");
  assert.equal(save?.disabled, false, "save becomes available only after follow-up is re-evaluated");
  save?.click();
  await wait();

  assert.ok(submittedCommand);
  const envelope = submittedCommand as { command: Record<string, unknown> };
  assert.equal(envelope.command.type, "draft-skill");
  assert.equal(envelope.command.skillKind, "opportunity-product");
  assert.match(String(envelope.command.note), /Authoring evaluation/);
  assert.match(String(envelope.command.note), /Use the uploaded source documents/);
  assert.deepEqual(jsdomErrors, []);
  dom.window.close();
});

test("ECC skill detail limits attachment choices to its phase", async () => {
  const virtualConsole = new VirtualConsole();
  const jsdomErrors: Error[] = [];
  virtualConsole.on("jsdomError", error => {
    if (!error.message.includes("navigation to another Document")) jsdomErrors.push(error);
  });
  const dom = new JSDOM(
    '<div id="app"><div class="page"><div class="sub"></div><div class="body"></div></div></div>',
    { url: "http://127.0.0.1/ecc-dashboard?configId=allianz#/skills/allianz-opportunity-planning-v1",
      runScripts: "outside-only", pretendToBeVisual: true, virtualConsole },
  );
  const { window } = dom;
  const id = "opportunity-planning:1";
  const skill = {
    id, skillId: "opportunity-planning", version: 1, skillKind: "opportunity-product",
    name: "Opportunity planning", description: "Plan opportunity reviews with evidence.",
    instructions: "Check the opportunity against its phase-specific rules.",
    segmentIds: [], projectTypes: [], triggers: ["measurement"], dependencies: [],
    rules: { materialChangePct: 10, minimumProgressPct: 70, notifyOnDeliveryRisk: true },
    fixtures: [], author: "editor", createdAt: "2026-10-25T12:00:00.000Z", changeReason: "Approved revision",
  };
  Object.defineProperty(window, "__ALLIANZ_SKILL_METADATA", {
    value: [{ entryName: "allianz-opportunity-planning-v1", skillId: skill.skillId,
      versionId: id, skillKind: "opportunity-product", active: true, caseLinks: [{
        caseId: "opp-1", name: "Opportunity one", stage: "draft", phase: "opportunity-product",
        href: "/dashboard?tab=opportunities&case=opp-1", projectId: "project-1",
        projectName: "Project one", projectHref: "/project/project-1",
        executions: [{ id: "event-1", at: "2026-10-25T12:00:00.000Z", type: "assessment",
          summary: "Guidance reviewed.", status: "completed",
          reviews: [{ id: "review-1", kind: "executive", status: "pending", title: "Executive review" }] }],
      }] }],
  });
  Object.defineProperty(window, "__ALLIANZ_CASE_OPTIONS", {
    value: [
      { caseId: "opp-1", name: "Opportunity one", stage: "draft", phase: "opportunity-product" },
      { caseId: "case-1", name: "Case one", stage: "business-case", phase: "business-case" },
    ],
  });
  Object.defineProperty(window.crypto, "randomUUID", {
    value: () => "22222222-2222-4222-8222-222222222222",
  });
  window.alert = () => undefined;
  window.confirm = () => true;
  let submittedCommand: { command: Record<string, unknown> } | null = null;
  Object.defineProperty(window, "fetch", {
    value: async (path: string, init: { body?: string } = {}) => {
      if (path === "/api/value-operations/commands")
        submittedCommand = JSON.parse(init.body || "{}");
      return new Response(JSON.stringify({
        canEdit: true, canAdmin: true,
        state: { version: 1, skills: [skill], activeSkills: { [skill.skillId]: id },
          tests: [{ versionId: id, passed: true }], skillHistory: [{ versionId: id, type: "activate" }],
          attachments: {} },
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    },
  });
  window.eval(readFileSync(new URL("../client/public/ecc-dashboard-allianz.js", import.meta.url), "utf8"));
  await new Promise(resolve => setTimeout(resolve, 15));

  const panel = window.document.querySelector(".allianz-skill-attach");
  const select = panel?.querySelector("select");
  assert.ok(select);
  assert.deepEqual([...select.options].map(option => option.value), ["", "opp-1"]);
  const linked = window.document.querySelector(".allianz-skill-linked");
  assert.ok(linked?.textContent?.includes("Guidance reviewed."));
  const caseLink = [...(linked?.querySelectorAll("a") || [])].find(anchor => anchor.textContent?.includes("Opportunity one"));
  assert.equal(caseLink?.getAttribute("href"), "/dashboard?tab=opportunities&case=opp-1");
  assert.equal(caseLink?.getAttribute("target"), "_top");
  const reviewLink = [...(linked?.querySelectorAll("a") || [])].find(anchor => anchor.textContent?.includes("Open review"));
  assert.equal(reviewLink?.getAttribute("href"), "/value-operations?tab=inbox&case=opp-1&review=review-1");
  select.value = "opp-1";
  const note = panel.querySelector<HTMLInputElement>("input");
  assert.ok(note);
  note.value = "Use for opportunity assessment";
  note.dispatchEvent(new window.Event("input", { bubbles: true }));
  [...panel.querySelectorAll("button")].find(button => button.textContent === "Attach skill")?.click();
  await new Promise(resolve => setTimeout(resolve, 15));
  assert.equal(submittedCommand?.command.type, "attach");
  assert.equal(submittedCommand?.command.caseId, "opp-1");
  assert.deepEqual(submittedCommand?.command.versionIds, [id]);
  assert.deepEqual(jsdomErrors, []);
  dom.window.close();
});
