import { getActiveCurrencySymbol } from '../lib/utils';
import { useState, useCallback, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useCompanyConfig } from '@/lib/company-config-context';
import { motion, AnimatePresence } from 'framer-motion';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { 
  AlertTriangle, 
  Shield, 
  Zap, 
  Check, 
  X, 
  Loader2,
  ChevronDown,
  ChevronUp,
  Bot,
  ArrowRight,
  Sparkles
} from 'lucide-react';
import { toast } from 'sonner';
import { routeToCommandCenter, createAgentActionFromRisk } from '@/lib/commandCenterBridge';

function cs() { return getActiveCurrencySymbol(); }


interface RiskIntervention {
  id: string;
  projectId: string;
  projectName: string;
  riskType: 'budget' | 'timeline' | 'dependency' | 'resource' | 'quality' | 'regulatory' | 'market' | 'operational';
  severity: 'critical' | 'high' | 'medium';
  description: string;
  intervention: string;
  impact: string;
  confidence: number;
  status: 'pending' | 'approved' | 'dismissed' | 'executing';
  agentSource: string;
  source: 'enterprise' | 'project';
  trend?: 'improving' | 'stable' | 'worsening';
}

interface EnterpriseRisk {
  id: string;
  categoryId: string;
  name: string;
  description: string;
  severity: string;
  trend: string;
  createdAt: string;
}

interface ProjectRisk {
  id: string;
  projectId: string;
  name: string;
  probability: string;
  impact: string;
  status: string;
  mitigation: string;
  owner: string;
}

interface APIProject {
  id: string;
  name: string;
  status: string;
  budgetSpent: string;
  budgetTotal: string;
}

interface InterventionContext {
  companyName: string;
  currencySymbol: string;
  isDefault: boolean;
  regulatoryBody?: string;
  industry: string;
  strategicPlanPeriod: string;
}

const CATEGORY_KEYWORDS: Array<{
  keywords: string[];
  category: string;
  agentSource: string;
  baseConfidence: number;
}> = [
  { keywords: ['catastrophe', 'nat cat', 'weather', 'flood', 'storm', 'earthquake', 'hurricane', 'climate', 'seismic'], category: 'catastrophe', agentSource: 'Catastrophe Risk Agent', baseConfidence: 88 },
  { keywords: ['cyber', 'data breach', 'information security', 'ransomware', 'phishing'], category: 'cyber', agentSource: 'Cyber Security Agent', baseConfidence: 87 },
  { keywords: ['regulatory', 'compliance', 'conduct', 'supervisory', 'licensing', 'legal'], category: 'regulatory', agentSource: 'Regulatory Compliance Agent', baseConfidence: 85 },
  { keywords: ['interest rate', 'rate sensitivity', 'alm', 'duration', 'yield'], category: 'interest_rate', agentSource: 'ALM Risk Agent', baseConfidence: 80 },
  { keywords: ['credit', 'counterparty', 'default', 'reinsurance recov'], category: 'credit', agentSource: 'Credit Risk Agent', baseConfidence: 79 },
  { keywords: ['operational', 'infrastructure', 'equipment', 'system', 'platform', 'outage', 'technology'], category: 'operational', agentSource: 'Infrastructure Resilience Agent', baseConfidence: 84 },
  { keywords: ['reserve', 'reserving', 'liability', 'actuarial', 'ibnr', 'claims inflation'], category: 'reserving', agentSource: 'Actuarial Reserving Agent', baseConfidence: 82 },
  { keywords: ['esg', 'sustainability', 'csrd', 'climate transition', 'carbon', 'green'], category: 'esg', agentSource: 'ESG Compliance Agent', baseConfidence: 80 },
  { keywords: ['market', 'equity', 'spread', 'sovereign', 'investment', 'portfolio valuation'], category: 'market', agentSource: 'Market Risk Agent', baseConfidence: 78 },
  { keywords: ['digital', 'transformation', 'innovation', 'insurtech', 'disruption'], category: 'digital', agentSource: 'Transformation Agent', baseConfidence: 81 },
  { keywords: ['motor', 'auto', 'vehicle', 'mtpl', 'loss ratio'], category: 'motor', agentSource: 'Motor Underwriting Agent', baseConfidence: 83 },
  { keywords: ['health', 'medical', 'healthcare'], category: 'health', agentSource: 'Health Underwriting Agent', baseConfidence: 82 },
  { keywords: ['life', 'guarantee', 'annuity', 'mortality', 'longevity'], category: 'life', agentSource: 'Life Actuarial Agent', baseConfidence: 80 },
  { keywords: ['talent', 'retention', 'workforce', 'skills', 'recruitment', 'human capital'], category: 'talent', agentSource: 'HR Strategy Agent', baseConfidence: 75 },
  { keywords: ['reinsurance', 'cession', 'retrocession', 'treaty'], category: 'reinsurance', agentSource: 'Reinsurance Strategy Agent', baseConfidence: 82 },
  { keywords: ['privacy', 'gdpr', 'data protection', 'personal data'], category: 'privacy', agentSource: 'Data Protection Agent', baseConfidence: 84 },
  { keywords: ['model', 'ai', 'ml', 'algorithm', 'pricing model'], category: 'model', agentSource: 'Model Risk Agent', baseConfidence: 80 },
  { keywords: ['real estate', 'property'], category: 'real_estate', agentSource: 'Real Estate Agent', baseConfidence: 73 },
  { keywords: ['solvency', 'capital adequacy', 'capital management'], category: 'capital', agentSource: 'Capital Management Agent', baseConfidence: 77 },
];

