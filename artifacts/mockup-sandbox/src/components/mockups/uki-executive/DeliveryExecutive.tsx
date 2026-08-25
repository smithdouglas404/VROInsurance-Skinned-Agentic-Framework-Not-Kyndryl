import { useState, type ReactNode } from 'react';
import {
  ArrowUpRight,
  ChevronRight,
  CircleCheck,
  Clock3,
  Gauge,
  Layers3,
  RefreshCw,
  ShieldCheck,
  Target,
  TrendingUp,
  Waypoints,
  Zap,
} from 'lucide-react';

const streams = [
  { name: 'Market Entry & Transformation', days: '712d', throughput: '22', tint: 'rose', note: 'RSA / NIG + new propositions' },
  { name: 'Claims Intake-to-Settlement', days: '677d', throughput: '27', tint: 'plum', note: 'Claims modernisation' },
  { name: 'Growth Platform Enablement', days: '492d', throughput: '31', tint: 'coral', note: 'Broker + digital growth' },
  { name: 'Policy Servicing & Renewals', days: '683d', throughput: '27', tint: 'sand', note: 'Core servicing resilience' },
];

const actions = [
  { title: 'Protect NIG migration capacity', detail: 'Ring-fence the next two delivery increments.', tone: 'urgent' },
  { title: 'Resolve broker gateway performance risk', detail: 'Escalate before it constrains panel activation.', tone: 'watch' },
  { title: 'Pace Consumer Duty completion / claims response', detail: 'Keep assessment momentum aligned to Ogden response.', tone: 'steady' },
];

function SourcePill({ mode }: { mode: 'reported' | 'modeled' }) {
  return (
    <span className={`source-pill ${mode}`}>
      <span className="source-dot" />
      {mode === 'reported' ? 'Report-grounded' : 'Modeled telemetry'}
    </span>
  );
}

