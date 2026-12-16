import { displayValueText } from "@/lib/valuePresentation";
import { getActiveCurrencySymbol, getActiveCurrencyConfig, cn } from '../lib/utils';
import { formatCompactCurrency } from "@shared/compactCurrency";
import { formatFiniteFixed } from "@/lib/formatters";
import { parseBusinessCaseMoney as parseMoney } from "@shared/allianzBusinessCase";
import { tenantFetch } from "@/lib/queryClient";
import { useEffect, useState } from 'react';
import { useCompanyConfig, useCompanyConfigResolved } from '../lib/company-config-context';
import { BusinessCaseLifecycle } from "./BusinessCaseLifecycle";
import { BusinessCaseProductDefinition } from "./BusinessCaseProductDefinition";
import { isOpportunityRecord, type BusinessCaseLifecycle as LifecycleRecord } from "@shared/businessCaseLifecycle";
import { ALLIANZ_VRO_CONFIG_ID } from "@shared/vroAgent";
import { BUPA_DEMO_ID } from "@shared/bupaDemoScenario";
import { BUPA_GROUP_ID } from "@shared/bupaGroupReport";
import { Link } from "wouter";
import { useQuery } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  FileText, Brain, CheckCircle2, AlertTriangle, TrendingUp, 
  ChevronRight, Sparkles, Target, DollarSign, Clock, Users,
  ArrowRight, ThumbsUp, ThumbsDown, GitBranch, Shield,
  BarChart3, Calendar, MessageSquare, Building2,
  PieChart, Layers, ChevronDown, ChevronUp, ExternalLink,
  CircleDot, XCircle, HelpCircle, Briefcase, Activity, Zap
} from 'lucide-react';
import type { BusinessCaseAiops } from '@shared/schema';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';

function cs() { return getActiveCurrencySymbol(); }

interface InvestmentBreakdown {
  category: string;
  capex: number;
  opex: number;
  year1: number;
  year2: number;
  year3: number;
}

interface StakeholderFeedback {
  name: string;
  role: string;
  division: string;
  vote: 'approve' | 'reject' | 'defer' | 'pending';
  comment: string;
  date: string;
}

interface GoNoGoCriteria {
  criterion: string;
  weight: number;
  score: number;
  status: 'met' | 'partial' | 'not-met';
  evidence: string;
}

interface PipelineSchedule {
  phase: string;
  plannedStart: string;
  plannedEnd: string;
  dependencies: string[];
  resourceConflicts: string[];
  riskFactors: string[];
  confidence: number;
}

interface BusinessCase {
  id: string;
  name: string;
  description: string;
  bu: string;
  division: string;
  sponsor: string;
  status: 'draft' | 'review' | 'approved' | 'rejected' | 'deferred';
  score: number | null;
  totalInvestment: number | null;
  totalInvestmentLabel?: string;
  expectedRoi: string;
  npv: number | null;
  npvLabel?: string;
  irr: string;
  paybackPeriod: string;
  riskLevel: 'low' | 'medium' | 'high' | 'critical' | 'not-assessed';
  strategicAlignment: number | null;
  benefitCategories: { label: string; value: number; type: 'revenue' | 'cost-savings' | 'risk-reduction' | 'capability' }[];
  investmentBreakdown: InvestmentBreakdown[];
  goNoGoCriteria: GoNoGoCriteria[];
  stakeholderFeedback: StakeholderFeedback[];
  pipelineSchedule: PipelineSchedule[];
  aiRecommendations: {
    type: 'improvement' | 'risk' | 'opportunity';
    text: string;
    impact: string;
  }[];
  linkedProjects: string[];
  governanceStage: string;
  nextMilestone: string;
  competitiveContext: string;
  regulatoryImpact: string;
}