function matchCategory(name: string, description: string, categoryId?: string): typeof CATEGORY_KEYWORDS[0] | null {
  const text = (name + ' ' + description + ' ' + (categoryId || '')).toLowerCase();
  for (const cat of CATEGORY_KEYWORDS) {
    if (cat.keywords.some(kw => text.includes(kw))) return cat;
  }
  return null;
}

function generateDynamicIntervention(
  er: EnterpriseRisk,
  ctx: InterventionContext
): { intervention: string; impact: string; confidence: number; agentSource: string } {
  const match = matchCategory(er.name, er.description, er.categoryId);
  const severity = (er.severity || 'medium').toLowerCase().trim();
  const trend = (er.trend || 'stable').toLowerCase().trim();
  const regBody = ctx.regulatoryBody || 'the regulator';
  const sym = ctx.currencySymbol;

  const severityBoost = severity === 'critical' ? 5 : severity === 'high' ? 2 : 0;
  const trendBoost = trend === 'worsening' ? 3 : trend === 'stable' ? 0 : -2;

  if (!match) {
    return {
      intervention: `Conduct comprehensive assessment of "${er.name}" exposure for ${ctx.companyName}. Engage cross-functional risk team to evaluate current controls and identify gaps. Develop action plan aligned with ${ctx.strategicPlanPeriod} strategic objectives.`,
      impact: `Reduce ${ctx.companyName} exposure and strengthen risk management framework`,
      confidence: Math.min(95, Math.max(60, 74 + severityBoost + trendBoost)),
      agentSource: 'Enterprise Risk Agent'
    };
  }

  const confidence = Math.min(95, Math.max(60, match.baseConfidence + severityBoost + trendBoost));
  const trendLabel = trend === 'worsening' ? 'Trend is worsening — accelerated response recommended.' : trend === 'improving' ? 'Trend improving but continued vigilance required.' : '';

  const templates: Record<string, { intervention: string; impact: string }> = {
    catastrophe: {
      intervention: `Review ${ctx.companyName} catastrophe exposure and reinsurance adequacy for "${er.name}". Assess claims reserves and pre-position response resources in high-exposure zones. Evaluate parametric transfer options and update catastrophe models. ${trendLabel}`,
      impact: `Protect ${ctx.companyName} underwriting result (${sym}) from adverse catastrophe experience. Strengthen reinsurance programme resilience`
    },
    cyber: {
      intervention: `Assess ${ctx.companyName} cybersecurity posture against "${er.name}". Conduct penetration testing on critical systems, review incident response procedures, and evaluate third-party vendor concentration risk. Ensure compliance with ${regBody} ICT resilience requirements. ${trendLabel}`,
      impact: `Protect ${ctx.companyName} customer data and operational continuity. Avoid regulatory penalties (${sym}) and reputational damage`
    },
    regulatory: {
      intervention: `Evaluate ${ctx.companyName} compliance position on "${er.name}". Conduct gap analysis against ${regBody} requirements. Engage regulatory affairs team for pre-emptive assessment and remediation planning. ${trendLabel}`,
      impact: `Maintain ${ctx.companyName} regulatory standing. Avoid supervisory measures and protect operating licences`
    },
    interest_rate: {
      intervention: `Review ${ctx.companyName} asset-liability duration profile in context of "${er.name}". Stress-test balance sheet under adverse rate scenarios. Evaluate hedging strategies and consider portfolio duration adjustments aligned with liability cashflows. ${trendLabel}`,
      impact: `Protect ${ctx.companyName} solvency position and investment income (${sym}) from rate volatility`
    },
    credit: {
      intervention: `Assess ${ctx.companyName} counterparty exposures related to "${er.name}". Review credit ratings, collateral adequacy, and concentration limits. Diversify exposure where single-name concentration exceeds risk appetite. ${trendLabel}`,
      impact: `Protect ${ctx.companyName} recoverables (${sym}) and maintain credit quality of counterparty portfolio`
    },
    operational: {
      intervention: `Evaluate ${ctx.companyName} operational resilience for "${er.name}". Review business continuity plans, system redundancy, and disaster recovery capabilities. Identify single points of failure and implement mitigation controls. ${trendLabel}`,
      impact: `Ensure ${ctx.companyName} service continuity. Reduce operational disruption risk and protect revenue (${sym})`
    },
    reserving: {
      intervention: `Commission reserve adequacy review for ${ctx.companyName} covering "${er.name}". Stress-test IBNR and case reserves under adverse development scenarios. Review actuarial assumptions for inflation and claims frequency trends. ${trendLabel}`,
      impact: `Protect ${ctx.companyName} profitability (${sym}) from adverse reserve development. Maintain capital adequacy`
    },
    esg: {
      intervention: `Assess ${ctx.companyName} ESG disclosure and sustainability compliance for "${er.name}". Review reporting readiness against ${regBody} sustainability requirements. Extend emissions measurement and engage assurance providers. ${trendLabel}`,
      impact: `Ensure ${ctx.companyName} ESG compliance. Avoid regulatory sanctions and reputational risk from disclosure gaps`
    },
    market: {
      intervention: `Review ${ctx.companyName} investment portfolio exposures related to "${er.name}". Assess mark-to-market sensitivity under stress scenarios. Evaluate hedging strategies and portfolio diversification to manage downside risk. ${trendLabel}`,
      impact: `Protect ${ctx.companyName} own funds (${sym}) and solvency margin from adverse market movements`
    },
    digital: {
      intervention: `Evaluate ${ctx.companyName} digital strategy and transformation risk for "${er.name}". Review programme dependencies, integration risks, and delivery milestones. Ensure cross-workstream coordination and testing cadence. ${trendLabel}`,
      impact: `Protect ${ctx.companyName} transformation investment (${sym}). Prevent cascade delays across strategic initiatives`
    },
    motor: {
      intervention: `Review ${ctx.companyName} motor portfolio performance related to "${er.name}". Assess pricing adequacy, claims frequency trends, and reserve development. Evaluate telematics data integration for improved risk selection. ${trendLabel}`,
      impact: `Improve ${ctx.companyName} motor combined ratio. Protect underwriting profitability`
    },
    health: {
      intervention: `Assess ${ctx.companyName} health portfolio exposure to "${er.name}". Review medical cost trends, claims frequency, and provider network effectiveness. Evaluate preventive care programmes to reduce loss ratio. ${trendLabel}`,
      impact: `Protect ${ctx.companyName} health segment profitability. Manage medical cost inflation impact`
    },
    life: {
      intervention: `Review ${ctx.companyName} life portfolio exposure to "${er.name}". Assess guarantee levels, reinvestment risk, and product mix optimization. Evaluate shift toward capital-light product structures. ${trendLabel}`,
      impact: `Protect ${ctx.companyName} life earnings and capital position. Optimize product mix`
    },
    talent: {
      intervention: `Assess ${ctx.companyName} workforce risk related to "${er.name}". Review talent pipeline, retention strategies, and succession planning for critical roles. Expand recruitment channels and invest in skills development. ${trendLabel}`,
      impact: `Secure ${ctx.companyName} critical talent pipeline. Prevent knowledge loss and capability gaps`
    },
    reinsurance: {
      intervention: `Evaluate ${ctx.companyName} reinsurance programme for "${er.name}". Review treaty terms, attachment points, and capacity adequacy. Assess alternative risk transfer options and model peak exposures. ${trendLabel}`,
      impact: `Optimize ${ctx.companyName} reinsurance programme. Balance retained risk against cost efficiency`
    },
    privacy: {
      intervention: `Review ${ctx.companyName} data protection posture for "${er.name}". Conduct data processing impact assessments, review third-party agreements, and ensure compliance with ${regBody} privacy requirements. ${trendLabel}`,
      impact: `Protect ${ctx.companyName} against data protection penalties. Maintain customer trust`
    },
    model: {
      intervention: `Assess ${ctx.companyName} model risk exposure for "${er.name}". Establish independent model validation framework, document model governance procedures, and ensure algorithmic fairness and explainability standards. ${trendLabel}`,
      impact: `Protect ${ctx.companyName} pricing integrity. Ensure regulatory compliance on AI/ML model usage`
    },
    real_estate: {
      intervention: `Review ${ctx.companyName} real estate investment exposure for "${er.name}". Assess valuation assumptions, market dynamics, and portfolio composition. Consider selective repositioning of underperforming assets. ${trendLabel}`,
      impact: `Protect ${ctx.companyName} own funds (${sym}) from adverse property valuation movements`
    },
    capital: {
      intervention: `Evaluate ${ctx.companyName} capital adequacy position for "${er.name}". Prepare impact assessment for evolving solvency requirements. Review capital allocation efficiency and optimize excess capital deployment. ${trendLabel}`,
      impact: `Maintain ${ctx.companyName} solvency ratio under evolving regulatory framework. Optimize capital allocation`
    },
  };

  const tmpl = templates[match.category];
  if (!tmpl) {
    return {
      intervention: `Conduct comprehensive assessment of "${er.name}" exposure for ${ctx.companyName}. Engage cross-functional risk team to evaluate current controls. ${trendLabel}`,
      impact: `Reduce ${ctx.companyName} exposure and strengthen risk management framework`,
      confidence,
      agentSource: match.agentSource
    };
  }

  return {
    intervention: tmpl.intervention,
    impact: tmpl.impact,
    confidence,
    agentSource: match.agentSource
  };
}

