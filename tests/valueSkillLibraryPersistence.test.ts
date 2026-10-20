import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { valueSkillProfile, valueSkillStatus } from "../shared/valueSkillLibrary";
import { applyValueOperation } from "../shared/valueOperationsEngine";
import type { ValueOperationsCommand } from "../shared/valueOperations";

test("skill profiles, tests, review, activation and retirement survive JSONB round trips without retaining fixture data",
  { skip: process.env.RUN_DB_INTEGRATION !== "1" }, async () => {
    const { db } = await import("../server/db");
    const { valueOperationsWorkspaces } = await import("../shared/schema");
    const { ALLIANZ_VRO_CONFIG_ID } = await import("../shared/vroAgent");
    const { eq } = await import("drizzle-orm");
    const rollback = new Error("intentional-skill-library-rollback");
    let rolledBack = false;
    try {
      await db.transaction(async tx => {
        const [row] = await tx.select().from(valueOperationsWorkspaces)
          .where(eq(valueOperationsWorkspaces.configId, ALLIANZ_VRO_CONFIG_ID)).for("update");
        assert.ok(row, "An existing Allianz workspace is required; do not create or select another tenant.");
        let state = structuredClone(row.state);
        const original = structuredClone(state.skills);
        const source = state.skills.find(skill => skill.skillId === "benefit-assurance")!;
        assert.ok(source);
        const profile = { ...valueSkillProfile(source), owner: "Isolated test maintainer" };
        const apply = (command: ValueOperationsCommand) => {
          state = applyValueOperation(state, { id: randomUUID(), expectedVersion: state.version, command },
            { id: "isolated-skill-validation", role: "admin" }).state;
        };
        apply({ type: "draft-skill", skillId: source.skillId, name: source.name, description: source.description,
          instructions: source.instructions, segmentIds: source.segmentIds, projectTypes: source.projectTypes,
          triggers: source.triggers as ("measurement" | "delivery" | "investment")[], dependencies: source.dependencies,
          rules: source.rules, fixtures: source.fixtures, profile, note: "Verify immutable profile persistence" });
        const versionId = state.skills[0].id;
        apply({ type: "test-skill", versionId });
        apply({ type: "review-skill", versionId, note: "Review the stored fixture results" });
        apply({ type: "activate-skill", versionId, note: "Verify version activation persistence" });
        await tx.update(valueOperationsWorkspaces).set({ state }).where(eq(valueOperationsWorkspaces.configId, ALLIANZ_VRO_CONFIG_ID));
        const [saved] = await tx.select().from(valueOperationsWorkspaces).where(eq(valueOperationsWorkspaces.configId, ALLIANZ_VRO_CONFIG_ID));
        assert.deepEqual(saved.state.skills.find(skill => skill.id === versionId)!.profile, profile);
        assert.deepEqual(saved.state.skills.filter(skill => skill.id !== versionId), original);
        assert.equal(saved.state.activeSkills[source.skillId], versionId);
        assert.deepEqual(saved.state.skillHistory.slice(0, 4).map(item => item.type), ["activate", "review", "test", "draft"]);
        state = saved.state;
        apply({ type: "retire-skill", versionId, note: "Verify retirement is preserved" });
        await tx.update(valueOperationsWorkspaces).set({ state }).where(eq(valueOperationsWorkspaces.configId, ALLIANZ_VRO_CONFIG_ID));
        const [retired] = await tx.select().from(valueOperationsWorkspaces).where(eq(valueOperationsWorkspaces.configId, ALLIANZ_VRO_CONFIG_ID));
        assert.equal(valueSkillStatus(retired.state, retired.state.skills.find(skill => skill.id === versionId)!), "retired");
        throw rollback;
      });
    } catch (error) { if (error !== rollback) throw error; rolledBack = true; }
    assert.equal(rolledBack, true);
  });
