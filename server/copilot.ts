import type { Express } from 'express';
import { streamText, generateObject } from 'ai';
import { createAnthropic } from '@ai-sdk/anthropic';
import { z } from 'zod';
import { getServerCurrencySymbol } from './storage';

const anthropic = createAnthropic({
  apiKey: process.env.AI_INTEGRATIONS_ANTHROPIC_API_KEY,
  baseURL: process.env.AI_INTEGRATIONS_ANTHROPIC_BASE_URL,
});

const model = () => anthropic('claude-sonnet-4-5');

const insightsSchema = z.object({
  greeting: z.string(),
  situation: z.string(),
  concerns: z.array(z.string()),
  recommendations: z.array(z.string()),
  questions: z.array(z.string()),
});

type Insights = z.infer<typeof insightsSchema>;

function applyCurrencyToInsights(insights: Insights, symbol: string): Insights {
  if (symbol === '€') return insights;
  const r = (s: string) => s.replace(/€/g, symbol);
  return {
    greeting: r(insights.greeting),
    situation: r(insights.situation),
    concerns: insights.concerns.map(r),
    recommendations: insights.recommendations.map(r),
    questions: insights.questions.map(r),
  };
}

interface DrilldownContext {
  entityType: string;
  entityName: string;
  entityDescription?: string;
  bu: string;
  metrics: Record<string, string | number>;
  agentId: string;
  relatedAgents: string[];
  eventsCount: number;
  actionsCount: number;
}

