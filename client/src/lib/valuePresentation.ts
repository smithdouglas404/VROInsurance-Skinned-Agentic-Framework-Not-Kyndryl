export function displayValueStreamName(name: string) {
  return name.replace(/^Modeled division delivery stream\s*[—–-]\s*/i, "").trim() || name;
}

export function displayValueText(text: string | null | undefined) {
  return (text ?? "")
    .replace(/\s*Proposed planning assumption,\s*not a company-reported initiative\.?/gi, "")
    .replace(/\s*Modeled portfolio initiative;\s*financial and delivery values are planning telemetry,\s*not reported company results\.?/gi, "")
    .replace(/\s*Synthetic delivery scenario\s*[—–-][^\n]*?actual approvals\.?/gi, "")
    .replace(/\s*The report supports the rationale,\s*not this work package, its stream assignment, dates, staffing or targets\.?/gi, "")
    .replace(/\s*Deliverables are modeled acceptance checkpoints;\s*story completion is tracked separately\.?/gi, "")
    .replace(/\s*Synthetic outcome scenario for [^.;\n]+;\s*not company-reported performance\.?/gi, "")
    .replace(/\s*Synthetic pre-deploy scenario;\s*not project delivery progress or actual deployment approval\.?/gi, "")
    .replace(/\s*Synthetic planning signal;\s*not observed production telemetry\.?/gi, "")
    .replace(/\[Simulated\]\s*/gi, "")
    .replace(/\bModel-only review marker\s*[—–:-]\s*/gi, "")
    .replace(/\brisk assessment pending\s*[:—–-]\s*/gi, "")
    .replace(/\bSynthetic\s+/gi, "")
    .replace(/\s*\(illustrative;\s*not company-reported\)/gi, "")
    .replace(/\s*\(currency or scale not established\)/gi, "")
    .trim();
}

const ALLIANZ_VALUE_PROPOSITIONS: Record<string, string> = {
  "Climate & Resilience Risk Platform":
    "Reduce climate-related exposure and improve customer resilience through prevention, risk insight and connected servicing.",
  "Property-Casualty Claims-to-Settlement":
    "Help customers reach timely, consistent claim outcomes through clear intake, connected assessment and accountable settlement.",
  "Property-Casualty Policy Servicing":
    "Make policy changes and renewals accurate and straightforward across direct, partner and adviser channels.",
  "Life & Health Quote-to-Bind":
    "Turn customer needs into suitable life and health cover through a clear, complete quote-to-application journey.",
  "Life & Health Policy Servicing":
    "Deliver clear, reliable service for policy changes, beneficiary updates and retirement requests.",
  "Life & Health Premium Billing-to-Collections":
    "Make billing, premium status and collection follow-up clear so exceptions are resolved before policy action.",
  "Life & Health Claims-to-Settlement":
    "Provide timely, transparent claims support and consistent settlement decisions across life and health products.",
  "Corporate Services & Operations":
    "Improve productivity and control through simpler shared processes, accountable service ownership and dependable operations.",
  "Regulatory Compliance & Risk Platform":
    "Strengthen resilience and compliance with clear control ownership, evidence and timely remediation.",
  "Digital Customer Experience Delivery":
    "Make customer journeys simpler and more responsive across digital and assisted channels.",
  "Asset Management Platform":
    "Support efficient, risk-aware investment decisions and sustainable long-term client outcomes.",
};

export function allianzValueProposition(name: string) {
  return ALLIANZ_VALUE_PROPOSITIONS[displayValueStreamName(name)] ?? null;
}

export function displayValueProposition(
  name: string,
  proposition: string | null | undefined,
  description: string | null | undefined,
  isAllianz: boolean,
) {
  const generatedProposition = /^Deliver .+ capabilities for allianz$/i.test(proposition ?? "")
    || /^Deliver .+ capabilities for allianz$/i.test(description ?? "");
  const generatedDescription = /^Tenant-scoped planning stream\b/i.test(description ?? "")
    || /source did not identify a separate value-stream name/i.test(description ?? "");
  if (isAllianz && (generatedProposition || generatedDescription)) {
    return allianzValueProposition(name) ?? (generatedDescription ? null : displayValueText(description));
  }
  return displayValueText(proposition || description);
}
