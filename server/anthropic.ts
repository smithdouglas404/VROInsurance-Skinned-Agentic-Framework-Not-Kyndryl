import { generateObject, generateText } from 'ai';
import { createAnthropic } from '@ai-sdk/anthropic';
import { z } from 'zod';

const DEFAULT_MODEL_STR = "claude-sonnet-4-5";

const aiSdkAnthropic = createAnthropic({
  apiKey: process.env.AI_INTEGRATIONS_ANTHROPIC_API_KEY,
  baseURL: process.env.AI_INTEGRATIONS_ANTHROPIC_BASE_URL,
});

export async function parsePolicyDocument(policyText: string): Promise<string> {
  const systemPrompt = `You are a Policy as Code expert. Your task is to analyze insurance/legal policy documents and convert them into structured YAML code that can be used by automated systems.

For each policy, extract and structure:
1. policy_metadata: provider, document_id, last_updated
2. eligibility_rules: age limits, minimum terms, requirements
3. coverage_logic: what triggers payouts, conditions, survival periods
4. exclusion_logic: what is NOT covered, waiting periods, penalties
5. benefits: additional benefits, special conditions

Output ONLY valid YAML code with no additional explanation. Include comments in the YAML to cite specific policy sections where rules come from.`;

  const { text } = await generateText({
    model: aiSdkAnthropic(DEFAULT_MODEL_STR),
    system: systemPrompt,
    prompt: `Please convert this policy document into Policy as Code (YAML format):\n\n${policyText}`,
    maxOutputTokens: 4096,
  });

  let yaml = text;
  if (yaml.startsWith('```yaml')) {
    yaml = yaml.slice(7);
  }
  if (yaml.startsWith('```')) {
    yaml = yaml.slice(3);
  }
  if (yaml.endsWith('```')) {
    yaml = yaml.slice(0, -3);
  }
  return yaml.trim();
}

export interface ExtractedPolicyMetadata {
  policyName: string;
  provider: string;
  documentId: string;
}

const ExtractedPolicyMetadataSchema = z.object({
  policyName: z.string(),
  provider: z.string(),
  documentId: z.string(),
});

export async function extractPolicyMetadata(policyText: string, filename?: string): Promise<ExtractedPolicyMetadata> {
  try {
    const { object } = await generateObject({
      model: aiSdkAnthropic(DEFAULT_MODEL_STR),
      schema: ExtractedPolicyMetadataSchema,
      system: `You are an expert at extracting metadata from insurance and legal policy documents.
Extract the following information:
- policyName: A clear, descriptive name for this policy (e.g., "Life Insurance and Critical Illness Cover")
- provider: The company/organization that provides this policy
- documentId: Any document reference number, policy number, or version identifier found in the text. If none exists, generate a plausible one based on the provider and policy type (e.g., "UNI-POL-2024-001")`,
      prompt: `Extract metadata from this policy document${filename ? ` (filename: ${filename})` : ''}:\n\n${policyText.slice(0, 3000)}`,
      maxOutputTokens: 512,
      providerOptions: {
        anthropic: { structuredOutputMode: 'jsonTool' },
      },
    });
    return {
      policyName: object.policyName || 'Untitled Policy',
      provider: object.provider || '',
      documentId: object.documentId || '',
    };
  } catch (e) {
    return {
      policyName: filename?.replace('.pdf', '').replace(/_/g, ' ') || 'Untitled Policy',
      provider: '',
      documentId: '',
    };
  }
}

export async function suggestPolicyImprovements(policyCode: string): Promise<string> {
  const { text } = await generateText({
    model: aiSdkAnthropic(DEFAULT_MODEL_STR),
    prompt: `Analyze this Policy as Code and suggest improvements for clarity, completeness, and automation potential:\n\n${policyCode}`,
    maxOutputTokens: 2048,
  });
  return text;
}

export interface MCPDataAnalysis {
  summary: string;
  pov: string;
  safeMapping: {
    suggestedEntityType: string;
    confidence: number;
    reasoning: string;
  };
  dataQuality: {
    score: number;
    issues: string[];
    recommendations: string[];
  };
  clarifyingQuestions: string[];
}

const MCPDataAnalysisSchema = z.object({
  summary: z.string(),
  pov: z.string(),
  safeMapping: z.object({
    suggestedEntityType: z.string(),
    confidence: z.number().min(0).max(1),
    reasoning: z.string(),
  }),
  dataQuality: z.object({
    score: z.number().min(0).max(100),
    issues: z.array(z.string()),
    recommendations: z.array(z.string()),
  }),
  clarifyingQuestions: z.array(z.string()),
});

