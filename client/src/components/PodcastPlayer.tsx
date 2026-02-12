import { useState, useRef, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Play, Pause, Mic, Loader2, Volume2, SkipBack, SkipForward, Radio, X, ChevronDown, ChevronUp, Minimize2, Maximize2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createPortal } from "react-dom";

interface PodcastData {
  id: string;
  title: string;
  transcript: string;
  audioBase64: string | null;
  durationSeconds: number | null;
  status: string;
  createdAt: string;
}

function formatTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

function FloatingPlayer({
  podcast,
  hasAudio,
  hasTranscriptOnly,
  isGenerating,
  onRegenerate,
  onClose,
}: {
  podcast: PodcastData;
  hasAudio: boolean;
  hasTranscriptOnly: boolean;
  isGenerating: boolean;
  onRegenerate: () => void;
  onClose: () => void;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [showTranscript, setShowTranscript] = useState(true);
  const [isMinimized, setIsMinimized] = useState(false);

  useEffect(() => {
    if (hasAudio && podcast?.audioBase64) {
      const audio = new Audio(`data:audio/mpeg;base64,${podcast.audioBase64}`);
      audioRef.current = audio;

      const onLoadedMetadata = () => setDuration(audio.duration);
      const onTimeUpdate = () => setCurrentTime(audio.currentTime);
      const onEnded = () => setIsPlaying(false);

      audio.addEventListener("loadedmetadata", onLoadedMetadata);
      audio.addEventListener("timeupdate", onTimeUpdate);
      audio.addEventListener("ended", onEnded);

      return () => {
        audio.pause();
        audio.removeEventListener("loadedmetadata", onLoadedMetadata);
        audio.removeEventListener("timeupdate", onTimeUpdate);
        audio.removeEventListener("ended", onEnded);
        audioRef.current = null;
      };
    }
  }, [hasAudio, podcast?.audioBase64]);

  const togglePlay = useCallback(() => {
    if (!audioRef.current) return;
    if (isPlaying) {
      audioRef.current.pause();
    } else {
      audioRef.current.play();
    }
    setIsPlaying(!isPlaying);
  }, [isPlaying]);

  const seekTo = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (!audioRef.current || !duration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = (e.clientX - rect.left) / rect.width;
    audioRef.current.currentTime = ratio * duration;
  }, [duration]);

  const skip = useCallback((seconds: number) => {
    if (!audioRef.current) return;
    audioRef.current.currentTime = Math.max(0, Math.min(audioRef.current.currentTime + seconds, duration));
  }, [duration]);

  const transcriptLines = podcast?.transcript?.split("\n\n") || [];
  const estimatedLineTime = duration > 0 ? duration / Math.max(transcriptLines.length, 1) : 5;
  const currentLineIndex = Math.floor(currentTime / estimatedLineTime);

  return createPortal(
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, y: 100, scale: 0.9 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 100, scale: 0.9 }}
        transition={{ type: "spring", damping: 25, stiffness: 300 }}
        className="fixed bottom-4 right-4 z-50 shadow-2xl"
        style={{ maxWidth: isMinimized ? "320px" : "420px", width: "calc(100vw - 32px)" }}
        data-testid="floating-podcast-player"
      >
        <div className="bg-gradient-to-br from-gray-900 via-purple-900 to-indigo-900 rounded-2xl overflow-hidden border border-purple-500/30 backdrop-blur-xl">
          <div className="p-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className={`flex-shrink-0 rounded-xl bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center shadow-lg ${isMinimized ? "h-8 w-8" : "h-10 w-10"}`}>
                  <Radio className={isMinimized ? "h-4 w-4 text-white" : "h-5 w-5 text-white"} />
                </div>
                <div className="min-w-0">
                  <h3 className={`font-bold text-white truncate ${isMinimized ? "text-sm" : "text-base"}`} data-testid="text-floating-podcast-title">
                    {podcast.title || "Intelligence Briefing"}
                  </h3>
                  {!isMinimized && (
                    <p className="text-purple-300 text-xs flex items-center gap-2">
                      <span className="flex items-center gap-1">
                        <Volume2 className="h-3 w-3" /> Giulia & Marco
                      </span>
                      {podcast.durationSeconds && (
                        <span>· {formatTime(podcast.durationSeconds)}</span>
                      )}
                    </p>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-1 flex-shrink-0">
                <button
                  onClick={() => onRegenerate()}
                  disabled={isGenerating}
                  className="p-1.5 text-purple-300 hover:text-white hover:bg-purple-800 rounded-lg transition-colors"
                  data-testid="button-regenerate-podcast"
                >
                  {isGenerating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mic className="h-4 w-4" />}
                </button>
                <button
                  onClick={() => setIsMinimized(!isMinimized)}
                  className="p-1.5 text-purple-300 hover:text-white hover:bg-purple-800 rounded-lg transition-colors"
                  data-testid="button-minimize-player"
                >
                  {isMinimized ? <Maximize2 className="h-4 w-4" /> : <Minimize2 className="h-4 w-4" />}
                </button>
                <button
                  onClick={() => {
                    if (audioRef.current) {
                      audioRef.current.pause();
                      setIsPlaying(false);
                    }
                    onClose();
                  }}
                  className="p-1.5 text-purple-300 hover:text-white hover:bg-purple-800 rounded-lg transition-colors"
                  data-testid="button-close-player"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {hasTranscriptOnly && !hasAudio && !isMinimized && (
              <div className="mt-3 p-2.5 bg-yellow-900/30 border border-yellow-600/30 rounded-lg">
                <p className="text-yellow-300 text-xs" data-testid="text-transcript-only-notice">
                  Audio unavailable — transcript only mode. Update your ElevenLabs API key permissions for audio narration.
                </p>
              </div>
            )}

            {hasAudio && (
              <div className={`space-y-2 ${isMinimized ? "mt-2" : "mt-3"}`}>
                <div
                  className="h-1.5 bg-purple-800/50 rounded-full cursor-pointer relative group"
                  onClick={seekTo}
                  data-testid="podcast-progress-bar"
                >
                  <div
                    className="h-full bg-gradient-to-r from-purple-400 to-pink-400 rounded-full transition-all relative"
                    style={{ width: `${duration ? (currentTime / duration) * 100 : 0}%` }}
                  >
                    <div className="absolute right-0 top-1/2 -translate-y-1/2 h-3 w-3 rounded-full bg-white shadow-lg opacity-0 group-hover:opacity-100 transition-opacity" />
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-xs text-purple-400 w-10">{formatTime(currentTime)}</span>
                  <div className="flex items-center gap-2">
                    <button onClick={() => skip(-10)} className="text-purple-300 hover:text-white transition-colors" data-testid="button-skip-back">
                      <SkipBack className="h-4 w-4" />
                    </button>
                    <button
                      onClick={togglePlay}
                      className="h-10 w-10 rounded-full bg-white flex items-center justify-center shadow-lg hover:scale-105 transition-transform"
                      data-testid="button-play-pause"
                    >
                      {isPlaying ? (
                        <Pause className="h-4 w-4 text-purple-900" />
                      ) : (
                        <Play className="h-4 w-4 text-purple-900 ml-0.5" />
                      )}
                    </button>
                    <button onClick={() => skip(10)} className="text-purple-300 hover:text-white transition-colors" data-testid="button-skip-forward">
                      <SkipForward className="h-4 w-4" />
                    </button>
                  </div>
                  <span className="text-xs text-purple-400 w-10 text-right">{formatTime(duration)}</span>
                </div>
              </div>
            )}
          </div>

          {!isMinimized && podcast.transcript && (
            <div className="border-t border-purple-800/50">
              <button
                onClick={() => setShowTranscript(!showTranscript)}
                className="w-full flex items-center justify-between px-4 py-2.5 text-sm text-purple-300 hover:text-white transition-colors"
                data-testid="button-toggle-transcript"
              >
                <span className="font-medium text-xs uppercase tracking-wider">Transcript</span>
                {showTranscript ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
              </button>

              <AnimatePresence>
                {showTranscript && (
                  <motion.div
                    initial={{ height: 0 }}
                    animate={{ height: "auto" }}
                    exit={{ height: 0 }}
                    className="overflow-hidden"
                  >
                    <div className="px-4 pb-4 max-h-60 overflow-y-auto space-y-2 scrollbar-thin" data-testid="podcast-transcript">
                      {transcriptLines.map((line, index) => {
                        const isGiulia = line.startsWith("**Giulia**:");
                        const isMarco = line.startsWith("**Marco**:");
                        const isActive = isPlaying && index === currentLineIndex;
                        const speakerName = isGiulia ? "Giulia" : isMarco ? "Marco" : null;
                        const content = line.replace(/^\*\*(Giulia|Marco)\*\*:\s*/, "");

                        if (!speakerName) return null;

                        return (
                          <div
                            key={index}
                            className={`flex gap-2 p-2.5 rounded-lg transition-all ${
                              isActive
                                ? "bg-purple-700/40 border border-purple-500/50"
                                : "bg-purple-900/20 hover:bg-purple-800/30"
                            }`}
                            data-testid={`transcript-line-${index}`}
                          >
                            <div
                              className={`h-6 w-6 rounded-full flex items-center justify-center flex-shrink-0 text-xs font-bold ${
                                isGiulia
                                  ? "bg-pink-500/30 text-pink-300"
                                  : "bg-blue-500/30 text-blue-300"
                              }`}
                            >
                              {speakerName[0]}
                            </div>
                            <div className="flex-1 min-w-0">
                              <span
                                className={`text-[10px] font-semibold uppercase tracking-wide ${
                                  isGiulia ? "text-pink-400" : "text-blue-400"
                                }`}
                              >
                                {speakerName}
                              </span>
                              <p className="text-xs text-purple-100 mt-0.5 leading-relaxed">{content}</p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}
        </div>
      </motion.div>
    </AnimatePresence>,
    document.body
  );
}

export function PodcastPlayer() {
  const queryClient = useQueryClient();
  const [showFloatingPlayer, setShowFloatingPlayer] = useState(false);

  const { data: latestPodcast } = useQuery<PodcastData | null>({
    queryKey: ["/api/podcast/latest"],
    queryFn: async () => {
      const res = await fetch("/api/podcast/latest");
      const data = await res.json();
      return data;
    },
    staleTime: 60000,
  });

  const generateMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/podcast/generate", { method: "POST" });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Failed to generate podcast");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/podcast/latest"] });
      setShowFloatingPlayer(true);
    },
  });

  const podcast = latestPodcast;
  const hasAudio = !!(podcast?.audioBase64 && podcast.status === "ready");
  const hasTranscriptOnly = !!(podcast?.status === "transcript-only" && podcast?.transcript);
  const isGenerating = generateMutation.isPending;
  const hasPodcast = podcast && (podcast.status === "ready" || podcast.status === "transcript-only");

  return (
    <>
      <div className="relative" data-testid="podcast-player-section">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-gradient-to-r from-indigo-50 via-purple-50 to-pink-50 rounded-xl border border-purple-200 p-5"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-full bg-gradient-to-br from-purple-600 to-indigo-600 flex items-center justify-center shadow-lg">
                <Radio className="h-5 w-5 text-white" />
              </div>
              <div>
                <h3 className="font-bold text-gray-900 text-base" data-testid="text-podcast-title">ETGF Intelligence Podcast</h3>
                <p className="text-sm text-gray-600">AI-generated audio briefing of your transformation portfolio</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {hasPodcast && !showFloatingPlayer && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setShowFloatingPlayer(true)}
                  className="border-purple-300 text-purple-700 hover:bg-purple-50"
                  data-testid="button-view-podcast"
                >
                  <Play className="h-4 w-4 mr-1" /> {hasTranscriptOnly ? "Read Transcript" : "Listen"}
                </Button>
              )}
              <Button
                onClick={() => generateMutation.mutate()}
                disabled={isGenerating}
                className="bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white shadow-md"
                data-testid="button-generate-podcast"
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" /> Generating...
                  </>
                ) : (
                  <>
                    <Mic className="h-4 w-4 mr-2" /> Generate Podcast
                  </>
                )}
              </Button>
            </div>
          </div>

          {isGenerating && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              className="mt-4 p-4 bg-white/80 rounded-lg border border-purple-200"
            >
              <div className="flex items-center gap-3">
                <div className="relative">
                  <div className="h-8 w-8 rounded-full bg-purple-100 flex items-center justify-center">
                    <Loader2 className="h-4 w-4 text-purple-600 animate-spin" />
                  </div>
                  <div className="absolute -top-1 -right-1 h-3 w-3 rounded-full bg-green-400 animate-pulse" />
                </div>
                <div>
                  <p className="text-sm font-medium text-purple-900">Generating your intelligence briefing...</p>
                  <p className="text-xs text-purple-600 mt-0.5">
                    Claude is writing the script, then ElevenLabs will narrate it with two AI voices. This may take 1-2 minutes.
                  </p>
                </div>
              </div>
              <div className="mt-3 h-1.5 bg-purple-100 rounded-full overflow-hidden">
                <motion.div
                  className="h-full bg-gradient-to-r from-purple-500 to-indigo-500 rounded-full"
                  initial={{ width: "0%" }}
                  animate={{ width: "90%" }}
                  transition={{ duration: 90, ease: "linear" }}
                />
              </div>
            </motion.div>
          )}

          {generateMutation.isError && (
            <div className="mt-3 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
              Failed to generate podcast: {generateMutation.error?.message}
            </div>
          )}
        </motion.div>
      </div>

      {showFloatingPlayer && podcast && hasPodcast && (
        <FloatingPlayer
          podcast={podcast}
          hasAudio={hasAudio}
          hasTranscriptOnly={hasTranscriptOnly}
          isGenerating={isGenerating}
          onRegenerate={() => generateMutation.mutate()}
          onClose={() => setShowFloatingPlayer(false)}
        />
      )}
    </>
  );
}