function getBusinessCases(divisions: string[]): BusinessCase[] {
  const div1 = divisions[0] || 'Division A';
  const div2 = divisions[1] || 'Division B';
  const div3 = divisions[2] || 'Division C';
  return [
    {
      id: 'bc-001',
      name: 'Parametric Catastrophe Insurance Platform',
      description: 'Deploy IoT-integrated parametric insurance products for natural catastrophe coverage — automating claims settlement via satellite and seismic sensor data, eliminating adjuster delays for earthquake and flood events.',
      bu: div1,
      division: div1,
      sponsor: 'Chief Underwriting Officer',
      status: 'review',
      score: 87,
      totalInvestment: 14200000,
      expectedRoi: '42%',
      npv: 5800000,
      irr: '18.5%',
      paybackPeriod: '22 months',
      riskLevel: 'medium',
      strategicAlignment: 92,
      benefitCategories: [
        { label: 'New Premium Revenue', value: 18500000, type: 'revenue' },
        { label: 'Claims Processing Savings', value: 4200000, type: 'cost-savings' },
        { label: 'Reinsurance Cost Reduction', value: 3100000, type: 'cost-savings' },
        { label: 'Catastrophe Loss Mitigation', value: 8700000, type: 'risk-reduction' },
      ],
      investmentBreakdown: [
        { category: 'IoT Sensor Network & Integration', capex: 3800000, opex: 420000, year1: 3800000, year2: 420000, year3: 420000 },
        { category: 'Platform Development & AI Models', capex: 4200000, opex: 680000, year1: 4200000, year2: 680000, year3: 680000 },
        { category: 'Regulatory Compliance & Licensing', capex: 1200000, opex: 350000, year1: 1200000, year2: 350000, year3: 350000 },
        { category: 'Change Management & Training', capex: 800000, opex: 200000, year1: 800000, year2: 200000, year3: 200000 },
        { category: 'Contingency (15%)', capex: 1500000, opex: 0, year1: 1500000, year2: 0, year3: 0 },
      ],
      goNoGoCriteria: [
        { criterion: 'Regulatory approval from IVASS for parametric products', weight: 25, score: 70, status: 'partial', evidence: 'Pre-filing submitted; IVASS review in progress — expected Q2 approval' },
        { criterion: 'Reinsurance treaty amendments secured', weight: 20, score: 85, status: 'met', evidence: 'Swiss Re and Munich Re confirmed parametric treaty terms' },
        { criterion: 'IoT sensor vendor selection complete', weight: 15, score: 100, status: 'met', evidence: 'Evaluación completed — Earth Networks selected for seismic; Planet Labs for satellite' },
        { criterion: 'Actuarial model validation (±5% accuracy)', weight: 25, score: 60, status: 'partial', evidence: 'Historical backtesting at ±7.2% — refinement needed on coastal flood models' },
        { criterion: 'Board capital allocation approved', weight: 15, score: 0, status: 'not-met', evidence: 'Scheduled for March board meeting — requires NPV > 20M threshold' },
      ],
      stakeholderFeedback: [
        { name: 'VP Underwriting', role: 'VP Underwriting', division: div1, vote: 'approve', comment: 'Strong differentiation play. Our earthquake exposure in Milano corridor makes this essential. Recommend accelerating coastal flood module.', date: '2026-03-15' },
        { name: 'Chief Actuary', role: 'Chief Actuary', division: 'Enterprise', vote: 'defer', comment: 'Actuarial model needs 2 more iterations. Coastal flood correlation matrix shows 7.2% variance — must get below 5% before go-live.', date: '2026-03-14' },
        { name: 'CTO', role: 'CTO', division: 'Enterprise', vote: 'approve', comment: 'Technical architecture is sound. IoT integration layer can leverage existing telemetry infrastructure from Telematics project.', date: '2026-03-12' },
        { name: 'CFO', role: 'CFO', division: 'Enterprise', vote: 'pending', comment: '', date: '' },
        { name: 'Head of Distribution', role: 'Head of Distribution', division: div1, vote: 'approve', comment: 'Brokers are already asking for parametric products. Competitive gap vs Generali and Allianz Italia — we need to launch by Q3.', date: '2026-03-13' },
      ],
      pipelineSchedule: [
        { phase: 'Phase 1: Earthquake Parametric MVP', plannedStart: '2026-04-01', plannedEnd: '2026-08-30', dependencies: ['IVASS regulatory approval', 'Reinsurance treaty finalization'], resourceConflicts: ['Shares 3 data engineers with Claims Excellence Program'], riskFactors: ['IVASS approval timeline uncertain', 'IoT vendor onboarding'], confidence: 72 },
        { phase: 'Phase 2: Flood & Landslide Extension', plannedStart: '2026-09-01', plannedEnd: '2027-02-28', dependencies: ['Phase 1 go-live', 'Coastal actuarial model validation'], resourceConflicts: ['Overlaps with Cloud Migration Q4 sprint'], riskFactors: ['El Niño weather pattern may impact data collection', 'Actuarial model refinement'], confidence: 58 },
        { phase: 'Phase 3: Agricultural & Micro-Insurance', plannedStart: '2027-03-01', plannedEnd: '2027-08-31', dependencies: ['Phase 2 learnings', 'Rural distribution network'], resourceConflicts: ['Welfare Italia resource overlap'], riskFactors: ['Rural connectivity for IoT sensors', 'Micro-insurance pricing complexity'], confidence: 45 },
      ],
      aiRecommendations: [
        { type: 'opportunity', text: 'Bundle with micro-insurance for Welfare Italia — 340K underserved households in earthquake-prone zones represent untapped premium pool', impact: `+${cs()}8.2M Year 2 premium` },
        { type: 'risk', text: 'Actuarial model variance at 7.2% exceeds 5% threshold — coastal flood correlation requires additional 18 months of satellite data calibration', impact: `${cs()}2.1M reserve risk` },
        { type: 'improvement', text: 'Integrate with existing Telematics IoT infrastructure to reduce sensor deployment cost by 35% and accelerate Phase 1 by 6 weeks', impact: `${cs()}1.3M CAPEX savings` },
        { type: 'opportunity', text: 'First-mover advantage in Italian parametric market — Generali and Allianz Italia have no announced plans; 12-month competitive window', impact: 'Market leadership' },
      ],
      linkedProjects: ['Claims Excellence Program', 'Innovation and Inclusive Products', 'Welfare Italia Expansion'],
      governanceStage: 'Investment Committee',
      nextMilestone: 'Board Capital Allocation Review — Mar 28',
      competitiveContext: 'No Italian insurer currently offers parametric products at scale. Generali exploring traditional cat bonds only. First-mover advantage estimated at 12-18 months.',
      regulatoryImpact: 'IVASS regulatory sandbox framework (Regolamento IVASS N° 2429-2021) expanded in 2024 to allow innovative insurance products including parametric triggers. Pre-filing submitted Dec 2025.',
    },
    {
      id: 'bc-002',
      name: 'AI-Powered Claims Triage & Fraud Detection',
      description: 'Implement machine learning models for real-time claims triage, automated fraud detection, and straight-through processing for low-complexity motor and property claims — targeting 60% STP rate from current 22%.',
      bu: div1,
      division: div1,
      sponsor: 'VP Claims Operations',
      status: 'approved',
      score: 93,
      totalInvestment: 8700000,
      expectedRoi: '58%',
      npv: 4900000,
      irr: '23.4%',
      paybackPeriod: '11 months',
      riskLevel: 'low',
      strategicAlignment: 96,
      benefitCategories: [
        { label: 'Claims Handler FTE Optimization', value: 12400000, type: 'cost-savings' },
        { label: 'Fraud Detection Savings', value: 8900000, type: 'risk-reduction' },
        { label: 'Customer Retention from Faster Settlement', value: 6200000, type: 'revenue' },
        { label: 'Combined Ratio Improvement (1.8pp)', value: 23400000, type: 'cost-savings' },
      ],
      investmentBreakdown: [
        { category: 'ML Model Development & Training', capex: 2800000, opex: 450000, year1: 2800000, year2: 450000, year3: 450000 },
        { category: 'Claims Platform Integration', capex: 2200000, opex: 380000, year1: 2200000, year2: 380000, year3: 380000 },
        { category: 'Fraud Analytics Engine', capex: 1800000, opex: 320000, year1: 1800000, year2: 320000, year3: 320000 },
        { category: 'OCM & Claims Handler Reskilling', capex: 600000, opex: 150000, year1: 600000, year2: 150000, year3: 150000 },
        { category: 'Contingency (10%)', capex: 870000, opex: 0, year1: 870000, year2: 0, year3: 0 },
      ],
      goNoGoCriteria: [
        { criterion: 'ML model accuracy > 94% on historical claims', weight: 30, score: 96, status: 'met', evidence: 'Model achieved 96.3% accuracy on 5-year claims dataset (847K claims)' },
        { criterion: 'IVASS data privacy compliance confirmed', weight: 20, score: 100, status: 'met', evidence: 'Legal review complete — compliant with GDPR (Regolamento UE 2016/679)' },
        { criterion: 'Claims handler union consultation complete', weight: 15, score: 90, status: 'met', evidence: 'Sindicato agreement signed — reskilling program accepted with 18-month transition' },
        { criterion: 'Integration with legacy SISCLA system validated', weight: 20, score: 85, status: 'met', evidence: 'API bridge tested successfully — 99.2% data mapping accuracy' },
        { criterion: 'Pilot results from motor claims vertical', weight: 15, score: 92, status: 'met', evidence: '3-month pilot: 58% STP rate achieved, 23% fraud detection improvement' },
      ],
      stakeholderFeedback: [
        { name: 'VP Claims', role: 'VP Claims', division: div1, vote: 'approve', comment: 'Pilot results exceeded expectations. 58% STP in motor claims alone saves 340 handler-hours/month. Scaling to property is the logical next step.', date: '2026-03-10' },
        { name: 'VP Underwriting', role: 'VP Underwriting', division: div1, vote: 'approve', comment: 'Fraud detection intelligence will directly improve our Combined Ratio. Cross-functional benefits to underwriting risk selection.', date: '2026-03-09' },
        { name: 'CTO', role: 'CTO', division: 'Enterprise', vote: 'approve', comment: 'Architecture leverages existing cloud infrastructure. MLOps pipeline is production-ready. Recommend scaling to health claims in Phase 3.', date: '2026-03-08' },
        { name: 'CFO', role: 'CFO', division: 'Enterprise', vote: 'approve', comment: 'Fastest payback in the portfolio at 11 months. NPV of 35.8M makes this a clear capital allocation priority. Approved for immediate execution.', date: '2026-03-11' },
        { name: 'Head of Customer Experience', role: 'Head of Customer Experience', division: div1, vote: 'approve', comment: 'NPS data shows claims speed is #1 driver of policyholder satisfaction. This directly addresses our 78→85 NPS target.', date: '2026-03-10' },
      ],
      pipelineSchedule: [
        { phase: 'Phase 1: Motor Claims STP Scale-up', plannedStart: '2026-04-01', plannedEnd: '2026-07-31', dependencies: ['SISCLA API bridge deployment'], resourceConflicts: [], riskFactors: ['Legacy system stability during migration'], confidence: 92 },
        { phase: 'Phase 2: Property & Fire Claims', plannedStart: '2026-08-01', plannedEnd: '2026-11-30', dependencies: ['Phase 1 validation', 'Property claims data model'], resourceConflicts: ['Shares ML engineers with Specialized Underwriting'], riskFactors: ['Property claims complexity higher than motor'], confidence: 78 },
        { phase: 'Phase 3: Health Claims Extension', plannedStart: '2027-01-01', plannedEnd: '2027-06-30', dependencies: ['Phase 2 completion', 'Health division data integration'], resourceConflicts: ['AI Health Claims Processing project overlap — requires coordination'], riskFactors: ['Medical coding complexity', 'Provider network data quality'], confidence: 65 },
      ],
      aiRecommendations: [
        { type: 'opportunity', text: 'Expand fraud detection to include provider network analytics in health claims — estimated 4.2% of health claims have billing irregularities', impact: `+${cs()}6.8M fraud savings` },
        { type: 'improvement', text: 'Add explainability layer for regulatory audits — IVASS increasingly requiring model interpretability for automated decisions', impact: 'Regulatory compliance' },
        { type: 'opportunity', text: 'License fraud detection models to Reale Mutua and other non-competing insurers as SaaS revenue stream', impact: `+${cs()}2.4M annual licensing` },
      ],
      linkedProjects: ['Claims Excellence Program', 'AI Health Claims Processing', 'Cloud Migration Program'],
      governanceStage: 'Execution',
      nextMilestone: 'Phase 1 Motor STP Go-Live — Apr 15',
      competitiveContext: 'Generali invested €5M in claims automation in 2025 but achieved only 31% STP. Our pilot at 58% STP demonstrates superior model performance.',
      regulatoryImpact: 'Automated claims decisions require audit trail per IVASS risk management framework and GDPR (Regolamento UE 2016/679) data protection requirements. Explainability module addresses regulatory compliance.',
    },
    {
      id: 'bc-003',
      name: 'Vida Digital: Mobile-First Life & Savings Platform',
      description: 'Build a mobile-native platform for life insurance and investment-linked savings products targeting millennials and Gen-Z — featuring micro-premiums, gamified financial wellness, and embedded insurance via fintech partnerships.',
      bu: div2,
      division: div2,
      sponsor: 'SVP Individual Life',
      status: 'review',
      score: 79,
      totalInvestment: 11500000,
      expectedRoi: '36%',
      npv: 4200000,
      irr: '15.2%',
      paybackPeriod: '26 months',
      riskLevel: 'medium',
      strategicAlignment: 88,
      benefitCategories: [
        { label: 'New Individual Life Premiums', value: 14800000, type: 'revenue' },
        { label: 'Distribution Cost Reduction (Digital vs Broker)', value: 3200000, type: 'cost-savings' },
        { label: 'AUM Growth (Investment-Linked Products)', value: 8400000, type: 'revenue' },
        { label: 'Customer Lifetime Value Increase', value: 4600000, type: 'revenue' },
      ],
      investmentBreakdown: [
        { category: 'Mobile Platform Development', capex: 3500000, opex: 520000, year1: 3500000, year2: 520000, year3: 520000 },
        { category: 'Product Design & Actuarial Development', capex: 2200000, opex: 380000, year1: 2200000, year2: 380000, year3: 380000 },
        { category: 'Fintech Partnership Integration (Satispay users)', capex: 1800000, opex: 290000, year1: 1800000, year2: 290000, year3: 290000 },
        { category: 'Marketing & Customer Acquisition', capex: 2000000, opex: 1500000, year1: 2000000, year2: 1500000, year3: 1500000 },
        { category: 'Compliance & Product Registration', capex: 800000, opex: 120000, year1: 800000, year2: 120000, year3: 120000 },
        { category: 'Contingency (12%)', capex: 1200000, opex: 0, year1: 1200000, year2: 0, year3: 0 },
      ],
      goNoGoCriteria: [
        { criterion: 'Satispay users embedded insurance API agreement', weight: 25, score: 65, status: 'partial', evidence: 'Satispay LOI signed; Satispay B in commercial negotiation. Revenue share at 82/18 — target is 85/15' },
        { criterion: 'Micro-premium product approval from IVASS', weight: 20, score: 40, status: 'not-met', evidence: 'IVASS requires minimum sum assured of €10,000 for life products — micro-product framework under regulatory sandbox discussion' },
        { criterion: 'Target market research validation (n>2000)', weight: 15, score: 100, status: 'met', evidence: 'Survey of 2,847 millennials: 67% interested in mobile life products, 82% prefer micro-premium model' },
        { criterion: 'Unit economics positive by Month 18', weight: 25, score: 75, status: 'partial', evidence: 'Customer acquisition cost modeled at €45 — lifetime value €1,240. Positive at Month 22, needs optimization to reach Month 18' },
        { criterion: 'Technology platform scalability to 500K users', weight: 15, score: 85, status: 'met', evidence: 'Cloud-native architecture load-tested to 750K concurrent users' },
      ],
      stakeholderFeedback: [
        { name: 'SVP Individual Life', role: 'SVP Individual Life', division: div2, vote: 'approve', comment: 'Our average policyholder age is 47. Without digital channels we lose the next generation entirely. This is existential, not optional.', date: '2026-03-14' },
        { name: 'Head of Distribution', role: 'Head of Distribution', division: div1, vote: 'approve', comment: 'The partner wallet has 15M users in Italy. Even 1% conversion = 150K new policyholders. Our entire broker network sells 200K policies/year. The math is compelling.', date: '2026-03-13' },
        { name: 'Chief Actuary', role: 'Chief Actuary', division: 'Enterprise', vote: 'defer', comment: 'Micro-premium mortality tables need validation. Anti-selection risk in voluntary digital products could spike loss ratios 8-12pp above traditional channel.', date: '2026-03-12' },
        { name: 'CFO', role: 'CFO', division: 'Enterprise', vote: 'defer', comment: 'NPV is attractive but payback at 26 months is long. Would approve if marketing spend can be staged — €2M upfront is aggressive before product-market fit is proven.', date: '2026-03-15' },
        { name: 'Head of Customer Experience', role: 'Head of Customer Experience', division: div1, vote: 'approve', comment: 'Gamified wellness features tested extremely well in focus groups. Financial literacy angle aligns with our brand positioning and IVASS consumer protection mandate.', date: '2026-03-11' },
      ],
      pipelineSchedule: [
        { phase: 'Phase 1: Core Platform & Term Life MVP', plannedStart: '2026-06-01', plannedEnd: '2026-11-30', dependencies: ['IVASS micro-premium sandbox approval', 'Satispay API integration'], resourceConflicts: ['Mobile developers shared with Productive Channels Digitalization'], riskFactors: ['IVASS regulatory timeline', 'Fintech partnership commercial terms'], confidence: 62 },
        { phase: 'Phase 2: Savings & Investment-Linked Products', plannedStart: '2027-01-01', plannedEnd: '2027-06-30', dependencies: ['Phase 1 product-market fit validation', 'SMV investment product approval'], resourceConflicts: ['Actuarial team stretched across 3 product launches'], riskFactors: ['Investment product regulation complexity', 'Market volatility impact on AUM'], confidence: 50 },
        { phase: 'Phase 3: Satispay B Integration & Embedded Insurance', plannedStart: '2027-07-01', plannedEnd: '2027-12-31', dependencies: ['Phase 2 success metrics', 'Satispay B commercial agreement'], resourceConflicts: ['Innovation and Inclusive Products overlap'], riskFactors: ['Competitor response from Generali digital products', 'Fintech regulatory changes'], confidence: 40 },
      ],
      aiRecommendations: [
        { type: 'risk', text: 'IVASS micro-premium regulatory sandbox has no guaranteed timeline — 40% chance of 6+ month delay based on historical IVASS sandbox decisions', impact: '6-month delay risk' },
        { type: 'improvement', text: 'Stage marketing spend: €500K for MVP validation, then €1.5M only after product-market fit confirmed at Month 6 — reduces downside by 75%', impact: `${cs()}1.5M risk reduction` },
        { type: 'opportunity', text: 'Partner with Unipol Gruppo Capital for investment-linked products — shared distribution and compliance infrastructure saves €1.8M', impact: `${cs()}1.8M CAPEX savings` },
        { type: 'risk', text: 'Anti-selection risk in digital voluntary life requires enhanced underwriting rules — mortality uplift of 15-20% should be priced into micro-premiums', impact: 'Loss ratio protection' },
      ],
      linkedProjects: ['Distribution Channel Expansion', 'Productive Channels Digitalization', 'Innovation and Inclusive Products'],
      governanceStage: 'Investment Committee',
      nextMilestone: 'IVASS Sandbox Decision — Apr 15',
      competitiveContext: 'Poste Vita offers digital life products (PostaPrevidenza, PostaFuturo) through their top-rated mobile app with ~1.8M customers. Intesa Sanpaolo Vita growing rapidly (+3.2pp market share in 2024). Digital-first window narrowing.',
      regulatoryImpact: 'IVASS regulatory sandbox (Regolamento IVASS N° 2429-2021, expanded 2024) allows testing innovative insurance products. Micro-premium life product application submitted Jan 2026.',
    },
    {
      id: 'bc-004',
      name: 'Oncology Center of Excellence Expansion',
      description: 'Expand the oncology care network from 3 to 8 centers across Italy, deploy AI-assisted diagnostic imaging, and implement precision medicine pathways — targeting 30% reduction in time-to-treatment and 15% improvement in patient outcomes.',
      bu: div3,
      division: div3,
      sponsor: 'Medical Director — Health Division',
      status: 'approved',
      score: 91,
      totalInvestment: 22800000,
      expectedRoi: '28%',
      npv: 4600000,
      irr: '13.8%',
      paybackPeriod: '30 months',
      riskLevel: 'medium',
      strategicAlignment: 94,
      benefitCategories: [
        { label: 'Premium Retention (Reduced Churn)', value: 18200000, type: 'revenue' },
        { label: 'Medical Loss Ratio Improvement', value: 14600000, type: 'cost-savings' },
        { label: 'New Corporate Health Plan Revenue', value: 9800000, type: 'revenue' },
        { label: 'Reinsurance Cost Reduction (Better Outcomes)', value: 4200000, type: 'cost-savings' },
      ],
      investmentBreakdown: [
        { category: 'Physical Center Buildout (5 new centers)', capex: 12000000, opex: 2400000, year1: 8000000, year2: 4000000, year3: 2400000 },
        { category: 'AI Diagnostic Imaging System', capex: 3200000, opex: 580000, year1: 3200000, year2: 580000, year3: 580000 },
        { category: 'Precision Medicine IT Platform', capex: 2800000, opex: 420000, year1: 2800000, year2: 420000, year3: 420000 },
        { category: 'Medical Staff Recruitment & Training', capex: 2400000, opex: 1800000, year1: 2400000, year2: 1800000, year3: 1800000 },
        { category: 'Contingency (10%)', capex: 2400000, opex: 0, year1: 1500000, year2: 900000, year3: 0 },
      ],
      goNoGoCriteria: [
        { criterion: 'Ministero della Salute facility licensing for 5 new locations', weight: 25, score: 80, status: 'met', evidence: '3 of 5 licenses approved; Roma and Napoli pending — expected Q2 approval' },
        { criterion: 'Oncologist recruitment pipeline (15 specialists)', weight: 20, score: 70, status: 'partial', evidence: '9 of 15 oncologists signed; 6 positions in active recruitment — competitive salary benchmarking completed' },
        { criterion: 'AI diagnostic imaging FDA/CE clearance equivalent', weight: 15, score: 100, status: 'met', evidence: 'Selected PathAI platform — DIGEMID registration complete for Italy market' },
        { criterion: 'Reinsurance support for expanded health book', weight: 20, score: 95, status: 'met', evidence: 'Gen Re confirmed excess of loss cover for expanded oncology portfolio at favorable terms' },
        { criterion: 'Corporate client pipeline > €15M annual premium', weight: 20, score: 88, status: 'met', evidence: 'LOIs from three Tier-1 corporate clients — combined annual premium €18.4M' },
      ],
      stakeholderFeedback: [
        { name: 'Medical Director', role: 'Medical Director', division: div3, vote: 'approve', comment: 'AI-assisted imaging detected 23% more early-stage cancers in our pilot. Time-to-treatment reduced from 42 to 28 days. Clinical outcomes data is compelling.', date: '2026-03-16' },
        { name: 'CFO', role: 'CFO', division: 'Enterprise', vote: 'approve', comment: 'Largest CAPEX in the portfolio but corporate client pipeline de-risks revenue side. €18.4M in LOIs covers 80% of breakeven. Approved with staged disbursement.', date: '2026-03-15' },
        { name: 'SVP Individual Life', role: 'SVP Individual Life', division: div2, vote: 'approve', comment: 'Cross-sell opportunity is significant — cancer rider attachment to life policies could add €3.2M in annual premium from existing Ramos de Vida book.', date: '2026-03-14' },
        { name: 'Chief Actuary', role: 'Chief Actuary', division: 'Enterprise', vote: 'approve', comment: 'Medical loss ratio improvement of 2.1pp validated against Singapore and Australian benchmarks. Conservative estimate — upside potential of 3.5pp with precision medicine.', date: '2026-03-13' },
        { name: 'CTO', role: 'CTO', division: 'Enterprise', vote: 'approve', comment: 'PathAI integration is straightforward. PACS interface standardized. Main risk is regional connectivity for remote centers — recommending Starlink backup.', date: '2026-03-12' },
      ],
      pipelineSchedule: [
        { phase: 'Phase 1: Milano Hub & AI Imaging Deployment', plannedStart: '2026-04-01', plannedEnd: '2026-09-30', dependencies: ['AI platform DIGEMID registration', 'Milano center renovation'], resourceConflicts: [], riskFactors: ['Medical equipment supply chain delays', 'Specialist recruitment timeline'], confidence: 88 },
        { phase: 'Phase 2: Roma & Napoli Centers', plannedStart: '2026-10-01', plannedEnd: '2027-03-31', dependencies: ['Ministero della Salute regional licenses', 'Phase 1 operational validation'], resourceConflicts: ['Health Network Expansion resource overlap'], riskFactors: ['Regional licensing timeline', 'Specialist relocation challenges'], confidence: 72 },
        { phase: 'Phase 3: Cusco, Piura & Chiclayo', plannedStart: '2027-04-01', plannedEnd: '2027-12-31', dependencies: ['Phase 2 operational metrics', 'Regional demand validation'], resourceConflicts: ['Capital allocation competition with FY2027 projects'], riskFactors: ['Tier-3 city market demand uncertainty', 'Connectivity infrastructure'], confidence: 55 },
      ],
      aiRecommendations: [
        { type: 'opportunity', text: 'Cancer rider cross-sell to Ramos de Vida policyholders — 180K eligible policies with estimated 8% attachment rate = 14,400 new riders', impact: `+${cs()}3.2M annual premium` },
        { type: 'improvement', text: 'Deploy telemedicine for regional centers to reduce specialist travel costs by 40% and increase patient throughput by 25%', impact: `${cs()}1.8M annual OpEx savings` },
        { type: 'opportunity', text: 'Data monetization opportunity — anonymized oncology outcomes database for pharma research partnerships', impact: `+${cs()}1.5M annual revenue` },
      ],
      linkedProjects: ['AI Health Claims Processing', 'Health Network Expansion Program'],
      governanceStage: 'Execution',
      nextMilestone: 'Milano Hub Renovation Complete — May 15',
      competitiveContext: 'Oncosalud (Auna Group) dominates with ~1M affiliates and 69.9% 5-year survival rate. Our differentiation: AI-powered precision medicine and integrated insurance-care model.',
      regulatoryImpact: 'Ministero della Salute facility licensing and DIGEMID medical device registration required. Agenas quality accreditation targeted within 12 months of each center opening.',
    },
    {
      id: 'bc-005',
      name: 'Welfare Italia — Satispay-Embedded Micro-Insurance',
      description: 'Launch mass-market micro-insurance products embedded in the partner digital wallet — targeting 500K new policyholders in Year 1 with personal accident, device protection, and natural disaster coverage at €3-15/month premium.',
      bu: div1,
      division: div1,
      sponsor: 'VP Innovation & Digital',
      status: 'rejected',
      score: 38,
      totalInvestment: 6800000,
      expectedRoi: '48%',
      npv: 3400000,
      irr: '21.6%',
      paybackPeriod: '16 months',
      riskLevel: 'critical',
      strategicAlignment: 90,
      benefitCategories: [
        { label: 'Micro-Premium Revenue (500K policies)', value: 12000000, type: 'revenue' },
        { label: 'Cross-sell Pipeline to Traditional Products', value: 4800000, type: 'revenue' },
        { label: 'Brand Awareness & Market Share', value: 2400000, type: 'capability' },
        { label: 'Financial Inclusion ESG Score Impact', value: 1200000, type: 'capability' },
      ],
      investmentBreakdown: [
        { category: 'Satispay API Integration & Embedded UX', capex: 1800000, opex: 340000, year1: 1800000, year2: 340000, year3: 340000 },
        { category: 'Product Development & Pricing', capex: 1200000, opex: 280000, year1: 1200000, year2: 280000, year3: 280000 },
        { category: 'Claims Automation (STP)', capex: 1400000, opex: 220000, year1: 1400000, year2: 220000, year3: 220000 },
        { category: 'Customer Acquisition & Marketing', capex: 1500000, opex: 1200000, year1: 1500000, year2: 1200000, year3: 800000 },
        { category: 'Contingency (15%)', capex: 900000, opex: 0, year1: 900000, year2: 0, year3: 0 },
      ],
      goNoGoCriteria: [
        { criterion: 'Satispay commercial partnership finalized', weight: 30, score: 25, status: 'not-met', evidence: 'Negotiations stalled — BPER Banca demanding 25% revenue share and data exclusivity. Gap too wide to close this quarter. No signed agreement.' },
        { criterion: 'IVASS micro-insurance product registration', weight: 25, score: 10, status: 'not-met', evidence: 'IVASS micro-insurance regulatory framework still in draft stage with no committed timeline. Cannot launch without regulatory approval — earliest realistic date pushed to Q1 2027.' },
        { criterion: 'Claims STP rate > 80% for micro products', weight: 20, score: 52, status: 'not-met', evidence: 'Prototype achieves only 52% STP after retesting — device protection and natural disaster claim types require manual review workflows not yet built.' },
        { criterion: 'Unit economics positive at 300K policies', weight: 15, score: 35, status: 'not-met', evidence: 'Revised CAC at €18 per policyholder (up from €12 estimate). Breakeven now requires 520K policies — well above Year 1 target of 500K. Negative unit economics confirmed.' },
        { criterion: 'Anti-fraud controls for mass digital channel', weight: 10, score: 30, status: 'not-met', evidence: 'No ML fraud detection in place. Device fingerprinting not implemented. At-scale fraud exposure estimated at 8-12% of claims — unacceptable for launch.' },
      ],
      stakeholderFeedback: [
        { name: 'Head of Distribution', role: 'Head of Distribution', division: div1, vote: 'approve', comment: 'The partner wallet has 15M users — even conservative 3% conversion gives us 450K new policyholders. This is the biggest distribution opportunity in Italian insurance history.', date: '2026-03-16' },
        { name: 'Chief Actuary', role: 'Chief Actuary', division: 'Enterprise', vote: 'reject', comment: 'Cannot approve. Loss ratio projections are unreliable without IVASS-approved product framework. Anti-selection risk in unscreened digital populations is 30-40% above book. Fraud exposure at 8-12% is unacceptable. Revisit only after regulatory framework is finalized.', date: '2026-03-15' },
        { name: 'CFO', role: 'CFO', division: 'Enterprise', vote: 'reject', comment: 'NO-GO. Three fatal blockers: (1) IVASS regulatory timeline is indefinite, (2) Satispay revenue share at 25% destroys margins, (3) unit economics are negative — breakeven requires 520K policies, exceeding Year 1 target. Parking this until at least 2 of 3 blockers are resolved.', date: '2026-03-14' },
        { name: 'VP Underwriting', role: 'VP Underwriting', division: div1, vote: 'defer', comment: 'Strategic vision is sound but execution conditions not met. Natural disaster micro-coverage needs the parametric platform first. Recommend revisiting after parametric MVP proves the trigger mechanism works.', date: '2026-03-13' },
        { name: 'Head of Customer Experience', role: 'Head of Customer Experience', division: div1, vote: 'approve', comment: 'Focus group data is overwhelming — 82% of partner wallet users interested in €5/month accident coverage. This meets real unmet need in Italian market. Disappointed by NO-GO but understand the blockers.', date: '2026-03-12' },
      ],
      pipelineSchedule: [
        { phase: 'Phase 1: Personal Accident on Satispay', plannedStart: '2026-07-01', plannedEnd: '2026-12-31', dependencies: ['Satispay commercial agreement — NOT SECURED', 'IVASS micro-insurance approval — NO TIMELINE', 'Claims STP optimization — BELOW THRESHOLD'], resourceConflicts: ['Shares platform team with Vida Digital', 'Claims automation team stretched across 3 initiatives'], riskFactors: ['IVASS regulatory framework indefinite', 'Satispay revenue share gap unbridgeable at 25% vs 18%', 'Anti-fraud controls not built', 'Negative unit economics'], confidence: 8 },
        { phase: 'Phase 2: Device Protection & Natural Disaster', plannedStart: '2027-01-01', plannedEnd: '2027-06-30', dependencies: ['Phase 1 — BLOCKED', 'Parametric platform integration'], resourceConflicts: ['Parametric platform team dependency'], riskFactors: ['Phase 1 must launch first', 'Device protection claims complexity'], confidence: 5 },
        { phase: 'Phase 3: Satispay B, BIM & Marketplace Expansion', plannedStart: '2027-07-01', plannedEnd: '2027-12-31', dependencies: ['Phase 2 — BLOCKED', 'Additional fintech partnerships'], resourceConflicts: ['Distribution Channel Expansion overlap'], riskFactors: ['All prior phases blocked', 'Market conditions may change'], confidence: 3 },
      ],
      aiRecommendations: [
        { type: 'risk', text: 'IVASS micro-insurance framework has no committed timeline — 55% probability of Q3 2026 approval based on regulatory pattern analysis. Recommend parallel track with traditional product registration as backup', impact: '3-6 month delay risk' },
        { type: 'improvement', text: 'Negotiate Satispay revenue share at 20% (vs their 25% ask) by offering Satispay co-branded insurance products and shared customer data insights', impact: `${cs()}1.2M annual margin improvement` },
        { type: 'opportunity', text: 'Bundle with Welfare Italia government financial inclusion initiative — potential for IVASS fast-track approval and government premium subsidies', impact: `${cs()}2.4M subsidy opportunity` },
        { type: 'risk', text: 'At-scale fraud risk: device protection claims in digital-only channel historically see 8-12% fraud rate vs 3% in traditional. Invest in ML fraud detection before launch', impact: `${cs()}960K fraud exposure` },
      ],
      linkedProjects: ['Welfare Italia Expansion', 'Parametric Catastrophe Insurance Platform', 'Distribution Channel Expansion'],
      governanceStage: 'Review & Approval',
      nextMilestone: 'REJECTED — Revisit Q1 2027 pending IVASS framework',
      competitiveContext: 'Allianz Italia partnered with another fintech for travel insurance (limited scope). No insurer has embedded micro-insurance in Satispay. First-mover window exists but cannot be captured without regulatory clarity.',
      regulatoryImpact: 'BLOCKER: IVASS micro-insurance framework not finalized. No regulatory sandbox timeline. Cannot proceed without Regolamento IVASS — investment committee will not approve capital allocation.',
    },
    {
      id: 'bc-006',
      name: 'Corporate Health Risk Analytics Platform',
      description: 'Deploy predictive health analytics for corporate clients — real-time workforce health dashboards, claims prediction models, and wellness program ROI tracking. Target: reduce corporate client medical loss ratio by 4pp through proactive interventions.',
      bu: div3,
      division: div3,
      sponsor: 'VP Corporate Health Sales',
      status: 'review',
      score: 82,
      totalInvestment: 7400000,
      expectedRoi: '38%',
      npv: 3100000,
      irr: '17.2%',
      paybackPeriod: '19 months',
      riskLevel: 'low',
      strategicAlignment: 86,
      benefitCategories: [
        { label: 'Medical Loss Ratio Improvement (4pp)', value: 16800000, type: 'cost-savings' },
        { label: 'Corporate Client Retention', value: 5200000, type: 'revenue' },
        { label: 'New Corporate Client Acquisition', value: 3800000, type: 'revenue' },
        { label: 'Wellness Program Revenue', value: 2400000, type: 'revenue' },
      ],
      investmentBreakdown: [
        { category: 'Analytics Platform Development', capex: 2800000, opex: 420000, year1: 2800000, year2: 420000, year3: 420000 },
        { category: 'Data Integration & Warehousing', capex: 1600000, opex: 280000, year1: 1600000, year2: 280000, year3: 280000 },
        { category: 'Client Dashboard & Reporting', capex: 1200000, opex: 180000, year1: 1200000, year2: 180000, year3: 180000 },
        { category: 'Wellness Program Design & Partners', capex: 900000, opex: 450000, year1: 900000, year2: 450000, year3: 450000 },
        { category: 'Contingency (12%)', capex: 900000, opex: 0, year1: 900000, year2: 0, year3: 0 },
      ],
      goNoGoCriteria: [
        { criterion: 'Data privacy compliance (Ley 29733)', weight: 25, score: 90, status: 'met', evidence: 'Legal review complete — anonymization framework approved for aggregate corporate dashboards' },
        { criterion: 'Pilot with 3 corporate clients validated', weight: 25, score: 85, status: 'met', evidence: 'BPER Banca, Antamina, Buenaventura pilots showed 3.2pp MLR improvement in 6-month period' },
        { criterion: 'Predictive model accuracy > 85%', weight: 20, score: 88, status: 'met', evidence: 'Chronic disease prediction model at 87.3% accuracy on 3-year claims history' },
        { criterion: 'Wellness partner ecosystem established', weight: 15, score: 70, status: 'partial', evidence: 'Agreements with 2 of 4 target wellness providers — gym chains and mental health platforms' },
        { criterion: 'Sales pipeline > €8M annual premium', weight: 15, score: 95, status: 'met', evidence: 'Pipeline at €11.2M from 12 corporate prospects including 3 mining companies' },
      ],
      stakeholderFeedback: [
        { name: 'Medical Director', role: 'Medical Director', division: div3, vote: 'approve', comment: 'Pilot data is strong — 3.2pp MLR improvement at BPER Banca alone saves €4.8M annually. Predictive chronic disease management is the future of corporate health.', date: '2026-03-15' },
        { name: 'CFO', role: 'CFO', division: 'Enterprise', vote: 'approve', comment: 'Solid unit economics. Corporate pipeline de-risks revenue side. Fast payback at 19 months with low execution risk given successful pilot.', date: '2026-03-14' },
        { name: 'CTO', role: 'CTO', division: 'Enterprise', vote: 'approve', comment: 'Platform architecture reuses 60% of existing data warehouse infrastructure. ML models can be trained incrementally. Low technical risk.', date: '2026-03-13' },
        { name: 'SVP Individual Life', role: 'SVP Individual Life', division: div2, vote: 'approve', comment: 'Corporate wellness data creates incredible cross-sell signals for group life products. Request data sharing agreement between divisions.', date: '2026-03-12' },
      ],
      pipelineSchedule: [
        { phase: 'Phase 1: Core Analytics Platform & Dashboard', plannedStart: '2026-05-01', plannedEnd: '2026-09-30', dependencies: ['Data warehouse migration', 'Privacy compliance framework'], resourceConflicts: ['Data engineering team shared with AI Claims project'], riskFactors: ['Data quality from legacy EPS systems'], confidence: 82 },
        { phase: 'Phase 2: Predictive Models & Wellness Integration', plannedStart: '2026-10-01', plannedEnd: '2027-02-28', dependencies: ['Phase 1 platform', 'Wellness partner agreements'], resourceConflicts: [], riskFactors: ['Model drift in new corporate populations', 'Wellness provider integration complexity'], confidence: 72 },
        { phase: 'Phase 3: Scale to Mining & Energy Vertical', plannedStart: '2027-03-01', plannedEnd: '2027-08-31', dependencies: ['Phase 2 MLR validation', 'Mining sector sales pipeline conversion'], resourceConflicts: ['Health Network Expansion competing for resources'], riskFactors: ['Remote site connectivity', 'Occupational health data integration'], confidence: 60 },
      ],
      aiRecommendations: [
        { type: 'opportunity', text: 'Mining and energy companies have 2.8x higher health spend — specialized occupational health module for this vertical could command 40% premium pricing', impact: `+${cs()}4.2M premium revenue` },
        { type: 'improvement', text: 'Integrate with Oncology Center diagnostic data for early cancer detection in corporate populations — 15% of corporate claims are oncology-related', impact: `${cs()}2.8M MLR savings` },
        { type: 'opportunity', text: 'Wellness-as-a-Service standalone offering for self-insured corporates — captures market segment currently served by international brokers', impact: `+${cs()}1.8M annual revenue` },
      ],
      linkedProjects: ['AI Health Claims Processing', 'Health Network Expansion Program'],
      governanceStage: 'Technical Review Board',
      nextMilestone: 'Architecture Review Complete — Apr 10',
      competitiveContext: 'Oncosalud (Auna Group) offers basic corporate dashboards. No competitor has predictive analytics or wellness integration. Differentiation opportunity is clear.',
      regulatoryImpact: 'Agenas data sharing guidelines for corporate health analytics. Privacy framework validated with APDP (data protection authority).',
    },
  ];
}

