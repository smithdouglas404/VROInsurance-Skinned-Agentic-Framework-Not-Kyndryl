import { getActiveCurrencySymbol } from '../lib/utils';
import { motion } from 'framer-motion';
import { 
  AlertTriangle, TrendingUp, DollarSign, Sparkles, 
  ChevronRight, CheckCircle, Loader2, Mail, Calendar, Bell
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useSimulation } from '@/contexts/SimulationContext';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useToast } from '@/hooks/use-toast';
import { executeAction, ActionType } from '@/lib/agentActionEngine';
import { AgentType as AgentTypeFromHub } from '@/lib/dataHub';
import { routeToCommandCenter, AgentAction } from '@/lib/commandCenterBridge';
import { useCompanyConfig } from '../lib/company-config-context';
import { actionIdsAttr } from '@/lib/aiopsActionIds';
import { Card as EmptyCard, CardContent as EmptyCardContent } from '@/components/ui/card';
import { tenantFetch } from '@/lib/queryClient';

function cs() { return getActiveCurrencySymbol(); }


interface NotificationOption {
  label: string;
  recipient: string;
  type: 'alert' | 'email' | 'meeting' | 'escalation';
  icon: string;
}

interface Recommendation {
  id: string;
  title: string;
  confidence: number;
  description: string;
  actionLabel: string;
  type: 'risk' | 'opportunity' | 'savings';
  impact?: string;
  actionType: 'mitigate' | 'accelerate' | 'investigate' | 'escalate';
  prediction: string;
  actionNarrative: string;
  notificationOptions: NotificationOption[];
}

type DataMode = 'VRO' | 'PMO';
type AgentType = 'integrated-management' | 'tmo' | 'finops' | 'governance' | 'okr' | 'planning' | 'ocm';

const vroRecommendations: Recommendation[] = [
  {
    id: '1',
    title: 'Combined Ratio Optimization — Auto/Health/P&C',
    confidence: 93,
    description: `Non-Life combined ratio at 94.2% across the ${cs()}2.8bn Ramos Generales portfolio. Auto loss ratio trending at 56% vs ≤55% target, while Health (UniSalute) medical loss ratio at 82% needs attention.`,
    actionLabel: 'Launch Underwriting Review',
    type: 'savings',
    impact: '≤93% FY26 CoR target',
    actionType: 'accelerate',
    prediction: `At 94.2% CoR, the Ramos Generales portfolio is 1.2pp above target. Auto at 56% loss ratio (vs ≤55% target) and Property/Fire at 58% are the primary pressure points. RC Auto profitability stable but volume-dependent.`,
    actionNarrative: `Accelerate underwriting review across Auto (${cs()}680m portfolio) and Property/Fire (${cs()}420m). Tighten pricing on high-frequency Auto segments. Deploy predictive analytics for SME (Pyme) risk selection to reduce loss ratio by 2-3pp.`,
    notificationOptions: [
      { label: 'Send to Direttore Sottoscrizione', recipient: 'Direttore Sottoscrizione', type: 'alert', icon: 'bell' },
      { label: 'Email Comitato Tecnico', recipient: 'Comitato Tecnico Assicurativo', type: 'email', icon: 'mail' },
      { label: 'Schedule Pricing Review', recipient: 'Team Pricing & Riserve', type: 'meeting', icon: 'calendar' }
    ]
  },
  {
    id: '2',
    title: 'Unipol Gruppo Bancassurance via Bank & Wallet',
    confidence: 91,
    description: `Embedded insurance distribution through Satispay (15M+ users) and BPER Banca branch network reaching only 8% penetration. "Welfare Italia" micro-insurance already reached 3M+ people — structural upside remains.`,
    actionLabel: 'Activate Satispay Integration',
    type: 'opportunity',
    impact: `${cs()}450m embedded insurance target`,
    actionType: 'accelerate',
    prediction: `Bank & Wallet embedded insurance at 8% penetration of eligible users. With Satispay's 15M+ active users, each 1% penetration uplift represents ~${cs()}30m in micro-premium volume. "Welfare Italia" products from ${cs()}1 create massive addressable market.`,
    actionNarrative: `Accelerate Satispay embedded insurance integration — launch 3 new micro-products (daily travel, device protection, micro-life) by Q2 2026. Train 400 BPER Banca branch advisors on UnipolSai product cross-sell. Target 12% Satispay penetration by year-end.`,
    notificationOptions: [
      { label: 'Send to Direttore Canali Digitali', recipient: 'Direttore Canali Digitali', type: 'alert', icon: 'bell' },
      { label: 'Email Equipo BPER-UnipolSai', recipient: 'Team Alleanza BPER-UnipolSai', type: 'email', icon: 'mail' },
      { label: 'Schedule Channel Review', recipient: 'Comitato Distribuzione', type: 'meeting', icon: 'calendar' }
    ]
  },
  {
    id: '3',
    title: 'Investment Portfolio Yield Optimization',
    confidence: 88,
    description: `Investment portfolio yield at 6.5% with solvency ratio at 1.52x (vs 1.4-1.6x internal target). Duration management opportunity in Italian sovereign bonds and infrastructure credits.`,
    actionLabel: 'Review Asset Allocation',
    type: 'savings',
    impact: `+${cs()}35m/year incremental yield`,
    actionType: 'investigate',
    prediction: `Portfolio yield at 6.5% with 1.52x solvency ratio providing adequate buffer above IVASS minimum. Italian sovereign allocation at 32% could be partially rebalanced to infrastructure debt and private credit at 7.5%+ yields.`,
    actionNarrative: `Review ${cs()}200m reallocation from low-yield sovereigns to infrastructure debt (roads, ports, mining infrastructure). Evaluate green bond opportunities aligned with Unipol Gruppo 2025-2030 sustainability strategy. Expected incremental yield: +${cs()}35m/year.`,
    notificationOptions: [
      { label: 'Send to Direttore Investimenti', recipient: 'Direttore Investimenti', type: 'alert', icon: 'bell' },
      { label: 'Email Comitato Investimenti', recipient: 'Comitato Investimenti', type: 'email', icon: 'mail' },
      { label: 'Schedule Portfolio Review', recipient: 'Team Gestione Portafoglio', type: 'meeting', icon: 'calendar' }
    ]
  },
  {
    id: '4',
    title: '"Welfare Italia" Micro-Insurance Growth',
    confidence: 90,
    description: `Micro-insurance reaching 3M+ people through Satispay ecosystem with products from ${cs()}1. Penetration in regions outside Milano at only 12% — massive underserved market of 18M+ Italians.`,
    actionLabel: 'Expand Regional Coverage',
    type: 'opportunity',
    impact: '5M people target by 2027',
    actionType: 'accelerate',
    prediction: `"Welfare Italia" at 3M+ beneficiaries growing 35% YoY. Regional penetration at 12% vs 22% in Milano. Each 1% regional uplift adds ~180K new insured lives. Satispay's expanding rural footprint enables low-cost distribution.`,
    actionNarrative: `Expand "Welfare Italia" to 8 additional regions via Satispay agent network. Launch simplified health micro-product for farmers. Partner with BPER Banca for bundled credit-life micro-insurance. Target 5M people reached by 2027.`,
    notificationOptions: [
      { label: 'Notify Direttore Inclusione', recipient: 'Direttore Inclusione Finanziaria', type: 'alert', icon: 'bell' },
      { label: 'Email Team Satispay Insurance', recipient: 'Team Satispay Insurance', type: 'email', icon: 'mail' },
      { label: 'Schedule Expansion Planning', recipient: 'Comitato Strategia', type: 'meeting', icon: 'calendar' }
    ]
  }
];