export async function analyzeExternalDataForMCP(
  sampleData: any[],
  sourceSystem: string,
  sourceEntityType: string
): Promise<MCPDataAnalysis> {
  const systemPrompt = `You are an expert in SAFe (Scaled Agile Framework) and enterprise PPM data integration. You are helping to analyze data from external PPM tools (Jira, Azure DevOps, ServiceNow, etc.) and map it to the SAFe ontology.

Your task is to:
1. Analyze the structure and content of the provided sample data
2. Generate a point-of-view (POV) on the data quality and readiness for integration
3. Suggest the best SAFe entity type mapping (portfolio, value_stream, art, team, program_increment, epic, capability, feature, story, task)
4. Identify data quality issues and provide recommendations
5. Generate clarifying questions that would help improve the integration

Field guidance:
- summary: Brief 2-3 sentence summary of the data
- pov: Your professional point-of-view on the data quality, completeness, and integration readiness (3-4 sentences)
- safeMapping.suggestedEntityType: the SAFe entity type this data best maps to
- safeMapping.confidence: 0.0-1.0
- safeMapping.reasoning: why this mapping was chosen
- dataQuality.score: 0-100
- dataQuality.issues: list of identified issues
- dataQuality.recommendations: list of recommendations
- clarifyingQuestions: questions to ask before proceeding with integration`;

  const dataContext = `
Source System: ${sourceSystem}
Source Entity Type: ${sourceEntityType}
Sample Records (${sampleData.length} items):
${JSON.stringify(sampleData.slice(0, 5), null, 2)}
`;

  try {
    const { object } = await generateObject({
      model: aiSdkAnthropic(DEFAULT_MODEL_STR),
      schema: MCPDataAnalysisSchema,
      system: systemPrompt,
      prompt: `Analyze this external PPM data for SAFe integration:\n${dataContext}`,
      maxOutputTokens: 2048,
      providerOptions: {
        anthropic: { structuredOutputMode: 'jsonTool' },
      },
    });
    return object;
  } catch (error: any) {
    console.error('AI analysis error:', error);
  }

  return {
    summary: 'Unable to analyze data automatically',
    pov: 'Manual review recommended due to analysis limitations',
    safeMapping: {
      suggestedEntityType: 'feature',
      confidence: 0.3,
      reasoning: 'Default suggestion - manual verification required'
    },
    dataQuality: {
      score: 50,
      issues: ['Automated analysis unavailable'],
      recommendations: ['Perform manual data review']
    },
    clarifyingQuestions: ['What SAFe entity type should this data map to?']
  };
}

const QAGateResponseSchema = z.object({
  approved: z.boolean(),
  feedback: z.string(),
  nextSteps: z.array(z.string()),
  followUpQuestions: z.array(z.string()).optional(),
});

export async function generateQAGateResponse(
  dataAnalysis: MCPDataAnalysis,
  userResponses: Record<string, string>
): Promise<{
  approved: boolean;
  feedback: string;
  nextSteps: string[];
  followUpQuestions?: string[];
}> {
  const systemPrompt = `You are the QA Gate agent for SAFe data integration. Based on the data analysis and user responses to clarifying questions, determine whether the data integration should proceed.

Field guidance:
- approved: true/false
- feedback: Your feedback on the integration readiness
- nextSteps: list of next steps
- followUpQuestions: any additional questions if not approved (optional)`;

  const context = `
Previous Analysis:
${JSON.stringify(dataAnalysis, null, 2)}

User Responses to Clarifying Questions:
${JSON.stringify(userResponses, null, 2)}
`;

  try {
    const { object } = await generateObject({
      model: aiSdkAnthropic(DEFAULT_MODEL_STR),
      schema: QAGateResponseSchema,
      system: systemPrompt,
      prompt: `Evaluate this data integration request:\n${context}`,
      maxOutputTokens: 1024,
      providerOptions: {
        anthropic: { structuredOutputMode: 'jsonTool' },
      },
    });
    return object;
  } catch (error: any) {
    console.error('QA Gate error:', error);
  }

  return {
    approved: false,
    feedback: 'Unable to process automatically',
    nextSteps: ['Manual review required'],
    followUpQuestions: ['Please confirm data mapping manually']
  };
}

export async function generateLifecycleInsight(
  metrics: { estimationAccuracy: { value: number; target: number }; costVariance: { value: number; target: number }; dependencyHealth: { value: number; target: number }; statusConfidence: { value: number; target: number }; greenProjects: number; amberProjects: number; redProjects: number; totalProjects: number },
  funnel: { stage: string; label: string; count: number }[],
  recentChanges: { entityName: string; field: string; oldValue: number; newValue: number; trend: string }[]
): Promise<string> {
  const systemPrompt = `You are the VRO (Value Realization Office) AI agent for the Enterprise Transformation. Provide a concise, actionable insight about the project portfolio health based on the metrics provided. Be specific and executive-focused. Keep the response to 2-3 sentences maximum.`;

  const dataContext = `
Portfolio Metrics:
- Estimation Accuracy: ${metrics.estimationAccuracy.value}% (target: ${metrics.estimationAccuracy.target}%)
- Cost Variance: ${metrics.costVariance.value}% (target: <${metrics.costVariance.target}%)
- Dependency Health: ${metrics.dependencyHealth.value}% (target: ${metrics.dependencyHealth.target}%)
- Status Confidence: ${metrics.statusConfidence.value}% (target: ${metrics.statusConfidence.target}%)

Project Distribution: ${metrics.greenProjects} green, ${metrics.amberProjects} amber, ${metrics.redProjects} red (${metrics.totalProjects} total)

Innovation Funnel: ${funnel.map(f => `${f.label}: ${f.count}`).join(', ')}

Recent Changes: ${recentChanges.slice(0, 5).map(c => `${c.entityName} ${c.field} ${c.trend === 'up' ? 'improved' : 'declined'}`).join('; ') || 'None recorded'}
`;

  const { text } = await generateText({
    model: aiSdkAnthropic(DEFAULT_MODEL_STR),
    system: systemPrompt,
    prompt: `Generate a brief executive insight for this portfolio state:\n${dataContext}`,
    maxOutputTokens: 256,
  });
  return text;
}
