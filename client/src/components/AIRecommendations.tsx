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
import { useToast } from '@/hooks/use-toast';
import { executeAction, ActionType } from '@/lib/agentActionEngine';
import { AgentType as AgentTypeFromHub } from '@/lib/dataHub';
import { routeToCommandCenter, AgentAction } from '@/lib/commandCenterBridge';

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
    title: 'Combined Ratio Optimization Path',
    confidence: 94,
    description: `Non-Life combined ratio trending favorably at 93.5% (9M25). Non-Motor excl Health segment at 94.6% presents the primary optimization opportunity across the ${cs()}8.2bn portfolio.`,
    actionLabel: 'Launch Pricing Review',
    type: 'savings',
    impact: '92.8% FY25 CoR target',
    actionType: 'accelerate',
    prediction: 'At 93.5% CoR (9M25), the portfolio is trending toward 92.8% FY25 — beating the 92% 2027 target ahead of schedule. Motor at 94.2% and Health at 87.7% are the key drivers.',
    actionNarrative: `Accelerate Non-Motor pricing review in Fire/Property (${cs()}1,018m portfolio). The Non-Motor excl Health CoR at 94.6% is the weakest segment — 2.6pp above target. Focus underwriting discipline on General TPL (${cs()}518m) where loss development is adverse.`,
    notificationOptions: [
      { label: 'Send to CUO', recipient: 'Chief Underwriting Officer', type: 'alert', icon: 'bell' },
      { label: 'Email Actuarial Committee', recipient: 'Actuarial Committee', type: 'email', icon: 'mail' },
      { label: 'Schedule Pricing Review', recipient: 'Pricing & Reserving Team', type: 'meeting', icon: 'calendar' }
    ]
  },
  {
    id: '2',
    title: 'Health Segment Value Acceleration',
    confidence: 96,
    description: `Health premiums growing at 12.7% YoY to ${cs()}923m, significantly outpacing the 7.7% CAGR needed for 2027 targets. Health Platform network expansion and corporate demand driving structural growth.`,
    actionLabel: 'Commission Strategic Review',
    type: 'opportunity',
    impact: `${cs()}1.4bn target — 1yr early`,
    actionType: 'accelerate',
    prediction: `Health premiums at ${cs()}923m (+12.7%) will reach ${cs()}1.4bn target by end 2026 — one year early. Health Platform's 51 medical centres and corporate health demand create structural tailwind.`,
    actionNarrative: `Commission strategic review of 2027 Health target uplift to ${cs()}1.6bn. Evaluate 3 new Health Platform medical centres in Puglia, Sardegna, and Calabria. Pilot Health Services corporate wellness for SME segment.`,
    notificationOptions: [
      { label: 'Send to Head of Health', recipient: 'Head of Health Business', type: 'alert', icon: 'bell' },
      { label: 'Email Strategy Committee', recipient: 'Strategy Committee', type: 'email', icon: 'mail' },
      { label: 'Notify Health Platform CEO', recipient: 'Health Platform CEO', type: 'alert', icon: 'bell' }
    ]
  },
  {
    id: '3',
    title: 'Investment Yield Enhancement',
    confidence: 89,
    description: 'Running yield at 4.3% with duration mismatch of +0.3y creating reinvestment opportunity. Alternative investments at 5.6% of portfolio present uplift potential to 7.2%.',
    actionLabel: 'Review Asset Allocation',
    type: 'savings',
    impact: `+${cs()}72m/year incremental yield`,
    actionType: 'investigate',
    prediction: 'Running yield at 4.3% with total yield 5.5% (coupons 4.3% + gains 1.3%). Duration mismatch of +0.3y (assets 5.2y vs liabilities 5.8y) creates reinvestment opportunity.',
    actionNarrative: `Review alternative investments allocation (currently 5.6%, ${cs()}3.4bn) for uplift to 7.2%. Focus on infrastructure debt and private credit where yields exceed 6.5%. Evaluate IT Government bond allocation (29.4%) for diversification.`,
    notificationOptions: [
      { label: 'Send Alert to CIO', recipient: 'Chief Investment Officer', type: 'alert', icon: 'bell' },
      { label: 'Email Investment Committee', recipient: 'Investment Committee', type: 'email', icon: 'mail' },
      { label: 'Schedule Portfolio Review', recipient: 'Portfolio Management Team', type: 'meeting', icon: 'calendar' }
    ]
  },
  {
    id: '4',
    title: 'Distribution Channel Acceleration',
    confidence: 85,
    description: `Distribution Non-Life at 5% of distribution vs 88% agents. Partner Bank integration tracking at 18% CAGR vs 24% needed for ${cs()}1.0bn NL bancassurance target.`,
    actionLabel: 'Activate Partner Bank Expansion',
    type: 'opportunity',
    impact: `${cs()}1.0bn NL bancassurance target`,
    actionType: 'accelerate',
    prediction: `Distribution NL at 5% of distribution vs 88% agents. With Partner Bank's 3,000 branches, the ${cs()}1.0bn NL bancassurance target requires 24% CAGR — current pace is tracking at 18%.`,
    actionNarrative: 'Increase Partner Bank product penetration rate. Launch co-branded Non-Motor products for Partner Bank branch network. Train 500 additional Partner Bank advisors on Enterprise underwriting requirements by Q2 2026.',
    notificationOptions: [
      { label: 'Notify Head of Distribution', recipient: 'Head of Distribution', type: 'alert', icon: 'bell' },
      { label: 'Email Partner Bank Partnership Team', recipient: 'Partner Bank Partnership Team', type: 'email', icon: 'mail' },
      { label: 'Schedule Channel Review', recipient: 'Distribution Strategy Board', type: 'meeting', icon: 'calendar' }
    ]
  }
];

