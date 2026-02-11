import { motion } from "framer-motion";
import { Link, useLocation } from "wouter";
import { ArrowRight, ChevronRight, BarChart3, ShieldCheck, Zap, Brain, Target, Network, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { UnipolLogo } from "@/components/UnipolLogo";
import heroImage from "@assets/generated_images/unipol_hero_background.png";

export default function Home() {
  const [, navigate] = useLocation();

  return (
    <div className="min-h-screen bg-background font-sans text-foreground">
      {/* Header */}
      <header className="fixed top-0 left-0 right-0 h-16 border-b border-border bg-white flex items-center px-8 justify-between z-50">
        <div className="flex items-center gap-8">
          <Link href="/">
            <UnipolLogo size="md" className="cursor-pointer" />
          </Link>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative min-h-screen flex items-center overflow-hidden pt-16">
        {/* Background Image with Overlay */}
        <div className="absolute inset-0 z-0">
          <div 
            className="absolute inset-0 bg-cover bg-center bg-no-repeat transform scale-105"
            style={{ backgroundImage: `url(${heroImage})` }}
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#183A56]/90 via-[#183A56]/80 to-[#C8102E]/30 mix-blend-multiply" />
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
              <span className="w-2 h-2 rounded-full bg-[#C8102E] animate-pulse" />
              <span className="text-sm font-medium tracking-wide">Enterprise Transformation Framework [ETF]</span>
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
              <Link href="/dashboard">
                <Button 
                  size="lg" 
                  className="h-14 px-8 text-lg bg-white text-[#183A56] hover:bg-blue-50 border-0"
                  onClick={() => navigate('/dashboard')}
                  data-testid="button-explore-dashboard"
                >
                  Come Explore <ArrowRight className="ml-2 h-5 w-5" />
                </Button>
              </Link>
            </div>
          </motion.div>

          {/* Abstract Floating Cards Visual */}
          <motion.div 
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 1, delay: 0.2 }}
            className="hidden md:block relative h-[500px]"
          >
            <div className="absolute top-10 right-10 w-80 p-6 rounded-xl bg-white/10 backdrop-blur-md border border-white/20 shadow-2xl transform rotate-3">
              <div className="flex items-center gap-4 mb-4">
                <div className="p-3 rounded-lg bg-[#183A56] text-white">
                  <Zap size={24} />
                </div>
                <div>
                  <div className="text-sm text-blue-200">Cycle Time</div>
                  <div className="text-2xl font-bold text-white">5 Days</div>
                </div>
              </div>
              <div className="h-2 bg-white/10 rounded-full overflow-hidden">
                <div className="h-full w-[85%] bg-[#C8102E]" />
              </div>
            </div>

            <div className="absolute bottom-20 left-10 w-80 p-6 rounded-xl bg-white/10 backdrop-blur-md border border-white/20 shadow-2xl transform -rotate-2 z-10">
              <div className="flex items-center gap-4 mb-4">
                <div className="p-3 rounded-lg bg-[#2E7D32] text-white">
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

        {/* Scroll Indicator */}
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

      {/* Value Pillars Section */}
      <section className="py-24 bg-background">
        <div className="container mx-auto px-6">
          <div className="text-center max-w-3xl mx-auto mb-16">
            <h2 className="text-3xl font-bold text-[#183A56] mb-4">2025-2027 Strategic Plan</h2>
            <p className="text-2xl font-semibold text-[#C8102E] mb-2">Stronger | Faster | Better</p>
            <p className="text-muted-foreground text-lg">
              Four pillars driving €3.8bn cumulative net profit, 10.6bn Non-Life premiums, and 10% dividend CAGR through 2027.
            </p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            {[
              {
                title: "Stronger Industrial Profitability",
                desc: "Risk-based portfolio optimization, product engineering excellence, and de-risking to achieve 92% Non-Life combined ratio by 2027.",
                icon: Target,
                tag: "STRONGER"
              },
              {
                title: "Faster Integrated Offering",
                desc: "Data-driven retail platform, phygital health ecosystem via SiSalute and Santagostino, and beyond-insurance services.",
                icon: Zap,
                tag: "FASTER"
              },
              {
                title: "Stronger Distribution Network",
                desc: "Omnichannel model across 3,700 agents, bancassurance productivity boosting, and digital-physical integration.",
                icon: Network,
                tag: "STRONGER"
              },
              {
                title: "Better Tech & People Skills",
                desc: "Tech platform evolution, AI/GenAI at scale, 400 new tech hires, and €500m technology investment over the plan.",
                icon: Brain,
                tag: "BETTER"
              }
            ].map((pillar, i) => (
              <div key={i} className="bg-white p-6 rounded-lg border border-border hover:shadow-lg transition-shadow duration-300">
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-10 h-10 rounded-lg bg-[#183A56]/10 text-[#183A56] flex items-center justify-center">
                    <pillar.icon size={20} />
                  </div>
                  <span className="text-xs font-bold tracking-widest text-[#C8102E] uppercase">{pillar.tag}</span>
                </div>
                <h3 className="text-lg font-bold mb-2">{pillar.title}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  {pillar.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
