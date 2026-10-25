(() => {
  const configId = new URLSearchParams(location.search).get("configId");
  const templates = window.__ALLIANZ_SKILL_TEMPLATES || {};
  const skillMetadata = window.__ALLIANZ_SKILL_METADATA || [];
  const caseOptions = window.__ALLIANZ_CASE_OPTIONS || [];
  if (!configId) return;

  const css = document.createElement("style");
  css.textContent = `
    .allianz-skill-toolbar{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:0 0 14px;padding:12px 14px;border:1px solid var(--border);border-radius:var(--radius);background:var(--surface)}
    .allianz-skill-toolbar p{margin:2px 0 0;color:var(--text2);font-size:12px;line-height:1.5}
    .allianz-skill-actions{display:flex;flex-wrap:wrap;gap:8px;margin:14px 0;padding:12px;border:1px solid var(--border);border-radius:var(--radius);background:var(--surface)}
    .allianz-skill-actions .as-status{align-self:center;color:var(--text2);font-size:11px}
    .allianz-skill-attach{display:grid;grid-template-columns:minmax(180px,1fr) minmax(180px,1fr) auto;align-items:center;gap:8px;margin:0 0 14px;padding:12px;border:1px solid var(--border);border-radius:var(--radius);background:var(--surface)}
    .allianz-skill-attach p{grid-column:1/-1;margin:0;color:var(--text2);font-size:11px}
    .allianz-skill-linked{display:grid;gap:8px;margin:0 0 14px;padding:12px;border:1px solid var(--border);border-radius:var(--radius);background:var(--surface);font-size:12px}
    .allianz-skill-linked h3{margin:0;font-size:13px}
    .allianz-skill-linked .as-case{padding:9px;border:1px solid var(--border);border-radius:6px}
    .allianz-skill-linked a{color:var(--accent);text-decoration:underline;text-underline-offset:2px}
    .allianz-skill-linked p{margin:5px 0;color:var(--text2)}
    .allianz-skill-linked details{margin-top:6px}
    .allianz-skill-attach select,.allianz-skill-attach input{min-width:0;border:1px solid var(--border);border-radius:6px;background:var(--bg2);color:var(--text);padding:8px;font:inherit;font-size:12px}
    .as-button{border:1px solid var(--border);border-radius:6px;background:var(--surface);color:var(--text);padding:7px 10px;font-family:inherit;font-size:11px;font-weight:600;cursor:pointer}
    .as-button:hover{border-color:var(--accent);color:var(--accent)}
    .as-button.primary{background:var(--accent);border-color:var(--accent);color:#fff}
    .as-button:disabled{opacity:.5;cursor:not-allowed}
    .as-dialog{width:min(980px,94vw);max-height:90vh;padding:0;border:1px solid var(--border);border-radius:12px;background:var(--bg2);color:var(--text);box-shadow:var(--shadow-lg)}
    .as-dialog::backdrop{background:rgba(0,0,0,.55)}
    .as-dialog form{display:flex;max-height:90vh;flex-direction:column}
    .as-dialog header,.as-dialog footer{position:sticky;z-index:1;background:var(--bg2);padding:14px 18px}
    .as-dialog header{top:0;border-bottom:1px solid var(--border)}
    .as-dialog footer{bottom:0;border-top:1px solid var(--border);display:flex;justify-content:space-between;gap:10px}
    .as-dialog header h2{margin:0;font-size:18px}
    .as-dialog header p{margin:5px 0 0;color:var(--text2);font-size:11px;line-height:1.5}
    .as-dialog .as-form-body{overflow:auto;padding:16px 18px}
    .as-dialog .as-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:11px}
    .as-dialog .as-field{display:flex;flex-direction:column;gap:5px;color:var(--text2);font-size:11px}
    .as-dialog .as-field.wide{grid-column:1/-1}
    .as-dialog input,.as-dialog textarea,.as-dialog select{width:100%;border:1px solid var(--border);border-radius:6px;background:var(--surface);color:var(--text);padding:8px;font-family:inherit;font-size:12px}
    .as-dialog textarea{min-height:72px;resize:vertical;line-height:1.45}
    .as-dialog .as-field.instructions textarea{min-height:130px}
    .as-dialog .as-profile{margin-top:14px;border:1px solid var(--border);border-radius:8px;padding:10px}
    .as-dialog .as-profile summary{cursor:pointer;font-weight:600;font-size:12px}
    .as-dialog .as-evaluation{margin-top:14px;border:1px solid var(--border);border-radius:8px;padding:12px;background:var(--surface);font-size:12px}
    .as-dialog .as-evaluation h3{margin:0 0 6px;font-size:13px}
    .as-dialog .as-evaluation ul{margin:6px 0 10px;padding-left:18px;color:var(--text2)}
    .as-dialog .as-question{display:block;margin-top:10px;color:var(--text2)}
    .as-dialog .as-question textarea{display:block;margin-top:5px}
    .as-dialog .as-message{margin-top:10px;color:var(--orange);font-size:11px;white-space:pre-wrap}
    @media(max-width:640px){.allianz-skill-toolbar{align-items:flex-start;flex-direction:column}.as-dialog .as-grid{grid-template-columns:1fr}.allianz-skill-attach{grid-template-columns:1fr}}
  `;
  document.head.append(css);

  let reply = null;
  let loading = false;
  let busy = false;

  const list = value => String(value || "").split(/\r?\n/).map(item => item.trim()).filter(Boolean);
  const commaList = value => String(value || "").split(",").map(item => item.trim()).filter(Boolean);
  const activeVersion = skill => reply?.state?.activeSkills?.[skill.skillId] === skill.id;
  const latestHistory = skill => (reply?.state?.skillHistory || []).find(item =>
    item.versionId === skill.id && ["draft", "test", "review", "activate", "retire"].includes(item.type));
  const testPassed = skill => (reply?.state?.tests || []).find(item => item.versionId === skill.id)?.passed === true;
  const testLabel = skill => {
    const result = (reply?.state?.tests || []).find(item => item.versionId === skill.id);
    return !result ? "no fixture test run" : result.passed ? "fixtures passed" : "fixtures failed";
  };

  function button(label, action, primary = false) {
    const element = document.createElement("button");
    element.type = "button";
    element.className = `as-button${primary ? " primary" : ""}`;
    element.textContent = label;
    element.addEventListener("click", action);
    return element;
  }

  async function api(path, body) {
    const response = await fetch(path, {
      method: body === undefined ? "GET" : "POST",
      credentials: "same-origin",
      headers: { "x-config-id": configId, ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || `Request failed (${response.status})`);
    return result;
  }

  async function loadState() {
    if (loading) return reply;
    loading = true;
    try {
      reply = await api("/api/value-operations");
      return reply;
    } finally {
      loading = false;
    }
  }

  function announceSaved() {
    window.parent.postMessage({ type: "allianz-ecc-skill-updated" }, location.origin);
  }

  async function runCommand(command, selectedSkillId) {
    if (busy) return;
    busy = true;
    try {
      const current = await loadState();
      const result = await api("/api/value-operations/commands", {
        id: crypto.randomUUID(),
        expectedVersion: current.state.version,
        command,
      });
      reply = result;
      announceSaved();
      if (selectedSkillId) {
        const next = reply.state.skills
          .filter(skill => skill.skillId === selectedSkillId)
          .sort((a, b) => b.version - a.version)[0];
        if (next) location.hash = `#/skills/${encodeURIComponent(`allianz-${next.skillId}-v${next.version}`)}`;
      }
      location.reload();
      return true;
    } catch (error) {
      window.alert(error instanceof Error ? error.message : "The skill change could not be saved.");
      busy = false;
      return false;
    }
  }

  function buildFormValue(source, kind) {
    const template = templates[kind] || templates.general || {};
    const profile = source?.profile || template.profile || {};
    return {
      skillKind: source?.skillKind || kind,
      skillId: source?.skillId || (kind === "opportunity-product" ? "opportunity-product-planning"
        : kind === "business-case" ? "business-case-analysis" : ""),
      name: source?.name || template.name || "",
      description: source?.description || template.description || "",
      instructions: source?.instructions || template.instructions || "",
      segmentIds: (source?.segmentIds || []).join(", "),
      projectTypes: (source?.projectTypes || []).join(", "),
      triggers: (source?.triggers || template.triggers || []).join(", "),
      dependencies: (source?.dependencies || template.dependencies || []).join(", "),
      rules: JSON.stringify(source?.rules || template.rules || {
        materialChangePct: 10, minimumProgressPct: 70, notifyOnDeliveryRisk: true,
      }, null, 2),
      fixtures: JSON.stringify(source?.fixtures || template.fixtures || [], null, 2),
      owner: profile.owner || "",
      agent: profile.agent || "",
      value: profile.value || source?.description || "",
      inputs: (profile.inputs || []).join("\n"),
      outputs: (profile.outputs || []).join("\n"),
      controls: (profile.controls || []).join("\n"),
      tools: (profile.tools || []).join("\n"),
      references: (profile.references || []).join("\n"),
      opportunityTypes: (profile.opportunityTypes || []).join("\n"),
      regulatoryTags: (profile.regulatoryTags || []).join("\n"),
      reviewerResponsibilities: (profile.reviewerResponsibilities || []).join("\n"),
      strengths: (profile.strengths || []).join("\n"),
      limitations: (profile.limitations || []).join("\n"),
      note: "",
    };
  }

  function addField(grid, label, name, value, options = {}) {
    const wrapper = document.createElement("label");
    wrapper.className = `as-field${options.wide ? " wide" : ""}${options.instructions ? " instructions" : ""}`;
    wrapper.textContent = label;
    const input = options.select ? document.createElement("select")
      : options.textarea ? document.createElement("textarea") : document.createElement("input");
    if (options.select) {
      for (const [optionValue, optionLabel] of [
        ["opportunity-product", "Opportunity / Product"],
        ["business-case", "Business Case"],
        ["general", "General"],
      ]) {
        const option = document.createElement("option");
        option.value = optionValue;
        option.textContent = optionLabel;
        input.append(option);
      }
    }
    input.dataset.field = name;
    input.value = value ?? "";
    if (options.required) input.required = true;
    if (options.rows) input.rows = options.rows;
    wrapper.append(input);
    grid.append(wrapper);
  }

  function showEditor(source = null) {
    const kind = source?.skillKind || "opportunity-product";
    const values = buildFormValue(source, kind);
    const dialog = document.createElement("dialog");
    dialog.className = "as-dialog";
    const form = document.createElement("form");
    form.method = "dialog";

    const header = document.createElement("header");
    const title = document.createElement("h2");
    title.textContent = source ? `Draft a revision · ${source.name}` : "Create a skill";
    const description = document.createElement("p");
    description.textContent = "Create an ECC-formatted skill. Evaluate it, answer any follow-up questions, then save a new immutable version. Testing, review and activation are separate recorded actions.";
    header.append(title, description);

    const body = document.createElement("div");
    body.className = "as-form-body";
    const grid = document.createElement("div");
    grid.className = "as-grid";
    addField(grid, "Skill type", "skillKind", values.skillKind, { select: true });
    addField(grid, "Skill ID · lowercase letters, numbers and hyphens", "skillId", values.skillId, { required: true });
    addField(grid, "Skill name", "name", values.name, { required: true });
    addField(grid, "Owner / contact", "owner", values.owner, { required: true });
    addField(grid, "Potential agent", "agent", values.agent, { required: true });
    addField(grid, "Description", "description", values.description, { textarea: true, wide: true, required: true });
    addField(grid, "Value this skill brings", "value", values.value, { textarea: true, wide: true, required: true });
    addField(grid, "Instructions / narrative", "instructions", values.instructions, { textarea: true, wide: true, instructions: true, required: true });
    addField(grid, "Segments · comma separated", "segmentIds", values.segmentIds);
    addField(grid, "Project types · comma separated", "projectTypes", values.projectTypes);
    addField(grid, "Triggers · measurement, delivery, investment", "triggers", values.triggers, { required: true });
    addField(grid, "Dependencies · skill IDs", "dependencies", values.dependencies);
    addField(grid, "Value rules · JSON", "rules", values.rules, { textarea: true, wide: true, rows: 4, required: true });
    addField(grid, "Evaluation fixtures · JSON, 2–20", "fixtures", values.fixtures, { textarea: true, wide: true, rows: 6, required: true });

    const profile = document.createElement("details");
    profile.className = "as-profile";
    profile.open = true;
    const profileSummary = document.createElement("summary");
    profileSummary.textContent = "Skill details used by the evaluation";
    profile.append(profileSummary);
    const profileGrid = document.createElement("div");
    profileGrid.className = "as-grid";
    for (const [label, name] of [
      ["Required inputs · one per line", "inputs"],
      ["Expected outputs · one per line", "outputs"],
      ["Controls and safeguards · one per line", "controls"],
      ["Tools / validators · one per line", "tools"],
      ["References · one per line", "references"],
      ["Opportunity types · one per line", "opportunityTypes"],
      ["Regulations / control areas · one per line", "regulatoryTags"],
      ["Reviewer responsibilities · one per line", "reviewerResponsibilities"],
      ["Strengths · one per line", "strengths"],
      ["Limitations · one per line", "limitations"],
    ]) addField(profileGrid, label, name, values[name], { textarea: true, wide: ["controls", "reviewerResponsibilities"].includes(name) });
    profile.append(profileGrid);
    addField(grid, "Change reason · 5+ characters", "note", values.note, { wide: true, required: true });

    const evaluation = document.createElement("div");
    evaluation.className = "as-evaluation";
    evaluation.hidden = true;
    body.append(grid, profile, evaluation);

    const footer = document.createElement("footer");
    const message = document.createElement("span");
    message.className = "as-message";
    message.setAttribute("role", "status");
    const controls = document.createElement("div");
    controls.style.cssText = "display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end";
    const cancel = button("Cancel", () => dialog.close());
    const evaluate = button("Evaluate draft", () => evaluateDraft(), true);
    const save = button("Save version", () => saveDraft(), true);
    save.disabled = true;
    controls.append(cancel, evaluate, save);
    footer.append(message, controls);
    form.append(header, body, footer);
    dialog.append(form);
    document.body.append(dialog);

    let evaluationResult = null;
    let followUpQuestions = [];
    let authorAnswers = {};

    function input(name) {
      return form.querySelector(`[data-field="${name}"]`);
    }
    function collectDraft() {
      const kindValue = input("skillKind").value;
      const parsedRules = JSON.parse(input("rules").value);
      const parsedFixtures = JSON.parse(input("fixtures").value);
      const profileData = {
        owner: input("owner").value.trim(),
        agent: input("agent").value.trim(),
        value: input("value").value.trim(),
        inputs: list(input("inputs").value),
        outputs: list(input("outputs").value),
        controls: list(input("controls").value),
        tools: list(input("tools").value),
        references: list(input("references").value),
        opportunityTypes: list(input("opportunityTypes").value),
        regulatoryTags: list(input("regulatoryTags").value),
        reviewerResponsibilities: list(input("reviewerResponsibilities").value),
        strengths: list(input("strengths").value),
        limitations: list(input("limitations").value),
      };
      return {
        skillId: input("skillId").value.trim(),
        skillKind: kindValue,
        name: input("name").value.trim(),
        description: input("description").value.trim(),
        instructions: input("instructions").value.trim(),
        segmentIds: commaList(input("segmentIds").value),
        projectTypes: commaList(input("projectTypes").value),
        triggers: commaList(input("triggers").value),
        dependencies: commaList(input("dependencies").value),
        rules: parsedRules,
        fixtures: parsedFixtures,
        profile: profileData,
        authoringAnswers: Object.entries(authorAnswers).map(([question, answer]) => ({
          question,
          answer,
        })),
      };
    }
    function clearEvaluation() {
      evaluationResult = null;
      save.disabled = true;
      evaluation.hidden = true;
      evaluation.replaceChildren();
    }
    function displayEvaluation(result) {
      evaluation.replaceChildren();
      const heading = document.createElement("h3");
      heading.textContent = "Evaluation";
      const summary = document.createElement("p");
      summary.textContent = result.summary;
      evaluation.append(heading, summary);
      if (result.gaps.length) {
        const listElement = document.createElement("ul");
        for (const gap of result.gaps) {
          const item = document.createElement("li");
          item.textContent = gap;
          listElement.append(item);
        }
        evaluation.append(listElement);
      }
      followUpQuestions = result.followUpQuestions;
      for (const [index, question] of followUpQuestions.entries()) {
        const label = document.createElement("label");
        label.className = "as-question";
        label.textContent = question;
        const answer = document.createElement("textarea");
        answer.value = authorAnswers[question] || "";
        answer.dataset.questionIndex = String(index);
        answer.addEventListener("input", () => {
          authorAnswers[question] = answer.value;
          evaluationResult = null;
          save.disabled = true;
          setMessage("Answers changed; evaluate again before saving.");
        });
        label.append(answer);
        evaluation.append(label);
      }
      evaluation.hidden = false;
    }
    function setMessage(text) {
      message.textContent = text;
    }
    async function evaluateDraft() {
      try {
        clearEvaluation();
        setMessage("Evaluating…");
        evaluate.disabled = true;
        const draft = collectDraft();
        const result = await api("/api/value-operations/skills/evaluate", draft);
        evaluationResult = result;
        displayEvaluation(result);
        const unanswered = followUpQuestions.some(question => !authorAnswers[question]?.trim());
        save.disabled = unanswered;
        setMessage(unanswered ? "Answer the follow-up questions and evaluate again before saving." : "Reviewed. Save creates a new version.");
      } catch (error) {
        setMessage(error instanceof Error ? error.message : "Evaluation failed; nothing was saved.");
      } finally {
        evaluate.disabled = false;
      }
    }
    async function saveDraft() {
      try {
        if (!evaluationResult) throw new Error("Evaluate this version before saving.");
        if (followUpQuestions.some(question => !authorAnswers[question]?.trim()))
          throw new Error("Answer each follow-up question, then evaluate again.");
        const draft = collectDraft();
        const { authoringAnswers, ...commandFields } = draft;
        const record = [
          `Authoring evaluation: ${evaluationResult.summary}`,
          ...evaluationResult.gaps.map(gap => `Gap: ${gap}`),
          ...authoringAnswers.map(answer => `Follow-up: ${answer.question}\nAuthor response: ${answer.answer}`),
        ].join("\n");
        commandFields.note = `${input("note").value.trim()}\n\n${record}`.slice(0, 3000);
        save.disabled = true;
        setMessage("Saving version…");
        const saved = await runCommand({ type: "draft-skill", ...commandFields }, draft.skillId);
        if (!saved) save.disabled = false;
      } catch (error) {
        setMessage(error instanceof Error ? error.message : "The skill version was not saved.");
        save.disabled = false;
      }
    }

    input("skillKind").disabled = !!source;
    if (!source) {
      input("skillKind").addEventListener("change", () => {
        const next = buildFormValue(null, input("skillKind").value);
        for (const name of Object.keys(next)) {
          const target = input(name);
          if (target && name !== "skillKind") target.value = next[name];
        }
        clearEvaluation();
      });
    }
    form.addEventListener("input", event => {
      if (event.target.dataset.questionIndex !== undefined) return;
      if (event.target.dataset.field) {
        clearEvaluation();
        setMessage("Changes require a new evaluation.");
      }
    });
    dialog.addEventListener("close", () => dialog.remove(), { once: true });
    dialog.showModal();
  }

  function addOverviewToolbar() {
    const panel = document.getElementById("panel-skills");
    if (!panel?.classList.contains("active") || panel.querySelector(".allianz-skill-toolbar")) return;
    const filters = panel.querySelector(".filters");
    if (!filters) return;
    const toolbar = document.createElement("div");
    toolbar.className = "allianz-skill-toolbar";
    const copy = document.createElement("div");
    const title = document.createElement("strong");
    title.textContent = "Allianz skill versions";
    const detail = document.createElement("p");
    detail.textContent = `${reply?.state?.skills?.length || 0} saved versions · evaluation uses this app’s managed AI; native Claude Skills execution is unavailable here.`;
    copy.append(title, detail);
    toolbar.append(copy);
    if (reply?.canEdit) toolbar.append(button("Create skill", () => showEditor(), true));
    panel.insertBefore(toolbar, filters);
  }

  function addDetailActions() {
    const match = location.hash.match(/^#\/skills\/(.+)$/);
    if (!match || !reply) return;
    let name;
    try { name = decodeURIComponent(match[1]); } catch { return; }
    const skill = reply.state.skills.find(item => `allianz-${item.skillId}-v${item.version}` === name);
    const page = document.querySelector("#app .page");
    if (!skill || !page || page.querySelector(".allianz-skill-actions")) return;
    const metadata = skillMetadata.find(item => item.versionId === skill.id);

    const bar = document.createElement("div");
    bar.className = "allianz-skill-actions";
    const active = activeVersion(skill);
    const status = latestHistory(skill);
    const passed = testPassed(skill);
    const retired = status?.type === "retire";
    const reviewed = status?.type === "review" || status?.type === "activate" || active;
    const statusText = document.createElement("span");
    statusText.className = "as-status";
    statusText.textContent = `${active ? "Active" : retired ? "Retired" : reviewed ? "Reviewed" : "Draft"} · ${testLabel(skill)}`;
    bar.append(statusText);
    if (reply.canEdit && !retired) {
      bar.append(button("Draft revision", () => showEditor(skill)));
      bar.append(button("Run fixture tests", () => runCommand({ type: "test-skill", versionId: skill.id })));
      if (passed && !reviewed) bar.append(button("Record human review", () => {
        const note = window.prompt("Review rationale (at least 5 characters):");
        if (note && note.trim().length >= 5)
          void runCommand({ type: "review-skill", versionId: skill.id, note: note.trim() });
      }));
    }
    if (reply.canAdmin && passed && reviewed && !active && !retired) {
      bar.append(button("Approve & activate", () => {
        const note = window.prompt("Approval rationale (at least 5 characters):");
        if (note && note.trim().length >= 5)
          void runCommand({ type: "activate-skill", versionId: skill.id, note: note.trim() });
      }, true));
    }
    if (reply.canAdmin && !retired) {
      bar.append(button("Retire version", () => {
        const note = window.prompt("Retirement rationale (at least 5 characters):");
        if (note && note.trim().length >= 5 && window.confirm("Retire this version? Its saved history will remain available."))
          void runCommand({ type: "retire-skill", versionId: skill.id, note: note.trim() });
      }));
    }
    const sub = page.querySelector(".sub");
    if (sub) {
      sub.after(bar);
      const attach = attachmentPanel(skill, metadata);
      bar.after(attach);
      const linked = linkedRecordsPanel(metadata);
      if (linked) attach.after(linked);
    }
  }

  function linkedRecordsPanel(metadata) {
    const records = metadata?.caseLinks || [];
    if (!records.length) return null;
    const panel = document.createElement("section");
    panel.className = "allianz-skill-linked";
    panel.setAttribute("aria-label", "Linked opportunities, Business Cases and review history");
    const heading = document.createElement("h3");
    heading.textContent = "Linked opportunities, Business Cases & review history";
    panel.append(heading);
    for (const record of records) {
      const card = document.createElement("article");
      card.className = "as-case";
      const caseLink = document.createElement("a");
      caseLink.href = record.href;
      caseLink.target = "_top";
      caseLink.rel = "noopener";
      caseLink.textContent = `${record.phase === "opportunity-product" ? "Opportunity" : "Business Case"} · ${record.name}`;
      card.append(caseLink);
      const stage = document.createElement("p");
      stage.textContent = `Stage: ${String(record.stage || "").replaceAll("-", " ")}`;
      card.append(stage);
      if (record.projectName && record.projectHref) {
        const project = document.createElement("p");
        project.textContent = "Project: ";
        const projectLink = document.createElement("a");
        projectLink.href = record.projectHref;
        projectLink.target = "_top";
        projectLink.rel = "noopener";
        projectLink.textContent = record.projectName;
        project.append(projectLink);
        card.append(project);
      }
      const executions = record.executions || [];
      if (executions.length) {
        const history = document.createElement("details");
        const summary = document.createElement("summary");
        summary.textContent = `Execution history · ${executions.length}`;
        history.append(summary);
        for (const execution of executions) {
          const item = document.createElement("div");
          const outcome = document.createElement("p");
          outcome.textContent = `${execution.at} · ${execution.type} · ${execution.status}: ${execution.summary}`;
          item.append(outcome);
          for (const review of execution.reviews || []) {
            const reviewLink = document.createElement("a");
            reviewLink.href = `/value-operations?tab=inbox&case=${encodeURIComponent(record.caseId)}&review=${encodeURIComponent(review.id)}`;
            reviewLink.target = "_top";
            reviewLink.rel = "noopener";
            reviewLink.textContent = `Open review · ${review.title} · ${review.status}`;
            item.append(reviewLink);
          }
          history.append(item);
        }
        card.append(history);
      }
      panel.append(card);
    }
    return panel;
  }

  function attachmentPanel(skill, metadata) {
    const panel = document.createElement("section");
    panel.className = "allianz-skill-attach";
    const phase = metadata?.skillKind || skill.skillKind || "general";
    const eligibleCases = caseOptions.filter(item => phase === "general" || item.phase === phase);
    if (!metadata?.active) {
      const text = document.createElement("p");
      text.textContent = "Approve and activate this version before attaching it to an opportunity or Business Case.";
      panel.append(text);
      return panel;
    }
    if (!eligibleCases.length) {
      const text = document.createElement("p");
      text.textContent = `No ${phase === "opportunity-product" ? "opportunities" : phase === "business-case" ? "Business Cases" : "eligible records"} are available for this skill phase.`;
      panel.append(text);
      return panel;
    }

    const select = document.createElement("select");
    select.setAttribute("aria-label", "Choose an opportunity or Business Case");
    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = `Attach to ${phase === "opportunity-product" ? "an opportunity" : phase === "business-case" ? "a Business Case" : "a record"}`;
    select.append(placeholder);
    for (const record of eligibleCases) {
      const option = document.createElement("option");
      option.value = record.caseId;
      option.textContent = `${record.name} · ${record.stage.replaceAll("-", " ")}`;
      select.append(option);
    }
    const note = document.createElement("input");
    note.type = "text";
    note.maxLength = 3000;
    note.placeholder = "Reason for attaching (5+ characters)";
    note.setAttribute("aria-label", "Reason for attaching this skill");
    const attach = button("Attach skill", async () => {
      const record = eligibleCases.find(item => item.caseId === select.value);
      if (!record || note.value.trim().length < 5) return;
      const existing = reply.state.attachments?.[record.caseId] || [];
      const versionIds = [...new Set([...existing.filter(id => id !== skill.id), skill.id])];
      await runCommand({ type: "attach", caseId: record.caseId, versionIds,
        note: note.value.trim() }, skill.id);
    }, true);
    attach.disabled = true;
    const update = () => { attach.disabled = !select.value || note.value.trim().length < 5 || busy; };
    select.addEventListener("change", update);
    note.addEventListener("input", update);
    panel.append(select, note, attach);
    return panel;
  }

  function mount() {
    if (!reply) return;
    addOverviewToolbar();
    addDetailActions();
  }

  const app = document.getElementById("app");
  if (app) {
    new MutationObserver(() => requestAnimationFrame(mount)).observe(app, { childList: true, subtree: true });
  }
  window.addEventListener("hashchange", () => requestAnimationFrame(mount));
  loadState().then(mount).catch(error => {
    const panel = document.getElementById("panel-skills");
    if (!panel) return;
    const message = document.createElement("p");
    message.className = "allianz-skill-toolbar";
    message.textContent = error instanceof Error ? error.message : "Allianz skill controls could not be loaded.";
    panel.prepend(message);
  });
})();