const tmoRecommendations: Recommendation[] = [
  {
    id: '1',
    title: 'Claims Settlement Speed Optimization',
    confidence: 91,
    description: 'Fast-track settlement rate at 76% (9M25) with 26-day average cycle. Digital FNOL project advancing to drive sub-20-day settlement by Q2 2026.',
    actionLabel: 'Deploy Photo AI Assessment',
    type: 'opportunity',
    impact: '18-day settlement target',
    actionType: 'accelerate',
    prediction: '76% fast-track settlement rate (9M25) with 26-day average cycle. Digital FNOL project (EPIC-MOT-104) at 70% completion will drive settlement to 18 days by Q2 2026.',
    actionNarrative: 'Accelerate Photo AI damage assessment deployment — currently 87% accurate on minor collisions. Expand to hail and flood damage scenarios to cover 40% of non-collision events.',
    notificationOptions: [
      { label: 'Send to Head of Claims', recipient: 'Head of Claims Operations', type: 'alert', icon: 'bell' },
      { label: 'Email Claims Ops Committee', recipient: 'Claims Operations Committee', type: 'email', icon: 'mail' },
      { label: 'Schedule Sprint Review', recipient: 'Digital Claims Team', type: 'meeting', icon: 'calendar' }
    ]
  },
  {
    id: '2',
    title: 'Telematics Smart Move Platform Scaling',
    confidence: 93,
    description: `3.4m telematics boxes deployed via Telematics Division covering ~34% of 10m insured vehicles. Each 1m additional boxes reduces Motor frequency by ~2.3%, worth ${cs()}18m in claims savings.`,
    actionLabel: 'Scale Telematics Rollout',
    type: 'savings',
    impact: `${cs()}18m per 1m boxes deployed`,
    actionType: 'accelerate',
    prediction: `3.4m telematics boxes deployed (Telematics Division). Coverage at ~34% of 10m insured vehicles. Each additional 1m boxes reduces Motor frequency by ~2.3%, worth ${cs()}18m in claims savings.`,
    actionNarrative: 'Accelerate Smart Move rollout to remaining 6.6m unequipped vehicles. Priority: Young drivers (<25) where frequency reduction is 3.2x the average fleet. Commission Telematics Division for 500K box production run Q1 2026.',
    notificationOptions: [
      { label: 'Notify Telematics Division CTO', recipient: 'Telematics Division CTO', type: 'alert', icon: 'bell' },
      { label: 'Email Motor Underwriting', recipient: 'Motor Underwriting Team', type: 'email', icon: 'mail' },
      { label: 'Schedule Tech Review', recipient: 'Telematics Division Board', type: 'meeting', icon: 'calendar' }
    ]
  },
  {
    id: '3',
    title: 'Health Services Health Platform Enhancement',
    confidence: 88,
    description: `Health Services managing ${cs()}844m Health Platform portfolio through 51 centres. Digital health services growing 23% YoY with Italy's aging demographics creating 15-year structural demand.`,
    actionLabel: 'Integrate AI Triage',
    type: 'opportunity',
    impact: '23% digital health growth',
    actionType: 'accelerate',
    prediction: `Health Services managing ${cs()}844m Health Platform portfolio through 51 centres. Digital health services growing 23% YoY. Italy's aging population (23.5% over 65) creates 15-year structural demand.`,
    actionNarrative: 'Integrate Health Services AI triage with Health Platform claims system. Pilot telehealth consultations to reduce in-centre wait times. Launch chronic disease management program for 65+ segment.',
    notificationOptions: [
      { label: 'Send to Health Services Director', recipient: 'Health Services Managing Director', type: 'alert', icon: 'bell' },
      { label: 'Email Health Innovation Team', recipient: 'Health Innovation Team', type: 'email', icon: 'mail' },
      { label: 'Notify Health Platform Board', recipient: 'Health Platform Board of Directors', type: 'alert', icon: 'bell' }
    ]
  }
];

