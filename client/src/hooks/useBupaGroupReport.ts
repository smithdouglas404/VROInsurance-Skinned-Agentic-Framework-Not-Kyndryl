import { useQuery } from "@tanstack/react-query";
import { useCompanyConfig, useCompanyConfigResolved } from "@/lib/company-config-context";
import { tenantFetch } from "@/lib/queryClient";
import { BUPA_GROUP_ID, type BupaReportSegment, type bupaGroupGovernance, type bupaGroupRisks } from "@shared/bupaGroupReport";
import type { bupaGeographicRevenue } from "@shared/bupaGroupRevenue";

export interface BupaReportProfile {
  configId:string; period:string; source:string; documentUrl:string;
  segments:BupaReportSegment[]; governance:typeof bupaGroupGovernance; risks:typeof bupaGroupRisks;
  targets:Array<{name:string;value:string;year:number}>;
  geographicRevenue:typeof bupaGeographicRevenue;
  library?:{pageCount:number;sections:Record<string,number>;sourceHash:string};
}
export function useBupaGroupReport() {
  const {id}=useCompanyConfig(),resolved=useCompanyConfigResolved();
  return useQuery<BupaReportProfile>({
    queryKey:["/api/bupa-group/report",id], enabled:resolved&&id===BUPA_GROUP_ID,
    queryFn:async()=>{
      const response=await tenantFetch("/api/bupa-group/report",{headers:{"x-config-id":id}});
      if(!response.ok) throw new Error("Bupa Group annual-report details could not be loaded.");
      const data=await response.json();
      if(data.configId!==id) throw new Error("Report belongs to another company.");
      return data;
    },
  });
}
