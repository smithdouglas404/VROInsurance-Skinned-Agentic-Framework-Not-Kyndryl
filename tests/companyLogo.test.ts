import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { getBundledCompanyLogoUrl } from "../client/src/components/CompanyLogo";

test("Allianz tenant uses the bundled official logo asset", () => {
  const logoUrl = getBundledCompanyLogoUrl("Allianz");

  assert.equal(logoUrl, "/logos/allianz-logo.svg");
  assert.match(
    readFileSync(new URL("../client/public/logos/allianz-logo.svg", import.meta.url), "utf8"),
    /<title>allianz-logo<\/title>/,
  );
  assert.equal(getBundledCompanyLogoUrl("Other Company"), undefined);
});