const tmoRecommendations: Recommendation[] = [
  {
    id: '1',
    title: 'Digital Claims Acceleration — Auto FNOL',
    confidence: 92,
    description: `50% of minor auto claims already declared in <5 minutes via digital FNOL. Average claims cycle at 22 days — opportunity to push sub-15-day settlement for 70% of Auto portfolio (${cs()}680m).`,
    actionLabel: 'Deploy AI Damage Assessment',
    type: 'opportunity',
    impact: '15-day settlement target',
    actionType: 'accelerate',
    prediction: '50% digital FNOL for minor auto claims already achieved. Extending AI photo assessment to medium-severity claims could push digital coverage to 70%. Average cycle reduction from 22 to 15 days would free adjuster capacity by 30%.',
    actionNarrative: 'Deploy AI photo damage assessment for medium-severity auto claims (currently limited to minor). Integrate with IVASS-compliant automated payout workflow. Target 70% digital FNOL coverage and 15-day average settlement by Q3 2026.',
    notificationOptions: [
      { label: 'Send to Direttore Sinistri', recipient: 'Direttore Sinistri', type: 'alert', icon: 'bell' },
      { label: 'Email Comitato Operazioni', recipient: 'Comitato Operazioni Sinistri', type: 'email', icon: 'mail' },
      { label: 'Schedule Sprint Review', recipient: 'Team Sinistri Digitali', type: 'meeting', icon: 'calendar' }
    ]
  },
  {
    id: '2',
    title: 'Telemedicine & Virtual Health Scaling',
    confidence: 89,
    description: `UniSalute telemedicine consultations growing 28% YoY, but only 15% of routine consultations are virtual. Oncology network and EPS coverage for 420K+ new members demand capacity scaling.`,
    actionLabel: 'Scale Telemedicine Platform',
    type: 'savings',
    impact: `${cs()}12m/year operational savings`,
    actionType: 'accelerate',
    prediction: `Telemedicine at 15% of routine consultations vs 30% target. Each 5% shift to virtual reduces per-consultation cost by ${cs()}45. With 420K new Salud members in 2024, physical network capacity under pressure — virtual scaling is critical.`,
    actionNarrative: `Scale telemedicine platform to handle 30% of routine consultations by Q4 2026. Integrate oncology screening triage via telehealth. Deploy AI symptom checker to route 40% of inquiries before physician consultation. Expected savings: ${cs()}12m/year.`,
    notificationOptions: [
      { label: 'Notify Direttore Salute Digitale', recipient: 'Direttore Salute Digitale', type: 'alert', icon: 'bell' },
      { label: 'Email Team Telemedicina', recipient: 'Team Telemedicina', type: 'email', icon: 'mail' },
      { label: 'Schedule Capacity Review', recipient: 'Comitato Salute', type: 'meeting', icon: 'calendar' }
    ]
  },
  {
    id: '3',
    title: 'RC Auto Operational Efficiency',
    confidence: 86,
    description: `RC Auto (mandatory traffic insurance) processing 850K+ policies with high administrative cost ratio of 28%. Digital issuance at 40% — below 65% target for this standardized product.`,
    actionLabel: 'Automate RC Auto Workflow',
    type: 'savings',
    impact: '65% digital issuance target',
    actionType: 'accelerate',
    prediction: 'RC Auto digital issuance at 40% vs 65% target. Administrative cost ratio at 28% — 8pp above benchmark for a standardized mandatory product. Full automation could reduce cost ratio to 18%, improving margins by 10pp.',
    actionNarrative: `Automate end-to-end RC Auto issuance and renewal workflow via Satispay and bancassurance channels. Deploy straight-through processing for renewals (currently 60% of RC Auto volume). Target 65% digital issuance and ${cs()}8m cost reduction by H2 2026.`,
    notificationOptions: [
      { label: 'Send to Direttore Operazioni', recipient: 'Direttore Operazioni', type: 'alert', icon: 'bell' },
      { label: 'Email Equipo RC Auto', recipient: 'Team Operazioni RC Auto', type: 'email', icon: 'mail' },
      { label: 'Schedule Automation Review', recipient: 'Comitato Trasformazione Digitale', type: 'meeting', icon: 'calendar' }
    ]
  }
];