const finopsRecommendations: Recommendation[] = [
  {
    id: '1',
    title: 'Solvency II Capital Optimization',
    confidence: 95,
    description: `Excess capital ${cs()}6,502m over SCR ${cs()}5,438m with Solvency ratio at 220%. ${cs()}400m redeployable from low-yield government bonds to higher-yielding infrastructure debt.`,
    actionLabel: 'Model Capital Reallocation',
    type: 'savings',
    impact: `+${cs()}72m/year from reallocation`,
    actionType: 'accelerate',
    prediction: `Excess capital ${cs()}6,502m over SCR ${cs()}5,438m. Solvency ratio at 220% (Insurance 265%) — well above 200% operational floor. ${cs()}400m redeployable without breaching threshold.`,
    actionNarrative: `Model reallocation of ${cs()}400m from low-yield government bonds (29.4% of portfolio at ~3.2%) to infrastructure debt (current alternatives 5.6%). Expected incremental yield: +12bps = ${cs()}72m/year.`,
    notificationOptions: [
      { label: 'Send Alert to CFO', recipient: 'Chief Financial Officer', type: 'alert', icon: 'bell' },
      { label: 'Email Capital Committee', recipient: 'Capital Management Committee', type: 'email', icon: 'mail' },
      { label: 'Schedule ORSA Review', recipient: 'ORSA Steering Group', type: 'meeting', icon: 'calendar' }
    ]
  },
  {
    id: '2',
    title: 'Reinsurance Cost Optimization',
    confidence: 87,
    description: 'Nat Cat claims at 6.1% of loss ratio, up from 5.4% FY24. Treaty renewal in Jan 2026 facing +8-12% market hardening on catastrophe excess-of-loss.',
    actionLabel: 'Evaluate ILS Alternatives',
    type: 'risk',
    impact: `${cs()}500m cat exposure review`,
    actionType: 'investigate',
    prediction: 'Nat Cat claims at 6.1% of loss ratio, up from 5.4% FY24. Reinsurance treaty renewal in Jan 2026 — market hardening expected +8-12% on catastrophe excess-of-loss.',
    actionNarrative: `Evaluate ILS (Insurance-Linked Securities) as alternative to traditional reinsurance for ${cs()}500m of cat exposure. Review aggregate deductible structure to optimize risk retention vs cost.`,
    notificationOptions: [
      { label: 'Notify Head of Reinsurance', recipient: 'Head of Reinsurance', type: 'alert', icon: 'bell' },
      { label: 'Email Risk Committee', recipient: 'Risk Committee', type: 'email', icon: 'mail' },
      { label: 'Schedule Treaty Review', recipient: 'Reinsurance Treaty Team', type: 'meeting', icon: 'calendar' }
    ]
  },
  {
    id: '3',
    title: 'Subordinated Debt Management',
    confidence: 90,
    description: `${cs()}3,250m subordinated debt at 4.22% avg cost. ${cs()}500m tranche maturing 2026 — refinancing at current spreads would save ~45bps = ${cs()}2.3m/year.`,
    actionLabel: 'Prepare Refinancing Roadshow',
    type: 'savings',
    impact: `${cs()}2.3m/year savings`,
    actionType: 'accelerate',
    prediction: `${cs()}3,250m subordinated debt outstanding at 4.22% avg cost. ${cs()}500m tranche maturing 2026 — refinancing at current spreads would save ~45bps = ${cs()}2.3m/year.`,
    actionNarrative: `Prepare ${cs()}500m Tier 2 refinancing roadshow for H1 2026. Evaluate green bond format for ${cs()}250m tranche to attract ESG-focused investors at tighter spread.`,
    notificationOptions: [
      { label: 'Send to Group Treasurer', recipient: 'Group Treasurer', type: 'alert', icon: 'bell' },
      { label: 'Email Finance Committee', recipient: 'Finance Committee', type: 'email', icon: 'mail' },
      { label: 'Schedule Rating Agency Meeting', recipient: 'Investor Relations', type: 'meeting', icon: 'calendar' }
    ]
  }
];

