import Anthropic from "@anthropic-ai/sdk";
import { storage } from "./storage";

const anthropic = new Anthropic();

const ELEVENLABS_API_URL = "https://api.elevenlabs.io/v1";

const HOST_VOICE_ID = "EXAVITQu4vr4xnSDxMaL";
const ANALYST_VOICE_ID = "TX3LPaxmHKxFdv7VOQHJ";

interface DialogueLine {
  speaker: "host" | "analyst";
  text: string;
}

interface PodcastScript {
  title: string;
  lines: DialogueLine[];
}

async function getAvailableVoices(): Promise<{ hostVoice: string; analystVoice: string }> {
  try {
    const res = await fetch(`${ELEVENLABS_API_URL}/voices`, {
      headers: { "xi-api-key": process.env.ELEVENLABS_API_KEY || "" },
    });
    if (!res.ok) {
      console.warn("Failed to fetch ElevenLabs voices, using defaults");
      return { hostVoice: HOST_VOICE_ID, analystVoice: ANALYST_VOICE_ID };
    }
    const data = await res.json();
    const voices = data.voices || [];

    if (voices.length >= 2) {
      const conversationalFemale = voices.find((v: any) =>
        v.labels?.gender === "female" && (v.labels?.use_case === "conversational" || v.labels?.use_case === "narration")
      );
      const conversationalMale = voices.find((v: any) =>
        v.labels?.gender === "male" && (v.labels?.use_case === "conversational" || v.labels?.use_case === "narration")
      );
      const femaleVoices = voices.filter((v: any) =>
        v.labels?.gender === "female" || v.name?.toLowerCase().includes("rachel") || v.name?.toLowerCase().includes("bella")
      );
      const maleVoices = voices.filter((v: any) =>
        v.labels?.gender === "male" || v.name?.toLowerCase().includes("liam") || v.name?.toLowerCase().includes("josh")
      );

      const hostVoice = conversationalFemale?.voice_id || femaleVoices[0]?.voice_id || voices[0]?.voice_id || HOST_VOICE_ID;
      const analystVoice = conversationalMale?.voice_id || maleVoices[0]?.voice_id || voices[1]?.voice_id || ANALYST_VOICE_ID;
      return { hostVoice, analystVoice };
    }

    return { hostVoice: voices[0]?.voice_id || HOST_VOICE_ID, analystVoice: voices[1]?.voice_id || ANALYST_VOICE_ID };
  } catch (err) {
    console.warn("Error fetching voices:", err);
    return { hostVoice: HOST_VOICE_ID, analystVoice: ANALYST_VOICE_ID };
  }
}

