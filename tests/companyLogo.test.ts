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

test("MetLife uses its own bundled mark without changing other company branding", () => {
  for (const name of ["MetLife", "MetLife, Inc.", " METLIFE INC "]) {
    assert.equal(getBundledCompanyLogoUrl(name), "/logos/metlife-logo.svg");
  }
  const svg = readFileSync(new URL("../client/public/logos/metlife-logo.svg", import.meta.url), "utf8");
  assert.match(svg, /<svg/);
  assert.doesNotMatch(svg, /<script|<image|https?:\/\/[^"]+\.(?:png|jpe?g)/i);
  assert.equal(getBundledCompanyLogoUrl("MetLife Partner"), undefined);
  assert.equal(getBundledCompanyLogoUrl("AXA S.A."), undefined);
  assert.equal(getBundledCompanyLogoUrl("Bupa Global"), "/logos/bupa-global-logo.png");
});