const GOVERNANCE_STAGES = [
  { id: 'ideation', name: 'Ideation', icon: Sparkles },
  { id: 'development', name: 'Business Case Development', icon: FileText },
  { id: 'review', name: 'Review & Approval', icon: CheckCircle2 },
  { id: 'execution', name: 'Execution', icon: Target },
  { id: 'realisation', name: 'Benefits Realisation', icon: TrendingUp }
];

function formatCurrency(value: number): string {
  const { currency, locale } = getActiveCurrencyConfig();
  return formatCompactCurrency(value, currency, locale);
}

function parseMoneyOrNull(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (value == null || !/\d/.test(String(value))) return null;
  const parsed = parseMoney(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function normalizeDbBusinessCase(row: any): any {
  return {
    id: row.id,
    name: row.name,
    description: row.description || '',
    bu: row.divisionName || 'Enterprise',
    division: row.divisionName || 'Enterprise',
    sponsor: row.sponsor || '—',
    status: (row.status || 'review'),
    score: typeof row.score === 'number' ? row.score : parseMoneyOrNull(row.aiScore),
    totalInvestment: parseMoneyOrNull(row.investment),
    totalInvestmentLabel: row.investment || "Not set — owner confirmation required",
    expectedRoi: row.expectedRoi || '',
    npv: parseMoneyOrNull(row.npv),
    npvLabel: row.npv || "Not valued",
    irr: row.irr || '',
    paybackPeriod: row.paybackPeriod || '',
    riskLevel: (row.riskLevel || 'medium'),
    strategicAlignment: parseMoneyOrNull(row.strategicAlignment),
    benefitCategories: (Array.isArray(row.benefitCategories) ? row.benefitCategories : []).map((b: any) => ({
      label: b?.label ?? '',
      value: typeof b?.value === 'number' ? b.value : parseMoney(b?.value),
      type: b?.type || 'capability',
    })),
    investmentBreakdown: (Array.isArray(row.investmentBreakdown) ? row.investmentBreakdown : []).map((r: any) => ({
      category: r?.category ?? '',
      capex: typeof r?.capex === 'number' ? r.capex : parseMoney(r?.capex),
      opex: typeof r?.opex === 'number' ? r.opex : parseMoney(r?.opex),
      year1: typeof r?.year1 === 'number' ? r.year1 : parseMoney(r?.year1),
      year2: typeof r?.year2 === 'number' ? r.year2 : parseMoney(r?.year2),
      year3: typeof r?.year3 === 'number' ? r.year3 : parseMoney(r?.year3),
    })),
    goNoGoCriteria: (Array.isArray(row.goNoGoCriteria) ? row.goNoGoCriteria : []).map((c: any) => ({
      criterion: c?.criterion ?? '',
      weight: typeof c?.weight === 'number' ? c.weight : 0,
      score: typeof c?.score === 'number' ? c.score : 0,
      status: c?.status || 'partial',
      evidence: c?.evidence ?? '',
    })),
    stakeholderFeedback: (Array.isArray(row.stakeholderFeedback) ? row.stakeholderFeedback : []).map((s: any) => ({
      name: s?.name ?? '',
      role: s?.role ?? '',
      division: s?.division ?? '',
      vote: s?.vote || 'pending',
      comment: s?.comment ?? '',
      date: s?.date ?? '',
    })),
    pipelineSchedule: (Array.isArray(row.pipelineSchedule) ? row.pipelineSchedule : []).map((p: any) => ({
      phase: p?.phase ?? '',
      plannedStart: p?.plannedStart ?? '',
      plannedEnd: p?.plannedEnd ?? '',
      confidence: typeof p?.confidence === 'number' ? p.confidence : 0,
      dependencies: Array.isArray(p?.dependencies) ? p.dependencies : [],
      resourceConflicts: Array.isArray(p?.resourceConflicts) ? p.resourceConflicts : [],
      riskFactors: Array.isArray(p?.riskFactors) ? p.riskFactors : [],
    })),
    aiRecommendations: (Array.isArray(row.aiRecommendations) ? row.aiRecommendations : []).map((r: any) => ({
      type: r?.type || 'improvement',
      text: r?.text ?? '',
      impact: r?.impact ?? '',
    })),
    linkedProjects: Array.isArray(row.linkedProjects) ? row.linkedProjects.filter((x: any) => typeof x === 'string') : [],
    governanceStage: row.governanceStage || 'Investment Committee',
    nextMilestone: row.nextMilestone || '',
    competitiveContext: row.competitiveContext || '',
    regulatoryImpact: row.regulatoryImpact || '',
  };
}

export function BusinessCaseAssessment() {
  const companyConfig = useCompanyConfig();
  const companyConfigResolved = useCompanyConfigResolved();
  const isDefault = (companyConfig as any)?.isDefault ?? true;
  const [dbSelectedCase, setDbSelectedCase] = useState<any | null>(null);
  const [selectedCase, setSelectedCase] = useState<BusinessCase | null>(null);
  const [activeTab, setActiveTab] = useState(() => new URLSearchParams(window.location.search).get("view") === "value-pipeline" ? "value-pipeline" : "cases");
  const [detailTab, setDetailTab] = useState('investment');
  const [expandedPhase, setExpandedPhase] = useState<string | null>(null);
  const [votes, setVotes] = useState<Record<string, Record<number, 'up' | 'down'>>>({});
  const [stakeholderVoteDraft, setStakeholderVoteDraft] = useState<"approve" | "defer" | "reject" | "">("");
  const [stakeholderCommentDraft, setStakeholderCommentDraft] = useState("");
  const [stakeholderSaveError, setStakeholderSaveError] = useState("");
  const [stakeholderSavePending, setStakeholderSavePending] = useState(false);
  const deepLinkedCaseId = new URLSearchParams(window.location.search).get("case");
  const lifecycleClassification = useQuery<{
    cases: { lifecycle: LifecycleRecord }[];
    actorId?: string;
    canContribute?: boolean;
  }>({
    queryKey: ["/api/business-case-lifecycle", { configId: companyConfig.id }],
    enabled: companyConfigResolved && companyConfig.id === ALLIANZ_VRO_CONFIG_ID,
    queryFn: async () => {
      const response = await tenantFetch("/api/business-case-lifecycle", {
        headers: { "x-config-id": companyConfig.id },
      });
      if (!response.ok) throw new Error("Case classification could not be loaded.");
      return response.json();
    },
    staleTime: 10_000,
  });
  const selectedLifecycle = selectedCase
    ? lifecycleClassification.data?.cases.find(item => item.lifecycle.caseId === selectedCase.id)?.lifecycle
    : undefined;
  const myStakeholderContribution = selectedLifecycle?.contributions.find(item => item.actorId === lifecycleClassification.data?.actorId);
  const divisions = companyConfig?.divisions?.map((d: { name: string }) => d.name) || ['Division A', 'Division B', 'Division C'];

  // For white-label tenants, load business cases from the DB.
  const { data: tenantBcData, isLoading: isLoadingBc, isError: businessCasesFailed, refetch: retryBusinessCases } = useQuery<{ businessCases: any[] }>({
    queryKey: ['/api/business-cases', { configId: companyConfig.id }],
    queryFn: async () => {
      const r = await tenantFetch('/api/business-cases');
      if (!r.ok) throw new Error('Failed to load business cases');
      return r.json();
    },
    enabled: !isDefault,
    staleTime: 30_000,
  });

  // Task #26 — AIOps Intelligence summary for the BC list (one fetch, all rows).
  // IMPORTANT: This hook must be declared BEFORE any early `return` below so
  // the hook count is stable across renders (Rules of Hooks).
  const { data: aiopsSummaryData, isError: aiopsHasError } = useQuery<{ summary: BusinessCaseAiops[] }>({
    queryKey: ['/api/business-cases/aiops/summary', { configId: companyConfig.id }],
    queryFn: async () => {
      const r = await tenantFetch('/api/business-cases/aiops/summary');
      if (!r.ok) throw new Error('Failed to load AIOps summary');
      return r.json();
    },
    enabled: !isDefault,
    staleTime: 30_000,
    retry: 1,
  });
  const aiopsByCase: Record<string, BusinessCaseAiops> = {};
  for (const a of (aiopsSummaryData?.summary || [])) aiopsByCase[a.businessCaseId] = a;

  useEffect(() => {
    if (companyConfig.id !== ALLIANZ_VRO_CONFIG_ID || !deepLinkedCaseId || !tenantBcData?.businessCases) return;
    const row = tenantBcData.businessCases.find((item: any) => item.id === deepLinkedCaseId);
    if (!row) return;
    setSelectedCase(normalizeDbBusinessCase(row));
    setActiveTab("cases");
    setDetailTab("investment");
  }, [companyConfig.id, deepLinkedCaseId, tenantBcData]);
  useEffect(() => {
    setStakeholderVoteDraft(myStakeholderContribution?.vote || "");
    setStakeholderCommentDraft(myStakeholderContribution?.comment || "");
    setStakeholderSaveError("");
  }, [selectedCase?.id, lifecycleClassification.data?.actorId]);

  if (!isDefault && isLoadingBc) {
    return (
      <Card className="border-dashed">
        <CardContent className="p-8 text-center text-sm text-muted-foreground" data-testid="loading-business-cases">
          Loading business cases…
        </CardContent>
      </Card>
    );
  }

  if (!isDefault && businessCasesFailed) {
    return <Card className="border-destructive/40">
      <CardContent className="p-8 text-center text-sm" data-testid="business-cases-error">
        <p>Business cases could not be loaded. Your data has not been deleted.</p>
        <Button className="mt-3" variant="outline" onClick={() => retryBusinessCases()}>Try again</Button>
      </CardContent>
    </Card>;
  }

  const BUSINESS_CASES: BusinessCase[] = isDefault
    ? getBusinessCases(divisions)
    : ((tenantBcData?.businessCases || []) as any[])
      .filter(row => companyConfig.id !== ALLIANZ_VRO_CONFIG_ID ||
        !lifecycleClassification.data?.cases.some(item => item.lifecycle.caseId === row.id && isOpportunityRecord(item.lifecycle)))
      .map(normalizeDbBusinessCase) as BusinessCase[];
  const saveStakeholderContribution = async () => {
    if (!selectedLifecycle || !stakeholderVoteDraft) return;
    setStakeholderSavePending(true);
    setStakeholderSaveError("");
    try {
      const headers = new Headers({ "Content-Type": "application/json", "x-config-id": companyConfig.id });
      const contributionResponse = await tenantFetch(
        `/api/business-case-lifecycle/${encodeURIComponent(selectedLifecycle.caseId)}/contributions`,
        { method: "POST", headers, body: JSON.stringify({
          expectedVersion: selectedLifecycle.version, vote: stakeholderVoteDraft, comment: stakeholderCommentDraft,
        }) },
      );
      const contributionResult = await contributionResponse.json();
      if (!contributionResponse.ok) throw new Error(contributionResult.error || "Stakeholder input could not be saved.");
      const discoveryResponse = await tenantFetch(
        `/api/business-case-lifecycle/${encodeURIComponent(selectedLifecycle.caseId)}/discover`,
        { method: "POST", headers, body: JSON.stringify({ expectedVersion: contributionResult.lifecycle.version }) },
      );
      const discoveryResult = await discoveryResponse.json();
      if (!discoveryResponse.ok) throw new Error(`Input saved; planning review did not complete: ${discoveryResult.error || "provider unavailable"}`);
      await lifecycleClassification.refetch();
    } catch (error) {
      setStakeholderSaveError(error instanceof Error ? error.message : "Stakeholder input could not be saved.");
      await lifecycleClassification.refetch();
    } finally {
      setStakeholderSavePending(false);
    }
  };

  const handleVote = (caseId: string, recIdx: number, direction: 'up' | 'down') => {
    setVotes(prev => ({
      ...prev,
      [caseId]: { ...prev[caseId], [recIdx]: direction }
    }));
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'approved': return 'bg-green-500 text-white';
      case 'review': return 'bg-amber-500 text-white';
      case 'draft': return 'bg-blue-500 text-white';
      case 'rejected': return 'bg-red-500 text-white';
      case 'deferred': return 'bg-purple-500 text-white';
      default: return 'bg-gray-500 text-white';
    }
  };

  const getRiskColor = (risk: string) => {
    switch (risk) {
      case 'low': return 'text-green-600 bg-green-50';
      case 'medium': return 'text-amber-600 bg-amber-50';
      case 'high': return 'text-red-600 bg-red-50';
      case 'critical': return 'text-red-700 bg-red-100';
      default: return 'text-gray-600 bg-gray-50';
    }
  };

  const getScoreColor = (score: number) => {
    if (score >= 80) return 'var(--color-brand-secondary)';
    if (score >= 60) return 'var(--color-semantic-warning-amber)';
    return 'var(--color-brand-accent)';
  };

  const getVoteIcon = (vote: string) => {
    switch (vote) {
      case 'approve': return <CheckCircle2 size={14} className="text-green-600" />;
      case 'reject': return <XCircle size={14} className="text-red-600" />;
      case 'defer': return <Clock size={14} className="text-amber-600" />;
      case 'pending': return <HelpCircle size={14} className="text-gray-400" />;
      default: return null;
    }
  };

  const getGoNoGoColor = (status: string) => {
    switch (status) {
      case 'met': return 'bg-green-100 border-green-300 text-green-800';
      case 'partial': return 'bg-amber-100 border-amber-300 text-amber-800';
      case 'not-met': return 'bg-red-100 border-red-300 text-red-800';
      default: return 'bg-gray-100 border-gray-300 text-gray-800';
    }
  };

  const getConfidenceColor = (confidence: number) => {
    if (confidence >= 75) return 'text-green-600';
    if (confidence >= 50) return 'text-amber-600';
    return 'text-red-600';
  };

  const goNoGoSummary = (bc: BusinessCase) => {
    const weightedScore = bc.goNoGoCriteria.length
      ? Math.round(bc.goNoGoCriteria.reduce((acc, c) => acc + (c.score * c.weight / 100), 0))
      : null;
    const metCount = bc.goNoGoCriteria.filter(c => c.status === 'met').length;
    const totalCount = bc.goNoGoCriteria.length;
    return { weightedScore, metCount, totalCount };
  };

  const stakeholderSummary = (bc: BusinessCase) => {
    const approvals = bc.stakeholderFeedback.filter(s => s.vote === 'approve').length;
    const defers = bc.stakeholderFeedback.filter(s => s.vote === 'defer').length;
    const rejects = bc.stakeholderFeedback.filter(s => s.vote === 'reject').length;
    const pending = bc.stakeholderFeedback.filter(s => s.vote === 'pending').length;
    return { approvals, defers, rejects, pending, total: bc.stakeholderFeedback.length };
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold flex items-center gap-2" data-testid="text-business-case-title">
            <Brain className="text-[var(--color-brand-primary)]" />
            AI Business Case Project Insights
          </h2>
          <p className="text-muted-foreground">Investment analysis, go/no-go decisions, stakeholder feedback, and pipeline scheduling</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline" className="gap-1">
            <Sparkles size={12} className="text-purple-500" />
            AI-Powered Analysis
          </Badge>
          <Badge variant="outline" className="gap-1">
            {BUSINESS_CASES.length} Business Cases
          </Badge>
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="max-w-full overflow-x-auto">
          <TabsTrigger value="cases" className="gap-2" data-testid="tab-business-cases">
            <FileText size={16} />
            Business Cases
          </TabsTrigger>
          <TabsTrigger value="governance" className="gap-2" data-testid="tab-governance">
            <GitBranch size={16} />
            Change Governance
          </TabsTrigger>
          <TabsTrigger value="pipeline" className="gap-2" data-testid="tab-pipeline">
            <Calendar size={16} />
            Pipeline View
          </TabsTrigger>
          {!isDefault && companyConfig?.id === "ce735bf9-0af1-4f6c-a5d6-2bc36204a9de" && (
            <TabsTrigger value="value-pipeline" className="gap-2" data-testid="tab-strategic-value-pipeline">
              <Sparkles size={16} />
              Strategic Value Pipeline
            </TabsTrigger>
          )}
        </TabsList>

        <TabsContent value="cases" className="space-y-4 mt-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4">
            {BUSINESS_CASES.length === 0 && (
              <div className="sm:col-span-2 xl:col-span-3 2xl:col-span-4 rounded-lg border border-dashed bg-white p-5 text-sm text-muted-foreground" data-testid="empty-business-cases">
                No prospective Business Cases are recorded yet. This screen is for proposed work, not in-flight delivery projects.
              </div>
            )}
            {BUSINESS_CASES.map((bc) => {
              const gng = goNoGoSummary(bc);
              const stk = stakeholderSummary(bc);
              const firstOpenGate = [...bc.goNoGoCriteria]
                .filter((criterion) => criterion.status !== "met")
                .sort((left, right) => left.score - right.score)[0];
              return (
                <motion.div
                  key={bc.id}
                  whileHover={{ scale: 1.01 }}
                  className="cursor-pointer"
                  onClick={() => { setSelectedCase(bc); setDetailTab('investment'); }}
                  data-selected={selectedCase?.id === bc.id ? "true" : "false"}
                  data-testid={`card-business-case-${bc.id}`}
                >
                  <Card className={`border-2 transition-all h-full ${selectedCase?.id === bc.id ? 'border-[var(--color-brand-primary)] shadow-lg' : 'border-transparent hover:border-gray-200'}`}>
                    <CardContent className="p-4">
                      <div className="flex items-start justify-between mb-2">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5 mb-1 flex-wrap">
                            <Badge className={`${getStatusColor(bc.status)} text-xs`}>{bc.status.toUpperCase()}</Badge>
                            <Badge variant="outline" className="max-w-full whitespace-normal break-words text-xs leading-tight">{bc.division}</Badge>
                          </div>
                          <h3 className="font-semibold text-base leading-tight">{bc.name}</h3>
                        </div>
                        <div className="text-right ml-2">
                          <div className="text-2xl font-bold" style={{ color: bc.score == null ? "var(--muted-foreground)" : getScoreColor(bc.score) }}>{bc.score ?? "Not scored"}</div>
                          <div className="text-[10px] text-muted-foreground">AI Score</div>
                        </div>
                      </div>

                      <p className="text-sm text-muted-foreground mb-3 line-clamp-2">{displayValueText(bc.description)}</p>

                      <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 mb-3 text-sm">
                        <div className="flex items-center gap-1">
                          <DollarSign size={12} className="text-muted-foreground shrink-0" />
                          <span className="font-medium">{bc.totalInvestment == null ? bc.totalInvestmentLabel : formatCurrency(bc.totalInvestment)}</span>
                        </div>
                        <div className="flex items-center gap-1">
                          <TrendingUp size={12} className="text-green-600 shrink-0" />
                          <span>{bc.expectedRoi.startsWith("Not valued") ? "ROI:" : "ROI planning estimate:"} {bc.expectedRoi || "Not valued"}</span>
                        </div>
                        <div className="flex items-center gap-1">
                          <BarChart3 size={12} className="text-blue-600 shrink-0" />
                          <span>NPV {bc.npv == null ? bc.npvLabel : formatCurrency(bc.npv)}</span>
                        </div>
                        <div className="flex items-center gap-1">
                          <Clock size={12} className="text-muted-foreground shrink-0" />
                          <span>{bc.paybackPeriod.startsWith("Not valued") ? "Payback:" : "Payback planning estimate:"} {bc.paybackPeriod || "Not valued"}</span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between mb-2 flex-wrap gap-1">
                        <div className="flex items-center gap-1 flex-wrap">
                          <Badge className={`${getRiskColor(bc.riskLevel)} text-xs`}>
                            <Shield size={10} className="mr-1" />
                            {bc.riskLevel === "not-assessed" ? "Risk not assessed" : `${bc.riskLevel} risk`}
                          </Badge>
                          {(() => {
                            const a = aiopsByCase[bc.id];
                            if (!a) return null;
                            const v = a.selection.verdict;
                            const notAssessed = a.source === 'none';
                            const cls = notAssessed ? 'bg-slate-100 text-slate-700 border-slate-200'
                              : v === 'redesign' ? 'bg-red-100 text-red-700 border-red-200'
                              : v === 're-evaluate' ? 'bg-amber-100 text-amber-700 border-amber-200'
                              : 'bg-green-100 text-green-700 border-green-200';
                            const label = notAssessed ? 'OpRisk: Not assessed'
                              : v === 'redesign' ? 'OpRisk: Redesign'
                              : v === 're-evaluate' ? 'OpRisk: Re-evaluate'
                              : 'OpRisk: Proceed';
                            return (
                              <TooltipProvider>
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <Badge
                                      variant="outline"
                                      className={`text-xs cursor-help ${cls}`}
                                      data-testid={`badge-oprisk-${bc.id}`}
                                    >
                                      <Activity size={10} className="mr-1" />
                                      {notAssessed ? label : `${label} · ${a.selection.operationalRiskScore}`}
                                    </Badge>
                                  </TooltipTrigger>
                                  <TooltipContent className="max-w-xs">
                                    <p className="text-xs font-semibold mb-1">
                                      {notAssessed ? "Operational risk has not been assessed" : `Operational risk score: ${a.selection.operationalRiskScore}/100`}
                                    </p>
                                    <p className="text-[11px] text-muted-foreground">
                                      {notAssessed ? a.selection.drivers[0] :
                                       a.source === 'telemetry' ? 'From live AIOps telemetry' :
                                       a.source === 'portfolio-modeled' ? companyConfig.id === "ce735bf9-0af1-4f6c-a5d6-2bc36204a9de" ? 'Linked-project delivery status' : 'Modeled from linked-project status' :
                                       'No linked services or projects'}
                                    </p>
                                  </TooltipContent>
                                </Tooltip>
                              </TooltipProvider>
                            );
                          })()}
                        </div>
                        <div className="text-[10px] text-muted-foreground">IRR: {bc.irr}</div>
                      </div>

                      <div className="flex items-center justify-between pt-2 border-t text-[10px]">
                        <div className="flex items-center gap-2">
                          <TooltipProvider>
                            <Tooltip>
                              <TooltipTrigger>
                                <span className={`font-medium ${gng.weightedScore == null ? 'text-muted-foreground' : gng.weightedScore >= 75 ? 'text-green-600' : gng.weightedScore >= 50 ? 'text-amber-600' : 'text-red-600'}`}>
                                  {gng.weightedScore == null ? "Go/No-Go: Not assessed" : `Go/No-Go: ${gng.metCount}/${gng.totalCount} · ${gng.weightedScore}%`}
                                </span>
                              </TooltipTrigger>
                              <TooltipContent><p>{gng.weightedScore == null ? "No owner-reviewed criteria are recorded." : `Initial planning score: ${gng.weightedScore}%. It is not an owner decision or executive approval.`}</p></TooltipContent>
                            </Tooltip>
                          </TooltipProvider>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-green-600">{stk.approvals}</span>
                          <span className="text-amber-600">{stk.defers}</span>
                          <span className="text-red-600">{stk.rejects}</span>
                          <span className="text-gray-400">{stk.pending}</span>
                          <Users size={10} className="text-muted-foreground" />
                        </div>
                      </div>
                      <div className="mt-2 border-t border-dashed pt-2 text-[10px] leading-relaxed text-muted-foreground">
                        <span className="font-semibold text-indigo-800">Executive assessment:</span>{" "}
                        {bc.npv == null
                          ? "Validate the value model before review."
                          : bc.npv < 0
                            ? "Refine the financial case before review."
                            : gng.weightedScore != null && gng.weightedScore >= 72 && gng.metCount >= 3
                              ? "Prepare for formal review after owner validation."
                              : "Continue validating the case-specific open gates."}{" "}
                        {firstOpenGate && <span>First open gate: {firstOpenGate.criterion}. </span>}
                        <span className="font-medium text-slate-600">Decision not submitted.</span>
                      </div>
                    </CardContent>
                  </Card>
                </motion.div>
              );
            })}
          </div>

          <AnimatePresence>
            {selectedCase && (
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
              >
                <Card className="border-[var(--color-brand-primary)] border-2">
                  <CardHeader className="pb-2">
                    <div className="flex items-center justify-between">
                      <div>
                        <CardTitle className="flex items-center gap-2 text-lg">
                          <Brain className="text-[var(--color-brand-primary)]" />
                          {selectedCase.name}
                        </CardTitle>
                        <p className="text-sm text-muted-foreground mt-1">{displayValueText(selectedCase.description)}</p>
                        <div className="flex flex-wrap items-center gap-2 mt-2 text-xs text-muted-foreground">
                          <Briefcase size={12} /> Sponsor: {selectedCase.sponsor}
                          <span className="mx-1">|</span>
                          <Building2 size={12} /> {selectedCase.division}
                          <span className="mx-1">|</span>
                          Strategic Alignment: <span className="font-medium text-foreground">{selectedCase.strategicAlignment == null ? "Not assessed" : `${selectedCase.strategicAlignment}%`}</span>
                        </div>
                      </div>
                      <Button variant="ghost" size="sm" onClick={() => setSelectedCase(null)} data-testid="button-close-detail">x</Button>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <Tabs value={detailTab} onValueChange={setDetailTab}>
                      <TabsList className="mb-4 max-w-full overflow-x-auto">
                        <TabsTrigger value="investment" className="gap-1 text-xs" data-testid="tab-investment">
                          <PieChart size={14} />
                          Investment
                        </TabsTrigger>
                        <TabsTrigger value="gonogo" className="gap-1 text-xs" data-testid="tab-go-no-go">
                          <Target size={14} />
                          Go / No-Go
                        </TabsTrigger>
                        <TabsTrigger value="feedback" className="gap-1 text-xs" data-testid="tab-feedback">
                          <MessageSquare size={14} />
                          Stakeholders
                        </TabsTrigger>
                        <TabsTrigger value="pipeline" className="gap-1 text-xs" data-testid="tab-schedule">
                          <Calendar size={14} />
                          Pipeline
                        </TabsTrigger>
                        <TabsTrigger value="ai" className="gap-1 text-xs" data-testid="tab-ai-recs">
                          <Sparkles size={14} />
                          AI Insights
                        </TabsTrigger>
                        <TabsTrigger value="aiops" className="gap-1 text-xs" data-testid="tab-aiops">
                          <Activity size={14} />
                          AIOps
                        </TabsTrigger>
                      </TabsList>

                      <TabsContent value="investment" className="space-y-4">
                        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                          <div className="bg-blue-50 rounded-lg p-3 text-center">
                            <div className="text-lg font-bold text-blue-700">{selectedCase.totalInvestment == null ? selectedCase.totalInvestmentLabel : formatCurrency(selectedCase.totalInvestment)}</div>
                            <div className="text-xs text-blue-600">Total Investment</div>
                          </div>
                          <div className="bg-green-50 rounded-lg p-3 text-center">
                            <div className="text-lg font-bold text-green-700">{selectedCase.npv == null ? selectedCase.npvLabel : formatCurrency(selectedCase.npv)}</div>
                            <div className="text-xs text-green-600">Net Present Value</div>
                          </div>
                          <div className="bg-purple-50 rounded-lg p-3 text-center">
                            <div className="text-lg font-bold text-purple-700">{selectedCase.irr}</div>
                            <div className="text-xs text-purple-600">Internal Rate of Return</div>
                          </div>
                          <div className="bg-amber-50 rounded-lg p-3 text-center">
                            <div className="text-lg font-bold text-amber-700">{selectedCase.paybackPeriod}</div>
                            <div className="text-xs text-amber-600">Payback planning estimate</div>
                          </div>
                        </div>

                        <div>
                          <h4 className="font-semibold text-sm mb-2 flex items-center gap-1">
                            <Layers size={14} /> Benefit Categories
                          </h4>
                          <div className="space-y-2">
                            {selectedCase.benefitCategories.map((b, i) => (
                              <div key={i} className="flex items-center justify-between text-sm">
                                <div className="flex items-center gap-2">
                                  <Badge variant="outline" className="text-[10px]">
                                    {b.type === 'revenue' ? 'Revenue' : b.type === 'cost-savings' ? 'Cost Savings' : b.type === 'risk-reduction' ? 'Risk Reduction' : 'Capability'}
                                  </Badge>
                                  <span>{b.label}</span>
                                </div>
                                <span className="font-medium text-green-700">{formatCurrency(b.value)}</span>
                              </div>
                            ))}
                            <div className="flex items-center justify-between text-sm font-bold pt-2 border-t">
                              <span>Total Expected Benefits (3-Year)</span>
                              <span className="text-green-700">{formatCurrency(selectedCase.benefitCategories.reduce((a, b) => a + b.value, 0))}</span>
                            </div>
                          </div>
                        </div>

                        <div>
                          <h4 className="font-semibold text-sm mb-2 flex items-center gap-1">
                            <DollarSign size={14} /> Investment Breakdown
                          </h4>
                          <div className="overflow-x-auto">
                            <table className="w-full text-xs">
                              <thead>
                                <tr className="border-b">
                                  <th className="text-left py-1.5 font-medium">Category</th>
                                  <th className="text-right py-1.5 font-medium">CAPEX</th>
                                  <th className="text-right py-1.5 font-medium">Annual OPEX</th>
                                  <th className="text-right py-1.5 font-medium">Year 1</th>
                                  <th className="text-right py-1.5 font-medium">Year 2</th>
                                  <th className="text-right py-1.5 font-medium">Year 3</th>
                                </tr>
                              </thead>
                              <tbody>
                                {selectedCase.investmentBreakdown.map((item, i) => (
                                  <tr key={i} className="border-b border-gray-100">
                                    <td className="py-1.5">{item.category}</td>
                                    <td className="text-right">{formatCurrency(item.capex)}</td>
                                    <td className="text-right">{formatCurrency(item.opex)}</td>
                                    <td className="text-right">{formatCurrency(item.year1)}</td>
                                    <td className="text-right">{formatCurrency(item.year2)}</td>
                                    <td className="text-right">{formatCurrency(item.year3)}</td>
                                  </tr>
                                ))}
                                <tr className="font-bold">
                                  <td className="py-1.5">Total</td>
                                  <td className="text-right">{formatCurrency(selectedCase.investmentBreakdown.reduce((a, b) => a + b.capex, 0))}</td>
                                  <td className="text-right">{formatCurrency(selectedCase.investmentBreakdown.reduce((a, b) => a + b.opex, 0))}</td>
                                  <td className="text-right">{formatCurrency(selectedCase.investmentBreakdown.reduce((a, b) => a + b.year1, 0))}</td>
                                  <td className="text-right">{formatCurrency(selectedCase.investmentBreakdown.reduce((a, b) => a + b.year2, 0))}</td>
                                  <td className="text-right">{formatCurrency(selectedCase.investmentBreakdown.reduce((a, b) => a + b.year3, 0))}</td>
                                </tr>
                              </tbody>
                            </table>
                          </div>
                        </div>

                        {(selectedCase.competitiveContext || selectedCase.regulatoryImpact) && (
                          <div className={`grid ${selectedCase.competitiveContext && selectedCase.regulatoryImpact ? 'grid-cols-2' : 'grid-cols-1'} gap-3 pt-2`}>
                            {selectedCase.competitiveContext && (
                              <div className="bg-gray-50 rounded-lg p-3">
                                <div className="text-xs font-medium text-muted-foreground mb-1">Competitive Context</div>
                                <p className="text-xs">{selectedCase.competitiveContext}</p>
                              </div>
                            )}
                            {selectedCase.regulatoryImpact && (
                              <div className="bg-gray-50 rounded-lg p-3">
                                <div className="text-xs font-medium text-muted-foreground mb-1">Regulatory Impact</div>
                                <p className="text-xs">{selectedCase.regulatoryImpact}</p>
                              </div>
                            )}
                          </div>
                        )}
                      </TabsContent>

                      <TabsContent value="gonogo" className="space-y-4">
                        {(() => {
                          const summary = goNoGoSummary(selectedCase);
                          const assessed = summary.weightedScore != null;
                          const score = summary.weightedScore ?? 0;
                          return (
                            <div className={`p-4 rounded-lg border-2 ${!assessed ? 'bg-gray-50 border-gray-200' : score >= 75 ? 'bg-green-50 border-green-300' : score >= 50 ? 'bg-amber-50 border-amber-300' : 'bg-red-50 border-red-300'}`}>
                              <div className="flex items-center justify-between">
                                <div>
                                  <div className="text-lg font-bold">
                                    {!assessed ? 'Not assessed' : score >= 75 ? 'GO Recommendation' : score >= 50 ? 'CONDITIONAL GO' : 'NO-GO — Criteria Not Met'}
                                  </div>
                                  <div className="text-sm text-muted-foreground">
                                    {assessed
                                      ? `Weighted Score: ${score}% | ${summary.metCount} of ${summary.totalCount} criteria met`
                                      : "No owner-reviewed go/no-go criteria are recorded."}
                                  </div>
                                </div>
                                <div className="text-3xl font-bold" style={{ color: getScoreColor(score) }}>
                                  {assessed ? `${score}%` : "—"}
                                </div>
                              </div>
                            </div>
                          );
                        })()}

                        {(() => {
                          const summary = goNoGoSummary(selectedCase);
                          const score = summary.weightedScore ?? 0;
                          const gaps = [...selectedCase.goNoGoCriteria]
                            .filter((criterion) => criterion.status !== "met")
                            .sort((left, right) => left.score - right.score)
                            .slice(0, 2);
                          const hasNegativeNpv = selectedCase.npv != null && selectedCase.npv < 0;
                          const recommendation = hasNegativeNpv
                            ? "Revise the financial case before requesting executive review."
                            : score >= 72 && summary.metCount >= 3
                              ? "Prepare the case for formal executive review after sponsor and control-owner validation."
                              : "Continue case-specific validation before formal executive review.";
                          const gapSummary = gaps.length
                            ? gaps.map((criterion) => `${criterion.criterion} (${criterion.score}%)`).join("; ")
                            : "No unmet modeled gates; formal review is still required.";
                          return (
                            <div className="rounded-lg border border-indigo-200 bg-indigo-50/70 p-4 space-y-2" data-testid="draft-executive-assessment">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <h3 className="text-sm font-semibold text-indigo-950">Draft executive assessment</h3>
                                <Badge variant="outline" className="border-indigo-300 bg-white text-indigo-800">Formal decision not submitted</Badge>
                              </div>
                              <p className="text-sm font-medium text-indigo-950">{recommendation}</p>
                              <p className="text-xs leading-relaxed text-indigo-900">
                                This case scores {score}% across {summary.totalCount} weighted gates, with {summary.metCount} met.
                                Planning estimates: ROI {selectedCase.expectedRoi || "not available"}, NPV {selectedCase.npvLabel || "not valued"}, and payback {selectedCase.paybackPeriod || "not valued"}.
                                The main open gates are {gapSummary}
                              </p>
                              <p className="text-xs text-indigo-800">
                                Advisory planning assessment only. It is not an executive approval or funding authorization.
                              </p>
                            </div>
                          );
                        })()}

                        <div className="space-y-3">
                          {selectedCase.goNoGoCriteria.map((criterion, i) => (
                            <div key={i} className={`p-3 rounded-lg border ${getGoNoGoColor(criterion.status)}`}>
                              <div className="flex items-start justify-between mb-1">
                                <div className="flex items-start gap-2 flex-1">
                                  {criterion.status === 'met' && <CheckCircle2 size={16} className="text-green-600 mt-0.5 shrink-0" />}
                                  {criterion.status === 'partial' && <AlertTriangle size={16} className="text-amber-600 mt-0.5 shrink-0" />}
                                  {criterion.status === 'not-met' && <XCircle size={16} className="text-red-600 mt-0.5 shrink-0" />}
                                  <div>
                                    <p className="text-sm font-medium">{criterion.criterion}</p>
                                    <p className="text-xs mt-1 opacity-80">{criterion.evidence}</p>
                                  </div>
                                </div>
                                <div className="text-right ml-3 shrink-0">
                                  <div className="text-sm font-bold">{criterion.score}%</div>
                                  <div className="text-[10px] text-muted-foreground">Weight: {criterion.weight}%</div>
                                </div>
                              </div>
                              <Progress value={criterion.score} className="h-1.5 mt-2" />
                            </div>
                          ))}
                        </div>
                      </TabsContent>

                      <TabsContent value="feedback" className="space-y-4">
                        {(() => {
                          const stk = stakeholderSummary(selectedCase);
                          return (
                            <div className="grid grid-cols-4 gap-3">
                              <div className="bg-green-50 rounded-lg p-3 text-center">
                                <div className="text-xl font-bold text-green-700">{stk.approvals}</div>
                                <div className="text-xs text-green-600">Approve</div>
                              </div>
                              <div className="bg-amber-50 rounded-lg p-3 text-center">
                                <div className="text-xl font-bold text-amber-700">{stk.defers}</div>
                                <div className="text-xs text-amber-600">Defer</div>
                              </div>
                              <div className="bg-red-50 rounded-lg p-3 text-center">
                                <div className="text-xl font-bold text-red-700">{stk.rejects}</div>
                                <div className="text-xs text-red-600">Reject</div>
                              </div>
                              <div className="bg-gray-50 rounded-lg p-3 text-center">
                                <div className="text-xl font-bold text-gray-500">{stk.pending}</div>
                                <div className="text-xs text-gray-500">Pending</div>
                              </div>
                            </div>
                          );
                        })()}

                        <div className="space-y-3">
                          {selectedCase.stakeholderFeedback.map((fb, i) => (
                            <div key={i} className="p-3 bg-gray-50 rounded-lg border">
                              <div className="flex items-start justify-between">
                                <div className="flex items-start gap-2">
                                  <div className="w-8 h-8 rounded-full bg-[var(--color-brand-primary)] text-white flex items-center justify-center text-xs font-bold shrink-0">
                                    {fb.name.split(' ').map(n => n[0]).join('').substring(0, 2)}
                                  </div>
                                  <div>
                                    <div className="flex items-center gap-2">
                                      <span className="text-sm font-medium">{fb.name}</span>
                                      {getVoteIcon(fb.vote)}
                                      <Badge variant="outline" className="text-[10px]">{fb.vote.toUpperCase()}</Badge>
                                    </div>
                                    <div className="text-xs text-muted-foreground">{fb.role} — {fb.division}</div>
                                    {fb.comment && (
                                      <p className="text-xs mt-1.5 text-foreground leading-relaxed">"{fb.comment}"</p>
                                    )}
                                  </div>
                                </div>
                                {fb.date && <span className="text-[10px] text-muted-foreground shrink-0 ml-2">{fb.date}</span>}
                              </div>
                            </div>
                          ))}
                        </div>
                        {selectedLifecycle && <div className="mt-5 rounded-lg border p-4">
                          <div className="mb-4 rounded-md border bg-white p-3">
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div>
                                <h3 className="text-sm font-semibold">Formal executive decision</h3>
                                <p className="mt-1 text-sm text-muted-foreground">Separate from advisory stakeholder votes. Executive approval advances the case to the CFO / funding review; it does not authorize funding.</p>
                              </div>
                              <Badge variant="outline">
                                {selectedLifecycle.stage === "executive-review"
                                  ? "Pending"
                                  : selectedLifecycle.decisions.find(item => item.gate === "executive")?.decision || "Not submitted"}
                              </Badge>
                            </div>
                            {selectedLifecycle.stage === "executive-review" && <a
                              className="mt-3 inline-flex h-9 items-center rounded-md border px-3 text-sm font-medium underline-offset-4 hover:underline"
                              href={`/value-operations?tab=inbox&case=${encodeURIComponent(selectedLifecycle.caseId)}`}
                            >Open executive review in Action Inbox</a>}
                          </div>
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                              <h3 className="text-sm font-semibold">Live stakeholder input</h3>
                              <p className="mt-1 text-sm text-muted-foreground">Advisory positions are saved with comments and reviewed by the planning agent. They do not count as formal approval.</p>
                            </div>
                            <Badge variant="outline">{selectedLifecycle.contributions.length} contributors</Badge>
                          </div>
                          <div className="mt-3 grid grid-cols-3 gap-2">
                            {(["approve", "defer", "reject"] as const).map(position => (
                              <div key={position} className="rounded-md border bg-gray-50 p-2 text-center">
                                <div className="text-lg font-semibold">{selectedLifecycle.contributions.filter(item => item.vote === position).length}</div>
                                <div className="text-sm capitalize text-muted-foreground">{position}</div>
                              </div>
                            ))}
                          </div>
                          <div className="mt-3 space-y-2">
                            {selectedLifecycle.contributions.map(item => (
                              <div key={item.id} className="rounded-md border bg-gray-50 p-3">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="text-sm font-medium">{item.actorRole.replaceAll("_", " ")} · {item.vote}</span>
                                  <span className="text-xs text-muted-foreground">{new Date(item.updatedAt).toLocaleString()}</span>
                                </div>
                                {item.comment && <p className="mt-1 whitespace-pre-wrap text-sm">{item.comment}</p>}
                              </div>
                            ))}
                            {selectedLifecycle.events.some(event => event.type === "stakeholder_input_saved") && <details className="rounded-md border p-3">
                              <summary className="cursor-pointer text-sm font-medium">Input history</summary>
                              <div className="mt-2 space-y-2">
                                {selectedLifecycle.events.filter(event => event.type === "stakeholder_input_saved").map(event => {
                                  const saved = (event.snapshot as { current?: { actorRole?: string; vote?: string; comment?: string } } | undefined)?.current;
                                  return <div key={event.id} className="border-t pt-2 text-sm">
                                    <p className="font-medium">{saved?.actorRole?.replaceAll("_", " ") || "Contributor"} · {saved?.vote || "Position"} · {new Date(event.at).toLocaleString()}</p>
                                    {saved?.comment && <p className="mt-1 whitespace-pre-wrap text-muted-foreground">{saved.comment}</p>}
                                  </div>;
                                })}
                              </div>
                            </details>}
                            {selectedLifecycle.contributions.length === 0 && <p className="text-sm text-muted-foreground">No live stakeholder input has been submitted for this case.</p>}
                          </div>
                          {lifecycleClassification.data?.canContribute && ["draft", "assessment-approved", "returned"].includes(selectedLifecycle.stage) &&
                            <div className="mt-4 grid gap-3 border-t pt-4 md:grid-cols-[180px_minmax(0,1fr)_auto] md:items-end">
                              <label className="block text-sm font-medium">Your position
                                <select className="mt-1 h-10 w-full rounded-md border bg-white px-3 text-sm" value={stakeholderVoteDraft}
                                  onChange={event => setStakeholderVoteDraft(event.target.value as typeof stakeholderVoteDraft)}>
                                  <option value="">Choose</option>
                                  <option value="approve">Approve</option>
                                  <option value="defer">Defer</option>
                                  <option value="reject">Reject</option>
                                </select>
                              </label>
                              <label className="block text-sm font-medium">Comment
                                <textarea className="mt-1 min-h-20 w-full rounded-md border bg-white p-2 text-sm" maxLength={3000}
                                  value={stakeholderCommentDraft} onChange={event => setStakeholderCommentDraft(event.target.value)}
                                  placeholder="Add context or conditions for your position" />
                              </label>
                              <Button size="sm" variant="outline" disabled={!stakeholderVoteDraft || stakeholderSavePending}
                                onClick={() => void saveStakeholderContribution()}>{stakeholderSavePending ? "Saving…" : "Save input"}</Button>
                            </div>}
                          {stakeholderSaveError && <p role="alert" className="mt-2 text-sm text-red-700">{stakeholderSaveError}</p>}
                        </div>}
                      </TabsContent>

                      <TabsContent value="pipeline" className="space-y-4">
                        <div className="space-y-3">
                          {selectedCase.pipelineSchedule.map((phase, i) => (
                            <div key={i} className="border rounded-lg overflow-hidden">
                              <div 
                                className="p-3 bg-gray-50 cursor-pointer flex items-center justify-between"
                                data-testid={`row-phase-${selectedCase.id}-${i}`}
                                onClick={() => setExpandedPhase(expandedPhase === `${selectedCase.id}-${i}` ? null : `${selectedCase.id}-${i}`)}
                              >
                                <div className="flex items-center gap-2">
                                  <CircleDot size={14} className={getConfidenceColor(phase.confidence)} />
                                  <span className="text-sm font-medium">{phase.phase}</span>
                                </div>
                                <div className="flex items-center gap-3">
                                  <span className="text-xs text-muted-foreground">{phase.plannedStart} → {phase.plannedEnd}</span>
                                  <Badge variant="outline" className={`text-xs ${getConfidenceColor(phase.confidence)}`}>
                                    {phase.confidence}% confidence
                                  </Badge>
                                  {expandedPhase === `${selectedCase.id}-${i}` ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                                </div>
                              </div>

                              <AnimatePresence>
                                {expandedPhase === `${selectedCase.id}-${i}` && (
                                  <motion.div
                                    initial={{ height: 0, opacity: 0 }}
                                    animate={{ height: 'auto', opacity: 1 }}
                                    exit={{ height: 0, opacity: 0 }}
                                    className="overflow-hidden"
                                  >
                                    <div className="p-3 space-y-3 text-xs">
                                      <Progress value={phase.confidence} className="h-2" />

                                      {phase.dependencies.length > 0 && (
                                        <div>
                                          <div className="font-medium text-muted-foreground mb-1 flex items-center gap-1"><GitBranch size={12} /> Dependencies</div>
                                          <ul className="space-y-0.5">
                                            {phase.dependencies.map((d, j) => (
                                              <li key={j} className="flex items-center gap-1">
                                                <ChevronRight size={10} className="text-blue-500" />
                                                {d}
                                              </li>
                                            ))}
                                          </ul>
                                        </div>
                                      )}

                                      {phase.resourceConflicts.length > 0 && (
                                        <div>
                                          <div className="font-medium text-amber-600 mb-1 flex items-center gap-1"><Users size={12} /> Resource Conflicts</div>
                                          <ul className="space-y-0.5">
                                            {phase.resourceConflicts.map((r, j) => (
                                              <li key={j} className="flex items-center gap-1 text-amber-700">
                                                <AlertTriangle size={10} />
                                                {r}
                                              </li>
                                            ))}
                                          </ul>
                                        </div>
                                      )}

                                      {phase.riskFactors.length > 0 && (
                                        <div>
                                          <div className="font-medium text-red-600 mb-1 flex items-center gap-1"><Shield size={12} /> Risk Factors</div>
                                          <ul className="space-y-0.5">
                                            {phase.riskFactors.map((r, j) => (
                                              <li key={j} className="flex items-center gap-1 text-red-700">
                                                <AlertTriangle size={10} />
                                                {r}
                                              </li>
                                            ))}
                                          </ul>
                                        </div>
                                      )}
                                    </div>
                                  </motion.div>
                                )}
                              </AnimatePresence>
                            </div>
                          ))}
                        </div>

                        {selectedCase.linkedProjects.length > 0 && (
                          <div className="pt-2">
                            <div className="text-xs font-medium text-muted-foreground mb-2 flex items-center gap-1">
                              <ExternalLink size={12} /> Linked Projects
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {selectedCase.linkedProjects.map((p, i) => (
                                [BUPA_DEMO_ID, BUPA_GROUP_ID].includes(companyConfig.id) && p.startsWith(`${companyConfig.id}-`)
                                  ? <Link key={p} href={`/project/${encodeURIComponent(p)}?tenant=${encodeURIComponent(companyConfig.id)}`}
                                      className="rounded border px-2 py-1 text-xs text-blue-700 hover:underline"
                                      data-testid="business-case-linked-project">{selectedCase.name}</Link>
                                  : <Badge key={i} variant="outline" className="text-xs">{p}</Badge>
                              ))}
                            </div>
                          </div>
                        )}
                      </TabsContent>

                      <TabsContent value="ai" className="space-y-3">
                        {selectedLifecycle && (() => {
                          const latestReview = selectedLifecycle.skillRuns.find(run => run.skillId === "assessment-orchestration" && run.status === "completed");
                          const planningRuns = selectedLifecycle.skillRuns
                            .filter(run => run.skillId === "opportunity-planning" && run.status === "completed" && run.productDefinition)
                            .sort((a, b) => b.inputRevision - a.inputRevision || b.at.localeCompare(a.at));
                          const planningRun = planningRuns[0];
                          const productDefinition = planningRun?.productDefinition;
                          const previousVersions = planningRuns.slice(1).flatMap(run =>
                            run.productDefinition ? [{
                              productDefinition: run.productDefinition,
                              skillVersion: run.skillVersion,
                              inputRevision: run.inputRevision,
                            }] : []);
                          const measures = planningRun
                            ? ((planningRun.inputSnapshot as { intake?: { measures?: Array<{
                                id: string; objective: string; keyResult: string; kpi: string; baseline: number;
                                target: number; unit: string; period: string; owner: string;
                              }> } }).intake?.measures ?? [])
                            : [];
                          return <Card className="border-blue-200 bg-blue-50/60" data-testid="business-case-planning-review">
                            <CardHeader className="pb-2">
                              <CardTitle className="flex items-center gap-2 text-sm"><Sparkles size={16} />Project Opportunity planning review</CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-3 text-sm">
                              <p className="text-muted-foreground">
                                {selectedLifecycle.intake.opportunityType?.replaceAll("-", " ") || "Direct Business Case"}
                                {selectedLifecycle.intake.isRegulatory ? " · Regulatory" : ""}
                                {selectedLifecycle.intake.indicativeReturnEstimate ? ` · Indicative return: ${selectedLifecycle.intake.indicativeReturnEstimate}` : ""}
                              </p>
                              {latestReview ? <>
                                <p>{latestReview.summary}</p>
                                {latestReview.findings.length > 0 && <div><h3 className="font-medium">Findings</h3><ul className="mt-1 list-disc space-y-1 pl-5">{latestReview.findings.map((finding, index) => <li key={index}>{finding}</li>)}</ul></div>}
                                {(latestReview.recommendations ?? []).length > 0 && <div><h3 className="font-medium">Recommendations for review</h3><ul className="mt-1 list-disc space-y-1 pl-5">{(latestReview.recommendations ?? []).map((recommendation, index) => <li key={index}>{recommendation}</li>)}</ul></div>}
                                {(latestReview.proposedChanges ?? []).length > 0 && <div><h3 className="font-medium">Proposed field changes</h3><ul className="mt-1 list-disc space-y-2 pl-5">{(latestReview.proposedChanges ?? []).map((proposal, index) => <li key={index}><strong>{proposal.field}</strong>: {proposal.value}<span className="block text-xs text-muted-foreground">{proposal.rationale} · Sources: {proposal.sourceReferences.join(", ") || "No source reference provided"}</span></li>)}</ul></div>}
                                {productDefinition && planningRun && <BusinessCaseProductDefinition
                                  productDefinition={productDefinition}
                                  skillVersion={planningRun.skillVersion}
                                  inputRevision={planningRun.inputRevision}
                                  measures={measures}
                                  previousVersions={previousVersions}
                                />}
                              </> : <p className="text-muted-foreground">The planning skill has not completed a review for this saved version yet.</p>}
                              {(selectedLifecycle.questions.length > 0 || (latestReview?.proposedChanges?.length || 0) > 0) && <a className="inline-flex items-center gap-1 font-medium underline" href={`/business-cases?view=value-pipeline&case=${encodeURIComponent(selectedLifecycle.caseId)}`}>
                                Review questions and proposed changes <ArrowRight size={13} />
                              </a>}
                            </CardContent>
                          </Card>;
                        })()}
                        {selectedCase.aiRecommendations.map((rec, idx) => (
                          <motion.div
                            key={idx}
                            initial={{ opacity: 0, x: -20 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ delay: idx * 0.1 }}
                            className={`p-3 rounded-lg border ${
                              rec.type === 'improvement' ? 'bg-blue-50 border-blue-200' :
                              rec.type === 'risk' ? 'bg-amber-50 border-amber-200' :
                              'bg-green-50 border-green-200'
                            }`}
                          >
                            <div className="flex items-start justify-between">
                              <div className="flex items-start gap-2 flex-1">
                                {rec.type === 'improvement' && <TrendingUp size={16} className="text-blue-600 mt-0.5 shrink-0" />}
                                {rec.type === 'risk' && <AlertTriangle size={16} className="text-amber-600 mt-0.5 shrink-0" />}
                                {rec.type === 'opportunity' && <Sparkles size={16} className="text-green-600 mt-0.5 shrink-0" />}
                                <div>
                                  <p className="text-sm font-medium">{rec.text}</p>
                                  <p className="text-xs text-muted-foreground mt-1">Impact: {rec.impact}</p>
                                </div>
                              </div>
                              <div className="flex gap-1 ml-2 shrink-0">
                                <Button 
                                  size="sm" 
                                  variant="ghost" 
                                  className={`h-7 w-7 p-0 ${votes[selectedCase.id]?.[idx] === 'up' ? 'text-green-600 bg-green-50' : ''}`}
                                  onClick={() => handleVote(selectedCase.id, idx, 'up')}
                                  data-testid={`button-upvote-${selectedCase.id}-${idx}`}
                                >
                                  <ThumbsUp size={14} />
                                </Button>
                                <Button 
                                  size="sm" 
                                  variant="ghost" 
                                  className={`h-7 w-7 p-0 ${votes[selectedCase.id]?.[idx] === 'down' ? 'text-red-600 bg-red-50' : ''}`}
                                  onClick={() => handleVote(selectedCase.id, idx, 'down')}
                                  data-testid={`button-downvote-${selectedCase.id}-${idx}`}
                                >
                                  <ThumbsDown size={14} />
                                </Button>
                              </div>
                            </div>
                          </motion.div>
                        ))}

                        <div className="flex items-center justify-between pt-3 border-t">
                          <div className="text-sm">
                            <span className="text-muted-foreground">Governance Stage:</span>{' '}
                            <span className="font-medium">{selectedCase.governanceStage}</span>
                          </div>
                          <div className="text-sm">
                            <span className="text-muted-foreground">Next:</span>{' '}
                            <span className="font-medium text-[var(--color-brand-primary)]">{selectedCase.nextMilestone}</span>
                          </div>
                        </div>
                      </TabsContent>

                      <TabsContent value="aiops" className="space-y-4" data-testid="content-aiops">
                        {(() => {
                          const a = aiopsByCase[selectedCase.id];
                          if (!a) {
                            if (aiopsHasError) {
                              return (
                                <div className="p-6 text-center text-sm border border-dashed border-red-200 bg-red-50 text-red-800 rounded-lg" data-testid="aiops-error">
                                  Could not load AIOps intelligence. Try refreshing the page.
                                </div>
                              );
                            }
                            return (
                              <div className="p-6 text-center text-sm text-muted-foreground border border-dashed rounded-lg" data-testid="aiops-loading">
                                Loading AIOps intelligence…
                              </div>
                            );
                          }
                          if (a.source === 'none') {
                            const planningOnly = a.selection.drivers.some((driver) => driver.startsWith("Prospective project is in planning"));
                            return (
                              <div className="p-6 border border-dashed rounded-lg text-center space-y-3" data-testid="aiops-empty">
                                <Activity size={28} className="mx-auto text-muted-foreground" />
                                <p className="text-sm font-medium">
                                  {planningOnly ? "Operational risk is not assessed for this proposed project" : "No linked services for this business case"}
                                </p>
                                <p className="text-xs text-muted-foreground max-w-md mx-auto">
                                  {planningOnly
                                    ? "This project has not started and has no delivery history or service telemetry. Assess delivery risk after the sponsor approves a baseline and operational services are established."
                                    : "Link this business case to projects in the portfolio (and register their services in Observability) to compute operational risk and SLO headroom."}
                                </p>
                                <div className="flex items-center justify-center gap-2 pt-1">
                                  <a
                                    href="/projects"
                                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs rounded border border-[var(--color-brand-primary)] text-[var(--color-brand-primary)] hover:bg-[var(--color-brand-primary)] hover:text-white transition-colors"
                                    data-testid="link-aiops-link-projects"
                                  >
                                    {planningOnly ? "Review proposed projects" : "Link projects"} <ArrowRight size={12} />
                                  </a>
                                  <a
                                    href="/operational-health"
                                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs rounded border border-muted-foreground text-muted-foreground hover:bg-muted transition-colors"
                                    data-testid="link-aiops-open-observability"
                                  >
                                    Open Observability <ExternalLink size={12} />
                                  </a>
                                </div>
                              </div>
                            );
                          }
                          const v = a.selection.verdict;
                          const verdictBg = v === 'redesign' ? 'bg-red-50 border-red-200 text-red-800'
                            : v === 're-evaluate' ? 'bg-amber-50 border-amber-200 text-amber-800'
                            : 'bg-green-50 border-green-200 text-green-800';
                          const f = a.resource.feasibility;
                          const feasBg = f === 'infeasible' ? 'bg-red-50 border-red-200 text-red-800'
                            : f === 'tight' ? 'bg-amber-50 border-amber-200 text-amber-800'
                            : 'bg-green-50 border-green-200 text-green-800';
                          const sourceLabel = a.source === 'telemetry'
                            ? 'Source: live AIOps telemetry (incidents, deploy gates, SLO state, last 90 days)'
                            : companyConfig.id === "ce735bf9-0af1-4f6c-a5d6-2bc36204a9de" ? 'Source: linked-project portfolio status' : 'Source: modeled from linked-project portfolio status (no service-level telemetry available for this tenant yet)';
                          return (
                            <div className="space-y-4">
                              <div className="text-[11px] text-muted-foreground italic" data-testid="aiops-source">{sourceLabel}</div>

                              {!a.hasLinkedServices && (
                                <div className="p-3 border border-dashed rounded-lg bg-amber-50 border-amber-200" data-testid="aiops-no-services-banner">
                                  <div className="flex items-start gap-2">
                                    <Activity size={16} className="text-amber-700 mt-0.5 shrink-0" />
                                    <div className="flex-1 min-w-0">
                                      <p className="text-xs font-semibold text-amber-900">No linked services — assign services to enable telemetry-grounded AIOps</p>
                                      <p className="text-[11px] text-amber-800 mt-0.5">
                                        {companyConfig.id === "ce735bf9-0af1-4f6c-a5d6-2bc36204a9de" ? "Assign services in Observability to connect operational signals." : "The diagnostics below are modeled from linked-project portfolio status. Assign services in Observability for live signals."}
                                      </p>
                                      <div className="flex items-center gap-2 mt-2">
                                        <a
                                          href="/operational-health"
                                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded border border-amber-700 text-amber-900 hover:bg-amber-100"
                                          data-testid="link-aiops-assign-services"
                                        >
                                          Assign services <ExternalLink size={10} />
                                        </a>
                                        <a
                                          href="/projects"
                                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded border border-amber-700 text-amber-900 hover:bg-amber-100"
                                          data-testid="link-aiops-review-linked-projects"
                                        >
                                          Review linked projects <ArrowRight size={10} />
                                        </a>
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              )}

                              {/* Panel 1: Data-Driven Selection */}
                              <Card className={`border-2 ${verdictBg}`}>
                                <CardHeader className="pb-2">
                                  <CardTitle className="flex items-center gap-2 text-sm">
                                    <Zap size={16} /> Data-Driven Selection
                                  </CardTitle>
                                </CardHeader>
                                <CardContent className="space-y-3">
                                  <div className="flex items-center justify-between">
                                    <div>
                                      <div className="text-xs text-muted-foreground">Operational risk score</div>
                                      <div className="text-3xl font-bold" data-testid="aiops-risk-score">{a.selection.operationalRiskScore}<span className="text-base font-normal text-muted-foreground">/100</span></div>
                                    </div>
                                    <Badge className={`text-sm ${verdictBg}`} data-testid="aiops-verdict">
                                      {v === 'proceed' ? 'PROCEED' : v === 're-evaluate' ? 'RE-EVALUATE' : 'REDESIGN'}
                                    </Badge>
                                  </div>
                                  <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs">
                                    <div className="bg-white/70 rounded p-2 text-center">
                                      <div className="text-base font-bold text-red-700">{a.selection.sev1Count}</div>
                                      <div className="text-muted-foreground">Sev-1 (90d)</div>
                                    </div>
                                    <div className="bg-white/70 rounded p-2 text-center">
                                      <div className="text-base font-bold text-amber-700">{a.selection.sev2Count}</div>
                                      <div className="text-muted-foreground">Sev-2 (90d)</div>
                                    </div>
                                    <div className="bg-white/70 rounded p-2 text-center">
                                      <div className="text-base font-bold">{Number.isFinite(a.selection.blockedDeployRate) ? `${Math.round(a.selection.blockedDeployRate * 100)}%` : "—"}</div>
                                      <div className="text-muted-foreground">Gate block rate</div>
                                    </div>
                                    <div className="bg-white/70 rounded p-2 text-center">
                                      <div className="text-base font-bold">{a.selection.sloBreaches}</div>
                                      <div className="text-muted-foreground">SLO breaches</div>
                                    </div>
                                  </div>
                                  <div className="space-y-1">
                                    <div className="text-xs font-semibold">Why this verdict</div>
                                    <ul className="space-y-1 text-xs">
                                      {a.selection.drivers.map((d, i) => (
                                        <li key={i} className="flex items-start gap-1.5">
                                          <ChevronRight size={12} className="mt-0.5 shrink-0" />
                                          <span>{d}</span>
                                        </li>
                                      ))}
                                    </ul>
                                  </div>
                                  {a.selection.citations.length > 0 && (
                                    <div className="space-y-1" data-testid="aiops-selection-citations">
                                      <div className="text-xs font-semibold">Evidence</div>
                                      <div className="flex flex-wrap gap-1">
                                        {a.selection.citations.map(c => (
                                          <a
                                            key={c.id}
                                            href={c.href}
                                            className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded bg-white/70 border hover:bg-white"
                                            data-testid={`citation-${c.kind}-${c.id}`}
                                            title={`Open ${c.kind} in Observability`}
                                          >
                                            <ExternalLink size={10} />
                                            <span className="truncate max-w-[180px]">{c.label}</span>
                                          </a>
                                        ))}
                                      </div>
                                    </div>
                                  )}
                                </CardContent>
                              </Card>

                              {/* Panel 2: Resource Impact Assessment */}
                              <Card className={`border-2 ${feasBg}`}>
                                <CardHeader className="pb-2">
                                  <CardTitle className="flex items-center gap-2 text-sm">
                                    <BarChart3 size={16} /> Resource Impact Assessment
                                  </CardTitle>
                                </CardHeader>
                                <CardContent className="space-y-3">
                                  <div className="flex items-center justify-between">
                                    <div>
                                      <div className="text-xs text-muted-foreground">SLO headroom (tightest service)</div>
                                      <div className="text-3xl font-bold" data-testid="aiops-headroom">{Number.isFinite(a.resource.sloHeadroom) ? Math.round(a.resource.sloHeadroom * 100) : "—"}<span className="text-base font-normal text-muted-foreground">{Number.isFinite(a.resource.sloHeadroom) ? "%" : ""}</span></div>
                                    </div>
                                    <Badge className={`text-sm ${feasBg}`} data-testid="aiops-feasibility">
                                      {f === 'feasible' ? 'FEASIBLE' : f === 'tight' ? 'TIGHT' : 'INFEASIBLE'}
                                    </Badge>
                                  </div>
                                  <Progress value={Number.isFinite(a.resource.sloHeadroom) ? Math.max(0, Math.min(100, Math.round(a.resource.sloHeadroom * 100))) : 0} className="h-2" />
                                  <p className="text-xs text-muted-foreground">{a.resource.headroomRationale}</p>

                                  {/* Utilization sparkline (12 weeks) + predicted capacity */}
                                  <div className="grid grid-cols-2 gap-3 pt-1">
                                    <div className="bg-white/70 rounded p-2">
                                      <div className="text-[10px] text-muted-foreground mb-1">Utilization trend (12 wk)</div>
                                      <svg viewBox="0 0 120 32" className="w-full h-8" data-testid="aiops-utilization-sparkline" aria-label="Utilization sparkline, 12 weeks">
                                        {(() => {
                                          const pts = a.resource.utilizationSparkline;
                                          if (pts.length === 0 || !pts.every(Number.isFinite)) return null;
                                          const stepX = 120 / Math.max(1, pts.length - 1);
                                          const path = pts.map((y, i) => `${i === 0 ? 'M' : 'L'}${(i * stepX).toFixed(1)},${(32 - y * 30).toFixed(1)}`).join(' ');
                                          return (
                                            <>
                                              <path d={`${path} L120,32 L0,32 Z`} fill="currentColor" opacity="0.15" />
                                              <path d={path} fill="none" stroke="currentColor" strokeWidth="1.5" />
                                            </>
                                          );
                                        })()}
                                      </svg>
                                    </div>
                                    <div className="bg-white/70 rounded p-2 text-center flex flex-col justify-center">
                                      <div className="text-[10px] text-muted-foreground">Predicted capacity required</div>
                                      <div className="text-xl font-bold" data-testid="aiops-predicted-capacity">
                                        {formatFiniteFixed(a.resource.predictedCapacityRequired, 2)}{Number.isFinite(a.resource.predictedCapacityRequired) ? "×" : ""}
                                      </div>
                                      <div className="text-[10px] text-muted-foreground">
                                        {!Number.isFinite(a.resource.predictedCapacityRequired) ? 'Capacity estimate unavailable'
                                          : a.resource.predictedCapacityRequired <= 1.05 ? 'within current capacity'
                                          : `+${Math.round((a.resource.predictedCapacityRequired - 1) * 100)}% headcount/compute`}
                                      </div>
                                    </div>
                                  </div>

                                  {a.resource.affectedServices.length > 0 && (
                                    <div className="space-y-1">
                                      <div className="text-xs font-semibold">Affected services</div>
                                      <div className="space-y-1">
                                        {a.resource.affectedServices.map(s => (
                                          <a
                                            key={s.id}
                                            href={s.href}
                                            className="flex items-center justify-between bg-white/70 hover:bg-white rounded px-2 py-1.5 text-xs"
                                            data-testid={`aiops-service-${s.id}`}
                                            title="Open service in Observability"
                                          >
                                            <div className="flex items-center gap-2 min-w-0">
                                              <Badge variant="outline" className="text-[10px] shrink-0">{s.tier}</Badge>
                                              <span className="truncate font-medium">{s.name}</span>
                                              {s.status && s.status !== 'healthy' && (
                                                <Badge className="text-[10px] bg-amber-100 text-amber-700 border-amber-200 shrink-0">{s.status}</Badge>
                                              )}
                                            </div>
                                            <span className="flex items-center gap-1 text-muted-foreground shrink-0">
                                              {Math.round(s.headroom * 100)}% headroom <ExternalLink size={10} />
                                            </span>
                                          </a>
                                        ))}
                                      </div>
                                    </div>
                                  )}

                                  {a.resource.citations.length > 0 && (
                                    <div className="space-y-1" data-testid="aiops-resource-citations">
                                      <div className="text-xs font-semibold">Evidence</div>
                                      <div className="flex flex-wrap gap-1">
                                        {a.resource.citations.map(c => (
                                          <a
                                            key={c.id}
                                            href={c.href}
                                            className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded bg-white/70 border hover:bg-white"
                                            data-testid={`citation-resource-${c.kind}-${c.id}`}
                                          >
                                            <ExternalLink size={10} />
                                            <span className="truncate max-w-[180px]">{c.label}</span>
                                          </a>
                                        ))}
                                      </div>
                                    </div>
                                  )}
                                </CardContent>
                              </Card>
                            </div>
                          );
                        })()}
                      </TabsContent>
                    </Tabs>
                  </CardContent>
                </Card>
              </motion.div>
            )}
          </AnimatePresence>
        </TabsContent>

        <TabsContent value="governance" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <GitBranch className="text-[var(--color-brand-primary)]" />
                Change Governance Pipeline
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-between mb-6">
                {GOVERNANCE_STAGES.map((stage, idx) => {
                  const casesInStage = BUSINESS_CASES.filter(bc => 
                    bc.governanceStage.toLowerCase().includes(stage.name.toLowerCase().split(' ')[0])
                  );
                  return (
                    <div key={stage.id} className="flex items-center">
                      <div className="flex flex-col items-center">
                        <div className={`w-12 h-12 rounded-full flex items-center justify-center relative ${
                          casesInStage.length > 0 ? 'bg-[var(--color-brand-primary)] text-white' : 'bg-gray-100 text-gray-400'
                        }`}>
                          <stage.icon size={20} />
                          {casesInStage.length > 0 && (
                            <span className="absolute -top-1 -right-1 w-5 h-5 bg-red-500 text-white text-[10px] rounded-full flex items-center justify-center font-bold">
                              {casesInStage.length}
                            </span>
                          )}
                        </div>
                        <span className="text-xs mt-2 text-center max-w-[80px]">{stage.name}</span>
                      </div>
                      {idx < GOVERNANCE_STAGES.length - 1 && (
                        <ArrowRight className={`mx-2 ${casesInStage.length > 0 ? 'text-[var(--color-brand-primary)]' : 'text-gray-300'}`} />
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="space-y-3">
                <h4 className="font-semibold text-sm text-muted-foreground">Cases by Stage</h4>
                {GOVERNANCE_STAGES.map((stage) => {
                  const casesInStage = BUSINESS_CASES.filter(bc => 
                    bc.governanceStage.toLowerCase().includes(stage.name.toLowerCase().split(' ')[0])
                  );
                  return casesInStage.length > 0 ? (
                    <div key={stage.id} className="p-3 bg-gray-50 rounded-lg">
                      <div className="flex items-center gap-2 mb-2">
                        <stage.icon size={14} className="text-[var(--color-brand-primary)]" />
                        <span className="font-medium text-sm">{stage.name}</span>
                        <Badge variant="outline" className="ml-auto">{casesInStage.length}</Badge>
                      </div>
                      <div className="space-y-2">
                        {casesInStage.map(bc => {
                          const stk = stakeholderSummary(bc);
                          const gng = goNoGoSummary(bc);
                          return (
                            <div key={bc.id} className="flex items-center justify-between text-sm p-2 bg-white rounded border cursor-pointer hover:border-[var(--color-brand-primary)]" data-testid={`row-governance-${bc.id}`} onClick={() => { setSelectedCase(bc); setActiveTab('cases'); }}>
                              <div>
                                <span className="font-medium">{bc.name}</span>
                                <span className="text-xs text-muted-foreground ml-2">{bc.division}</span>
                              </div>
                              <div className="flex items-center gap-3 text-xs">
                                <span>{bc.totalInvestment == null ? bc.totalInvestmentLabel : formatCurrency(bc.totalInvestment)}</span>
                                <span className={gng.weightedScore == null ? 'text-muted-foreground' : gng.weightedScore >= 75 ? 'text-green-600' : 'text-amber-600'}>
                                  {gng.weightedScore == null ? "Not assessed" : `${gng.weightedScore}% ready`}
                                </span>
                                <span className="text-muted-foreground">{bc.nextMilestone}</span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : null;
                })}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="pipeline" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Calendar className="text-[var(--color-brand-primary)]" />
                Portfolio Pipeline Timeline
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {BUSINESS_CASES.map(bc => (
                  <div key={bc.id} className="border rounded-lg p-3">
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <Badge className={`${getStatusColor(bc.status)} text-xs`}>{bc.status.toUpperCase()}</Badge>
                        <span className="font-medium text-sm">{bc.name}</span>
                        <Badge variant="outline" className="max-w-full whitespace-normal break-words text-xs leading-tight">{bc.division}</Badge>
                      </div>
                      <div className="flex items-center gap-2 text-xs">
                        <span className="text-muted-foreground">{bc.totalInvestment == null ? bc.totalInvestmentLabel : formatCurrency(bc.totalInvestment)}</span>
                        <Badge className={getRiskColor(bc.riskLevel)} variant="outline">
                          {bc.riskLevel}
                        </Badge>
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      {bc.pipelineSchedule.map((phase, i) => (
                        <div key={i} className="flex items-center gap-2 text-xs">
                          <div className="w-3 h-3 rounded-full shrink-0" style={{ 
                            backgroundColor: phase.confidence >= 75 ? '#16a34a' : phase.confidence >= 50 ? '#d97706' : '#dc2626' 
                          }} />
                          <span className="w-[240px] shrink-0 truncate">{phase.phase}</span>
                          <span className="text-muted-foreground w-[180px] shrink-0">{phase.plannedStart} → {phase.plannedEnd}</span>
                          <div className="flex-1 bg-gray-100 rounded-full h-2 min-w-[60px]">
                            <div 
                              className="h-2 rounded-full transition-all" 
                              style={{ 
                                width: `${phase.confidence}%`,
                                backgroundColor: phase.confidence >= 75 ? '#16a34a' : phase.confidence >= 50 ? '#d97706' : '#dc2626'
                              }} 
                            />
                          </div>
                          <span className={`${getConfidenceColor(phase.confidence)} font-medium w-[35px] text-right shrink-0`}>{phase.confidence}%</span>
                          {phase.resourceConflicts.length > 0 && (
                            <TooltipProvider>
                              <Tooltip>
                                <TooltipTrigger>
                                  <AlertTriangle size={12} className="text-amber-500" />
                                </TooltipTrigger>
                                <TooltipContent><p>{phase.resourceConflicts.join('; ')}</p></TooltipContent>
                              </Tooltip>
                            </TooltipProvider>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>
        {!isDefault && companyConfig?.id === "ce735bf9-0af1-4f6c-a5d6-2bc36204a9de" && (
          <TabsContent value="value-pipeline" className="mt-4">
            <BusinessCaseLifecycle view="business-cases" />
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}
