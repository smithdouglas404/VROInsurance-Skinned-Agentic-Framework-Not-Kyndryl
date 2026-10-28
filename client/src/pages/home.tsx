import { motion } from "framer-motion";
import { Link, useLocation } from "wouter";
import { ArrowRight, ArrowLeftRight, ShieldCheck, Zap, Bot } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CompanyLogo } from "@/components/CompanyLogo";
import { useCompanyConfig, useCompanyConfigResolved } from "@/lib/company-config-context";
import { dashboardEntryPath } from "@/lib/dashboardLanding";
import defaultHeroImage from "@assets/generated_images/default_hero_background.png";

export default function Home() {
  const [, navigate] = useLocation();
  const config = useCompanyConfig();
  const configResolved = useCompanyConfigResolved();

  const heroImage = config.heroImageUrl || defaultHeroImage;
  const configuredTagline = config.tagline?.trim();
  const tagline = configuredTagline && !/^(?:<\s*unknown\s*>|unknown|n\/a|tbd|to be determined)$/i.test(configuredTagline)
    ? configuredTagline
    : "Enterprise Portfolio Agentic Framework";
  const primaryColor = 'var(--color-brand-primary)';
  const accentColor = 'var(--color-brand-accent)';

  return (
    <div className="min-h-screen bg-background font-sans text-foreground">
      <header className="fixed top-0 left-0 right-0 h-16 border-b border-border bg-white flex items-center px-8 justify-between z-50">
        <div className="flex items-center gap-8">
          <Link href="/home">
            <CompanyLogo size="md" className="cursor-pointer" />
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
            
            <h1 className="text-3xl md:text-4xl font-bold leading-tight tracking-tight">
              Speed Without <br />
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-white to-blue-200">
                Compromising Accuracy.
              </span>
            </h1>
            
            <p className="text-xl text-blue-100/90 leading-relaxed max-w-lg font-light">
              Transforming portfolio management through agentic automation, predictive assurance, and unified governance.
            </p>

            <div className="flex flex-col gap-3 pt-4">
              <div className="flex flex-col sm:flex-row gap-4">
                <Button
                  size="lg"
                  className="h-14 px-8 text-lg bg-white hover:bg-blue-50 border-0"
                  style={{ color: primaryColor }}
                  onClick={() => navigate(dashboardEntryPath(config.id))}
                  disabled={!configResolved}
                  data-testid="button-explore-dashboard"
                >
                  Come Explore <ArrowRight className="ml-2 h-5 w-5" />
                </Button>
                <Button
                  size="lg"
                  variant="outline"
                  className="h-14 px-8 text-lg border-white/30 text-white hover:bg-white/10 hover:text-white"
                  onClick={() => navigate('/white-label/switch')}
                  data-testid="button-switch-company"
                >
                  <ArrowLeftRight className="mr-2 h-5 w-5" /> Switch Company
                </Button>
              </div>
              <Button
                size="lg"
                variant="outline"
                className="h-14 px-8 text-lg border-white/40 text-white hover:bg-white/15 hover:text-white sm:w-auto sm:self-start"
                onClick={() => navigate('/vro-framework?from=home')}
                data-testid="button-vro-framework"
              >
                <Bot className="mr-2 h-5 w-5" /> VRO Agentic Framework
                <ArrowRight className="ml-2 h-5 w-5" />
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

    </div>
  );
}
