---
name: Tenant-neutral onboarding rules
description: All reusable findings become common tenant rules; source-specific evidence is not transplanted.
---

Every finding from company onboarding must feed the shared tenant-level creation, reapply and repair contracts. Do not enable integrity fixes based on a company's name or a particular development configuration ID.

**Why:** The owner explicitly required that "every finding" and prior findings from other companies be applied independently of company name; company-only patches had left future tenants exposed to the same defects.

**How to apply:** Separate source data from behavior. Reviewed company disclosures and curated assumption sets stay bound to the correct source tenant. Health interpretation, hierarchy integrity, preservation, financial validation, stable ownership selection, evidence traceability and temporal consistency are common rules. Run final integrity maintenance after source-specific additions, and use preservation mode by default for existing data. An explicitly confirmed rebuild can initialize new derived models.

Do not infer realized returns or approval evidence from delivery completion. Zero and negative financial values are legitimate saved values, not missing fields. Repairs must not silently switch the globally active tenant.
