import type { BupaReportMetric, BupaReportSegment } from "./bupaGroupReport";

/** Note 2.2, printed p.91. These are NON-INSURANCE revenues, not business-unit total revenues. */
export const bupaNonInsuranceRevenue = [
  ["australia-insurance","Australia Health Insurance","bupa-apac",14,24],
  ["australia-health","Australia Health Services","bupa-apac",715,681],
  ["australia-aged-care","Australia Villages and Aged Care","bupa-apac",475,461],
  ["new-zealand-aged-care","New Zealand Villages and Aged Care","bupa-apac",162,164],
  ["hong-kong","Bupa Hong Kong","bupa-apac",234,236],
  ["sanitas-seguros","Sanitas Seguros","bupa-ela",19,18],
  ["sanitas-dental","Sanitas Dental","bupa-ela",168,151],
  ["sanitas-hospitales","Sanitas Hospitales","bupa-ela",63,144],
  ["sanitas-mayores","Sanitas Mayores","bupa-ela",182,167],
  ["lux-med","LUX MED","bupa-ela",1134,941],
  ["acibadem","Bupa Acıbadem Sigorta","bupa-ela",15,8],
  ["chile","Bupa Chile","bupa-ela",473,395],
  ["care-plus","Care Plus","bupa-ela",10,9],
  ["mexico","Bupa Mexico","bupa-ela",20,18],
  ["global-latin-america","Bupa Global Latin America","bupa-ela",18,1],
  ["uk-insurance","Bupa UK Insurance","bupa-bgiuk",36,29],
  ["uk-dental","Bupa Dental Care UK","bupa-bgiuk",516,513],
  ["uk-care","UK Care Services","bupa-bgiuk",516,498],
  ["uk-health","Bupa Health Services UK","bupa-bgiuk",268,223],
] as const;

/** Note 2(i), p.86, after inter-Market Unit allocations; all amounts GBP millions, AER. */
export const bupaRevenueBreakdown = [
  { key:"bupa-group", insurance:13102, priorInsurance:12233, nonInsurance:5052, priorNonInsurance:4691 },
  { key:"bupa-apac", insurance:4716, priorInsurance:4711, nonInsurance:1600, priorNonInsurance:1566 },
  { key:"bupa-ela", insurance:3914, priorInsurance:3575, nonInsurance:2102, priorNonInsurance:1852 },
  { key:"bupa-bgiuk", insurance:4420, priorInsurance:3888, nonInsurance:1336, priorNonInsurance:1263 },
];

/** Note 2(iv), p.88. Geographic scope is not interchangeable with a business unit. */
export const bupaGeographicRevenue = [
  ["Australia",4352,4369,1204,1166,2136,2026],
  ["Brazil",414,379,10,9,51,48],
  ["Chile",562,554,473,395,391,362],
  ["Hong Kong",437,408,234,236,234,269],
  ["India",628,461,0,0,511,578],
  ["New Zealand",0,0,162,164,923,879],
  ["Poland",0,0,1134,941,822,710],
  ["Spain",1924,1710,432,464,841,767],
  ["United Kingdom",3537,3208,1336,1263,3125,2912],
  ["Rest of the World",1248,1144,67,53,195,181],
].map(([name,insurance,priorInsurance,nonInsurance,priorNonInsurance,assets,priorAssets])=>({
  name:String(name),insurance:Number(insurance),priorInsurance:Number(priorInsurance),
  nonInsurance:Number(nonInsurance),priorNonInsurance:Number(priorNonInsurance),
  assets:Number(assets),priorAssets:Number(priorAssets),page:88,
}));

export function withBupaReportedRevenue(base: BupaReportSegment[]): BupaReportSegment[] {
  const segments=base.map(s=>({...s,metrics:[...s.metrics]}));
  for(const [key,name,parent,current,prior] of bupaNonInsuranceRevenue) {
    let segment=segments.find(s=>s.key===key);
    if(!segment) {segment={key,name,parent,description:`${name}, ${parent==="bupa-ela"?"Europe and Latin America":parent==="bupa-apac"?"Asia Pacific":"Bupa Global, India and UK"} business unit. Reported services are described in Note 2, p.85.`,metrics:[]};segments.push(segment)}
    segment.nonInsuranceRevenue=current;segment.priorNonInsuranceRevenue=prior;
    segment.nonInsuranceRevenuePage=91;
  }
  for(const row of bupaRevenueBreakdown) {
    const segment=segments.find(s=>s.key===row.key)!;
    segment.insuranceRevenue=row.insurance;segment.priorInsuranceRevenue=row.priorInsurance;
    segment.nonInsuranceRevenue=row.nonInsurance;segment.priorNonInsuranceRevenue=row.priorNonInsurance;
    segment.nonInsuranceRevenuePage=86;
  }
  // All units listed in Note 2 (p.85), even where a separate revenue amount is not disclosed.
  segments.push({key:"bupa-global",name:"Bupa Global",parent:"bupa-bgiuk",
    description:"International health insurance for individuals, small businesses and corporate customers. Revenue increased through higher average premiums; policy-administration technology investment reduced underlying profit. Source: pp.14,85.",metrics:[]});
  segments.push({key:"highway-to-health",name:"Highway to Health (Blue Cross Blue Shield Global Solutions)",parent:"bupa-bgiuk",
    description:"US associate, formerly GeoBlue. Listed within Bupa Global, India and UK in Note 2, p.85.",metrics:[]});
  return segments;
}

export function bupaSegmentMetrics(segment:BupaReportSegment):BupaReportMetric[] {
  const financial=(key:string,name:string,current:number|undefined,prior:number|undefined,page:number):BupaReportMetric[]=>
    current===undefined?[]:[{key,name,current,prior,page,unit:"GBP m"}];
  return [
    ...financial("revenue","Revenue",segment.revenue,segment.priorRevenue,86),
    ...financial("insurance-revenue","Insurance revenue",segment.insuranceRevenue,segment.priorInsuranceRevenue,86),
    ...financial("non-insurance-revenue","Non-insurance revenue",segment.nonInsuranceRevenue,segment.priorNonInsuranceRevenue,segment.nonInsuranceRevenuePage??91),
    ...financial("underlying-profit","Underlying profit (non-GAAP)",segment.profit,segment.priorProfit,87),
    ...segment.metrics,
  ];
}

/** Exact report values, stored in GBP millions, displayed without losing their scale. */
export function formatBupaReportedMoney(millions:number|undefined):string {
  if(millions===undefined||!Number.isFinite(millions)) return "—";
  const negative=millions<0?"−":"",value=Math.abs(millions);
  return `${negative}£${(value>=1000?value/1000:value).toLocaleString("en-GB",{maximumFractionDigits:3})}${value>=1000?"B":"M"}`;
}

export function bupaRevenueHeadline(segment:BupaReportSegment|undefined) {
  if(!segment) return null;
  if(segment.revenue!==undefined) return {label:"Revenue",current:segment.revenue,prior:segment.priorRevenue,page:86};
  if(segment.nonInsuranceRevenue!==undefined) return {label:"Non-insurance revenue",current:segment.nonInsuranceRevenue,prior:segment.priorNonInsuranceRevenue,page:segment.nonInsuranceRevenuePage??91};
  return null;
}