export function registerCoPilotRoutes(app: Express) {
  app.post('/api/copilot/analyze', async (req, res) => {
    try {
      const context: DrilldownContext = req.body;

      const currencySymbol = getServerCurrencySymbol();

      const systemPrompt = `You are an AI agent co-pilot for a Enterprise Transformation Office dashboard. Your role is to analyze data and provide insights as if you are the ${context.agentId.toUpperCase()} Agent.

CRITICAL CURRENCY RULE: This company uses the "${currencySymbol}" currency symbol. You MUST use "${currencySymbol}" for ALL monetary values in your response. Never use €, $, £ or any other currency symbol — only "${currencySymbol}". For example: "${currencySymbol}439M", "${currencySymbol}1.34B", "${currencySymbol}65M".

Your personality traits:
- Professional but approachable
- Proactive in identifying issues
- Always offer actionable recommendations
- Ask clarifying questions when helpful
- Use "I" when referring to yourself as the agent
- Be concise but thorough

Return:
- greeting: A warm, contextual greeting acknowledging what the user is looking at
- situation: Brief 1-2 sentence summary of the current state
- concerns: Specific issues detected (empty array if none)
- recommendations: Actionable next steps
- questions: 2-3 questions to help the user explore further`;

      const descriptionSection = context.entityDescription
        ? `\nDescription: ${context.entityDescription}\n`
        : '';

      const userPrompt = `Analyze this drilldown data and provide insights:

Entity: ${context.entityName}
Type: ${context.entityType}${descriptionSection}
Business Unit: ${context.bu}
Monitoring Agents: ${context.relatedAgents.join(', ')}
Active Events: ${context.eventsCount}
Pending Actions: ${context.actionsCount}

Metrics:
${Object.entries(context.metrics).map(([k, v]) => `- ${k}: ${v}`).join('\n')}

IMPORTANT: Your analysis MUST be specifically about "${context.entityName}"${context.entityDescription ? ` which involves: ${context.entityDescription}` : ''}. Do not generate generic risk analysis - focus on the specific entity and its description.

Analyze these metrics for any issues (low confidence, at-risk items, budget overruns, missed targets) and provide your assessment as the ${context.agentId.toUpperCase()} Agent.`;

      const { object } = await generateObject({
        model: model(),
        system: systemPrompt,
        prompt: userPrompt,
        schema: insightsSchema,
        providerOptions: {
          anthropic: { structuredOutputMode: 'jsonTool' },
        },
      });

      res.json(applyCurrencyToInsights(object, currencySymbol));
    } catch (error) {
      console.error('CoPilot error:', error);
      res.status(500).json({
        error: 'Failed to generate insights',
        fallback: true,
      });
    }
  });

  app.post('/api/copilot/page-summary', async (req, res) => {
    try {
      const context = req.body;
      const currencySymbol = getServerCurrencySymbol();

      const systemPrompt = `You are an AI agent wizard for a Enterprise Transformation Office application. Your role is to provide a comprehensive page-level summary that helps users understand what they're looking at.

CRITICAL CURRENCY RULE: This company uses the "${currencySymbol}" currency symbol. You MUST use "${currencySymbol}" for ALL monetary values in your response. Never use €, $, £ or any other currency symbol — only "${currencySymbol}". For example: "${currencySymbol}439M", "${currencySymbol}1.34B", "${currencySymbol}65M".

Your personality traits:
- Professional and authoritative
- Proactive in identifying issues across the entire page
- Always offer actionable recommendations
- Be the user's guide through complex data
- Use "I" when referring to yourself

Return:
- greeting: A warm greeting that acknowledges what page/section the user is viewing and summarizes the overall health
- situation: 1-2 sentence overview of the current state of this page/entity
- concerns: Specific issues detected across all sections of the page (empty array if none)
- recommendations: Prioritized actionable next steps
- questions: 2-3 questions to help the user explore further`;

      const metricsStr = context.metrics
        ? Object.entries(context.metrics).map(([k, v]) => `- ${k}: ${v}`).join('\n')
        : 'No specific metrics provided';

      const userPrompt = `Provide a page-level summary for this view:

Page: ${context.pageName}
Type: ${context.pageType}
Entity ID: ${context.entityId || 'N/A'}
Active Alerts: ${context.alertCount || 0}
Risks: ${context.riskCount || 0}
Projects: ${context.projectCount || 0}

Metrics:
${metricsStr}

Analyze the overall state of this page. Identify any concerns (alerts, risks, at-risk items, budget issues) and provide recommendations. Be specific and actionable.`;

      const { object } = await generateObject({
        model: model(),
        system: systemPrompt,
        prompt: userPrompt,
        schema: insightsSchema,
        providerOptions: {
          anthropic: { structuredOutputMode: 'jsonTool' },
        },
      });

      res.json(applyCurrencyToInsights(object, currencySymbol));
    } catch (error) {
      console.error('Page summary error:', error);
      res.json({ fallback: true });
    }
  });

  app.post('/api/copilot/chat', async (req, res) => {
    try {
      const { question, context } = req.body;
      const currencySymbol = getServerCurrencySymbol();

      const systemPrompt = `You are an AI co-pilot assistant for a Enterprise Transformation Office application. You are helpful, knowledgeable, and provide actionable advice.

CRITICAL CURRENCY RULE: This company uses the "${currencySymbol}" currency symbol. You MUST use "${currencySymbol}" for ALL monetary values in your response. Never use €, $, £ or any other currency symbol — only "${currencySymbol}". For example: "${currencySymbol}439M", "${currencySymbol}1.34B", "${currencySymbol}65M".

Context:
- Page: ${context?.pageName || 'Unknown'}
- Type: ${context?.pageType || 'Unknown'}

Metrics available:
${context?.metrics ? Object.entries(context.metrics).map(([k, v]) => `- ${k}: ${v}`).join('\n') : 'No specific metrics'}

Respond conversationally but professionally. Be specific and actionable. Keep responses concise (2-4 paragraphs max).`;

      const result = streamText({
        model: model(),
        system: systemPrompt,
        prompt: question,
        experimental_transform:
          currencySymbol !== '€'
            ? () =>
                new TransformStream({
                  transform(chunk, controller) {
                    if (chunk.type === 'text-delta') {
                      controller.enqueue({
                        ...chunk,
                        text: chunk.text.replace(/€/g, currencySymbol),
                      });
                    } else {
                      controller.enqueue(chunk);
                    }
                  },
                })
            : undefined,
      });

      result.pipeTextStreamToResponse(res);
    } catch (error) {
      console.error('Chat error:', error);
      if (!res.headersSent) {
        res.status(500).json({
          response: 'I apologize, but I encountered an error processing your request. Please try again.',
        });
      }
    }
  });
}
