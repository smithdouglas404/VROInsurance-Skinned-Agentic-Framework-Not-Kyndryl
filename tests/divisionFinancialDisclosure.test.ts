import test from "node:test";
import assert from "node:assert/strict";
import { getReportedAustraliaProfitSubset } from "../shared/divisionFinancialDisclosure";

const australiaProfitRow = {
  name: "Australia-only operating profit (APAC subset; not a regional total)",
  value2023: "514",
  value2024: "350",
  unit: "EUR mn",
  status: "reported",
  source: "Allianz FY2025 Financial Supplement; https://www.allianz.com/example.pdf; “Australia row”; FY2024/FY2025. Australia only; not an Asia-Pacific aggregate.",
};

test("keeps the source-backed Australia result as a distinct subset and maps its reported periods", () => {
  assert.deepEqual(getReportedAustraliaProfitSubset([australiaProfitRow]), {
    priorYear: 2024,
    priorProfit: 514,
    currentYear: 2025,
    currentProfit: 350,
    unit: "EUR mn",
    source: australiaProfitRow.source,
    sourceUrl: "https://www.allianz.com/example.pdf",
  });
});

test("does not turn the undisclosed APAC aggregate dash into a regional result", () => {
  assert.equal(getReportedAustraliaProfitSubset([{
    name: "Asia Pacific regional operating profit (loss)",
    value2023: "—",
    value2024: "—",
    unit: "EUR mn",
    status: "not-disclosed",
    source: "The supplement has no separately attributed Asia Pacific aggregate row.",
  }]), null);
});

test("rejects Australia amounts when the row or source does not establish subset scope", () => {
  assert.equal(getReportedAustraliaProfitSubset([{
    ...australiaProfitRow,
    source: "Reported FY2024/FY2025 operating profit.",
  }]), null);
});