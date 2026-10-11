import assert from "node:assert/strict";
import test from "node:test";
import { companyIdentityFact } from "../shared/companyIdentityFact";

test("omits reviewed-source absence notices from company identity fields", () => {
  assert.equal(
    companyIdentityFact("No standalone Bupa Global ticker identified in reviewed public sources"),
    undefined,
  );
  assert.equal(
    companyIdentityFact("No standalone Bupa Global headquarters identified in reviewed public sources"),
    undefined,
  );
  assert.equal(
    companyIdentityFact("Not separately disclosed in reviewed standalone sources"),
    undefined,
  );
});

test("preserves actual company identity facts", () => {
  assert.equal(companyIdentityFact("International private medical insurance"), "International private medical insurance");
  assert.equal(companyIdentityFact("1 Angel Court, London EC2R 7HJ"), "1 Angel Court, London EC2R 7HJ");
  assert.equal(companyIdentityFact(""), undefined);
});