const governanceRecommendations: Recommendation[] = [
  {
    id: '1',
    title: 'Regulatory Authority Regulatory Compliance',
    confidence: 92,
    description: 'DORA compliance at 78% with Regulatory post-implementation audit expected Q1 2026. 3 critical vendors pending ICT concentration risk assessment.',
    actionLabel: 'Engage DORA Gap Assessment',
    type: 'risk',
    impact: 'Supervisory measures risk',
    actionType: 'escalate',
    prediction: 'DORA compliance at 78%. Regulatory post-implementation audit expected Q1 2026. 3 critical vendors pending ICT concentration risk assessment. Non-compliance risk: potential supervisory measures.',
    actionNarrative: 'Engage Big4 for DORA gap assessment within 2 weeks. Complete ICT third-party risk register for 3 critical vendors. Schedule Regulatory liaison meeting. Allocate 8 FTEs from Telematics Division.',
    notificationOptions: [
      { label: 'Escalate to CCO', recipient: 'Chief Compliance Officer', type: 'escalation', icon: 'alert-triangle' },
      { label: 'Email Regulatory Affairs', recipient: 'Regulatory Affairs Team', type: 'email', icon: 'mail' },
      { label: 'Notify Regulatory Liaison', recipient: 'Regulatory Liaison Officer', type: 'alert', icon: 'bell' }
    ]
  },
  {
    id: '2',
    title: 'IFRS 17 CSM Disclosure Enhancement',
    confidence: 88,
    description: `CSM at ${cs()}2,619m with NB +${cs()}173m offset by release -${cs()}211m. IFRS 17 disclosure requirements increasing for FY25 annual report.`,
    actionLabel: 'Pre-prepare FY25 Package',
    type: 'risk',
    impact: 'Board attestation required',
    actionType: 'mitigate',
    prediction: `CSM at ${cs()}2,619m with NB +${cs()}173m offset by release -${cs()}211m. IFRS 17 disclosure requirements increasing for FY25 annual report. Actuarial assumption changes need Board attestation.`,
    actionNarrative: 'Pre-prepare FY25 IFRS 17 disclosure package. Review CSM sensitivity analysis for interest rate and mortality assumption changes. Update actuarial governance framework for quarterly CSM sign-off.',
    notificationOptions: [
      { label: 'Send to Chief Actuary', recipient: 'Chief Actuary', type: 'alert', icon: 'bell' },
      { label: 'Email Audit Committee', recipient: 'Audit Committee', type: 'email', icon: 'mail' },
      { label: 'Schedule Board Briefing', recipient: 'Board of Directors', type: 'meeting', icon: 'calendar' }
    ]
  },
  {
    id: '3',
    title: 'ESG/Sustainability Reporting',
    confidence: 85,
    description: `CSRD first full reporting year 2025. Double materiality assessment required. ${cs()}3.2bn sustainable investment portfolio needs taxonomy alignment verification.`,
    actionLabel: 'Commission CSRD Readiness',
    type: 'risk',
    impact: `${cs()}3.2bn taxonomy alignment`,
    actionType: 'investigate',
    prediction: `CSRD (Corporate Sustainability Reporting Directive) first full reporting year 2025. Double materiality assessment required. ${cs()}3.2bn sustainable investment portfolio needs taxonomy alignment verification.`,
    actionNarrative: `Commission external assurance provider for CSRD readiness. Complete double materiality assessment by Q4 2025. Map ${cs()}3.2bn sustainable investments to EU Taxonomy classification.`,
    notificationOptions: [
      { label: 'Notify Head of Sustainability', recipient: 'Head of Sustainability', type: 'alert', icon: 'bell' },
      { label: 'Email Board Risk Committee', recipient: 'Board Risk Committee', type: 'email', icon: 'mail' },
      { label: 'Schedule ESG Workshop', recipient: 'ESG Steering Group', type: 'meeting', icon: 'calendar' }
    ]
  }
];

