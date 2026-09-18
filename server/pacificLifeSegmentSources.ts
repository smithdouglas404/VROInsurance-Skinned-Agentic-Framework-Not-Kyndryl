import type { ReStrategySource } from "@shared/reStrategyBrief";

const ANNUAL_REPORT_URL =
  "https://www.pacificlife.com/content/dam/paclife/crp/public/financials/2025_Annual_Report.pdf";

export type PacificLifeSegmentSourceRecord = {
  id: string;
  title: string;
  publicationDate: string;
  url: string;
  printedPage: number;
  /** Reviewed excerpt; may join adjacent labels or bullets and is not presented as a verbatim quotation. */
  reviewedExcerpt: string;
};

/**
 * Reviewed transcriptions from the business-segment pages of the official
 * annual report. Each segment has its own page; Reinsurance page 12 is not
 * used as evidence for the other four segments.
 */
export const PACIFIC_LIFE_SEGMENT_SOURCE_REGISTRY: readonly PacificLifeSegmentSourceRecord[] = [
  {
    id: "AR2025-P3-LIFE-SALES",
    title: "Pacific Life 2025 Annual Report",
    publicationDate: "2025",
    url: ANNUAL_REPORT_URL,
    printedPage: 3,
    reviewedExcerpt: "Finished number one in LIMRA rankings with $776 million in total sales.",
  },
  {
    id: "AR2025-P10-ANNUITY",
    title: "Pacific Life 2025 Annual Report",
    publicationDate: "2025",
    url: ANNUAL_REPORT_URL,
    printedPage: 10,
    reviewedExcerpt: "Top 10 ranked in total annuity sales; $16B annuity sales; achieved $2 billion in registered index-linked annuity sales during the first full year in market.",
  },
  {
    id: "AR2025-P10-RECURRING",
    title: "Pacific Life 2025 Annual Report",
    publicationDate: "2025",
    url: ANNUAL_REPORT_URL,
    printedPage: 10,
    reviewedExcerpt: "$1.2B recurring premium life insurance sales.",
  },
  {
    id: "AR2025-P11-PRT",
    title: "Pacific Life 2025 Annual Report",
    publicationDate: "2025",
    url: ANNUAL_REPORT_URL,
    printedPage: 11,
    reviewedExcerpt: "$3.2B pension risk transfer sales; a $1.2 billion transaction marked entry into the jumbo market.",
  },
  {
    id: "AR2025-P11-STABLE",
    title: "Pacific Life 2025 Annual Report",
    publicationDate: "2025",
    url: ANNUAL_REPORT_URL,
    printedPage: 11,
    reviewedExcerpt: "$4.5B stable value wrap new business; achieved record stable value wrap sales.",
  },
  {
    id: "AR2025-P11-SCALE",
    title: "Pacific Life 2025 Annual Report",
    publicationDate: "2025",
    url: ANNUAL_REPORT_URL,
    printedPage: 11,
    reviewedExcerpt: "$82B total assets under management and assets under wrap; provided retirement security to nearly half a million individuals across 1,200 plans.",
  },
  {
    id: "AR2025-P13-GROWTH",
    title: "Pacific Life 2025 Annual Report",
    publicationDate: "2025",
    url: ANNUAL_REPORT_URL,
    printedPage: 13,
    reviewedExcerpt: "10X annualized growth year over year.",
  },
  {
    id: "AR2025-P13-DIGITAL",
    title: "Pacific Life 2025 Annual Report",
    publicationDate: "2025",
    url: ANNUAL_REPORT_URL,
    printedPage: 13,
    reviewedExcerpt: "Delivered a fully integrated, nine-product benefits suite on a unified, 100 percent digital platform; 6.5M enrollment records processed.",
  },
  {
    id: "AR2025-P13-DISTRIBUTION",
    title: "Pacific Life 2025 Annual Report",
    publicationDate: "2025",
    url: ANNUAL_REPORT_URL,
    printedPage: 13,
    reviewedExcerpt: "85% repeat broker sales; 49 states with available products.",
  },
  {
    id: "AR2025-P14-ASSETS",
    title: "Pacific Life 2025 Annual Report",
    publicationDate: "2025",
    url: ANNUAL_REPORT_URL,
    printedPage: 14,
    reviewedExcerpt: "$186B total invested assets; $40B record new investments.",
  },
  {
    id: "AR2025-P14-QUALITY",
    title: "Pacific Life 2025 Annual Report",
    publicationDate: "2025",
    url: ANNUAL_REPORT_URL,
    printedPage: 14,
    reviewedExcerpt: "96% fixed-income holdings that are investment grade; 12% compounded annual asset growth over the past five years.",
  },
  {
    id: "AR2025-P14-HOUSING",
    title: "Pacific Life 2025 Annual Report",
    publicationDate: "2025",
    url: ANNUAL_REPORT_URL,
    printedPage: 14,
    reviewedExcerpt: "$22B investments that support U.S. housing markets.",
  },
] as const;

const sourceRecords = new Map(PACIFIC_LIFE_SEGMENT_SOURCE_REGISTRY.map((record) => [record.id, record]));

export function pacificLifeSegmentSource(id: string): ReStrategySource {
  const record = sourceRecords.get(id);
  if (!record) throw new Error(`Missing reviewed Pacific Life segment source: ${id}`);
  return {
    title: `${record.title} — p. ${record.printedPage}`,
    url: record.url,
    period: record.publicationDate,
  };
}