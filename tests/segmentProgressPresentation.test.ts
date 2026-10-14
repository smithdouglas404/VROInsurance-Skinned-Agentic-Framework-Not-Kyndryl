import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("segment key results omit missing-progress badges rather than replacing them", () => {
  const source = readFileSync(new URL("../client/src/pages/SegmentPage.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(source, /progress not reported/i);
  assert.doesNotMatch(source, /'Reported actual'/);
  assert.doesNotMatch(source, /No measured progress or actual value is available/);
  assert.match(source, /krProgress !== null && \(\s*<Badge/);
});

test("development error logging does not terminate the application server", () => {
  const source = readFileSync(new URL("../server/vite.ts", import.meta.url), "utf8");
  assert.doesNotMatch(source, /process\.exit/);
  assert.match(source, /customLogger: viteLogger/);
});