const okrRecommendations: Recommendation[] = [
  {
    id: '1',
    title: 'Motor CoR vs 2027 Target',
    confidence: 91,
    description: 'Motor CoR at 94.2% (9M25) already beating 95% 2027 target by 0.8pp. Atmospheric events (6.1%) and Q4 seasonality present upside risk to FY25 outcome.',
    actionLabel: 'Set Stretch Target',
    type: 'opportunity',
    impact: '93.5% stretch target 2026',
    actionType: 'accelerate',
    prediction: 'Motor CoR at 94.2% (9M25) vs 95% 2027 target — already beating target by 0.8pp. However, atmospheric events (6.1%) and Q4 seasonality present upside risk to FY25.',
    actionNarrative: 'Set stretch target of 93.5% for Motor CoR 2026. Cascade to regional underwriting teams with sub-KRs: Lombardia 92%, Veneto 93%, Campania 95%. Link 20% of underwriting bonus to CoR KR.',
    notificationOptions: [
      { label: 'Send to CUO', recipient: 'Chief Underwriting Officer', type: 'alert', icon: 'bell' },
      { label: 'Email Regional UW Heads', recipient: 'Regional Underwriting Heads', type: 'email', icon: 'mail' },
      { label: 'Schedule OKR Cascade Workshop', recipient: 'OKR Steering Group', type: 'meeting', icon: 'calendar' }
    ]
  },
  {
    id: '2',
    title: 'Health Premium CAGR Tracking',
    confidence: 93,
    description: `Health at ${cs()}923m annualized vs ${cs()}1.4bn 2027 target. Current 12.7% growth significantly exceeds 7.7% CAGR needed. Key Results tracking ahead of plan.`,
    actionLabel: 'Uplift 2026 KR',
    type: 'opportunity',
    impact: `KR uplift to ${cs()}1.2bn`,
    actionType: 'accelerate',
    prediction: `Health at ${cs()}923m annualized vs ${cs()}1.4bn 2027 target. Current 12.7% growth exceeds 7.7% CAGR needed. Key Results on track: corporate schemes +15.2%, Health Services centres utilization at 78%.`,
    actionNarrative: `Uplift 2026 KR from ${cs()}1.1bn to ${cs()}1.2bn. Add new KR: Digital health consultations to reach 50K/month by Q4 2026. Align Health Platform and Health Services OKRs for joint health ecosystem objective.`,
    notificationOptions: [
      { label: 'Notify Head of Health', recipient: 'Head of Health Business', type: 'alert', icon: 'bell' },
      { label: 'Email OKR Steering Group', recipient: 'OKR Steering Group', type: 'email', icon: 'mail' },
      { label: 'Schedule KR Review', recipient: 'Health Business Team', type: 'meeting', icon: 'calendar' }
    ]
  },
  {
    id: '3',
    title: 'Life NBV Acceleration Required',
    confidence: 86,
    description: `NBV at ${cs()}231m annualized (9M25) vs ${cs()}1.0bn cumulative 2025-27 target. Requires acceleration to ${cs()}350m+/year. Unit-Linked and Pension channels show highest margins.`,
    actionLabel: 'Set UL Mix KR',
    type: 'risk',
    impact: `${cs()}350m+/year required`,
    actionType: 'mitigate',
    prediction: `NBV at ${cs()}231m annualized (9M25) vs ${cs()}1.0bn cumulative 2025-27 target. Requires acceleration to ${cs()}350m+/year. Unit-Linked +48.1% and Pension +53.9% are highest-margin channels.`,
    actionNarrative: `Set Q1 2026 KR: Unit-Linked mix to reach 15% of Life premiums (from 11.4%). Cascade bancassurance KR: Partner Bank Life sales to reach ${cs()}1.5bn in FY26. Train 200 Arca Vita advisors on UL product suite.`,
    notificationOptions: [
      { label: 'Send to Head of Life', recipient: 'Head of Life Business', type: 'alert', icon: 'bell' },
      { label: 'Email Distribution Director', recipient: 'Distribution Director', type: 'email', icon: 'mail' },
      { label: 'Schedule Product Strategy Meeting', recipient: 'Life Product Team', type: 'meeting', icon: 'calendar' }
    ]
  }
];

