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

test("Bupa Global uses its official logo and leaves other tenant logos unchanged", () => {
  assert.equal(getBundledCompanyLogoUrl("Bupa Global"), "/logos/bupa-global-logo.png");
  assert.equal(getBundledCompanyLogoUrl("  BUPA GLOBAL "), "/logos/bupa-global-logo.png");
  assert.equal(getBundledCompanyLogoUrl("Bupa Group"), undefined);
  assert.equal(getBundledCompanyLogoUrl("Allianz"), "/logos/allianz-logo.svg");
});