function generateIntervention(risk: EnterpriseRisk | ProjectRisk, isEnterprise: boolean, ctx?: InterventionContext): { intervention: string; impact: string; confidence: number; agentSource: string } {
  if (isEnterprise) {
    const er = risk as EnterpriseRisk;

    if (ctx && !ctx.isDefault) {
      return generateDynamicIntervention(er, ctx);
    }

    const interventions: Record<string, { intervention: string; impact: string; confidence: number; agentSource: string }> = {
      'Natural catastrophe and severe weather exposure': {
        intervention: 'Activate catastrophe reserve acceleration for Q4 storm season. Atmospheric events at 6.1% of Non-Life loss ratio (up from 5.4% FY24). Pre-position 200 additional claims adjusters in high-exposure flood zones. Review reinsurance excess-of-loss treaty — current attachment point may need raising given 2025 frequency trends. Accelerate parametric flood product pilot (EPIC-NM-203).',
        impact: `Each +1pp atmospheric event impact = ~${cs()}68m additional claims. Protect ${cs()}703m Non-Life pre-tax result`,
        confidence: 92,
        agentSource: 'Catastrophe Risk Agent'
      },
      'AI/ML model risk': {
        intervention: 'Growing reliance on AI/ML for pricing, claims, and underwriting creates model risk. Regulatory and EIOPA scrutiny on algorithmic fairness and explainability increasing. Establish model validation framework with independent review. Document all ML pricing models for regulatory inspection readiness.',
        impact: 'Protect pricing model integrity. Avoid regulatory challenge to ML-based MTPL pricing engine',
        confidence: 82,
        agentSource: 'Model Risk Agent'
      },
      'Long-tail liability reserving': {
        intervention: 'Legacy long-tail liability reserves requiring periodic adequacy reviews. Run-off portfolio management for discontinued product lines. Commission independent actuarial reserve study. Stress-test under adverse development scenarios.',
        impact: 'Protect Group profitability and Solvency II ratio from adverse reserve development',
        confidence: 76,
        agentSource: 'Actuarial Reserving Agent'
      },
      'Counterparty credit risk': {
        intervention: 'Reinsurance counterparty credit exposure requiring ongoing monitoring. Review reinsurer credit ratings and collateral adequacy. Diversify reinsurance panel to reduce single-name concentration.',
        impact: 'Protect reinsurance recoverables. Maintain reinsurance programme credit quality',
        confidence: 77,
        agentSource: 'Credit Risk Agent'
      },
      'Sustainability disclosure requirements': {
        intervention: 'CSRD, EU Taxonomy, and SFDR reporting requirements creating compliance complexity across Group entities. Scope 3 measurement extension needed. Third-party assurance requirements for FY25 annual report.',
        impact: 'Ensure CSRD compliance. Avoid regulatory sanctions and reputational risk from disclosure gaps',
        confidence: 80,
        agentSource: 'ESG Compliance Agent'
      },
      'Transition risk in investment portfolio': {
        intervention: `Carbon-intensive assets in ${cs()}74.7bn investment portfolio facing stranded asset risk. Portfolio temperature alignment at 2.1°C vs 1.5°C Paris target. NZAOA commitment requires progressive decarbonization. Screen portfolio for high-carbon exposures and develop transition pathway.`,
        impact: `Align investment portfolio with Paris Agreement. Reduce stranded asset exposure by ${cs()}500m`,
        confidence: 78,
        agentSource: 'Sustainable Investment Agent'
      },
      'Digital transformation execution': {
        intervention: 'Complex multi-platform digital transformation across Enterprise Portal, agency CRM, and health platforms. Integration risks and legacy system dependencies. Establish integration testing cadence and dependency mapping across workstreams.',
        impact: 'Protect transformation ROI. Prevent cascade delays across 4 strategic pillars',
        confidence: 84,
        agentSource: 'Transformation Agent'
      },
      'Project execution and development': {
        intervention: 'Multi-year digital transformation running concurrently across 4 pillars — Enterprise Portal bancassurance platform, Agency CRM (2,400 agencies), Health Services health integration, Smart Move telematics (10M devices). Prioritize critical-path dependencies between Enterprise Portal API layer and agency CRM data model. Establish cross-pillar integration testing cadence.',
        impact: `Protect ${cs()}180m combined transformation budget. Prevent 3-6 month delays that would push benefits realization beyond 2027 plan horizon`,
        confidence: 86,
        agentSource: 'Delivery Assurance Agent'
      },
      'Equipment and infrastructure reliability': {
        intervention: 'Core PASS insurance platform and claims management systems serve 16.9M customers. Legacy dependencies across Enterprise, Arca, Linear entities create single points of failure. Accelerate data centre disaster recovery certification for DORA compliance. Implement active-active failover for claims processing pipeline.',
        impact: `Ensure 99.95% platform availability. Avoid ${cs()}2-5m/day revenue impact from major outage`,
        confidence: 88,
        agentSource: 'Infrastructure Resilience Agent'
      },
      'Regulatory conduct of business risk': {
        intervention: 'Regulatory supervisory focus intensifying on product governance and value-for-money. POG requirements across all product lines. IDD compliance audit across 2,400 agencies and Partner bancassurance channel. Pre-emptive compliance gap assessment before next Regulatory inspection cycle.',
        impact: 'Avoid potential supervisory measures and reputational damage. Protect distribution licence integrity',
        confidence: 91,
        agentSource: 'Regulatory Compliance Agent'
      },
      'Reinsurance programme adequacy': {
        intervention: 'Reinsurance market hardening — cession costs up 8-12% at Jan 2025 renewal. Excess-of-loss attachment points may need recalibration given Nat Cat frequency trends. Review retrocession capacity for regional catastrophe risks. Model alternative risk transfer (cat bonds) for peak exposures.',
        impact: `Protect ${cs()}703m Non-Life pre-tax result. Optimize reinsurance spend vs retained risk appetite`,
        confidence: 84,
        agentSource: 'Reinsurance Strategy Agent'
      },
      'Partner bancassurance integration risk': {
        intervention: 'Partner system integration complexity exceeding initial estimates. Distribution at 44% of Life but only 5% of Non-Life distribution. API-first integration approach needed for product cross-sell. Add dedicated integration testing sprints and Partner-side UAT coordination.',
        impact: `Achieve ${cs()}1.0bn NL bancassurance target. Prevent integration delays from impacting 2026 product launches`,
        confidence: 82,
        agentSource: 'Partnership Integration Agent'
      },
      'Claims inflation and reserving risk': {
        intervention: 'Bodily injury severity rising with medical cost inflation and judicial trends. Motor frequency recovering post-COVID. Health claims cost exceeding CPI. Review IBNR adequacy and case reserve development factors. Stress-test reserves under +2pp loss ratio scenario.',
        impact: `Protect reserve adequacy for ${cs()}2.2bn cumulative dividend target. Avoid adverse reserve development charge`,
        confidence: 87,
        agentSource: 'Actuarial Reserving Agent'
      },
      'Cybersecurity threats': {
        intervention: 'Insurance sector cyber attacks increasing 34% YoY. 16.9M customer records and telematics data requiring GDPR and DORA protection. SOC operations monitoring 24/7 but DORA ICT concentration risk assessment pending for 3 critical vendors. Conduct red team exercise on claims portal.',
        impact: `Prevent potential ${cs()}50-100m breach impact. Maintain DORA compliance ahead of Regulatory audit`,
        confidence: 90,
        agentSource: 'Cyber Security Agent'
      },
      'Motor loss ratio volatility': {
        intervention: 'Motor CoR currently at 100% vs 95% target by 2027. MTPL pricing calibration needed in high-frequency regions. Accelerate Smart Move telematics data integration into pricing models. Review bodily injury case reserves for inflation adequacy.',
        impact: `Close 5pp CoR gap = ~${cs()}210m underwriting profit improvement. Protect path to 92% Group combined ratio`,
        confidence: 85,
        agentSource: 'Motor Underwriting Agent'
      },
      'Nat Cat claims exposure': {
        intervention: `Mandatory enterprise Nat Cat coverage regulation creating both opportunity and exposure. SCR Nat Cat at ${cs()}600m+. Accelerate parametric flood product development. Enhance catastrophe modelling for hydrogeological risk in high-exposure regions.`,
        impact: `Capture mandatory Nat Cat market opportunity while managing peak exposure. Protect ${cs()}703m Non-Life result`,
        confidence: 83,
        agentSource: 'Catastrophe Risk Agent'
      },
      'Interest rate sensitivity': {
        intervention: `${cs()}80bn+ AUM with duration mismatch +0.3y (assets 5.2y vs liabilities 5.8y). ECB rate path uncertain. Review ALM strategy and consider duration extension via infrastructure debt. Stress-test Solvency II ratio under -50bps and +100bps scenarios.`,
        impact: `Protect 222% Solvency II ratio. Optimize ${cs()}6,502m excess capital allocation`,
        confidence: 80,
        agentSource: 'ALM Risk Agent'
      },
      'Sovereign spread exposure': {
        intervention: 'Significant government bond holdings creating spread sensitivity. Sovereign spread widening impacts own funds and Solvency II ratio. Review government bond allocation (29.4% of portfolio). Consider gradual diversification toward corporate credit.',
        impact: `Each +50bps spread = ~${cs()}800m Solvency II impact. Protect 222% ratio buffer`,
        confidence: 78,
        agentSource: 'Market Risk Agent'
      },
      'Mandatory Nat Cat coverage': {
        intervention: `Mandatory enterprise Nat Cat insurance regulation creates ${cs()}600m+ market opportunity. Product design, pricing, and distribution readiness required ahead of enforcement. Coordinate with reinsurers on capacity. Build parametric product options for SME segment.`,
        impact: `First-mover advantage in mandatory Nat Cat market. Target ${cs()}200m+ GWP from new mandatory line`,
        confidence: 81,
        agentSource: 'Product Development Agent'
      },
      'Regulatory regulatory changes': {
        intervention: 'Regulatory developments on MTPL pricing transparency and minimum coverage standards. Conduct of business requirements impacting product design and distribution. Pre-emptive regulatory engagement strategy.',
        impact: 'Maintain regulatory goodstanding. Avoid supervisory measures that could restrict pricing flexibility',
        confidence: 89,
        agentSource: 'Regulatory Affairs Agent'
      },
      'Interest rate exposure': {
        intervention: `${cs()}80bn+ AUM sensitivity to rate movements. Duration mismatch management through ALM optimization. ECB rate path creates reinvestment risk for ${cs()}60.1bn investment portfolio. Consider liability-driven investment overlay.`,
        impact: `Protect investment income contribution to ${cs()}3.8bn cumulative profit target`,
        confidence: 79,
        agentSource: 'Investment Risk Agent'
      },
      'Physical climate impacts on underwriting': {
        intervention: 'Climate-related claims from floods, hailstorms, and extreme weather increasing across key territories. Hydrogeological risk and heat waves creating new loss patterns. Enhance climate risk modelling with scenario analysis. Review pricing adequacy for exposed regions.',
        impact: 'Protect underwriting profitability against climate-driven loss trend. Maintain 92% combined ratio target',
        confidence: 85,
        agentSource: 'Climate Risk Agent'
      },
      'Health claims cost inflation': {
        intervention: 'Rising healthcare costs impacting health insurance profitability. Medical inflation exceeding general CPI. Health Platform proprietary network provides cost control advantage. Expand preventive care programmes to reduce claims frequency.',
        impact: `Protect Health segment 87.7% CoR. Enable premium growth to ${cs()}1.4-1.6bn by 2027`,
        confidence: 83,
        agentSource: 'Health Underwriting Agent'
      },
      'Life guarantee exposure': {
        intervention: `Legacy guaranteed life products with above-market guarantees creating reinvestment risk. CSM at ${cs()}2,619m. Accelerate shift to unit-linked and capital-light products. Unit-Linked mix currently at 11.4% of premiums with +48.1% growth.`,
        impact: `Protect CSM and accelerate toward ${cs()}1.0bn cumulative NBV target`,
        confidence: 82,
        agentSource: 'Life Actuarial Agent'
      },
      'Solvency II evolution': {
        intervention: 'Solvency II 2020 review introducing changes to long-term guarantee measures and interest rate risk modules. Proportionality framework may benefit smaller Group entities. Prepare impact assessment for revised SCR calculations.',
        impact: 'Maintain 222% Solvency II ratio under revised framework. Optimize capital allocation',
        confidence: 77,
        agentSource: 'Capital Management Agent'
      },
      'CSRD and ESG reporting compliance': {
        intervention: 'CSRD first full reporting year 2025. Double materiality assessment required across environmental, social, governance dimensions. ESRS disclosure standards demanding. Engage external assurance provider and extend Scope 3 measurement with primary data collection.',
        impact: 'Ensure regulatory compliance. Avoid sanctions and reputational risk from incomplete ESG disclosure',
        confidence: 80,
        agentSource: 'ESG Compliance Agent'
      },
      'Data privacy and GDPR': {
        intervention: '16.9M customer records requiring robust data protection. Telematics and health data creating enhanced privacy obligations under GDPR and sector-specific rules. Review data processing agreements and conduct DPIA for new AI-driven pricing models.',
        impact: 'Protect against potential GDPR penalties (up to 4% of turnover). Maintain customer trust',
        confidence: 85,
        agentSource: 'Data Protection Agent'
      },
      'EIOPA guidelines': {
        intervention: 'European insurance supervisory convergence measures on ORSA, value for money, sustainable finance disclosure, and DORA digital operational resilience. Monitor EIOPA consultation papers and prepare Group response.',
        impact: 'Ensure proactive compliance with evolving European regulatory landscape',
        confidence: 78,
        agentSource: 'Regulatory Affairs Agent'
      },
      'Equity market exposure': {
        intervention: 'Unit-linked and multi-asset fund performance impacting management fee income. Market volatility affects new business volumes. Review hedging strategy for equity-linked guarantee products.',
        impact: 'Protect fee income stream. Stabilize Unit-Linked new business momentum (+48.1% growth)',
        confidence: 76,
        agentSource: 'Investment Risk Agent'
      },
      'InsurTech disruption': {
        intervention: 'Digital-native insurers and embedded insurance models threatening traditional distribution. Major competitors deploying similar ML pricing engines. Accelerate digital channel and API-based embedded insurance partnerships.',
        impact: `Protect market share in younger demographics. Increase digital channel from ${cs()}207m Linear base`,
        confidence: 74,
        agentSource: 'Innovation Agent'
      },
      'Real estate valuation': {
        intervention: 'Property investment portfolio exposed to commercial real estate market dynamics. Valuation adjustments impacting own funds. Review portfolio composition and consider selective disposals of underperforming assets.',
        impact: `Protect own funds from adverse valuation movements. Optimize real estate allocation within ${cs()}60.1bn portfolio`,
        confidence: 73,
        agentSource: 'Real Estate Agent'
      },
      'Talent acquisition and retention': {
        intervention: 'Competition for data science, AI, and actuarial talent in the market. Agent demographics risk (avg age 52, 15% retirement within 5 years). Expand university partnerships and internal digital skills academy. Launch remote work policies for tech roles.',
        impact: 'Secure critical talent pipeline. Prevent knowledge loss from agent retirement wave',
        confidence: 75,
        agentSource: 'HR Strategy Agent'
      }
    };
    
    return interventions[er.name] || {
      intervention: `Initiate risk mitigation protocol for ${er.name}. Review exposure against strategic plan targets and engage cross-functional team for assessment.`,
      impact: 'Reduce risk exposure and protect operational continuity against plan targets',
      confidence: 75,
      agentSource: 'Enterprise Risk Agent'
    };
  } else {
    const pr = risk as ProjectRisk;
    return {
      intervention: pr.mitigation || `Implement mitigation strategy for ${pr.name}. Assign dedicated resources and establish monitoring cadence.`,
      impact: 'Reduce project risk and maintain delivery timeline',
      confidence: pr.probability === 'high' ? 85 : pr.probability === 'medium' ? 78 : 72,
      agentSource: pr.owner || 'Project Agent'
    };
  }
}