const planningRecommendations: Recommendation[] = [
  {
    id: '1',
    title: 'Data Science Capacity Build-Out',
    confidence: 88,
    description: 'Strategic plan targets 600 data scientists/AI experts by 2027. Current headcount ~280 with 320 net additions needed over 24 months in competitive Italian tech market.',
    actionLabel: 'Launch DS Academy',
    type: 'risk',
    impact: '320 hires needed by 2027',
    actionType: 'escalate',
    prediction: 'Strategic plan targets 600 data scientists/AI experts by 2027. Current headcount ~280. Requires 320 net additions over 24 months — challenging in competitive Italian tech market.',
    actionNarrative: 'Launch dedicated data science academy with 3 Italian university partnerships (Politecnico di Milano, Bologna, Sapienza). Offer 50 graduate scholarships with 3-year employment commitment. Target 80 hires by Q2 2026.',
    notificationOptions: [
      { label: 'Notify CHRO', recipient: 'Chief Human Resources Officer', type: 'alert', icon: 'bell' },
      { label: 'Email Talent Acquisition', recipient: 'Talent Acquisition Team', type: 'email', icon: 'mail' },
      { label: 'Schedule University Partnerships', recipient: 'University Relations', type: 'meeting', icon: 'calendar' }
    ]
  },
  {
    id: '2',
    title: 'Actuarial Model Modernization',
    confidence: 90,
    description: `IFRS 17 and Solvency II require increasingly sophisticated actuarial models. ~120 actuaries managing ${cs()}40.1bn Life reserves with model run times averaging 4 hours.`,
    actionLabel: 'Procure Cloud Platform',
    type: 'opportunity',
    impact: '4hr → 30min model runs',
    actionType: 'accelerate',
    prediction: `IFRS 17 and Solvency II require increasingly sophisticated actuarial models. Current team of ~120 actuaries managing ${cs()}40.1bn Life reserves and ${cs()}6.8bn Non-Life portfolio. Model run times averaging 4 hours limit scenario analysis frequency.`,
    actionNarrative: `Procure cloud-based actuarial platform to reduce model run time from 4 hours to 30 minutes. Enable daily CSM monitoring (currently monthly). Budget ${cs()}8m for 18-month modernization program.`,
    notificationOptions: [
      { label: 'Send to Chief Actuary', recipient: 'Chief Actuary', type: 'alert', icon: 'bell' },
      { label: 'Email IT Architecture Board', recipient: 'IT Architecture Board', type: 'email', icon: 'mail' },
      { label: 'Schedule RFP Kickoff', recipient: 'Procurement Team', type: 'meeting', icon: 'calendar' }
    ]
  },
  {
    id: '3',
    title: 'Agency Network Digital Enablement',
    confidence: 84,
    description: '1,800 agency points handling 88% of distribution. Agent digital adoption at 45% — below 70% target. Each +10% adoption reduces issuance time by 35%.',
    actionLabel: 'Deploy Digital Dashboard',
    type: 'opportunity',
    impact: '35% faster policy issuance',
    actionType: 'accelerate',
    prediction: '1,800 agency points handling 88% of distribution. Agent digital adoption at 45% — below 70% target. Each +10% digital adoption reduces policy issuance time by 35% and improves cross-sell by 12%.',
    actionNarrative: `Deploy Agent Digital Dashboard to remaining 990 agencies by Q2 2026. Pilot AI-assisted underwriting recommendations for top 200 agencies. Budget ${cs()}3.5m for device refresh and connectivity.`,
    notificationOptions: [
      { label: 'Notify Head of Distribution', recipient: 'Head of Distribution', type: 'alert', icon: 'bell' },
      { label: 'Email Agency Relations', recipient: 'Agency Relations Team', type: 'email', icon: 'mail' },
      { label: 'Schedule Pilot Kickoff', recipient: 'Digital Transformation Team', type: 'meeting', icon: 'calendar' }
    ]
  }
];