async function generateSpeech(text: string, voiceId: string): Promise<Buffer> {
  const res = await fetch(`${ELEVENLABS_API_URL}/text-to-speech/${voiceId}`, {
    method: "POST",
    headers: {
      "xi-api-key": process.env.ELEVENLABS_API_KEY || "",
      "Content-Type": "application/json",
      "Accept": "audio/mpeg",
    },
    body: JSON.stringify({
      text,
      model_id: "eleven_multilingual_v2",
      voice_settings: {
        stability: 0.35,
        similarity_boost: 0.85,
        style: 0.65,
        use_speaker_boost: true,
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`ElevenLabs TTS failed (${res.status}): ${errText}`);
  }

  const arrayBuffer = await res.arrayBuffer();
  return Buffer.from(arrayBuffer);
}

async function buildPodcastContext(): Promise<string> {
  const [
    strategicThemes,
    valueStreams,
    epics,
    arts,
    divisions,
    projects,
    vroMetrics,
    companyData,
    executiveInsightRecord
  ] = await Promise.all([
    storage.getStrategicThemes(),
    storage.getValueStreams(),
    storage.getEpics(),
    storage.getArts(),
    storage.getDivisions(),
    storage.getProjects(),
    storage.getVroMetrics(),
    storage.getCompanyOverview(),
    storage.getLatestExecutiveInsight()
  ]);

  const allDivisionKpis: Array<{ divisionName: string; kpis: any[] }> = [];
  for (const div of divisions.slice(0, 7)) {
    const kpis = await storage.getDivisionKpis(div.id);
    allDivisionKpis.push({ divisionName: div.name, kpis });
  }

  const totalBudget = epics.reduce((sum, e) => sum + (Number(e.estimatedCost) || 0), 0);
  const greenProjects = projects.filter(p => p.status === 'green' || p.status === 'on-track').length;
  const amberProjects = projects.filter(p => p.status === 'amber' || p.status === 'at-risk').length;
  const redProjects = projects.filter(p => p.status === 'red' || p.status === 'off-track').length;

  const vroOnly = vroMetrics.filter(m => m.category === 'vro' || m.category === 'dashboard-vro');
  const pmoOnly = vroMetrics.filter(m => m.category === 'dashboard-pmo');

  const companyName = companyData?.companyName || 'Unipol Group S.p.A.';
  const profit = companyData?.adjustedOperatingProfitValue || 0;
  const assets = companyData?.assetsUnderManagementValue || 0;
  const equity = companyData?.proprietaryAssetsValue || 0;

  let executiveInsightBlock = '';
  if (executiveInsightRecord) {
    const risks = JSON.parse(executiveInsightRecord.keyRisks);
    const opps = JSON.parse(executiveInsightRecord.opportunities);
    const recs = JSON.parse(executiveInsightRecord.recommendations);
    const kpis = JSON.parse(executiveInsightRecord.kpiHighlights);
    executiveInsightBlock = `
AI EXECUTIVE INTELLIGENCE REPORT (Generated by Anthropic LLM):
================================================================
Overall Health: ${executiveInsightRecord.portfolioHealth.toUpperCase()}
Headline: ${executiveInsightRecord.headline}
Summary: ${executiveInsightRecord.healthSummary}

KEY RISKS IDENTIFIED BY AI:
${risks.map((r: any) => `  - [${r.severity?.toUpperCase()}] ${r.title}: ${r.impact} → Mitigation: ${r.mitigation}${r.linkedEntity ? ` (linked to: ${r.linkedEntity})` : ''}`).join('\n')}

OPPORTUNITIES IDENTIFIED BY AI:
${opps.map((o: any) => `  - ${o.title}: ${o.potentialValue} → ${o.action}${o.linkedEntity ? ` (linked to: ${o.linkedEntity})` : ''}`).join('\n')}

AI RECOMMENDATIONS FOR LEADERSHIP:
${recs.map((r: any) => `  - [${r.priority?.toUpperCase()}] ${r.action}: ${r.rationale}`).join('\n')}

KPI HIGHLIGHTS FROM AI ANALYSIS:
${kpis.map((k: any) => `  - ${k.name}: ${k.status} — ${k.delta}`).join('\n')}
`;
  }

  return `
ENTERPRISE TRANSFORMATION PORTFOLIO DATA — ${companyName}
================================================================
Source: All data from PostgreSQL database (real-time)

COMPANY OVERVIEW (from database):
- Company: ${companyName}
- Group Net Result: €${profit}m (${companyData?.source || 'latest results'})
- Total Investments: €${assets}m
- Shareholders' Equity: €${equity}m
- Employees: ${companyData?.employees || 'N/A'}
- CEO: ${companyData?.ceo || 'N/A'}
- ESG: Sustainalytics ${companyData?.sustainalyticsRating || 'N/A'} | MSCI ${companyData?.msciRating || 'N/A'}
${executiveInsightBlock}
PORTFOLIO OVERVIEW:
- ${projects.length} Active Projects across ${divisions.length} business divisions
- Total Budget: €${(totalBudget / 1000000).toFixed(1)}M across ${epics.length} epics
- Project Health: ${greenProjects} Green | ${amberProjects} Amber | ${redProjects} Red

VRO METRICS (Value Realization Office — tracks whether transformations deliver real business value):
${vroOnly.map(m => `  - ${m.label}: ${m.value}${m.unit ? ' ' + m.unit : ''}`).join('\n')}

PMO METRICS (Project Management Office — tracks delivery execution, schedule, resources):
${pmoOnly.map(m => `  - ${m.label}: ${m.value}${m.unit ? ' ' + m.unit : ''}`).join('\n')}

STRATEGIC THEMES (${strategicThemes.length}):
${strategicThemes.map(t => `  - ${t.name}: Budget ${t.budgetAllocation || 'N/A'} | Status: ${t.status || 'active'}`).join('\n')}

VALUE STREAMS (${valueStreams.length}):
${valueStreams.slice(0, 5).map(vs => `  - ${vs.name}: ${vs.type || 'operational'} | Owner: ${vs.owner || 'TBD'}`).join('\n')}

AGILE RELEASE TRAINS (${arts.length}):
${arts.map(art => `  - ${art.name}: ${art.teamCount || 0} teams | Velocity: ${art.velocity || 0} pts`).join('\n')}

DIVISION PERFORMANCE (from database):
${divisions.slice(0, 7).map(d => {
  const divProfit = d.profit2024 || 0;
  const formatted = divProfit >= 1000 ? `€${(divProfit/1000).toFixed(1)}B` : `€${divProfit}M`;
  return `  - ${d.name}: ${formatted} premiums/profit | ${(d.changePercent || 0) >= 0 ? '+' : ''}${d.changePercent || 0}% YoY`;
}).join('\n')}

KEY FINANCIAL KPIs BY DIVISION (from database):
${allDivisionKpis.map(d =>
  `  ${d.divisionName}:\n${d.kpis.slice(0, 4).map(k => `    - ${k.name}: ${k.value2024 || 'N/A'} ${k.unit || ''} (Target: ${k.target2025 || 'N/A'})`).join('\n')}`
).join('\n')}

ACTIVE PROJECTS:
${projects.map(p => `  - ${p.name} [${p.status}] — Division: ${p.divisionId || 'N/A'}`).join('\n')}
`;
}

async function generatePodcastScript(context: string): Promise<PodcastScript> {
  const systemPrompt = `You are a podcast script writer for an enterprise transformation intelligence briefing at Unipol Assicurazioni, Italy's largest insurance group.

Write a natural, engaging two-person podcast dialogue between:
- GIULIA (Host): A sharp, curious enterprise transformation host who guides the conversation, asks probing questions, and summarizes key takeaways. She is warm but data-driven.
- MARCO (Analyst): A deep-diving insurance industry analyst who brings the technical details, explains what VRO and PMO metrics mean in practical terms, highlights risks and opportunities, and provides strategic context.

CRITICAL RULES:
1. Make it conversational and natural — NOT scripted-sounding. Include natural transitions like "That's interesting because...", "Right, and what really stands out to me is...", "Let me jump in here..."
2. If an AI EXECUTIVE INTELLIGENCE REPORT is provided, it is a real LLM-generated analysis from the dashboard — discuss its headline, key risks, opportunities, and recommendations as the MAIN STORYLINE of the episode. Giulia should introduce what the AI found, and Marco should provide deeper analysis of the AI's findings.
3. Explain what VRO (Value Realization Office) means: it tracks whether transformations are actually delivering business value — ROI, benefits realization, OKR alignment, strategic fit
4. Explain what PMO (Project Management Office) means: it tracks delivery execution — are projects on time, on budget, properly resourced, managing risks
5. Weave together the AI executive findings with the raw portfolio data (division KPIs, project health, VRO/PMO metrics) to create a complete picture
6. Keep it between 14-20 dialogue turns total (7-10 per person)
7. End with a forward-looking summary and key action items drawn from the AI recommendations
8. Use real numbers from the data — specific figures, KPI values, and financial impacts make it credible
9. Keep each speaking turn to 2-4 sentences maximum for podcast pacing

Output ONLY a JSON object with this structure:
{
  "title": "Episode title",
  "lines": [
    {"speaker": "host", "text": "..."},
    {"speaker": "analyst", "text": "..."}
  ]
}`;

  const response = await anthropic.messages.create({
    model: "claude-sonnet-4-20250514",
    max_tokens: 4000,
    system: systemPrompt,
    messages: [
      {
        role: "user",
        content: `Generate a podcast script based on this enterprise transformation data:\n\n${context}`,
      },
    ],
  });

  const text = response.content[0].type === "text" ? response.content[0].text : "";

  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    throw new Error("Failed to parse podcast script from AI response");
  }

  const parsed = JSON.parse(jsonMatch[0]);
  return {
    title: parsed.title || "Unipol Transformation Intelligence Briefing",
    lines: parsed.lines.map((l: any) => ({
      speaker: l.speaker === "host" ? "host" : "analyst",
      text: l.text,
    })),
  };
}

function formatTranscript(script: PodcastScript): string {
  return script.lines
    .map((line) => {
      const name = line.speaker === "host" ? "Giulia" : "Marco";
      return `**${name}**: ${line.text}`;
    })
    .join("\n\n");
}

export async function generatePodcast(): Promise<{
  id: string;
  title: string;
  transcript: string;
  audioBase64: string;
  status: string;
}> {
  const context = await buildPodcastContext();

  const record = await storage.savePodcast({
    title: "Generating...",
    transcript: "",
    status: "generating",
  });

  try {
    const script = await generatePodcastScript(context);
    const transcript = formatTranscript(script);

    await storage.updatePodcast(record.id, {
      title: script.title,
      transcript,
      status: "synthesizing",
    });

    let audioBase64: string | null = null;
    let estimatedDuration = 0;

    try {
      const { hostVoice, analystVoice } = await getAvailableVoices();

      const audioBuffers: Buffer[] = [];
      for (const line of script.lines) {
        const voiceId = line.speaker === "host" ? hostVoice : analystVoice;
        const audioBuffer = await generateSpeech(line.text, voiceId);
        audioBuffers.push(audioBuffer);
      }

      const combinedAudio = Buffer.concat(audioBuffers);
      audioBase64 = combinedAudio.toString("base64");

      estimatedDuration = Math.round(
        script.lines.reduce((sum, line) => sum + line.text.split(/\s+/).length, 0) * 0.4
      );
    } catch (ttsErr: any) {
      console.warn("ElevenLabs TTS failed, saving transcript-only podcast:", ttsErr.message);
    }

    const finalStatus = audioBase64 ? "ready" : "transcript-only";

    await storage.updatePodcast(record.id, {
      title: script.title,
      transcript,
      ...(audioBase64 ? { audioBase64 } : {}),
      durationSeconds: estimatedDuration || null,
      status: finalStatus,
    });

    return {
      id: record.id,
      title: script.title,
      transcript,
      audioBase64: audioBase64 || "",
      status: finalStatus,
    };
  } catch (err: any) {
    console.error("Podcast generation failed:", err);
    await storage.updatePodcast(record.id, {
      status: "failed",
    });
    throw err;
  }
}
