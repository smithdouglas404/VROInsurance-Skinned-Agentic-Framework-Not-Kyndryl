import { test } from "node:test";
import assert from "node:assert/strict";
import { METHODOLOGY_MAPPING_POLICY } from "../server/aiIngestion";

test("AI-assisted mappings preserve Waterfall and organizational boundaries", () => {
  assert.match(METHODOLOGY_MAPPING_POLICY, /never map a Waterfall phase or gate to a SAFe Program Increment/i);
  assert.match(METHODOLOGY_MAPPING_POLICY, /never map a department or division to a SAFe ART or team/i);
  assert.match(METHODOLOGY_MAPPING_POLICY, /authorized human review/i);
  assert.doesNotMatch(METHODOLOGY_MAPPING_POLICY, /Phase\/Gate\s*→\s*Program Increment/i);
  assert.doesNotMatch(METHODOLOGY_MAPPING_POLICY, /Department\/Division\s*→\s*ART/i);
});