const finopsRecommendations: Recommendation[] = [
  {
    id: '1',
    title: 'IVASS Solvency Capital Optimization',
    confidence: 94,
    description: `Solvency ratio at 1.52x vs IVASS minimum requirement. Internal target range of 1.4-1.6x indicates ${cs()}180m of capital that could be optimized through portfolio rebalancing without breaching thresholds.`,
    actionLabel: 'Model Capital Reallocation',
    type: 'savings',
    impact: `+${cs()}28m/year from reallocation`,
    actionType: 'accelerate',
    prediction: `Solvency ratio at 1.52x — comfortable above IVASS minimum and within internal 1.4-1.6x target range. ${cs()}180m redeployable from low-yield Italian sovereigns to infrastructure debt and private credit without breaching IVASS thresholds.`,
    actionNarrative: `Model reallocation of ${cs()}180m from sovereign bonds (32% of portfolio at ~4.8%) to infrastructure credits (mining, ports, roads at 7.5%+). Align with Unipol Gruppo sustainable finance mandate. Expected incremental yield: +${cs()}28m/year.`,
    notificationOptions: [
      { label: 'Send to Direttore Finanziario', recipient: 'Direttore Finanziario', type: 'alert', icon: 'bell' },
      { label: 'Email Comitato Capitale', recipient: 'Comitato Gestione Capitale', type: 'email', icon: 'mail' },
      { label: 'Schedule IVASS Review', recipient: 'Team Conformità IVASS', type: 'meeting', icon: 'calendar' }
    ]
  },
  {
    id: '2',
    title: 'Reinsurance — Seismic/El Niño Exposure',
    confidence: 88,
    description: `Catastrophe exposure concentrated in seismic and El Niño flood risk — ${cs()}350m aggregate cat exposure. Treaty renewal facing +10-15% hardening on LatAm catastrophe excess-of-loss.`,
    actionLabel: 'Evaluate Cat Bond Alternatives',
    type: 'risk',
    impact: `${cs()}350m cat exposure review`,
    actionType: 'investigate',
    prediction: `Seismic risk (Milano, Roma corridors) and El Niño flood exposure represent ${cs()}350m aggregate cat exposure. Reinsurance treaty renewal facing +10-15% market hardening. Italy's seismic history demands robust catastrophe program.`,
    actionNarrative: `Evaluate catastrophe bond (cat bond) as alternative to traditional reinsurance for ${cs()}150m of seismic exposure. Review El Niño flood aggregate deductible structure. Model parametric triggers for faster claims settlement post-earthquake.`,
    notificationOptions: [
      { label: 'Notify Direttore Riassicurazione', recipient: 'Direttore Riassicurazione', type: 'alert', icon: 'bell' },
      { label: 'Email Comitato Rischi', recipient: 'Comitato Rischi', type: 'email', icon: 'mail' },
      { label: 'Schedule Treaty Review', recipient: 'Team Riassicurazione', type: 'meeting', icon: 'calendar' }
    ]
  },
  {
    id: '3',
    title: 'Capital Management & Debt Optimization',
    confidence: 89,
    description: `${cs()}570m subordinated debt across Second Bond Program (USD 150M cap) at 6.0% avg cost. Series 1A tranche maturing Nov 2026 — refinancing at current Italian spreads would save ~35bps for a ~${cs()}6.85bn revenue insurer.`,
    actionLabel: 'Prepare Refinancing Strategy',
    type: 'savings',
    impact: `${cs()}5m/year savings`,
    actionType: 'accelerate',
    prediction: `${cs()}570m subordinated debt outstanding at 6.0% avg cost (Second Subordinated Bond Program rated AA-.it). Series 1A tranche maturing Nov 2026 at 6.97% — refinancing at current spreads would save ~35bps. Unipol Gruppo group credit rating supports favorable terms.`,
    actionNarrative: `Prepare Series 1A refinancing strategy for H2 2026 leveraging Unipol Gruppo group rating. Evaluate green/sustainable bond format aligned with Unipol Gruppo 2025-2030 sustainability strategy to attract ESG investors at tighter spread.`,
    notificationOptions: [
      { label: 'Send to Tesoriere', recipient: 'Tesoriere Corporate', type: 'alert', icon: 'bell' },
      { label: 'Email Comitato Finanziario', recipient: 'Comitato Finanziario', type: 'email', icon: 'mail' },
      { label: 'Schedule Rating Review', recipient: 'Investor Relations', type: 'meeting', icon: 'calendar' }
    ]
  }
];

const governanceRecommendations: Recommendation[] = [
  {
    id: '1',
    title: 'IVASS Regulatory Compliance & Examination Readiness',
    confidence: 91,
    description: 'IVASS (Istituto per la Vigilanza sulle Assicurazioni) on-site examination expected Q2 2026. Cybersecurity resolution compliance at 82% — 3 critical gaps in data protection and incident response protocols.',
    actionLabel: 'Engage IVASS Gap Assessment',
    type: 'risk',
    impact: 'Supervisory measures risk',
    actionType: 'escalate',
    prediction: 'IVASS on-site examination expected Q2 2026. Cybersecurity compliance at 82% with 3 critical gaps. Recent RC Auto data incident (0.5% database affected) heightens regulatory scrutiny. Non-compliance risk: potential sanctions and corrective action plan.',
    actionNarrative: 'Engage external auditor for IVASS examination readiness assessment within 3 weeks. Close 3 cybersecurity gaps (incident response, data encryption, vendor risk). Prepare remediation evidence for RC Auto data incident. Brief Comitato Rischi on regulatory exposure.',
    notificationOptions: [
      { label: 'Escalate to Direttore Compliance', recipient: 'Direttore Compliance', type: 'escalation', icon: 'alert-triangle' },
      { label: 'Email Asuntos Regulatorios', recipient: 'Team Affari Regolatori', type: 'email', icon: 'mail' },
      { label: 'Notify Liaison IVASS', recipient: 'Liaison Officer IVASS', type: 'alert', icon: 'bell' }
    ]
  },
  {
    id: '2',
    title: 'IFRS 17 Implementation — Life/Annuities Portfolio',
    confidence: 89,
    description: `IFRS 17 transition for Life/Annuities portfolio (UnipolSai is #1 in annuities). CSM calculation methodology for Rendite Vitalizie requires IVASS alignment and Consiglio di Amministrazione attestation.`,
    actionLabel: 'Pre-prepare FY25 Package',
    type: 'risk',
    impact: 'Consiglio di Amministrazione attestation required',
    actionType: 'mitigate',
    prediction: `IFRS 17 CSM calculation for Rendite Vitalizie (annuities) — UnipolSai's market-leading position makes this the largest Life reserve portfolio requiring transition. IVASS and SMV disclosure requirements increasing for FY25. Actuarial assumption changes need Consiglio di Amministrazione attestation.`,
    actionNarrative: 'Pre-prepare FY25 IFRS 17 disclosure package for Life/Annuities. Review CSM sensitivity for Italian interest rate and longevity assumptions. Coordinate with IVASS and SMV on transition timeline. Update actuarial governance for quarterly CSM sign-off by Comité Actuarial.',
    notificationOptions: [
      { label: 'Send to Capo Attuario', recipient: 'Capo Attuario', type: 'alert', icon: 'bell' },
      { label: 'Email Comitato Audit', recipient: 'Comitato Audit', type: 'email', icon: 'mail' },
      { label: 'Schedule Consiglio di Amministrazione Briefing', recipient: 'Consiglio di Amministrazione', type: 'meeting', icon: 'calendar' }
    ]
  },
  {
    id: '3',
    title: 'ESG/Sustainability Reporting — Unipol Gruppo Strategy',
    confidence: 86,
    description: `Unipol Gruppo 2025-2030 sustainability strategy requires enhanced ESG reporting. Financed emissions at ~329K tCO2e need reduction pathway. GRI/SASB alignment and 10+ years of sustainability reporting history to build on.`,
    actionLabel: 'Commission ESG Readiness Review',
    type: 'risk',
    impact: '329K tCO2e emissions pathway',
    actionType: 'investigate',
    prediction: `Unipol Gruppo 2025-2030 sustainability strategy mandates enhanced ESG metrics for all subsidiaries. UnipolSai's financed emissions at ~329K tCO2e (Scope 1+2) require reduction pathway. GRI/SASB-aligned reporting needs TCFD climate risk integration for investment and underwriting portfolios.`,
    actionNarrative: `Commission ESG readiness review aligned with Unipol Gruppo sustainability targets. Map investment portfolio to climate risk scenarios (seismic, El Niño, water stress in Alpine regions). Develop financed emissions reduction roadmap from 329K tCO2e baseline. Prepare for board-level sustainability committee reporting.`,
    notificationOptions: [
      { label: 'Notify Direttore Sostenibilità', recipient: 'Direttore Sostenibilità', type: 'alert', icon: 'bell' },
      { label: 'Email Comitato Rischi', recipient: 'Comitato Rischi del Consiglio di Amministrazione', type: 'email', icon: 'mail' },
      { label: 'Schedule ESG Workshop', recipient: 'Comitato Sostenibilità Unipol Gruppo', type: 'meeting', icon: 'calendar' }
    ]
  }
];

