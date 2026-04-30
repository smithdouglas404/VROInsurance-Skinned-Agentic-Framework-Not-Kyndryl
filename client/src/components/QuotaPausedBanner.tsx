import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";
import { Pause, X } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

interface QuotaStatus {
  isExhausted: boolean;
  exhaustedAt: number | null;
  nextCheckAt: string | null;
  waitingJobsCount: number;
  maxChecks: number;
}

function formatCountdown(target: Date | null): string {
  if (!target) return "soon";
  const ms = target.getTime() - Date.now();
  if (ms <= 0) return "any moment";
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  if (minutes >= 1) return `in ${minutes}m ${seconds.toString().padStart(2, "0")}s`;
  return `in ${seconds}s`;
}

export function QuotaPausedBanner() {
  const [dismissed, setDismissed] = useState(false);
  const [, force] = useState(0);
  const { toast } = useToast();

  const wasExhaustedRef = useRef(false);
  const lastWaitingCountRef = useRef(0);

  const { data } = useQuery<QuotaStatus>({
    queryKey: ["/api/research/quota-status"],
    refetchInterval: 30000,
    staleTime: 15000,
    refetchOnWindowFocus: true,
  });

  useEffect(() => {
    if (!data?.isExhausted) {
      if (dismissed) setDismissed(false);
    }
  }, [data?.isExhausted, dismissed]);

  // Detect transition from exhausted -> available and notify the user once.
  // Only fires after we've actually observed an exhausted state in this
  // session, so it won't trigger on the initial page load when quota is fine.
  useEffect(() => {
    if (!data) return;
    if (data.isExhausted) {
      wasExhaustedRef.current = true;
      // Track the most recent waiting count so we can report how many
      // jobs were freed up the moment the quota recovers (the API returns
      // 0 once jobs leave the quota-wait state).
      if (data.waitingJobsCount > 0) {
        lastWaitingCountRef.current = data.waitingJobsCount;
      }
      return;
    }
    if (wasExhaustedRef.current) {
      const resumed = lastWaitingCountRef.current;
      const description = resumed > 0
        ? `${resumed} job${resumed === 1 ? " is" : "s are"} running again.`
        : "AI research is running again.";
      toast({
        title: "Research resumed",
        description,
      });
      wasExhaustedRef.current = false;
      lastWaitingCountRef.current = 0;
    }
  }, [data, toast]);

  useEffect(() => {
    if (!data?.isExhausted) return;
    const tick = setInterval(() => force(n => n + 1), 1000);
    return () => clearInterval(tick);
  }, [data?.isExhausted]);

  const visible = !!data?.isExhausted && !dismissed;
  const nextCheck = data?.nextCheckAt ? new Date(data.nextCheckAt) : null;

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ y: -60, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -60, opacity: 0 }}
          transition={{ type: "spring", damping: 25, stiffness: 300 }}
          className="fixed top-0 left-0 right-0 z-[110] px-4 pt-2"
          data-testid="banner-quota-paused"
        >
          <div
            className="mx-auto max-w-5xl rounded-md border shadow-md flex items-center gap-3 px-4 py-2 text-sm"
            style={{
              backgroundColor: "#FFF8E1",
              borderColor: "var(--color-semantic-warning-amber, #F59E0B)",
              color: "var(--color-neutral-grey700, #374151)",
            }}
          >
            <Pause size={16} style={{ color: "var(--color-semantic-warning-amber, #F59E0B)" }} />
            <div className="flex-1 min-w-0">
              <span className="font-semibold" data-testid="text-quota-paused-title">
                AI research auto-paused
              </span>
              <span className="ml-2 text-xs sm:text-sm">
                Perplexity quota is exhausted.{" "}
                {data?.waitingJobsCount && data.waitingJobsCount > 0 ? (
                  <>
                    <span data-testid="text-quota-waiting-count">
                      {data.waitingJobsCount} job{data.waitingJobsCount === 1 ? "" : "s"}
                    </span>{" "}
                    will auto-resume{" "}
                  </>
                ) : (
                  <>Jobs will auto-resume </>
                )}
                <span data-testid="text-quota-next-check">
                  {nextCheck ? formatCountdown(nextCheck) : "shortly"}
                </span>
                .
              </span>
            </div>
            <button
              onClick={() => setDismissed(true)}
              className="p-1 rounded hover:bg-black/5 flex-shrink-0"
              aria-label="Dismiss quota banner"
              data-testid="button-dismiss-quota-banner"
            >
              <X size={14} />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
