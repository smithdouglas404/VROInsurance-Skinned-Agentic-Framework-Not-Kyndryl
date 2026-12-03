import { test } from "node:test";
import assert from "node:assert/strict";
import {
  formatReportedMetricValue,
  hasReportedMetricValue,
  isUnavailableMetricValue,
  normalizeUnavailableMetricValue,
  parseReportedMetricValue,
  reportedMetricNumericValue,
  sanitizeUnavailableDisplayFields,
} from "../shared/reportedMetricValue";

test("equivalent USD representations normalize currency and scale exactly once", () => {
  assert.equal(formatReportedMetricValue(967, "B USD"), "$967B");
  assert.equal(formatReportedMetricValue(967000, "M USD"), "$967B");
  assert.equal(formatReportedMetricValue("$967B", "USD"), "$967B");
  assert.equal(formatReportedMetricValue("$967B", "M USD"), "$967B");
  assert.equal(formatReportedMetricValue(776, "million USD"), "$776M");
});

test("currency code, rather than active application currency, selects the symbol", () => {
  assert.equal(formatReportedMetricValue(2.5, "B EUR"), "€2.5B");
  assert.equal(formatReportedMetricValue(2.5, "B GBP"), "£2.5B");
});

test("ordinary counts are grouped but not misleadingly compacted", () => {
  assert.equal(formatReportedMetricValue(1970, "treaties"), "1,970 treaties");
  assert.equal(formatReportedMetricValue(14.6, "million lives"), "14.6M lives");
});

test("percentages and existing value units are not duplicated", () => {
  assert.equal(formatReportedMetricValue("85%", "%"), "85%");
  assert.equal(formatReportedMetricValue("14.6 million lives", "million lives"), "14.6M lives");
  assert.equal(formatReportedMetricValue("$967B USD", "B USD"), "$967B");
});

test("zero, negatives, and nonnumeric disclosures are preserved", () => {
  assert.equal(formatReportedMetricValue(0, "M USD"), "$0");
  assert.equal(formatReportedMetricValue(-776, "M USD"), "$-776M");
  assert.equal(formatReportedMetricValue("Not disclosed", "M USD"), "Not disclosed");
});

test("unavailable placeholders and non-finite values never become metric labels or chart points", () => {
  for (const value of ["<UNKNOWN>", "unknown", "NaN", "NaN%", "Infinity", "-Infinity", "N/A", "not available", "—", Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.equal(formatReportedMetricValue(value, "M USD"), "—", String(value));
    assert.equal(reportedMetricNumericValue(value, "M USD"), null, String(value));
  }
  assert.equal(formatReportedMetricValue(18.2, "unknown"), "—");
});

test("unavailable placeholders are omitted while valid zero and narrative disclosures remain", () => {
  for (const value of ["unknown", "N/A", "not available", Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.equal(isUnavailableMetricValue(value), true);
    assert.equal(normalizeUnavailableMetricValue(value), null);
    assert.equal(hasReportedMetricValue(value, "%"), false);
  }
  assert.equal(normalizeUnavailableMetricValue(0), 0);
  assert.equal(hasReportedMetricValue(0, "%"), true);
  assert.equal(hasReportedMetricValue("Not disclosed", "%"), true);
  assert.equal(hasReportedMetricValue(5, "unknown"), false);
});

test("API display normalization is recursive, field-aware, and leaves narrative text intact", () => {
  assert.deepEqual(sanitizeUnavailableDisplayFields({
    owner: "Unknown",
    value: "NaN",
    current_value: 0,
    scopeLabel: "Unknown scope",
    description: "The source does not disclose a target.",
    keyResults: JSON.stringify([{ currentValue: "<UNKNOWN>", targetValue: "12%" }]),
  }), {
    owner: null,
    value: null,
    current_value: 0,
    scopeLabel: null,
    description: "The source does not disclose a target.",
    keyResults: JSON.stringify([{ currentValue: null, targetValue: "12%" }]),
  });
});

test("parser exposes consistently scaled chart values", () => {
  assert.equal(reportedMetricNumericValue(967, "B USD"), 967e9);
  assert.equal(reportedMetricNumericValue(967000, "M USD"), 967e9);
  assert.equal(reportedMetricNumericValue("$967B", "M USD"), 967e9);
  assert.equal(reportedMetricNumericValue("Not disclosed", "M USD"), null);
  assert.equal(parseReportedMetricValue("85%", "%").absoluteValue, 85);
});

test("trillion and unit-word synonyms retain canonical report notation", () => {
  assert.equal(formatReportedMetricValue("$1.6T", "USD"), "$1.6T");
  assert.equal(formatReportedMetricValue(1.6, "trillion USD"), "$1.6T");
  assert.equal(formatReportedMetricValue("85%", "percent"), "85%");
  assert.equal(formatReportedMetricValue(85, "percentage"), "85%");
});

test("rank and multiple notation is retained without duplicating unit words", () => {
  assert.equal(formatReportedMetricValue("#1", "rank"), "#1");
  assert.equal(formatReportedMetricValue("Top 10", "rank"), "Top 10");
  assert.equal(formatReportedMetricValue("10x", "multiple"), "10x");
  assert.equal(reportedMetricNumericValue("Top 10", "rank"), null);
});

test("qualified quantities preserve their qualification and have no chart point", () => {
  assert.equal(formatReportedMetricValue("more than $2B", "USD"), "more than $2B");
  assert.equal(formatReportedMetricValue("nearly500,000", "individuals"), "nearly500,000 individuals");
  assert.equal(reportedMetricNumericValue("more than $2B", "USD"), null);
  assert.equal(reportedMetricNumericValue("nearly500,000", "individuals"), null);
});

test("compound and period-qualified observations pass through intact", () => {
  const compound = "$19.4M globally, including $800K in 2025";
  assert.equal(formatReportedMetricValue(compound, "USD"), compound);
  assert.equal(reportedMetricNumericValue(compound, "USD"), null);
  assert.equal(
    formatReportedMetricValue("12% over past five years", "percent CAGR"),
    "12% over past five years CAGR",
  );
  assert.equal(reportedMetricNumericValue("12% over past five years", "percent CAGR"), null);
});