const okrRecommendations: Recommendation[] = [
  {
    id: '1',
    title: 'Auto Loss Ratio vs ≤55% Target',
    confidence: 91,
    description: 'Auto loss ratio at 56% — 1pp above ≤55% target. Digital FNOL (50% minor claims in <5 min) improving claims efficiency, but frequency in Milano metro remains elevated.',
    actionLabel: 'Set Stretch Target',
    type: 'opportunity',
    impact: '54% stretch target 2026',
    actionType: 'accelerate',
    prediction: 'Auto loss ratio at 56% vs ≤55% target — nearly on track. Digital FNOL driving claims efficiency gains. Milano metro frequency elevated but pricing adjustments taking effect. Regional loss ratio already at 52%.',
    actionNarrative: 'Set stretch target of 54% Auto loss ratio for 2026. Cascade to regional teams with sub-KRs: Milano 55%, Roma 52%, Napoli 53%. Link 20% of underwriting bonus to loss ratio KR. Deploy telematics pricing for young driver segment.',
    notificationOptions: [
      { label: 'Send to Direttore Sottoscrizione', recipient: 'Direttore Sottoscrizione Auto', type: 'alert', icon: 'bell' },
      { label: 'Email Direttori Regionali', recipient: 'Direttori Regionali Sottoscrizione', type: 'email', icon: 'mail' },
      { label: 'Schedule OKR Cascade Workshop', recipient: 'Comitato OKR', type: 'meeting', icon: 'calendar' }
    ]
  },
  {
    id: '2',
    title: 'Health Segment Growth — 420K New Members',
    confidence: 93,
    description: `UniSalute added 420K new insured members in 2024, growing at 18% YoY. Oncology network and telemedicine expansion driving structural growth. NPS improvement of +10 points targeted.`,
    actionLabel: 'Uplift 2026 KR',
    type: 'opportunity',
    impact: '500K new members 2026 target',
    actionType: 'accelerate',
    prediction: `Salud at 420K new members in 2024, exceeding 350K target by 20%. Oncology screening rate at 35% — below 50% target. Telemedicine at 15% of consultations vs 30% KR. Corporate health schemes growing 22% YoY.`,
    actionNarrative: `Uplift 2026 KR from 400K to 500K new Salud members. Add new KR: Oncology screening rate to 50% by Q4 2026. Align telemedicine KR with digital transformation OKR — target 30% virtual consultations. NPS improvement KR: +10 points in Health.`,
    notificationOptions: [
      { label: 'Notify Direttore Salute', recipient: 'Direttore UniSalute', type: 'alert', icon: 'bell' },
      { label: 'Email Comitato OKR', recipient: 'Comitato OKR', type: 'email', icon: 'mail' },
      { label: 'Schedule KR Review', recipient: 'Team Salute', type: 'meeting', icon: 'calendar' }
    ]
  },
  {
    id: '3',
    title: 'Life/Investment-Linked Product Penetration',
    confidence: 87,
    description: `Individual Life grew +58.6% in 2024 driven by investment-linked products. Credit Life (Desgravamen) +27% from higher consumer credit penetration. Bancassurance via BPER Banca remains the key distribution lever.`,
    actionLabel: 'Set Investment-Linked KR',
    type: 'opportunity',
    impact: '+40% investment-linked growth target',
    actionType: 'accelerate',
    prediction: `Individual Life at +58.6% growth, significantly ahead of 25% target. Investment-linked products are the primary driver — Italian middle class increasingly seeking private savings vehicles. bancassurance channel delivering 65% of new Life sales.`,
    actionNarrative: `Set Q1 2026 KR: Investment-linked products to reach 20% of Life premiums (from 14%). Cascade bancassurance KR: BPER Banca Life sales to grow 30% in FY26. Launch digital Life quote-and-bind via Satispay for micro-life products. Train 200 bancassurance advisors on investment-linked suite.`,
    notificationOptions: [
      { label: 'Send to Direttore Vita', recipient: 'Direttore Vita', type: 'alert', icon: 'bell' },
      { label: 'Email Direttore Distribuzione', recipient: 'Direttore Distribuzione', type: 'email', icon: 'mail' },
      { label: 'Schedule Product Strategy Meeting', recipient: 'Team Prodotto Vita', type: 'meeting', icon: 'calendar' }
    ]
  }
];

