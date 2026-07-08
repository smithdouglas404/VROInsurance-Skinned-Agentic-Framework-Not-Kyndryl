import { ensureTenantDensity } from "../server/whiteLabelDensity";
ensureTenantDensity("de5908e8-e2e5-4a3a-9b92-7471b9064a56", { skipAi: true })
  .then((r) => { console.log(JSON.stringify(r)); process.exit(0); })
  .catch((e) => { console.error(e); process.exit(1); });
