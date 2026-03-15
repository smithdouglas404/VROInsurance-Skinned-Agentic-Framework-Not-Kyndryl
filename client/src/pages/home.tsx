import { motion } from "framer-motion";
import { Link, useLocation } from "wouter";
import { ArrowRight, ChevronRight, BarChart3, ShieldCheck, Zap, Brain, Target, Network, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { UnipolLogo } from "@/components/UnipolLogo";
import { useCompanyConfig } from "@/lib/company-config-context";
import defaultHeroImage from "@assets/generated_images/unipol_hero_background.png";

export default function Home() {
  const [, navigate] = useLocation();
  const config = useCompanyConfig();

  const heroImage = config.heroImageUrl || defaultHeroImage;
  const planName = config.strategicPlan?.name || "Strategic Plan";
  const planPeriod = config.strategicPlan?.period || "";
  const pillars = config.strategicPlan?.pillars || [];
  const financialTargets = config.strategicPlan?.financialTargets || {};
  const tagline = config.tagline || "Enterprise Transformation Governance Framework";
  const primaryColor = config.primaryColor || "#183A56";
  const accentColor = config.accentColor || "#C8102E";

  const financialSummary = Object.values(financialTargets).filter(Boolean).slice(0, 3).join(", ");

  const pillarIcons = [Target, Zap, Network, Brain, ShieldCheck, Users, BarChart3];

  return (
    <div className="min-h-screen bg-background font-sans text-foreground">
      <header className="fixed top-0 left-0 right-0 h-16 border-b border-border bg-white flex items-center px-8 justify-between z-50">
        <div className="flex items-center gap-8">
          <Link href="/">
            <UnipolLogo size="md" className="cursor-pointer" />
          </Link>
        </div>
      </header>

      <section className="relative min-h-screen flex items-center overflow-hidden pt-16">
        <div className="absolute inset-0 z-0">
          <div 
            className="absolute inset-0 bg-cover bg-center bg-no-repeat transform scale-105"
            style={{ backgroundImage: `url(${heroImage})` }}
          />
          <div 
            className="absolute inset-0 mix-blend-multiply"
            style={{ background: `linear-gradient(to right, ${primaryColor}e6, ${primaryColor}cc, ${accentColor}4d)` }}
          />
          <div className="absolute inset-0 bg-black/20" />
        </div>

        <div className="relative z-10 container mx-auto px-6 grid md:grid-cols-2 gap-12 items-center">
          <motion.div 
            initial={{ opacity: 0, x: -30 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.8, ease: "easeOut" }}
            className="text-white space-y-6"
          >
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/10 border border-white/20 backdrop-blur-sm">
              <span className="w-2 h-2 rounded-full animate-pulse" style={{ backgroundColor: accentColor }} />
              <span className="text-sm font-medium tracking-wide" data-testid="text-tagline">{tagline}</span>
            </div>
            
            <h1 className="text-5xl md:text-6xl font-bold leading-tight tracking-tight">
              Speed Without <br />
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-white to-blue-200">
                Compromising Accuracy.
              </span>
            </h1>
            
            <p className="text-xl text-blue-100/90 leading-relaxed max-w-lg font-light">
              Transforming portfolio management through agentic automation, predictive assurance, and unified governance.
            </p>

            <div className="flex flex-col sm:flex-row gap-4 pt-4">
              <Button 
                size="lg" 
                className="h-14 px-8 text-lg bg-white hover:bg-blue-50 border-0"
                style={{ color: primaryColor }}
                onClick={() => navigate('/dashboard')}
                data-testid="button-explore-dashboard"
              >
                Come Explore <ArrowRight className="ml-2 h-5 w-5" />
              </Button>
            </div>
          </motion.div>

          <motion.div 
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 1, delay: 0.2 }}
            className="hidden md:block relative h-[500px]"
          >
            <div className="absolute top-10 right-10 w-80 p-6 rounded-xl bg-white/10 backdrop-blur-md border border-white/20 shadow-2xl transform rotate-3">
              <div className="flex items-center gap-4 mb-4">
                <div className="p-3 rounded-lg text-white" style={{ backgroundColor: primaryColor }}>
                  <Zap size={24} />
                </div>
                <div>
                  <div className="text-sm text-blue-200">Cycle Time</div>
                  <div className="text-2xl font-bold text-white">5 Days</div>
                </div>
              </div>
              <div className="h-2 bg-white/10 rounded-full overflow-hidden">
                <div className="h-full w-[85%]" style={{ backgroundColor: accentColor }} />
              </div>
            </div>

            <div className="absolute bottom-20 left-10 w-80 p-6 rounded-xl bg-white/10 backdrop-blur-md border border-white/20 shadow-2xl transform -rotate-2 z-10">
              <div className="flex items-center gap-4 mb-4">
                <div className="p-3 rounded-lg text-white" style={{ backgroundColor: config.secondaryColor }}>
                  <ShieldCheck size={24} />
                </div>
                <div>
                  <div className="text-sm text-blue-200">Risk Detection</div>
                  <div className="text-2xl font-bold text-white">Proactive</div>
                </div>
              </div>
              <div className="flex justify-between text-xs text-blue-200 mt-2">
                <span>Previous: Reactive</span>
                <span>Now: Predictive</span>
              </div>
            </div>
          </motion.div>
        </div>

        <motion.div 
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1, duration: 1 }}
          className="absolute bottom-10 left-1/2 -translate-x-1/2 text-white/50 flex flex-col items-center gap-2"
        >
          <span className="text-xs uppercase tracking-widest">Scroll to discover</span>
          <div className="w-px h-12 bg-gradient-to-b from-white/50 to-transparent" />
        </motion.div>
      </section>

      <section className="py-24 bg-background">
        <div className="container mx-auto px-6">
          <div className="text-center max-w-3xl mx-auto mb-16">
            <h2 className="text-3xl font-bold mb-4" style={{ color: primaryColor }} data-testid="text-plan-period">
              {planPeriod ? `${planPeriod} Strategic Plan` : "Strategic Plan"}
            </h2>
            <p className="text-2xl font-semibold mb-2" style={{ color: accentColor }} data-testid="text-plan-name">
              {planName}
            </p>
            {financialSummary && (
              <p className="text-muted-foreground text-lg" data-testid="text-financial-targets">
                {financialSummary}
              </p>
            )}
          </div>

          <div className={`grid md:grid-cols-2 ${pillars.length >= 4 ? 'lg:grid-cols-4' : pillars.length === 3 ? 'lg:grid-cols-3' : ''} gap-6`}>
            {(pillars.length > 0 ? pillars : [
              { name: "Strategic Pillar 1", description: "Core strategic initiative", targets: [] },
              { name: "Strategic Pillar 2", description: "Growth and innovation", targets: [] },
              { name: "Strategic Pillar 3", description: "Operational excellence", targets: [] },
              { name: "Strategic Pillar 4", description: "Technology and talent", targets: [] },
            ]).map((pillar, i) => {
              const Icon = pillarIcons[i % pillarIcons.length];
              const tag = pillar.name.split(" ")[0]?.toUpperCase() || `PILLAR ${i + 1}`;
              return (
                <div key={i} className="bg-white p-6 rounded-lg border border-border hover:shadow-lg transition-shadow duration-300" data-testid={`card-pillar-${i}`}>
                  <div className="flex items-center gap-3 mb-4">
                    <div className="w-10 h-10 rounded-lg flex items-center justify-center" style={{ backgroundColor: `${primaryColor}1a`, color: primaryColor }}>
                      <Icon size={20} />
                    </div>
                    <span className="text-xs font-bold tracking-widest uppercase" style={{ color: accentColor }}>{tag}</span>
                  </div>
                  <h3 className="text-lg font-bold mb-2">{pillar.name}</h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    {pillar.description}
                    {pillar.targets && pillar.targets.length > 0 && ` — ${pillar.targets[0]}`}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
