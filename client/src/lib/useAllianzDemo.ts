import { useCompanyConfig } from "./company-config-context";
import { ALLIANZ_DEMO_ID } from "@shared/allianzDemoResults";

export function useAllianzDemo() {
  return useCompanyConfig().id === ALLIANZ_DEMO_ID;
}