const planningRecommendations: Recommendation[] = [
  {
    id: '1',
    title: 'Digital Transformation Talent Build-Out',
    confidence: 88,
    description: 'Strategic target of 70% AI-assisted transactions by 2027 requires significant digital talent scaling. Current AI/data team at ~80 FTEs — need 150+ net additions in competitive Italian tech market.',
    actionLabel: 'Launch Digital Academy',
    type: 'risk',
    impact: '150+ digital hires by 2027',
    actionType: 'escalate',
    prediction: '70% AI-assisted transactions target by 2027 requires ~230 AI/data professionals. Current headcount ~80. Requires 150+ net additions over 24 months — challenging given Milano tech market competition from fintechs and banks.',
    actionNarrative: 'Launch UnipolSai Digital Academy with 3 Italian university partnerships (PUCP, UNI, Universidad de Milano). Offer 30 graduate scholarships with 3-year employment commitment. Leverage Unipol Gruppo group tech talent pipeline. Target 50 hires by Q2 2026.',
    notificationOptions: [
      { label: 'Notify Direttore Risorse Umane', recipient: 'Direttore de Recursos Humanos', type: 'alert', icon: 'bell' },
      { label: 'Email Adquisición de Talento', recipient: 'Team Talent Acquisition', type: 'email', icon: 'mail' },
      { label: 'Schedule University Partnerships', recipient: 'Relazioni Universitarie', type: 'meeting', icon: 'calendar' }
    ]
  },
  {
    id: '2',
    title: 'Actuarial Model Modernization — IFRS 17',
    confidence: 90,
    description: `IFRS 17 requires sophisticated actuarial models for Life reserves (UnipolSai is #1 in annuities). Current model run times averaging 3.5 hours limit scenario analysis for IVASS and SMV reporting.`,
    actionLabel: 'Procure Cloud Platform',
    type: 'opportunity',
    impact: '3.5hr → 25min model runs',
    actionType: 'accelerate',
    prediction: `IFRS 17 transition demands faster actuarial modeling for Rendite Vitalizie (annuities) and Life reserves. Current team of ~45 actuaries with model run times of 3.5 hours limiting scenario analysis. IVASS requires quarterly solvency reporting with increasing granularity.`,
    actionNarrative: `Procure cloud-based actuarial platform to reduce model run time from 3.5 hours to 25 minutes. Enable daily CSM monitoring for Life/Annuities (currently monthly). Budget ${cs()}5m for 18-month modernization. Align with Unipol Gruppo group IT infrastructure.`,
    notificationOptions: [
      { label: 'Send to Capo Attuario', recipient: 'Capo Attuario', type: 'alert', icon: 'bell' },
      { label: 'Email Comitato Architettura IT', recipient: 'Comitato Architettura IT', type: 'email', icon: 'mail' },
      { label: 'Schedule RFP Kickoff', recipient: 'Team Acquisti', type: 'meeting', icon: 'calendar' }
    ]
  },
  {
    id: '3',
    title: 'Bank & Wallet Embedded Insurance Channel Expansion',
    confidence: 85,
    description: `BPER Banca service network (8,300+ touchpoints including 300+ branches) and Satispay (15M+ users) represent massive embedded insurance distribution opportunity. Current insurance penetration at 8% — well below 20% potential.`,
    actionLabel: 'Deploy Embedded Insurance Roadmap',
    type: 'opportunity',
    impact: '20% Satispay penetration target',
    actionType: 'accelerate',
    prediction: `Bank & Wallet embedded insurance at 8% penetration. Each 1% uplift = ~${cs()}30m in premium volume. "Welfare Italia" products from ${cs()}1 create frictionless digital distribution. BPER Banca branch advisors need insurance product training — current certification at 35%.`,
    actionNarrative: `Deploy 18-month embedded insurance roadmap: Phase 1 (Q1-Q2 2026) — 5 new digital wallet micro-products. Phase 2 (Q3-Q4 2026) — BPER Banca branch insurance kiosks in top 200 locations. Budget ${cs()}8m for platform integration and advisor training. Target 15% penetration by year-end.`,
    notificationOptions: [
      { label: 'Notify Direttore Canali', recipient: 'Direttore Canali Digitali', type: 'alert', icon: 'bell' },
      { label: 'Email Equipo BPER Banca Alianza', recipient: 'Team Alleanza BPER', type: 'email', icon: 'mail' },
      { label: 'Schedule Roadmap Kickoff', recipient: 'Comitato Trasformazione Digitale', type: 'meeting', icon: 'calendar' }
    ]
  }
];

const ocmRecommendations: Recommendation[] = [
  {
    id: '1',
    title: 'Bancassurance Branch Insurance Sales Training & Adoption',
    confidence: 87,
    description: 'BPER Banca branch network integration affecting 5,000+ branch staff selling UnipolSai products. Insurance certification completion at 35% — below 70% Q2 2026 target. Product knowledge scores averaging 58/100.',
    actionLabel: 'Activate Training Bootcamp',
    type: 'risk',
    impact: '35% vs 70% training target',
    actionType: 'escalate',
    prediction: 'BPER Banca branch insurance integration affecting 5,000+ branch advisors selling UnipolSai products. Training completion at 35% — below 70% Q2 2026 target. Product knowledge scores averaging 58/100. Insurance cross-sell rate at only 3% of banking interactions.',
    actionNarrative: 'Activate intensive 2-week insurance training bootcamp for 800 bancassurance advisors in Q1 2026. Deploy Unipol Gruppo digital learning platform with UnipolSai product certification. Pair top 150 BPER Banca performers with UnipolSai underwriting mentors. Set 8% cross-sell target.',
    notificationOptions: [
      { label: 'Send to Direttore Distribuzione', recipient: 'Direttore Distribuzione', type: 'alert', icon: 'bell' },
      { label: 'Email Direttore Formazione BPER Banca', recipient: 'Direttore Formazione BPER Banca', type: 'email', icon: 'mail' },
      { label: 'Schedule Joint Steering', recipient: 'Comitato Direttivo BPER-UnipolSai', type: 'meeting', icon: 'calendar' }
    ]
  },
  {
    id: '2',
    title: 'Digital FNOL Adoption — Broker Resistance',
    confidence: 83,
    description: 'Digital FNOL adoption at 50% for minor claims but only 20% for broker-submitted claims. Traditional broker resistance driven by perceived disintermediation — 32% of brokers concerned about reduced role.',
    actionLabel: 'Launch Broker Champion Program',
    type: 'risk',
    impact: '20% vs 50% broker adoption gap',
    actionType: 'mitigate',
    prediction: 'Digital FNOL at 50% for direct customers but only 20% for broker channel. Traditional brokers resist digital intake — survey shows 32% concerned about reduced claims advisory role. Broker channel represents 45% of P&C premiums.',
    actionNarrative: 'Reframe digital FNOL as broker empowerment tool — demonstrate how digital intake frees 5 hours/week for client advisory and retention. Launch broker champion program with 30 early adopters in Milano. Provide broker portal with real-time claims tracking dashboard.',
    notificationOptions: [
      { label: 'Notify Responsabile Change Management', recipient: 'Responsabile Change Management', type: 'alert', icon: 'bell' },
      { label: 'Email Consiglio Brokers', recipient: 'Consiglio Brokers', type: 'email', icon: 'mail' },
      { label: 'Schedule Roadshow Planning', recipient: 'Team Comunicazione Change', type: 'meeting', icon: 'calendar' }
    ]
  },
  {
    id: '3',
    title: '"Welfare Italia" Distribution Change Management',
    confidence: 85,
    description: `"Welfare Italia" micro-insurance expansion via Satispay ecosystem requires change management for 2,000+ Satispay agents transitioning from payments-only to insurance distribution across 8 regions.`,
    actionLabel: 'Deploy Readiness Assessment',
    type: 'risk',
    impact: '2,000+ agent workflow redesign',
    actionType: 'investigate',
    prediction: '"Welfare Italia" expansion requires Satispay agents in regions to understand and sell micro-insurance products. Current product knowledge at basic level — agents trained only on payment services. Cultural shift needed from transactional to advisory interactions.',
    actionNarrative: 'Deploy change readiness assessment across 8 target regions. Identify 16 change champions (2 per province) from top-performing Satispay agents. Launch simplified insurance product training via mobile learning app. Create incentive structure linking micro-insurance sales to Satispay agent commissions.',
    notificationOptions: [
      { label: 'Send to Direttore Satispay Insurance', recipient: 'Direttore Satispay Insurance', type: 'alert', icon: 'bell' },
      { label: 'Email Direttori Regionali', recipient: 'Direttori Regionali Satispay', type: 'email', icon: 'mail' },
      { label: 'Schedule Readiness Assessment', recipient: 'Team Operazioni Satispay', type: 'meeting', icon: 'calendar' }
    ]
  }
];