export function DeliveryExecutive() {
  const [activeTab, setActiveTab] = useState<'overview' | 'focus'>('overview');
  const [notice, setNotice] = useState('');
  const [refreshed, setRefreshed] = useState(false);

  const announce = (message: string) => {
    setNotice(message);
    window.setTimeout(() => setNotice(''), 2800);
  };

  return (
    <main className="exec-shell">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Manrope:wght@500;600;700;800&display=swap');
        :root { color-scheme: light; }
        * { box-sizing: border-box; }
        .exec-shell { min-height: 100dvh; background: #f7f5f2; color: #252327; font-family: 'DM Sans', sans-serif; padding: 34px 44px 48px; }
        .exec-page { max-width: 1440px; margin: 0 auto; }
        .topbar { display:flex; align-items:center; justify-content:space-between; padding-bottom: 28px; border-bottom: 1px solid #ded9d4; }
        .brand-lockup { display:flex; align-items:center; gap:14px; }
        .brand-mark { width:38px; height:38px; border-radius: 11px; display:grid; place-items:center; color:#fff; background:#a81d3b; box-shadow: 0 5px 12px rgba(132,24,52,.18); }
        .brand-name { font-family: 'Manrope', sans-serif; font-weight:800; letter-spacing:-.04em; font-size:18px; }
        .brand-sub { color:#857f7c; font-size:11px; letter-spacing:.1em; text-transform:uppercase; margin-top:2px; }
        .top-actions { display:flex; align-items:center; gap:20px; color:#716b68; font-size:12px; }
        .period { border-left:1px solid #d9d4d0; padding-left:20px; }
        .refresh { border:0; background:transparent; color:#7c7470; display:flex; align-items:center; gap:7px; font:inherit; cursor:pointer; padding:8px 0; }
        .refresh:hover { color:#a81d3b; }
        .refresh svg { transition: transform .35s ease; } .refresh.spin svg { transform:rotate(180deg); }
        .hero { display:flex; justify-content:space-between; align-items:flex-end; padding: 34px 0 27px; gap:30px; }
        .eyebrow { color:#a81d3b; text-transform:uppercase; font-size:10px; font-weight:700; letter-spacing:.16em; margin-bottom:9px; }
        h1,h2,h3,p { margin:0; } h1 { font: 800 40px/1.05 'Manrope', sans-serif; letter-spacing:-.055em; color:#292529; }
        .hero-copy { color:#756e6c; font-size:13px; margin-top:9px; }
        .legend { display:flex; gap:18px; align-items:center; padding-bottom:5px; }
        .legend-label { color:#918985; font-size:10px; text-transform:uppercase; letter-spacing:.12em; margin-right:3px; }
        .source-pill { display:inline-flex; align-items:center; gap:6px; font-size:10px; font-weight:600; letter-spacing:.015em; white-space:nowrap; }
        .source-dot { width:7px; height:7px; border-radius:50%; display:inline-block; }
        .source-pill.reported { color:#5d5957; } .source-pill.reported .source-dot { background:#484442; }
        .source-pill.modeled { color:#a81d3b; } .source-pill.modeled .source-dot { background:#c14962; }
        .northstar { background:#322e32; color:#fff; border-radius:14px; display:flex; align-items:center; justify-content:space-between; padding:20px 24px; margin-bottom:25px; box-shadow: 0 8px 20px rgba(51,43,47,.1); }
        .north-left { display:flex; align-items:center; gap:16px; } .north-icon { color:#df768a; }
        .north-kicker { color:#d7cbd0; text-transform:uppercase; letter-spacing:.14em; font-size:9px; font-weight:700; }
        .north-title { font:700 22px 'Manrope',sans-serif; letter-spacing:-.04em; margin-top:2px; }
        .north-tags { display:flex; gap:8px; flex-wrap:wrap; justify-content:flex-end; }
        .tag { font-size:10px; color:#ddd4d6; border:1px solid #62575b; border-radius:100px; padding:7px 10px; }
        .section-heading { display:flex; align-items:center; justify-content:space-between; margin-bottom:11px; }
        .section-heading h2 { font:700 13px 'Manrope', sans-serif; letter-spacing:-.01em; }
        .section-meta { color:#8c8580; font-size:10px; }
        .headline-grid { display:grid; grid-template-columns: repeat(4, 1fr); gap:12px; }
        .metric-card { position:relative; min-height:152px; background:#fff; border:1px solid #e6e0dc; border-radius:12px; padding:17px 18px; overflow:hidden; }
        .metric-card:after { content:''; position:absolute; width:95px; height:95px; border-radius:50%; background:#fbebee; right:-38px; bottom:-40px; opacity:.75; }
        .metric-top { display:flex; justify-content:space-between; color:#827a76; font-size:10px; text-transform:uppercase; letter-spacing:.1em; font-weight:700; }
        .metric-icon { color:#a81d3b; opacity:.86; } .metric-value { font:800 34px 'Manrope',sans-serif; letter-spacing:-.06em; color:#30292d; margin:17px 0 7px; }
        .metric-caption { color:#817a77; font-size:11px; line-height:1.4; max-width:210px; position:relative; z-index:1; }
        .body-grid { display:grid; grid-template-columns: 1.06fr .94fr; gap:12px; margin-top:26px; }
        .panel { background:#fff; border:1px solid #e6e0dc; border-radius:12px; padding:18px 20px; }
        .panel-head { display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:18px; }
        .panel-title { font:700 14px 'Manrope', sans-serif; letter-spacing:-.025em; } .panel-sub { color:#8c8580; font-size:10px; margin-top:4px; }
        .facts { display:grid; grid-template-columns:repeat(4, 1fr); gap:10px; }
        .fact { border-left:2px solid #eadfe0; padding-left:12px; } .fact-value { font:700 21px 'Manrope'; letter-spacing:-.05em; } .fact-label { color:#817a77; font-size:10px; line-height:1.35; margin-top:4px; }
        .focus-lanes { display:grid; grid-template-columns:1fr 1fr; gap:16px; }
        .lane { background:#fbf7f5; border-radius:9px; padding:13px; border:1px solid #eee4df; }
        .lane-top { display:flex; justify-content:space-between; align-items:center; margin-bottom:13px; } .lane-title { font:700 11px 'Manrope'; max-width:170px; line-height:1.25; }
        .lane-arrow { color:#a81d3b; background:#f5e4e7; border-radius:50%; padding:5px; cursor:pointer; } .lane-arrow:hover { background:#f0d4da; }
        .progress-row { margin-top:9px; } .progress-label { display:flex; justify-content:space-between; color:#807874; font-size:10px; margin-bottom:6px; } .progress-label strong { color:#3c3437; font-weight:700; }
        .bar { height:5px; background:#e7dedd; border-radius:10px; overflow:hidden; } .bar > span { display:block; height:100%; background:#af2947; border-radius:10px; }
        .lane-foot { color:#a81d3b; font-size:9px; font-weight:600; margin-top:11px; }
        .stream-wrap { margin-top:26px; } .stream-grid { display:grid; grid-template-columns:repeat(4, 1fr); gap:12px; }
        .stream { background:#fff; border:1px solid #e6e0dc; border-radius:11px; padding:15px 16px 14px; border-top:3px solid #d28a98; transition: transform .2s ease, border-color .2s ease; }
        .stream:hover { transform:translateY(-2px); border-color:#c99aa3; } .stream.plum { border-top-color:#9a7b8d; } .stream.coral { border-top-color:#cf6e68; } .stream.sand { border-top-color:#c8a67b; }
        .stream-name { min-height:31px; font:700 11px/1.4 'Manrope'; letter-spacing:-.015em; } .stream-note { color:#938985; font-size:10px; margin-top:3px; }
        .stream-stats { display:flex; gap:24px; margin-top:17px; } .stat-value { font:700 19px 'Manrope'; letter-spacing:-.05em; } .stat-label { color:#958c88; font-size:9px; text-transform:uppercase; letter-spacing:.1em; margin-top:2px; }
        .bottom-grid { display:grid; grid-template-columns:1fr 320px; gap:12px; margin-top:26px; } .decision { background:#f4e3e5; border:1px solid #ead0d4; border-radius:12px; padding:18px 20px; }
        .decision .panel-title { color:#542b34; } .action { display:flex; gap:12px; padding:13px 0; border-top:1px solid rgba(142,70,83,.15); } .action:first-of-type { margin-top:8px; }
        .action-mark { flex:0 0 7px; height:7px; border-radius:50%; background:#a81d3b; margin-top:5px; } .action-mark.watch { background:#d07c51; } .action-mark.steady { background:#827267; }
        .action-title { font:700 11px 'Manrope'; } .action-detail { color:#796c6e; font-size:10px; margin-top:4px; line-height:1.35; }
        .decision-button { border:0; background:#322e32; color:#fff; border-radius:7px; padding:9px 12px; font:600 10px 'DM Sans'; cursor:pointer; display:flex; align-items:center; gap:8px; } .decision-button:hover { background:#a81d3b; }
        .footer-note { color:#948b87; font-size:10px; line-height:1.4; padding:18px 2px 0; } .footer-note strong { color:#65605e; }
        .notice { position:fixed; right:28px; bottom:24px; background:#322e32; color:#fff; border-radius:8px; padding:12px 16px; font-size:11px; box-shadow:0 8px 20px rgba(31,25,29,.18); animation: rise .25s ease both; } @keyframes rise { from { opacity:0; transform:translateY(8px); } to { opacity:1; transform:translateY(0); } }
        @media (max-width: 900px) { .exec-shell { padding:24px 20px; } .hero { display:block; } .legend { margin-top:22px; } .headline-grid,.stream-grid { grid-template-columns:repeat(2,1fr); } .body-grid,.bottom-grid { grid-template-columns:1fr; } }
        @media (max-width: 560px) { .topbar { align-items:flex-start; } .top-actions { flex-direction:column; gap:4px; align-items:flex-end; } h1 { font-size:31px; } .northstar { display:block; } .north-tags { justify-content:flex-start; margin-top:15px; } .headline-grid,.stream-grid,.facts,.focus-lanes { grid-template-columns:1fr; } }
      `}</style>

      <div className="exec-page">
        <header className="topbar">
          <div className="brand-lockup">
            <div className="brand-mark"><ShieldCheck size={20} strokeWidth={2.4} /></div>
            <div><div className="brand-name">intact</div><div className="brand-sub">Insurance · UK &amp; Ireland</div></div>
          </div>
          <div className="top-actions">
            <span className="period">Transformation portfolio <b>•</b> executive review</span>
            <button className={`refresh ${refreshed ? 'spin' : ''}`} onClick={() => { setRefreshed(true); announce('Delivery telemetry refreshed'); window.setTimeout(() => setRefreshed(false), 500); }}><RefreshCw size={13} /> Refresh view</button>
          </div>
        </header>

        <section className="hero">
          <div><div className="eyebrow">Leadership readout / 06 June 2025</div><h1>UK&amp;I Delivery Executive</h1><p className="hero-copy">The few signals that tell us whether the UK story is moving from ambition to evidence.</p></div>
          <div className="legend"><span className="legend-label">Source status</span><SourcePill mode="reported" /><SourcePill mode="modeled" /></div>
        </section>

        <section className="northstar">
          <div className="north-left"><Target className="north-icon" size={23} /><div><div className="north-kicker">Strategic north star</div><div className="north-title">Double UK&amp;I by 2030</div></div></div>
          <div className="north-tags"><span className="tag">RSA/NIG integration</span><span className="tag">Broker-led growth</span><span className="tag">Consumer Duty readiness</span><span className="tag">Claims &amp; underwriting resilience</span></div>
        </section>

        <section>
          <div className="section-heading"><h2>Delivery health at a glance</h2><span className="section-meta">Modeled delivery telemetry · portfolio view</span></div>
          <div className="headline-grid">
            <Metric icon={<Gauge size={15} />} label="Delivery predictability" value="69.2%" caption="Committed work landing within the expected window." />
            <Metric icon={<Layers3 size={15} />} label="Transformation scope delivered" value="45.4%" caption="1,260 of 2,776 planned transformation items complete." />
            <Metric icon={<TrendingUp size={15} />} label="Flow efficiency" value="45.3%" caption="Time in active delivery versus waiting across the flow." />
            <Metric icon={<Waypoints size={15} />} label="Remaining WIP" value="1,500" caption="Items still in flight; the constraint to watch next." />
          </div>
        </section>

        <div className="body-grid">
          <section className="panel">
            <div className="panel-head"><div><h2 className="panel-title">UK operating context</h2><p className="panel-sub">Company performance anchors · public reporting</p></div><SourcePill mode="reported" /></div>
            <div className="facts"><Fact value="$394M" label="UK&I operating income" /><Fact value="36.8%" label="UK&I expense ratio" /><Fact value="88.2%" label="Consolidated combined ratio" /><Fact value="79%" label="Employee engagement" /></div>
          </section>
          <section className="panel">
            <div className="panel-head"><div><h2 className="panel-title">Delivery focus</h2><p className="panel-sub">Signals to steer in the next review</p></div><SourcePill mode="modeled" /></div>
            <div className="focus-lanes">
              <Lane title="RSA/NIG integration" bars={[['Target product migration', 62], ['Broker panel active', 71]]} foot="4 / 9 legacy systems retired" onClick={() => announce('RSA/NIG integration lane selected')} />
              <Lane title="Regulatory & claims resilience" bars={[['Consumer Duty assessment', 56], ['Ogden / claims-inflation response', 43]]} foot="Modeled progress — not a reported result" onClick={() => announce('Regulatory & claims lane selected')} />
            </div>
          </section>
        </div>

        <section className="stream-wrap">
          <div className="section-heading"><div><h2>Where delivery is happening</h2><span className="section-meta">Values derive from delivery / project data, not company reporting</span></div><div className="legend"><button onClick={() => setActiveTab('overview')} style={{border:0, background:'transparent', color:activeTab === 'overview' ? '#a81d3b' : '#9b928e', font:'600 10px DM Sans', cursor:'pointer'}}>Portfolio</button><button onClick={() => setActiveTab('focus')} style={{border:0, background:'transparent', color:activeTab === 'focus' ? '#a81d3b' : '#9b928e', font:'600 10px DM Sans', cursor:'pointer'}}>Focus lanes</button></div></div>
          <div className="stream-grid">{streams.map((stream) => <Stream key={stream.name} {...stream} />)}</div>
        </section>

        <div className="bottom-grid">
          <div className="footer-note"><strong>Reading this page:</strong> Report-grounded context is shown in charcoal. All delivery health, focus-lane and project-flow figures are modeled telemetry designed to support an executive conversation — they are not Intact public company reporting.</div>
          <aside className="decision"><div className="panel-head"><div><h2 className="panel-title">Executive decisions</h2><p className="panel-sub">Three actions for today</p></div><Zap size={16} color="#a81d3b" /></div>{actions.map((action) => <div className="action" key={action.title}><span className={`action-mark ${action.tone}`} /><div><div className="action-title">{action.title}</div><p className="action-detail">{action.detail}</p></div></div>)}<button className="decision-button" onClick={() => announce('Decision queue opened for UK leadership')}><CircleCheck size={13} /> Open decision queue <ChevronRight size={13} /></button></aside>
        </div>
      </div>
      {notice && <div className="notice">{notice}</div>}
    </main>
  );
}

function Metric({ icon, label, value, caption }: { icon: ReactNode; label: string; value: string; caption: string }) {
  return <article className="metric-card"><div className="metric-top"><span>{label}</span><span className="metric-icon">{icon}</span></div><div className="metric-value">{value}</div><p className="metric-caption">{caption}</p></article>;
}

function Fact({ value, label }: { value: string; label: string }) {
  return <div className="fact"><div className="fact-value">{value}</div><div className="fact-label">{label}</div></div>;
}

function Lane({ title, bars, foot, onClick }: { title: string; bars: [string, number][]; foot: string; onClick: () => void }) {
  return <div className="lane"><div className="lane-top"><div className="lane-title">{title}</div><button className="lane-arrow" aria-label={`Open ${title}`} onClick={onClick}><ArrowUpRight size={13} /></button></div>{bars.map(([label, value]) => <div className="progress-row" key={label}><div className="progress-label"><span>{label}</span><strong>{value}%</strong></div><div className="bar"><span style={{ width: `${value}%` }} /></div></div>)}<div className="lane-foot">{foot}</div></div>;
}

function Stream({ name, days, throughput, tint, note }: { name: string; days: string; throughput: string; tint: string; note: string }) {
  return <article className={`stream ${tint}`}><div className="stream-name">{name}</div><div className="stream-note">{note}</div><div className="stream-stats"><div><div className="stat-value">{days}</div><div className="stat-label">cycle time</div></div><div><div className="stat-value">{throughput}</div><div className="stat-label">throughput</div></div><Clock3 size={15} color="#a79d99" style={{ marginLeft: 'auto', marginTop: 4 }} /></div></article>;
}