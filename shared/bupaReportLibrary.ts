export interface BupaReportPage { pdfPage:number; printedPage:number|null; section:string; text:string }
export interface BupaReportLibrary {
  sourceHash:string; pageCount:number; sections:Record<string,number>; pages:BupaReportPage[];
}
export function searchBupaReport(library:BupaReportLibrary, query:string, section:string, page:number) {
  if(query.length>160 || !Number.isInteger(page) || page<0 || page>1000)
    throw new Error("Invalid report search.");
  if(section && !Object.hasOwn(library.sections,section)) throw new Error("Unknown report section.");
  const words=query.toLocaleLowerCase("en-GB").split(/\s+/).filter(Boolean);
  const matches=library.pages.filter(p=>(!section||p.section===section)
    && words.every(word=>p.text.toLocaleLowerCase("en-GB").includes(word)));
  const pageSize=4;
  return {sourceHash:library.sourceHash,pageCount:library.pageCount,sections:library.sections,
    total:matches.length,page,pageSize,pages:matches.slice(page*pageSize,(page+1)*pageSize)};
}