const typeConfig = {
  risk: {
    icon: AlertTriangle,
    color: 'text-amber-600',
    bgColor: 'bg-amber-50',
    borderColor: 'border-amber-200'
  },
  opportunity: {
    icon: TrendingUp,
    color: 'text-green-600',
    bgColor: 'bg-green-50',
    borderColor: 'border-green-200'
  },
  savings: {
    icon: DollarSign,
    color: 'text-blue-600',
    bgColor: 'bg-blue-50',
    borderColor: 'border-blue-200'
  }
};

const actionMessages: Record<string, { title: string; description: string }> = {
  'Launch Underwriting Review': { title: 'Underwriting Review Initiated', description: 'Auto and Property/Fire underwriting review launched across Ramos Generales portfolio. Predictive analytics deployment for SME risk selection underway.' },
  'Activate Satispay Integration': { title: 'Satispay Integration Activated', description: 'Embedded insurance integration with Satispay accelerated. 3 new micro-products and bancassurance advisor training program initiated.' },
  'Review Asset Allocation': { title: 'Asset Allocation Review Started', description: 'Italian sovereign rebalancing analysis in progress. Infrastructure debt and green bond evaluation initiated.' },
  'Expand Regional Coverage': { title: 'Regional Expansion Launched', description: '"Welfare Italia" expansion to 8 additional regions via Satispay agent network initiated.' },
  'Deploy AI Damage Assessment': { title: 'AI Damage Assessment Deployed', description: 'AI photo damage assessment extended to medium-severity auto claims. IVASS-compliant automated payout workflow integration underway.' },
  'Scale Telemedicine Platform': { title: 'Telemedicine Scaling Initiated', description: 'Telemedicine platform scaling to 30% of routine consultations. AI symptom checker deployment planned.' },
  'Automate RC Auto Workflow': { title: 'RC Auto Automation Started', description: 'End-to-end RC Auto issuance automation via Satispay and bancassurance channels initiated. Straight-through processing for renewals underway.' },
  'Model Capital Reallocation': { title: 'Capital Model Running', description: `${cs()}180m reallocation model initiated. Infrastructure credit yield analysis aligned with Unipol Gruppo sustainability mandate.` },
  'Evaluate Cat Bond Alternatives': { title: 'Cat Bond Evaluation Started', description: `Catastrophe bond analysis for ${cs()}150m seismic exposure initiated. El Niño flood parametric triggers under review.` },
  'Prepare Refinancing Strategy': { title: 'Refinancing Strategy Started', description: `Series 1A subordinated bond refinancing strategy being prepared for H2 2026 leveraging Unipol Gruppo group rating.` },
  'Engage IVASS Gap Assessment': { title: 'IVASS Assessment Engaged', description: 'External auditor engaged for IVASS examination readiness. Cybersecurity gap remediation and RC Auto incident evidence preparation underway.' },
  'Pre-prepare FY25 Package': { title: 'IFRS 17 Package Started', description: 'FY25 IFRS 17 disclosure package for Life/Annuities preparation initiated. CSM sensitivity analysis for Rendite Vitalizie underway.' },
  'Commission ESG Readiness Review': { title: 'ESG Readiness Review Commissioned', description: 'Unipol Gruppo-aligned ESG readiness review initiated. Financed emissions reduction roadmap from 329K tCO2e baseline in development.' },
  'Set Stretch Target': { title: 'Stretch Target Set', description: 'Auto loss ratio 54% stretch target cascaded to regional underwriting teams across Milano, Roma, and Napoli.' },
  'Uplift 2026 KR': { title: 'KR Uplift Approved', description: 'Salud KR uplifted to 500K new members. Oncology screening and telemedicine KRs added.' },
  'Set Investment-Linked KR': { title: 'Investment-Linked KR Set', description: 'Investment-linked products 20% mix target set for Q1 2026. bancassurance Life sales KR cascaded.' },
  'Launch Digital Academy': { title: 'Digital Academy Launched', description: 'UnipolSai Digital Academy with Italian university partnerships initiated. 30 scholarships planned via Unipol Gruppo pipeline.' },
  'Procure Cloud Platform': { title: 'Cloud Platform RFP Initiated', description: `Actuarial cloud platform procurement started. ${cs()}5m budget allocated for IFRS 17 model modernization.` },
  'Deploy Embedded Insurance Roadmap': { title: 'Embedded Insurance Roadmap Deployed', description: 'Bank & Wallet embedded insurance 18-month roadmap launched. Phase 1: 5 new digital wallet micro-products by Q2 2026.' },
  'Activate Training Bootcamp': { title: 'Training Bootcamp Activated', description: '2-week intensive insurance bootcamp for 800 bancassurance advisors scheduled for Q1 2026. Unipol Gruppo digital learning platform deployed.' },
  'Launch Broker Champion Program': { title: 'Broker Champion Program Launched', description: 'Digital FNOL broker champion program initiated with 30 early adopters in Milano. Broker portal with real-time claims tracking planned.' },
  'Deploy Readiness Assessment': { title: 'Readiness Assessment Deployed', description: 'Change readiness assessment across 8 target regions initiated for "Welfare Italia" Satispay agent transition.' }
};

const recommendationsByAgent: Record<AgentType, Recommendation[]> = {
  'integrated-management': vroRecommendations,
  tmo: tmoRecommendations,
  finops: finopsRecommendations,
  governance: governanceRecommendations,
  okr: okrRecommendations,
  planning: planningRecommendations,
  ocm: ocmRecommendations
};

const agentLabels: Record<AgentType, string> = {
  'integrated-management': 'IMA',
  tmo: 'TMO',
  finops: 'FinOps',
  governance: 'Governance',
  okr: 'OKR',
  planning: 'Planning',
  ocm: 'OCM'
};

interface AIRecommendationsProps {
  dataMode?: DataMode;
  agentType?: AgentType;
}

