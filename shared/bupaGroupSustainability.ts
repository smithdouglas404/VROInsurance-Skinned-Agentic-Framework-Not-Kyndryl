import type { ReportedSustainability } from "./sustainabilityReport";
import { BUPA_GROUP_ID } from "./bupaGroupReport";

/** Complete Group/UK emissions table, printed p.35. Scope 3 is explicitly categories 3 and 6 only. */
export const bupaEnvironmentalTable = [
  ["energy","Total energy usage","kWh",475776364,468560920,139048225,136809126],
  ["scope1","Scope 1 emissions","ktCO₂e",37.7,39.2,14.9,14.7],
  ["scope2-market","Scope 2 market-based emissions","ktCO₂e",8.2,12.4,1,0.8],
  ["scope2-location","Scope 2 location-based emissions","ktCO₂e",87.6,95.3,10.2,11.5],
  ["scope12-market","Scope 1 and 2 market-based emissions","ktCO₂e",45.9,51.6,15.9,15.5],
  ["scope12-location","Scope 1 and 2 location-based emissions","ktCO₂e",125.3,134.5,25.1,26.2],
  ["scope3-fuel","Scope 3 fuel- and energy-related activities (category 3)","ktCO₂e",27.9,26.9,6.3,6.2],
  ["scope3-travel","Scope 3 business travel (category 6)","ktCO₂e",17.8,20.5,4.9,5.7],
  ["scope3-selected","Selected Scope 3 emissions (categories 3 and 6)","ktCO₂e",45.7,47.4,11.2,11.9],
  ["reported-market","Reported market-based GHG emissions (selected Scope 3)","ktCO₂e",91.6,99,27.1,27.4],
  ["reported-location","Reported location-based GHG emissions (selected Scope 3)","ktCO₂e",171,181.9,36.3,38.1],
  ["renewable","Renewable electricity","%",96,94,96,96],
  ["energy-intensity","Energy intensity","kWh per customer",7.52,8.35,17.91,17.59],
  ["revenue-intensity-market","Revenue intensity, Scope 1 and 2 market-based","tCO₂e/£m revenue",2.53,3.05,3.10,3.30],
  ["revenue-intensity-location","Revenue intensity, Scope 1 and 2 location-based","tCO₂e/£m revenue",6.90,7.95,4.90,5.58],
] as const;

export function buildBupaSustainability(configId:string):ReportedSustainability|null {
  if(configId!==BUPA_GROUP_ID) return null;
  const document=`/api/bupa-group/report.pdf?tenant=${BUPA_GROUP_ID}`;
  const metrics:ReportedSustainability["metrics"]=bupaEnvironmentalTable.flatMap(([key,name,unit,group,priorGroup,uk,priorUK])=>
    [{label:"Bupa Group",key:"group",current:group,prior:priorGroup},{label:"UK operations subset",key:"uk",current:uk,prior:priorUK}].map(scope=>({
      id:`bupa-${scope.key}-${key}`,name,displayValue:`${scope.current.toLocaleString("en-GB")} ${unit}`,
      period:"FY2025",scope:scope.label,category:"Environment" as const,sourceUrl:`${document}#page=37`,
      sourceQuote:`Bupa Annual Report 2025, p.35: ${scope.label}, ${name}; 2025 ${scope.current}, 2024 ${scope.prior} ${unit}.`,
      qualifiers:[`FY2024: ${scope.prior.toLocaleString("en-GB")} ${unit}`,
        ...(key.includes("scope3")||key.startsWith("reported")?["Scope 3 covers categories 3 and 6, not all Scope 3 categories."]:[]),
        ...(scope.key==="uk"?["UK operations are a subset of Group, not an additional market unit."]:[])],
    })));
  metrics.push(
    {id:"bupa-scope12-reduction",name:"Scope 1 and 2 market-based emissions reduction",displayValue:"62%",period:"FY2025",scope:"Bupa Group",category:"Environment",sourceUrl:`${document}#page=37`,sourceQuote:"Scope 1 and 2 emissions down 62% compared with the 2019 baseline.",qualifiers:["2019 baseline","FY2025 target: at least 40% reduction","2030 validated target: at least 46.2% reduction"]},
    {id:"bupa-community",name:"Community investment",displayValue:"£14.2M",period:"FY2025",scope:"Bupa Group",category:"Community",sourceUrl:`${document}#page=24`,sourceQuote:"During the year we invested £14.2 million in our communities.",qualifiers:["Includes over £5.5M through Bupa Foundations"]},
    {id:"bupa-donations",name:"Employee donations enabled",displayValue:"£375K",period:"FY2025",scope:"Bupa Group",category:"Community",sourceUrl:`${document}#page=24`,sourceQuote:"We also enabled a further £375,000 in donations from Bupa employees.",qualifiers:[]},
  );
  return {companyName:"Bupa Group",reportingBasis:"Bupa Annual Report 2025, pp.22–23,35",
    scopeNotice:"Group figures and the UK operations subset are shown with their own scope.",
    freshnessNotice:"FY2025 results with FY2024 comparatives; targets retain their stated year and baseline.",metrics,unavailable:[]};
}