const ocmRecommendations: Recommendation[] = [
  {
    id: '1',
    title: 'Partner Bank Integration Change Management',
    confidence: 87,
    description: 'Partner Distribution integration affecting 3,000 branch staff. Training completion at 42% — below 70% Q4 2025 target. Product knowledge scores averaging 62/100.',
    actionLabel: 'Activate Training Bootcamp',
    type: 'risk',
    impact: '42% vs 70% training target',
    actionType: 'escalate',
    prediction: 'Partner Distribution integration affecting 3,000 branch staff selling Enterprise products. Training completion at 42% — below 70% Q4 2025 target. Product knowledge scores averaging 62/100.',
    actionNarrative: 'Activate intensive 2-week training bootcamp for 500 Partner Bank advisors in Q1 2026. Deploy digital learning platform with insurance product certification. Pair top 100 Partner Bank performers with Enterprise agency mentors.',
    notificationOptions: [
      { label: 'Send to Head of Distribution', recipient: 'Head of Distribution', type: 'alert', icon: 'bell' },
      { label: 'Email Partner Bank Training Director', recipient: 'Partner Bank Training Director', type: 'email', icon: 'mail' },
      { label: 'Schedule Joint Steering', recipient: 'Partner Bank-Enterprise Steering Committee', type: 'meeting', icon: 'calendar' }
    ]
  },
  {
    id: '2',
    title: 'Digital Claims Adoption Resistance',
    confidence: 82,
    description: 'Digital FNOL adoption at 35% vs 60% target. Agent resistance driven by perceived disintermediation with 28% of agents concerned about reduced claims role.',
    actionLabel: 'Launch Champion Program',
    type: 'risk',
    impact: '35% vs 60% adoption gap',
    actionType: 'mitigate',
    prediction: 'Digital FNOL adoption at 35% vs 60% target. Agent resistance driven by perceived disintermediation. Survey shows 28% of agents concerned about reduced role in claims process.',
    actionNarrative: 'Reframe digital FNOL as agent empowerment tool — show agents how digital intake frees 4 hours/week for value-added client advisory. Launch agent champion program with 50 early adopters.',
    notificationOptions: [
      { label: 'Notify Change Management Lead', recipient: 'Change Management Lead', type: 'alert', icon: 'bell' },
      { label: 'Email Agent Council', recipient: 'Agent Council', type: 'email', icon: 'mail' },
      { label: 'Schedule Roadshow Planning', recipient: 'Change Communications Team', type: 'meeting', icon: 'calendar' }
    ]
  },
  {
    id: '3',
    title: 'Health Platform Health Ecosystem Change',
    confidence: 85,
    description: 'Health Platform expanding from 51 to 54+ medical centres. 180 new clinical staff joining in 2026 with Health Services digital platform requiring workflow redesign for 2,400 health professionals.',
    actionLabel: 'Deploy Readiness Assessment',
    type: 'risk',
    impact: '2,400 staff workflow redesign',
    actionType: 'investigate',
    prediction: 'Health Platform expanding from 51 to 54+ medical centres. 180 new clinical staff joining in 2026. Integration with Health Services digital platform requires workflow redesign for 2,400 health professionals.',
    actionNarrative: 'Deploy change readiness assessment across all 51 centres. Identify 12 change champions (1 per region). Launch Health Services-Health Platform joint operating model workshops. Create clinical-digital bridge training program.',
    notificationOptions: [
      { label: 'Send to Health Platform COO', recipient: 'Health Platform COO', type: 'alert', icon: 'bell' },
      { label: 'Email Clinical Directors', recipient: 'Clinical Directors Network', type: 'email', icon: 'mail' },
      { label: 'Schedule Readiness Assessment', recipient: 'Health Operations Team', type: 'meeting', icon: 'calendar' }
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
  'Launch Pricing Review': { title: 'Pricing Review Initiated', description: 'Non-Motor pricing review launched for Fire/Property and General TPL segments.' },
  'Commission Strategic Review': { title: 'Strategic Review Commissioned', description: 'Health segment 2027 target uplift review initiated. Health Platform expansion analysis underway.' },
  'Review Asset Allocation': { title: 'Asset Allocation Review Started', description: 'Alternative investments uplift analysis in progress. Infrastructure debt evaluation initiated.' },
  'Activate Partner Bank Expansion': { title: 'Partner Bank Expansion Activated', description: 'Co-branded product launch and advisor training program initiated for Partner Bank network.' },
  'Deploy Photo AI Assessment': { title: 'Photo AI Deployment Started', description: 'AI damage assessment expanding to hail and flood scenarios. 87% accuracy on minor collisions.' },
  'Scale Telematics Rollout': { title: 'Telematics Scaling Initiated', description: 'Smart Move rollout accelerated. 500K box production commissioned from Telematics Division.' },
  'Integrate AI Triage': { title: 'AI Triage Integration Started', description: 'Health Services-Health Platform claims system integration initiated. Telehealth pilot planned.' },
  'Model Capital Reallocation': { title: 'Capital Model Running', description: `${cs()}400m reallocation model initiated. Infrastructure debt yield analysis in progress.` },
  'Evaluate ILS Alternatives': { title: 'ILS Evaluation Started', description: `Insurance-Linked Securities analysis for ${cs()}500m cat exposure initiated.` },
  'Prepare Refinancing Roadshow': { title: 'Roadshow Preparation Started', description: `${cs()}500m Tier 2 refinancing roadshow being prepared for H1 2026.` },
  'Engage DORA Gap Assessment': { title: 'DORA Assessment Engaged', description: 'Big4 DORA gap assessment engagement initiated. ICT risk register compilation started.' },
  'Pre-prepare FY25 Package': { title: 'IFRS 17 Package Started', description: 'FY25 disclosure package preparation initiated. CSM sensitivity analysis underway.' },
  'Commission CSRD Readiness': { title: 'CSRD Readiness Commissioned', description: 'External assurance provider engagement for CSRD readiness initiated.' },
  'Set Stretch Target': { title: 'Stretch Target Set', description: 'Motor CoR 93.5% stretch target cascaded to regional underwriting teams.' },
  'Uplift 2026 KR': { title: 'KR Uplift Approved', description: `Health KR uplifted to ${cs()}1.2bn. Digital health consultation KR added.` },
  'Set UL Mix KR': { title: 'UL Mix KR Set', description: 'Unit-Linked 15% mix target set for Q1 2026. Partner Bank Life sales KR cascaded.' },
  'Launch DS Academy': { title: 'DS Academy Launched', description: 'Data science academy with university partnerships initiated. 50 scholarships planned.' },
  'Procure Cloud Platform': { title: 'Cloud Platform RFP Initiated', description: `Actuarial cloud platform procurement started. ${cs()}8m budget allocated.` },
  'Deploy Digital Dashboard': { title: 'Digital Dashboard Deployment Started', description: 'Agent Digital Dashboard rollout to 990 agencies initiated.' },
  'Activate Training Bootcamp': { title: 'Training Bootcamp Activated', description: '2-week intensive bootcamp for 500 Partner Bank advisors scheduled for Q1 2026.' },
  'Launch Champion Program': { title: 'Champion Program Launched', description: 'Digital FNOL agent champion program initiated with 50 early adopters.' },
  'Deploy Readiness Assessment': { title: 'Readiness Assessment Deployed', description: 'Change readiness assessment across 51 Health Platform centres initiated.' }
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
  const recommendations = recommendationsByAgent[effectiveAgent] || vroRecommendations;
  const displayLabel = agentLabels[effectiveAgent];
  const { setSelectedEvent } = useSimulation();
  const { toast } = useToast();
  const [activeActions, setActiveActions] = useState<Set<string>>(new Set());
  const [completedActions, setCompletedActions] = useState<Set<string>>(new Set());
  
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
                            onClick={() => {
                              toast({
                                title: `${opt.type === 'email' ? 'Email' : opt.type === 'meeting' ? 'Meeting' : 'Alert'} Sent`,
                                description: `Notification sent to ${opt.recipient}`,
                              });
                            }}
                            data-testid={`notification-btn-${rec.id}-${i}`}
                          >
                            {opt.type === 'email' ? <Mail className="h-3 w-3" /> :
                             opt.type === 'meeting' ? <Calendar className="h-3 w-3" /> :
                             opt.type === 'escalation' ? <AlertTriangle className="h-3 w-3" /> :
                             <Bell className="h-3 w-3" />}
                            {opt.label}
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
