import { useEffect } from "react";
import { useLocation, useSearch } from "wouter";
import { isUnifiedWorkbenchV2Screen } from "@/lib/dashboardLanding";
import { useCompanyConfig } from "@/lib/company-config-context";
import { ALLIANZ_VRO_CONFIG_ID } from "@shared/vroAgent";
import "./value-office-theme.css";

/** Tenant-scoped presentation only. Records, routes and permissions stay owned by their workspaces. */
export function ValueOfficeTheme() {
  const company = useCompanyConfig();
  const [pathname] = useLocation();
  const search = useSearch();
  const enabled = company.id === ALLIANZ_VRO_CONFIG_ID &&
    !isUnifiedWorkbenchV2Screen(company.id, pathname, search) &&
    !["/", "/home", "/vro-framework"].includes(pathname) &&
    !pathname.startsWith("/white-label") && !pathname.startsWith("/select");
  useEffect(() => {
    if (enabled) document.body.dataset.valueOffice = "allianz";
    else delete document.body.dataset.valueOffice;
    return () => { delete document.body.dataset.valueOffice; };
  }, [enabled]);
  return null;
}