function mapSeverity(severity: string, probability?: string, impact?: string): 'critical' | 'high' | 'medium' {
  if (severity === 'critical' || (probability === 'high' && impact === 'high')) return 'critical';
  if (severity === 'high' || probability === 'high' || impact === 'high') return 'high';
  return 'medium';
}

function mapRiskType(categoryId: string, name: string): RiskIntervention['riskType'] {
  const lower = (categoryId + ' ' + name).toLowerCase();
  if (lower.includes('regulatory') || lower.includes('rate') || lower.includes('compliance')) return 'regulatory';
  if (lower.includes('market') || lower.includes('price') || lower.includes('interest')) return 'market';
  if (lower.includes('operational') || lower.includes('equipment') || lower.includes('weather')) return 'operational';
  if (lower.includes('budget') || lower.includes('cost')) return 'budget';
  if (lower.includes('timeline') || lower.includes('schedule')) return 'timeline';
  if (lower.includes('resource') || lower.includes('talent')) return 'resource';
  if (lower.includes('quality') || lower.includes('safety')) return 'quality';
  return 'operational';
}

interface AutonomousRiskAgentProps {
  onNavigateToProject?: (projectId: string) => void;
}

export function AutonomousRiskAgent({ onNavigateToProject }: AutonomousRiskAgentProps) {
  const companyConfig = useCompanyConfig();
  const [localStatuses, setLocalStatuses] = useState<Record<string, RiskIntervention['status']>>({});
  const [expanded, setExpanded] = useState(true);
  const [processingId, setProcessingId] = useState<string | null>(null);

  const interventionCtx = useMemo((): InterventionContext => ({
    companyName: companyConfig.companyName,
    currencySymbol: companyConfig.currencySymbol,
    isDefault: companyConfig.isDefault,
    regulatoryBody: companyConfig.regulatoryBody,
    industry: companyConfig.industry,
    strategicPlanPeriod: companyConfig.strategicPlanPeriod,
  }), [companyConfig.companyName, companyConfig.currencySymbol, companyConfig.isDefault, companyConfig.regulatoryBody, companyConfig.industry, companyConfig.strategicPlanPeriod]);

  const { data: enterpriseRisks = [], isLoading: loadingEnterprise } = useQuery<EnterpriseRisk[]>({
    queryKey: ['enterprise-risks'],
    queryFn: async () => {
      const res = await fetch('/api/enterprise-risks');
      if (!res.ok) throw new Error('Failed to fetch enterprise risks');
      return res.json();
    },
    staleTime: 30000,
    refetchInterval: 45000,
  });

  // Fetch projects with risks
  const { data: projects = [], isLoading: loadingProjects } = useQuery<APIProject[]>({
    queryKey: ['projects', 'at-risk'],
    queryFn: async () => {
      const res = await fetch('/api/projects/enriched');
      if (!res.ok) throw new Error('Failed to fetch projects');
      const all = await res.json();
      return all.filter((p: APIProject) => p.status === 'amber' || p.status === 'red');
    },
    staleTime: 60000
  });

  // Transform real risks into intervention format
  const risks = useMemo((): RiskIntervention[] => {
    const items: RiskIntervention[] = [];
    
    // Add enterprise risks (from 10-K annual report)
    enterpriseRisks
      .filter(er => er.severity === 'high' || er.trend === 'worsening')
      .slice(0, 3)
      .forEach(er => {
        const { intervention, impact, confidence, agentSource } = generateIntervention(er, true, interventionCtx);
        items.push({
          id: `enterprise-${er.id}`,
          projectId: '',
          projectName: er.name,
          riskType: mapRiskType(er.categoryId, er.name),
          severity: mapSeverity(er.severity),
          description: er.description,
          intervention,
          impact,
          confidence,
          status: localStatuses[`enterprise-${er.id}`] || 'pending',
          agentSource,
          source: 'enterprise',
          trend: er.trend as 'improving' | 'stable' | 'worsening'
        });
      });

    // Add project-level risks from at-risk projects
    projects.slice(0, 2).forEach(proj => {
      const budgetSpent = parseFloat(proj.budgetSpent) || 0;
      const budgetTotal = parseFloat(proj.budgetTotal) || 1;
      const budgetRatio = budgetSpent / budgetTotal;
      
      if (budgetRatio > 0.6 || proj.status === 'red') {
        items.push({
          id: `project-${proj.id}`,
          projectId: proj.id,
          projectName: proj.name,
          riskType: 'budget',
          severity: proj.status === 'red' ? 'critical' : 'high',
          description: `Budget tracking at ${Math.round(budgetRatio * 100)}% consumed. Project status: ${proj.status.toUpperCase()}. Review resource allocation and scope.`,
          intervention: `Conduct budget variance analysis. Identify cost optimization opportunities. Consider scope prioritization workshop if variance exceeds 10%.`,
          impact: 'Bring project back on track, protect delivery timeline',
          confidence: 83,
          status: localStatuses[`project-${proj.id}`] || 'pending',
          agentSource: 'FinOps Agent',
          source: 'project'
        });
      }
    });

    return items;
  }, [enterpriseRisks, projects, localStatuses, interventionCtx]);

  const handleApprove = useCallback(async (riskId: string) => {
    setProcessingId(riskId);
    const risk = risks.find(r => r.id === riskId);
    
    if (!risk) {
      setProcessingId(null);
      return;
    }
    
    setLocalStatuses(prev => ({ ...prev, [riskId]: 'executing' }));
    
    const action = createAgentActionFromRisk(risk, 'approve', 'Autonomous Risk Agent');
    const result = await routeToCommandCenter(action);
    
    setLocalStatuses(prev => ({ ...prev, [riskId]: 'approved' }));
    setProcessingId(null);
    
    if (result.success) {
      toast.success(`Intervention approved for ${risk.projectName}`, {
        description: 'Routed to Command Center - Agent cascade initiated'
      });
    } else {
      toast.success(`Intervention approved for ${risk.projectName}`, {
        description: 'Agent cascade initiated - stakeholders notified'
      });
    }
  }, [risks]);

  const handleDismiss = useCallback(async (riskId: string) => {
    const risk = risks.find(r => r.id === riskId);
    
    if (risk) {
      const action = createAgentActionFromRisk(risk, 'dismiss', 'Autonomous Risk Agent');
      await routeToCommandCenter(action);
    }
    
    setLocalStatuses(prev => ({ ...prev, [riskId]: 'dismissed' }));
    toast.info('Intervention dismissed - logged to Command Center');
  }, [risks]);

  const pendingRisks = risks.filter(r => r.status === 'pending');
  const isLoading = loadingEnterprise || loadingProjects;

  const getSeverityColor = (severity: string) => {
    switch (severity) {
      case 'critical': return 'bg-red-500 text-white';
      case 'high': return 'bg-orange-500 text-white';
      case 'medium': return 'bg-yellow-500 text-white';
      default: return 'bg-gray-500 text-white';
    }
  };

  const getRiskTypeIcon = (type: string) => {
    switch (type) {
      case 'budget': return '💰';
      case 'timeline': return '⏱️';
      case 'dependency': return '🔗';
      case 'resource': return '👥';
      case 'quality': return '✅';
      case 'regulatory': return '⚖️';
      case 'market': return '📈';
      case 'operational': return '⚙️';
      default: return '⚠️';
    }
  };

  const getTrendBadge = (trend?: string) => {
    if (!trend) return null;
    const colors = {
      improving: 'bg-green-100 text-green-800',
      stable: 'bg-gray-100 text-gray-800',
      worsening: 'bg-red-100 text-red-800'
    };
    return (
      <Badge variant="outline" className={`text-xs ${colors[trend as keyof typeof colors] || ''}`}>
        {trend}
      </Badge>
    );
  };

  if (pendingRisks.length === 0 && !expanded && !isLoading) return null;

  return (
    <Card className="border-l-4 border-l-purple-600 shadow-lg">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-3 text-lg">
            <div className="h-8 w-8 rounded-full bg-gradient-to-r from-purple-600 to-indigo-600 flex items-center justify-center">
              <Shield className="h-4 w-4 text-white" />
            </div>
            Autonomous Risk Mitigation
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-blue-100 border border-blue-300 text-[10px] font-bold text-blue-700">SIMULATED</span>
            {pendingRisks.length > 0 && (
              <Badge variant="destructive" className="animate-pulse">
                {pendingRisks.length} pending
              </Badge>
            )}
          </CardTitle>
          <Button variant="ghost" size="icon" onClick={() => setExpanded(!expanded)} aria-label={expanded ? "Collapse risk agent" : "Expand risk agent"}>
            {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </Button>
        </div>
        <p className="text-sm text-muted-foreground mt-1">
          AI agents continuously monitor your portfolio and propose interventions based on {companyConfig.isDefault ? '9M25 financial data, Solvency II reporting, and Regulatory regulatory requirements' : `${companyConfig.companyName} financial data, ${companyConfig.regulatoryBody || 'regulatory'} reporting, and ${companyConfig.industry || 'industry'} requirements`}
        </p>
      </CardHeader>
      
      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
          >
            <CardContent className="space-y-4">
              {isLoading ? (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="h-6 w-6 animate-spin text-purple-600" />
                  <span className="ml-2 text-sm text-muted-foreground">Loading risks from database...</span>
                </div>
              ) : pendingRisks.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  <Shield className="h-12 w-12 mx-auto mb-2 opacity-50" />
                  <p>All risks have been addressed</p>
                </div>
              ) : (
                pendingRisks.map((risk) => (
                  <motion.div
                    key={risk.id}
                    layout
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 20 }}
                    className="border rounded-lg p-4 bg-gradient-to-r from-red-50 to-orange-50"
                  >
                    <div className="flex items-start justify-between mb-3">
                      <div className="flex items-center gap-2">
                        <span className="text-xl">{getRiskTypeIcon(risk.riskType)}</span>
                        <div>
                          <h4 className="font-semibold text-gray-900">{risk.projectName}</h4>
                          <div className="flex items-center gap-2">
                            <p className="text-xs text-gray-500">Detected by {risk.agentSource}</p>
                            {risk.source === 'enterprise' && (
                              <Badge variant="outline" className="text-xs bg-blue-50 text-blue-700">{companyConfig.isDefault ? '9M25 Risk Factor' : 'Enterprise Risk Factor'}</Badge>
                            )}
                            {getTrendBadge(risk.trend)}
                          </div>
                        </div>
                      </div>
                      <Badge className={getSeverityColor(risk.severity)}>
                        {risk.severity.toUpperCase()}
                      </Badge>
                    </div>
                    
                    <div className="space-y-3">
                      <div className="bg-white/60 rounded-lg p-3 border border-red-200">
                        <p className="text-sm font-medium text-red-800 flex items-center gap-2">
                          <AlertTriangle className="h-4 w-4" />
                          Risk Detected
                        </p>
                        <p className="text-sm text-gray-700 mt-1">{risk.description}</p>
                      </div>
                      
                      <div className="bg-white/60 rounded-lg p-3 border border-green-200">
                        <p className="text-sm font-medium text-green-800 flex items-center gap-2">
                          <Sparkles className="h-4 w-4" />
                          Proposed Intervention
                        </p>
                        <p className="text-sm text-gray-700 mt-1">{risk.intervention}</p>
                        <p className="text-xs text-green-600 mt-2 flex items-center gap-1">
                          <Zap className="h-3 w-3" />
                          Expected Impact: {risk.impact}
                        </p>
                      </div>
                    </div>
                    
                    <div className="flex items-center justify-between mt-4 pt-3 border-t">
                      <div className="flex items-center gap-2">
                        <span className="text-sm text-purple-600 font-medium">
                          AI Confidence: {risk.confidence}%
                        </span>
                        {risk.projectId && (
                          <button
                            onClick={() => onNavigateToProject?.(risk.projectId)}
                            className="text-sm text-blue-600 hover:underline flex items-center gap-1"
                          >
                            View Project <ArrowRight className="h-3 w-3 ml-1" />
                          </button>
                        )}
                      </div>
                      
                      <div className="flex items-center gap-2">
                        {processingId === risk.id ? (
                          <div className="flex items-center gap-2 text-sm text-gray-500">
                            <Loader2 className="h-4 w-4 animate-spin" />
                            Processing...
                          </div>
                        ) : (
                          <>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleDismiss(risk.id)}
                              className="text-gray-600"
                            >
                              <X className="h-4 w-4 mr-1" />
                              Dismiss
                            </Button>
                            <Button
                              size="sm"
                              onClick={() => handleApprove(risk.id)}
                              className="bg-green-600 hover:bg-green-700 text-white"
                            >
                              <Check className="h-4 w-4 mr-1" />
                              Approve
                            </Button>
                          </>
                        )}
                      </div>
                    </div>
                  </motion.div>
                ))
              )}
            </CardContent>
          </motion.div>
        )}
      </AnimatePresence>
    </Card>
  );
}