export function AIRecommendations({ dataMode = 'VRO', agentType }: AIRecommendationsProps) {
  const effectiveAgent = agentType || 'integrated-management';
  const companyConfig = useCompanyConfig();
  const isDefault = (companyConfig as any)?.isDefault ?? true;
  // White-label tenants (RIMAC, UnipolSai, etc.) must not see hardcoded UnipolSai/UnipolSai
  // demo recommendations. Render an empty state until DB-driven recommendations exist.
  // For white-label tenants, fetch live interventions from the DB and render them as
  // recommendation cards instead of showing UnipolSai/UnipolSai hardcoded fixtures.
  const { data: tenantInterventionsData, isLoading: isLoadingTenantRecs } = useQuery<{ interventions: any[] }>({
    queryKey: ['/api/interventions', { agent: effectiveAgent, tenant: 'white-label' }],
    queryFn: async () => {
      const params = new URLSearchParams({
        status: 'pending',
        agent: effectiveAgent,
      });
      const r = await tenantFetch(`/api/interventions?${params.toString()}`);
      if (!r.ok) throw new Error('Failed to load interventions');
      return r.json();
    },
    enabled: !isDefault,
    staleTime: 30_000,
  });
  // NOTE: All hooks must be called unconditionally above any early return.
  // The default-tenant branch below also needs these hooks; calling them
  // here keeps render-order stable when `isDefault` flips from true → false
  // as the company config loads asynchronously.
  const { setSelectedEvent } = useSimulation();
  const { toast } = useToast();
  const [activeActions, setActiveActions] = useState<Set<string>>(new Set());
  const [completedActions, setCompletedActions] = useState<Set<string>>(new Set());
  const prepareNotificationDraft = async (option: NotificationOption, recommendation: Recommendation) => {
    const draft = [
      `${option.type.toUpperCase()} · ${recommendation.title}`,
      `To: ${option.recipient}`,
      "",
      recommendation.description,
      "",
      "Recommended action:",
      recommendation.actionNarrative,
      "",
      "This is a draft only. No message has been sent.",
    ].join("\n");
    try {
      await navigator.clipboard.writeText(draft);
      toast({ title: "Draft copied", description: `Prepared for ${option.recipient}. Nothing was sent.` });
    } catch {
      toast({ title: "Could not copy draft", description: "Check clipboard permissions. Nothing was sent.", variant: "destructive" });
    }
  };

  if (!isDefault) {
    if (isLoadingTenantRecs) {
      return (
        <EmptyCard className="border-dashed">
          <EmptyCardContent className="p-8 text-center text-sm text-muted-foreground flex items-center justify-center gap-2" data-testid="loading-ai-recommendations">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading recommendations…
          </EmptyCardContent>
        </EmptyCard>
      );
    }
    const list = (tenantInterventionsData?.interventions || []) as any[];
    if (list.length === 0) {
      return (
        <EmptyCard className="border-dashed">
          <EmptyCardContent className="p-8 text-center text-sm text-muted-foreground" data-testid="empty-ai-recommendations">
            No AI recommendations yet. The agent will surface insights here as it processes your data.
          </EmptyCardContent>
        </EmptyCard>
      );
    }
    const sevToType = (sev: string): 'risk' | 'opportunity' | 'savings' => {
      const s = (sev || '').toLowerCase();
      if (s === 'critical' || s === 'high') return 'risk';
      if (s === 'medium') return 'opportunity';
      return 'savings';
    };
    const sevToActionType = (sev: string): 'mitigate' | 'accelerate' | 'investigate' | 'escalate' => {
      const s = (sev || '').toLowerCase();
      if (s === 'critical') return 'escalate';
      if (s === 'high') return 'mitigate';
      if (s === 'medium') return 'accelerate';
      return 'investigate';
    };
    const tenantRecs: Recommendation[] = list.slice(0, 12).map((iv: any) => ({
      id: iv.id,
      title: iv.title || 'Recommendation',
      confidence: typeof iv.confidence === 'number' ? Math.round(iv.confidence * 100) : 80,
      description: iv.description || iv.suggestedAction || iv.impact || '',
      actionLabel: iv.suggestedAction ? (iv.suggestedAction.length > 40 ? iv.suggestedAction.slice(0, 38) + '…' : iv.suggestedAction) : 'Review',
      type: sevToType(iv.severity),
      impact: iv.impact || undefined,
      actionType: sevToActionType(iv.severity),
      prediction: iv.description || iv.impact || '',
      actionNarrative: iv.suggestedAction || 'Investigate the underlying signal and route to the responsible owner.',
      notificationOptions: [
        { label: 'Send to Owner', recipient: iv.projectName || 'Project Owner', type: 'alert', icon: 'bell' },
      ],
    }));
    return (
      <div className="space-y-3" data-testid="db-driven-recommendations">
        {tenantRecs.map((rec) => (
          <EmptyCard key={rec.id}>
            <EmptyCardContent className="p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <Badge variant={rec.type === 'risk' ? 'destructive' : 'secondary'} className="text-[10px]">{rec.type.toUpperCase()}</Badge>
                    <Badge variant="outline" className="text-[10px]">Confidence {rec.confidence}%</Badge>
                  </div>
                  <div className="font-medium text-sm" data-testid={`rec-title-${rec.id}`}>{rec.title}</div>
                  {rec.description && <div className="text-xs text-muted-foreground mt-1 line-clamp-3">{rec.description}</div>}
                  {rec.impact && <div className="text-[11px] text-amber-700 mt-2">Impact: {rec.impact}</div>}
                </div>
              </div>
            </EmptyCardContent>
          </EmptyCard>
        ))}
      </div>
    );
  }
  const recommendations = recommendationsByAgent[effectiveAgent] || vroRecommendations;
  const displayLabel = agentLabels[effectiveAgent];
  // Task #34 — let AIOps deep-links land on a real recommendation card.
  // The static recommendation rows don't carry a per-row projectId/serviceId,
  // but the destination dashboard *is* tenant-scoped, so we tag each row with
  // the config-keyed AIOps action-id families for this agent (e.g.
  // `gov-dq-audit-<configId>`, `tmo-staffing-plan-<configId>`,
  // `ocm-skill-plan-<configId>`, `finops-tool-spend-<configId>`).
  const aiopsRowActionIds = actionIdsAttr({
    agent: effectiveAgent,
    configId: companyConfig.id,
  });

  const handleActionClick = async (rec: Recommendation) => {
    const actionKey = `${effectiveAgent}-${rec.id}`;
    
    if (completedActions.has(actionKey)) return;
    
    setActiveActions(prev => new Set(prev).add(actionKey));
    
    executeAction(
      effectiveAgent as AgentTypeFromHub,
      rec.actionType as ActionType,
      'project',
      `rec-${rec.id}`,
      rec.title,
      rec.description,
      rec.confidence
    );
    
    const action: AgentAction = {
      actionType: rec.actionType === 'mitigate' ? 'acknowledge' : 
                  rec.actionType === 'escalate' ? 'escalate' : 'approve',
      sourceComponent: 'AI Recommendations',
      interventionData: {
        type: rec.type === 'risk' ? 'quality' : rec.type === 'savings' ? 'budget' : 'timeline',
        severity: rec.confidence >= 90 ? 'critical' : rec.confidence >= 75 ? 'high' : 'medium',
        title: rec.title,
        description: rec.description,
        projectId: `rec-${rec.id}`,
        projectName: rec.title,
        confidence: rec.confidence,
        suggestedAction: rec.actionLabel,
        impact: rec.impact || 'Impact analysis pending',
        agentSource: `${effectiveAgent.charAt(0).toUpperCase() + effectiveAgent.slice(1).replace('-', ' ')} Agent`
      }
    };
    
    routeToCommandCenter(action);
    
    setTimeout(() => {
      setActiveActions(prev => {
        const next = new Set(prev);
        next.delete(actionKey);
        return next;
      });
      setCompletedActions(prev => new Set(prev).add(actionKey));
      
      const actionInfo = actionMessages[rec.actionLabel] || { 
        title: 'Action Triggered', 
        description: `${rec.actionLabel} is now in progress.` 
      };
      
      toast({
        title: actionInfo.title,
        description: actionInfo.description,
      });
      
      const simulationEvent = {
        id: `rec-${Date.now()}`,
        type: rec.type === 'risk' ? 'action_required' as const : 'opportunity' as const,
        priority: 'medium' as const,
        timestamp: new Date(),
        title: actionInfo.title,
        message: actionInfo.description,
        detail: `Action initiated from ${displayLabel} recommendation: ${rec.title}. ${rec.description}`,
        confidence: rec.confidence,
        source: `${displayLabel} AI Agent`,
        relatedEntity: {
          type: 'program' as const,
          id: `rec-${rec.id}`,
          name: rec.title,
          bu: 'Transformation'
        },
        metrics: {
          impact: rec.impact || 'In progress',
          timeframe: 'This week'
        },
        actions: [],
        citations: ['AI Recommendations Dashboard'],
        read: false
      };
      
      setSelectedEvent(simulationEvent);
    }, 1500);
  };
  
  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-lg flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-purple-500" />
            AI Recommendations
            <Badge variant="default" className="text-xs ml-2">
              {displayLabel}
            </Badge>
          </CardTitle>
          <Badge variant="secondary" className="text-xs">
            {recommendations.length} insights
          </Badge>
        </div>
        <p className="text-xs text-gray-500 mt-1">
          Proactive AI-driven insights with predictive analytics and automated interventions
        </p>
      </CardHeader>
      
      <CardContent className="pt-0">
        <div className="space-y-3">
          {recommendations.map((rec, index) => {
            const config = typeConfig[rec.type];
            const Icon = config.icon;
            const actionKey = `${effectiveAgent}-${rec.id}`;
            const isActive = activeActions.has(actionKey);
            const isCompleted = completedActions.has(actionKey);
            
            return (
              <motion.div
                key={`${effectiveAgent}-${rec.id}`}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.1 }}
                className={cn(
                  "p-4 rounded-lg border",
                  config.bgColor,
                  config.borderColor
                )}
                data-testid={`recommendation-${rec.id}`}
                data-action-ids={aiopsRowActionIds}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 flex-1">
                    <div className={cn("p-2 rounded-lg bg-white shadow-sm", config.borderColor, "border")}>
                      <Icon className={cn("h-4 w-4", config.color)} />
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1 flex-wrap">
                        <h4 className="font-semibold text-sm text-gray-900">{rec.title}</h4>
                        <Badge variant="outline" className="text-[10px] px-1.5 py-0 font-medium">
                          {rec.confidence}% confidence
                        </Badge>
                      </div>
                      <p className="text-sm text-gray-600 mb-2">{rec.description}</p>
                      {rec.impact && (
                        <span className={cn(
                          "text-xs font-semibold",
                          rec.type === 'risk' ? 'text-amber-700' :
                          rec.type === 'opportunity' ? 'text-green-700' : 'text-blue-700'
                        )}>
                          {rec.impact}
                        </span>
                      )}
                      <div className="bg-blue-50 border border-blue-200 rounded-md p-2 mt-2">
                        <p className="text-xs font-semibold text-blue-800 flex items-center gap-1">
                          <TrendingUp className="h-3 w-3" /> Prediction
                        </p>
                        <p className="text-xs text-blue-700 mt-1">{rec.prediction}</p>
                      </div>
                      <div className="bg-green-50 border border-green-200 rounded-md p-2 mt-1">
                        <p className="text-xs font-semibold text-green-800">Recommended Action</p>
                        <p className="text-xs text-green-700 mt-1">{rec.actionNarrative}</p>
                      </div>
                      <div className="flex flex-wrap gap-1 mt-2">
                        {rec.notificationOptions.map((opt, i) => (
                          <Button
                            key={i}
                            variant="outline"
                            size="sm"
                            className="text-[10px] h-6 px-2 gap-1"
                            onClick={() => void prepareNotificationDraft(opt, rec)}
                            data-testid={`notification-btn-${rec.id}-${i}`}
                          >
                            {opt.type === 'email' ? <Mail className="h-3 w-3" /> :
                             opt.type === 'meeting' ? <Calendar className="h-3 w-3" /> :
                             opt.type === 'escalation' ? <AlertTriangle className="h-3 w-3" /> :
                             <Bell className="h-3 w-3" />}
                             {opt.type === 'email' ? 'Copy email draft' :
                              opt.type === 'meeting' ? 'Copy meeting brief' :
                              opt.type === 'escalation' ? 'Copy escalation note' :
                              'Copy alert draft'}
                          </Button>
                        ))}
                      </div>
                    </div>
                  </div>
                  <Button 
                    variant={isCompleted ? "outline" : "ghost"}
                    size="sm" 
                    className={cn(
                      "text-xs shrink-0",
                      isCompleted && "text-green-600 border-green-200"
                    )}
                    onClick={() => handleActionClick(rec)}
                    disabled={isActive || isCompleted}
                    data-testid={`rec-action-${rec.id}`}
                  >
                    {isActive ? (
                      <>
                        <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                        Processing...
                      </>
                    ) : isCompleted ? (
                      <>
                        <CheckCircle className="h-3 w-3 mr-1" />
                        Done
                      </>
                    ) : (
                      <>
                        {rec.actionLabel}
                        <ChevronRight className="h-3 w-3 ml-1" />
                      </>
                    )}
                  </Button>
                </div>
              </motion.div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
