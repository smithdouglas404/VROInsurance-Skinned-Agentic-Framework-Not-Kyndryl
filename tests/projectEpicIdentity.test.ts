import { test } from "node:test";
import assert from "node:assert/strict";
import { findProjectEpicNameUpdates } from "../server/projectEpicIdentity";

test("epic name repair follows only the same-tenant epic ID already linked by the project", () => {
  const updates = findProjectEpicNameUpdates("tenant-a", [
    { id: "p-mismatch", configId: "tenant-a", epicId: "e-a", epicName: "Old label" },
    { id: "p-correct", configId: "tenant-a", epicId: "e-a", epicName: "Canonical epic" },
    { id: "p-foreign-epic", configId: "tenant-a", epicId: "e-b", epicName: "Keep foreign label" },
    { id: "p-foreign-project", configId: "tenant-b", epicId: "e-a", epicName: "Keep other tenant" },
    { id: "p-unlinked", configId: "tenant-a", epicId: null, epicName: "Keep unlinked label" },
  ], [
    { id: "e-a", configId: "tenant-a", name: "Canonical epic" },
    { id: "e-b", configId: "tenant-b", name: "Foreign epic" },
  ]);

  assert.deepEqual(updates, [
    { projectId: "p-mismatch", epicId: "e-a", epicName: "Canonical epic" },
  ]);
});