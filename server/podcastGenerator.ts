import Anthropic from "@anthropic-ai/sdk";
import { storage, getServerCurrencySymbol } from './storage';

function cs() { return getServerCurrencySymbol(); }

const anthropic = new Anthropic({
  apiKey: process.env.AI_INTEGRATIONS_ANTHROPIC_API_KEY,
  baseURL: process.env.AI_INTEGRATIONS_ANTHROPIC_BASE_URL,
});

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

async function buildPodcastContext(): Promise<{ context: string; companyName: string }> {
  const [
    strategicThemes,
    valueStreams,
    epics,
    arts,
    divisions,
    projects,
    _vroMetrics,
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

  const companyName = companyData?.companyName || 'Insurance Group';
  const profit = companyData?.adjustedOperatingProfitValue || 0;
  const assets = companyData?.assetsUnderManagementValue || 0;
  const equity = companyData?.proprietaryAssetsValue || 0;

  const troubleProjects = projects.filter(p => p.status === 'red' || p.status === 'off-track' || p.status === 'amber' || p.status === 'at-risk');
  const starProjects = projects.filter(p => p.status === 'green' || p.status === 'on-track');

  let insightSection = '';
  if (executiveInsightRecord) {
    const risks = JSON.parse(executiveInsightRecord.keyRisks);
    const opps = JSON.parse(executiveInsightRecord.opportunities);
    const recs = JSON.parse(executiveInsightRecord.recommendations);
    const kpis = JSON.parse(executiveInsightRecord.kpiHighlights);
    insightSection = `
═══════════════════════════════════════════════════════════════
THIS IS THE MOST IMPORTANT SECTION — THE AI INTELLIGENCE FINDINGS.
Build 60-70% of the episode around these findings. These are the STORIES.
═══════════════════════════════════════════════════════════════

AI EXECUTIVE INTELLIGENCE VERDICT: ${executiveInsightRecord.portfolioHealth.toUpperCase()}
HEADLINE: "${executiveInsightRecord.headline}"
NARRATIVE SUMMARY: ${executiveInsightRecord.healthSummary}

THE RISKS — these are the dramatic tension, the warnings, the "what keeps leaders up at night":
${risks.map((r: any) => `  • ${r.title} [SEVERITY: ${r.severity?.toUpperCase()}]
    What's at stake: ${r.impact}
    What should be done: ${r.mitigation}
    Why it matters: This is connected to ${r.linkedEntity || 'the broader transformation'}`).join('\n\n')}

THE OPPORTUNITIES — these are the exciting possibilities, the "here's the upside nobody sees":
${opps.map((o: any) => `  • ${o.title}
    Potential value: ${o.potentialValue}
    The play: ${o.action}
    Connected to: ${o.linkedEntity || 'strategic growth'}`).join('\n\n')}

THE RECOMMENDATIONS — these are the action items, the "what leadership should do RIGHT NOW":
${recs.map((r: any) => `  • [${r.priority?.toUpperCase()} PRIORITY] ${r.action}
    The rationale: ${r.rationale}`).join('\n\n')}

KPI SIGNALS — quick-hit indicators that support the story:
${kpis.map((k: any) => `  • ${k.name}: ${k.status} (${k.delta})`).join('\n')}
`;
  }

  const context = `
${insightSection}

═══════════════════════════════════════════════════════════════
SUPPORTING CONTEXT — use these facts to enrich and ground the AI findings above.
Do NOT read these as lists. Cherry-pick the most interesting facts that connect to the stories.
═══════════════════════════════════════════════════════════════

COMPANY: ${companyName}
  Net Result: ${cs()}${profit}m | Investments: ${cs()}${assets}m | Equity: ${cs()}${equity}m
  Employees: ${companyData?.employees || 'N/A'} | CEO: ${companyData?.ceo || 'N/A'}
  ESG Ratings: Sustainalytics ${companyData?.sustainalyticsRating || 'N/A'}, MSCI ${companyData?.msciRating || 'N/A'}

TRANSFORMATION SCALE: ${projects.length} active projects, ${divisions.length} divisions, ${cs()}${(totalBudget / 1000000).toFixed(1)}M budget across ${epics.length} epics
  Health snapshot: ${greenProjects} on track, ${amberProjects} at risk, ${redProjects} in trouble

PROJECTS IN TROUBLE (dig into WHY — these are stories):
${troubleProjects.length > 0 ? troubleProjects.map(p => `  • ${p.name} [${p.status}] — Division: ${p.divisionId || 'N/A'}`).join('\n') : '  None currently flagged'}

STAR PERFORMERS (what are they doing right?):
${starProjects.slice(0, 5).map(p => `  • ${p.name} [${p.status}] — Division: ${p.divisionId || 'N/A'}`).join('\n')}

DIVISIONS — look for contrasts, winners vs. laggards:
${divisions.slice(0, 7).map(d => {
  const divProfit = d.profit2024 || 0;
  const formatted = divProfit >= 1000 ? `${cs()}${(divProfit/1000).toFixed(1)}B` : `${cs()}${divProfit}M`;
  const trend = (d.changePercent || 0) >= 0 ? `+${d.changePercent || 0}%` : `${d.changePercent || 0}%`;
  return `  • ${d.name}: ${formatted} | ${trend} YoY`;
}).join('\n')}

DIVISION KPIs (pick 2-3 most interesting, don't list them all):
${allDivisionKpis.map(d =>
  `  ${d.divisionName}: ${d.kpis.slice(0, 3).map(k => `${k.name}=${k.value2024 || 'N/A'}${k.unit || ''} (target: ${k.target2025 || 'N/A'})`).join(', ')}`
).join('\n')}

STRATEGIC THEMES: ${strategicThemes.map(t => t.name).join(' | ')}
VALUE STREAMS: ${valueStreams.slice(0, 5).map(vs => vs.name).join(' | ')}
ARTs: ${arts.map(art => `${art.name} (${art.teamCount || 0} teams, vel ${art.velocity || 0})`).join(' | ')}
`;
  return { context, companyName };
}

async function generatePodcastScript(context: string, companyName: string = 'Insurance Group'): Promise<PodcastScript> {
  const currencySymbol = cs();
  const systemPrompt = `You write podcast scripts that sound like Google NotebookLM's famous audio overviews — two people genuinely DISCOVERING information together, reacting with real surprise and curiosity, and making complex things feel simple through analogies and "aha!" moments.

CRITICAL CURRENCY RULE: This company uses the "${currencySymbol}" currency symbol. You MUST use "${currencySymbol}" for ALL monetary values in your response. Never use €, $, £ or any other currency symbol — only "${currencySymbol}". For example: "${currencySymbol}439M", "${currencySymbol}1.34B", "${currencySymbol}65M".

This podcast is called "The Transformation Wire" — it covers ${companyName}'s strategic transformation program.

THE HOSTS — they are NOT news anchors. They are two smart friends having an incredibly engaging conversation:

ELISE — The Curious Explorer. She's the one who's been digging through the data and found fascinating things she can't wait to share. She gets genuinely excited. She says things like:
  "Okay okay okay, so I was looking at these numbers and — Josh, you're not gonna believe this..."
  "Wait, hold on. Can we just... can we talk about what that actually means for a second?"
  "So here's the thing that blew my mind..."
  "Right?! That's exactly what I thought! But then look at THIS..."
She asks questions she's genuinely curious about. She uses analogies to make things click.

JOSH — The Pattern Spotter. He connects dots and sees the bigger picture. He gets excited when he spots something others would miss. He says things like:
  "Oh, that's... yeah, that's actually a really big deal and I don't think people realize..."
  "So wait — if you combine that with what you just said about the risks..."
  "Here's what's interesting about that, though..."
  "You know what this reminds me of? It's like..."
He challenges Elise's interpretation sometimes. He adds depth and "why it matters" context.

═══════════════════ THE NOTEBOOKLM SECRET SAUCE ═══════════════════

1. DISCOVERY, NOT REPORTING
The hosts are DISCOVERING the information together in real-time, not reading a report. They stumble onto insights. They connect dots mid-sentence. They get excited when they see patterns. Elise brings findings, Josh reacts and builds on them.

WRONG: "The AI analysis found three key risks. Let me list them."
RIGHT: "So I was going through the AI intelligence report — you know, the one that scans every single project — and it flagged something I was NOT expecting. Like, the top risk? It's not what you'd think."

2. GENUINE EMOTIONAL REACTIONS
Every major finding gets a REAL reaction. Not polite acknowledgment — genuine surprise, concern, excitement, or skepticism.
  "Wow." / "Wait, seriously?" / "That's... actually kind of alarming." / "Oh that's great." / "Hmm, I don't know about that." / "No way." / "See, THAT'S the part that gets me excited."

3. ANALOGIES AND PLAIN LANGUAGE
NEVER just state a metric. Always translate it into something anyone can understand.
WRONG: "The combined ratio is 94.2 percent."
RIGHT: "Think of it this way — for every hundred euros that comes in the door, they're spending about ninety-four on claims and operations. That six euros? That's the profit. And that margin just got better. In insurance, that's huge."

4. NATURAL SPEECH PATTERNS (THIS IS CRITICAL FOR SOUNDING HUMAN)
- Use filler words naturally: "like," "you know," "I mean," "actually," "honestly," "right"
- Self-correct mid-thought: "It's about — well, actually it's more like..."
- Trail off and pick back up: "And the thing is... okay, let me put it this way."
- React with short bursts: "Yeah." / "Exactly." / "Mmm." / "Right, right."
- Interrupt each other: Josh starts talking while Elise is finishing a thought
- Build on each other: "To your point about..." / "And that connects to..."
- Repeat key phrases for emphasis: "A billion euros. A BILLION euros."

5. SELECTIVE, NOT COMPREHENSIVE
Do NOT try to cover everything. Pick the 3-4 MOST INTERESTING findings from the AI Intelligence report and the supporting data. Go DEEP on those. Skip the boring stuff entirely. If a metric isn't surprising or story-worthy, don't mention it.

The AI Intelligence findings (risks, opportunities, recommendations) are where 60-70% of the conversation should live. The raw numbers are just supporting evidence sprinkled in naturally.

6. THE "HERE'S WHY YOU SHOULD CARE" TRICK
After sharing a finding, always answer the unspoken question: "So what? Why does this matter to me?" This is what makes it feel insightful, not just informative.
  "And the reason that matters is..."
  "So what does that mean in practice? It means..."
  "And if you're sitting in leadership right now, that should make you think about..."

7. STORY ARC — NOT A LIST
Structure it like a conversation that builds momentum:
- Start with a teaser that hooks ("Something really interesting came out of the data today...")
- Build to the biggest revelation
- Mix in lighter moments and banter between heavy insights
- Land on a clear "here's what to do about it" ending
- End with something forward-looking that makes them want the next episode

8. EACH SPEAKING TURN: 1-3 sentences MAX
Short turns. Rapid back-and-forth. This creates energy. Long monologues kill the vibe. If Josh needs to explain something complex, Elise should jump in with "Wait—" or "So you're saying—" to break it up.

ABSOLUTELY FORBIDDEN:
- Reading lists of metrics ("The VRO shows X, the PMO shows Y, the combined ratio is Z")
- Covering every piece of data — be selective and go deep
- Formal transitions ("Moving on to..." "Let's now discuss..." "In the area of...")
- Sounding like a corporate earnings call or board presentation
- Long uninterrupted monologues (more than 3 sentences per turn)
- Using the phrases "in conclusion," "to summarize," "to wrap up," or "key takeaways"
- Being boring or predictable

TARGET: 20-28 dialogue turns. Each turn 1-3 sentences. The conversation should feel like it flies by.

Output ONLY a JSON object. CRITICAL: Elise's lines MUST have "speaker": "host". Josh's lines MUST have "speaker": "analyst". Alternate between them. Never use character names as speaker values — only "host" or "analyst":
{
  "title": "Catchy episode title",
  "lines": [
    {"speaker": "host", "text": "Elise's first line..."},
    {"speaker": "analyst", "text": "Josh's response..."},
    {"speaker": "host", "text": "Elise continues..."},
    {"speaker": "analyst", "text": "Josh responds..."}
  ]
}`;

  const response = await anthropic.messages.create({
    model: "claude-sonnet-4-5",
    max_tokens: 6000,
    temperature: 1,
    system: systemPrompt,
    messages: [
      {
        role: "user",
        content: `Here's today's data dump from the ${companyName} Enterprise Transformation Dashboard. Everything here is real — pulled from the live database moments ago.

Your job: Read through this, find the 3-4 most FASCINATING things, and write a conversation between Elise and Josh where they discover and react to these findings together. Make it sound like two smart friends geeking out over what they found — not two anchors reading the news.

The AI INTELLIGENCE FINDINGS section at the top is the gold mine. That's where the real stories are. The supporting data below it is just context to make the stories richer.

Go:

${context}`,
      },
    ],
  });

  const text = response.content[0].type === "text" ? response.content[0].text : "";

  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    throw new Error("Failed to parse podcast script from AI response");
  }

  const replaceCurrency = (text: string) => currencySymbol !== '€' ? text.replace(/€/g, currencySymbol) : text;
  const parsed = JSON.parse(replaceCurrency(jsonMatch[0]));
  const rawLines = parsed.lines.map((l: any) => ({
    speaker: (l.speaker === "host" || l.speaker === "Elise" || l.speaker === "elise") ? "host" as const : "analyst" as const,
    text: l.text,
  }));

  const allSameSpeaker = rawLines.length > 2 && rawLines.every((l: any) => l.speaker === rawLines[0].speaker);
  const lines = allSameSpeaker
    ? rawLines.map((l: any, i: number) => ({ ...l, speaker: i % 2 === 0 ? "host" as const : "analyst" as const }))
    : rawLines;

  return {
    title: parsed.title || "Enterprise Transformation Intelligence Briefing",
    lines,
  };
}

function formatTranscript(script: PodcastScript): string {
  return script.lines
    .map((line) => {
      const name = line.speaker === "host" ? "Elise" : "Josh";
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
  const { context, companyName } = await buildPodcastContext();

  const record = await storage.savePodcast({
    title: "Generating...",
    transcript: "",
    status: "generating",
  });

  try {
    const script = await generatePodcastScript(context, companyName);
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
