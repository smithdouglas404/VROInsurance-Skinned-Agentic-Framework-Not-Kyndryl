import { useState, useRef, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Play, Pause, Mic, Loader2, Volume2, SkipBack, SkipForward, Radio, X, ChevronDown, ChevronUp, Minimize2, Maximize2, Clock, Lock, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createPortal } from "react-dom";
import { tenantFetch } from "@/lib/queryClient";

interface PodcastData {
  id: string;
  title: string;
  transcript: string;
  audioBase64?: string | null;
  hasAudio?: boolean;
  durationSeconds: number | null;
  status: string;
  createdAt: string;
}

function formatTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

function formatDate(dateStr: string): string {
  const d = new Date(dateStr);
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

function FloatingPlayer({
  podcast,
  hasTranscriptOnly,
  isGenerating,
  onRegenerate,
  onClose,
  allPodcasts,
  onSelectPodcast,
  onDeletePodcast,
  startWithHistory = false,
}: {
  podcast: PodcastData;
  hasTranscriptOnly: boolean;
  isGenerating: boolean;
  onRegenerate: () => void;
  onClose: () => void;
  allPodcasts: PodcastData[];
  onSelectPodcast: (p: PodcastData) => void;
  onDeletePodcast: (id: string) => void;
  startWithHistory?: boolean;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [showTranscript, setShowTranscript] = useState(!startWithHistory);
  const [isMinimized, setIsMinimized] = useState(false);
  const [showHistory, setShowHistory] = useState(startWithHistory);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [audioBase64, setAudioBase64] = useState<string | null>(null);
  const [loadingAudio, setLoadingAudio] = useState(false);

  const podcastHasAudio = podcast.hasAudio || podcast.status === "ready";

  useEffect(() => {
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    setAudioBase64(null);

    if (podcastHasAudio && podcast.id) {
      setLoadingAudio(true);
      fetch(`/api/podcast/${podcast.id}/audio`)
        .then(r => r.json())
        .then(data => {
          if (data.audioBase64) {
            setAudioBase64(data.audioBase64);
          }
        })
        .catch(() => {})
        .finally(() => setLoadingAudio(false));
    }
  }, [podcast.id, podcastHasAudio]);

  useEffect(() => {
    if (audioBase64) {
      const audio = new Audio(`data:audio/mpeg;base64,${audioBase64}`);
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
  }, [audioBase64]);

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
                        <Volume2 className="h-3 w-3" /> Elise & Josh
                      </span>
                      {podcast.durationSeconds ? (
                        <span>· {formatTime(podcast.durationSeconds)}</span>
                      ) : null}
                      <span>· {formatDate(podcast.createdAt)}</span>
                    </p>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-1 flex-shrink-0">
                {allPodcasts.length > 1 && (
                  <button
                    onClick={() => { setShowHistory(!showHistory); setShowTranscript(false); }}
                    className={`p-1.5 rounded-lg transition-colors ${showHistory ? "text-white bg-purple-700" : "text-purple-300 hover:text-white hover:bg-purple-800"}`}
                    data-testid="button-podcast-history"
                    title="Episode history"
                  >
                    <Clock className="h-4 w-4" />
                  </button>
                )}
                {confirmDelete ? (
                  <div className="flex items-center gap-1 bg-red-900/60 rounded-lg px-2 py-1">
                    <span className="text-[10px] text-red-300 whitespace-nowrap">Delete?</span>
                    <button
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        console.log("[Podcast] Yes clicked, deleting:", podcast.id);
                        onDeletePodcast(podcast.id);
                        setConfirmDelete(false);
                      }}
                      className="px-2 py-1 text-xs font-bold bg-red-600 hover:bg-red-500 text-white rounded transition-colors cursor-pointer"
                      data-testid="button-confirm-delete-podcast"
                      type="button"
                    >
                      YES
                    </button>
                    <button
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setConfirmDelete(false);
                      }}
                      className="px-2 py-1 text-xs font-bold bg-purple-700 hover:bg-purple-600 text-white rounded transition-colors cursor-pointer"
                      data-testid="button-cancel-delete-podcast"
                      type="button"
                    >
                      NO
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => setConfirmDelete(true)}
                    className="p-1.5 text-purple-300 hover:text-red-300 hover:bg-red-500/20 rounded-lg transition-colors"
                    data-testid="button-delete-current-podcast"
                    title="Delete this episode"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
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

            {loadingAudio && !isMinimized && (
              <div className="mt-3 p-2.5 bg-purple-800/30 border border-purple-500/30 rounded-lg">
                <p className="text-purple-300 text-xs flex items-center gap-2">
                  <Loader2 className="h-3 w-3 animate-spin" /> Loading audio...
                </p>
              </div>
            )}

            {hasTranscriptOnly && !audioBase64 && !loadingAudio && !isMinimized && (
              <div className="mt-3 p-2.5 bg-yellow-900/30 border border-yellow-600/30 rounded-lg">
                <p className="text-yellow-300 text-xs" data-testid="text-transcript-only-notice">
                  Audio unavailable — transcript only mode. Update your ElevenLabs API key permissions for audio narration.
                </p>
              </div>
            )}

            {audioBase64 && !loadingAudio && (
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

          {!isMinimized && showHistory && allPodcasts.length > 0 && (
            <div className="border-t border-purple-800/50">
              <div className="px-4 py-2.5">
                <span className="text-xs font-semibold uppercase tracking-wider text-purple-300">Episode History</span>
              </div>
              <div className="px-4 pb-4 max-h-48 overflow-y-auto space-y-1.5">
                {allPodcasts.map((ep) => (
                  <button
                    key={ep.id}
                    onClick={() => {
                      onSelectPodcast(ep);
                      setShowHistory(false);
                      setShowTranscript(true);
                    }}
                    className={`w-full text-left p-2.5 rounded-lg transition-all flex items-center gap-3 ${
                      ep.id === podcast.id
                        ? "bg-purple-700/50 border border-purple-500/40"
                        : "bg-purple-900/20 hover:bg-purple-800/30"
                    }`}
                    data-testid={`podcast-history-item-${ep.id}`}
                  >
                    <div className={`h-8 w-8 rounded-lg flex items-center justify-center flex-shrink-0 ${
                      ep.id === podcast.id ? "bg-purple-500" : "bg-purple-800"
                    }`}>
                      {ep.status === "ready" ? (
                        <Play className="h-3.5 w-3.5 text-white ml-0.5" />
                      ) : (
                        <Radio className="h-3.5 w-3.5 text-purple-300" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-white truncate font-medium">{ep.title || "Intelligence Briefing"}</p>
                      <p className="text-xs text-purple-400 flex items-center gap-2">
                        <span>{formatDate(ep.createdAt)}</span>
                        {ep.durationSeconds ? <span>· {formatTime(ep.durationSeconds)}</span> : null}
                        {ep.status === "transcript-only" && <span className="text-yellow-400">· Transcript only</span>}
                      </p>
                    </div>
                    {ep.id === podcast.id && (
                      <div className="h-2 w-2 rounded-full bg-green-400 flex-shrink-0 animate-pulse" />
                    )}
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        if (confirm("Delete this episode?")) {
                          onDeletePodcast(ep.id);
                        }
                      }}
                      className="p-1 rounded hover:bg-red-500/30 text-purple-400 hover:text-red-300 transition-colors flex-shrink-0"
                      data-testid={`button-delete-podcast-${ep.id}`}
                      title="Delete episode"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </button>
                ))}
              </div>
            </div>
          )}

          {!isMinimized && !showHistory && podcast.transcript && (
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
                        const isHost = line.startsWith("**Elise**:") || line.startsWith("**Giulia**:");
                        const isAnalyst = line.startsWith("**Josh**:") || line.startsWith("**Marco**:");
                        const isActive = isPlaying && index === currentLineIndex;
                        const speakerName = isHost ? "Elise" : isAnalyst ? "Josh" : null;
                        const content = line.replace(/^\*\*(Elise|Josh|Giulia|Marco)\*\*:\s*/, "");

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
                                isHost
                                  ? "bg-pink-500/30 text-pink-300"
                                  : "bg-blue-500/30 text-blue-300"
                              }`}
                            >
                              {speakerName[0]}
                            </div>
                            <div className="flex-1 min-w-0">
                              <span
                                className={`text-[10px] font-semibold uppercase tracking-wide ${
                                  isHost ? "text-pink-400" : "text-blue-400"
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
  const [selectedPodcast, setSelectedPodcast] = useState<PodcastData | null>(null);
  const [openWithHistory, setOpenWithHistory] = useState(false);
  const [showComingSoon, setShowComingSoon] = useState(false);
  const [showCodePrompt, setShowCodePrompt] = useState(false);
  const [codeInput, setCodeInput] = useState("");
  const [codeError, setCodeError] = useState(false);

  const { data: latestPodcast } = useQuery<PodcastData | null>({
    queryKey: ["/api/podcast/latest"],
    queryFn: async () => {
      const res = await fetch("/api/podcast/latest");
      const data = await res.json();
      return data;
    },
    staleTime: 60000,
  });

  const { data: allPodcasts = [] } = useQuery<PodcastData[]>({
    queryKey: ["/api/podcasts"],
    queryFn: async () => {
      const res = await fetch("/api/podcasts?limit=5");
      return res.json();
    },
    staleTime: 60000,
  });

  const generateMutation = useMutation({
    mutationFn: async (code?: string) => {
      const res = await tenantFetch("/api/podcast/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(code ? { code } : {}),
      });
      if (!res.ok) {
        const err = await res.json();
        if (err.error === "daily_limit") {
          throw new Error("daily_limit");
        }
        throw new Error(err.message || err.error || "Failed to generate podcast");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/podcast/latest"] });
      queryClient.invalidateQueries({ queryKey: ["/api/podcasts"] });
      setShowFloatingPlayer(true);
      setSelectedPodcast(null);
      setShowCodePrompt(false);
      setCodeInput("");
    },
    onError: (err: Error) => {
      if (err.message === "daily_limit") {
        setShowCodePrompt(true);
      }
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      console.log("[Podcast] Deleting podcast:", id);
      const res = await tenantFetch(`/api/podcast/${id}`, { method: "DELETE" });
      console.log("[Podcast] Delete response status:", res.status);
      if (!res.ok) {
        const errData = await res.text();
        console.error("[Podcast] Delete failed:", errData);
        throw new Error("Failed to delete");
      }
      return res.json();
    },
    onSuccess: () => {
      console.log("[Podcast] Delete successful, closing player");
      setShowFloatingPlayer(false);
      setSelectedPodcast(null);
      queryClient.invalidateQueries({ queryKey: ["/api/podcast/latest"] });
      queryClient.invalidateQueries({ queryKey: ["/api/podcasts"] });
    },
    onError: (err: Error) => {
      console.error("[Podcast] Delete error:", err.message);
      alert("Failed to delete podcast: " + err.message);
    },
  });

  const activePodcast = selectedPodcast || latestPodcast;
  const podcastHasAudio = !!(activePodcast?.hasAudio || activePodcast?.status === "ready");
  const hasTranscriptOnly = !!(activePodcast?.status === "transcript-only" && activePodcast?.transcript);
  const isGenerating = generateMutation.isPending;
  const hasPodcast = activePodcast && (activePodcast.status === "ready" || activePodcast.status === "transcript-only");

  const handleGenerate = () => {
    setCodeError(false);
    generateMutation.mutate(undefined);
  };

  const handleCodeSubmit = () => {
    if (codeInput === "0798") {
      setCodeError(false);
      generateMutation.mutate(codeInput);
    } else {
      setCodeError(true);
    }
  };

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
              {(() => {
                const readyList = allPodcasts.filter(p => p.status === "ready" || p.status === "transcript-only");
                const hasReady = readyList.length > 0;
                return (
                  <>
                    {hasReady && !showFloatingPlayer && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          if (!hasPodcast && readyList.length > 0) {
                            setSelectedPodcast(readyList[0]);
                          }
                          setOpenWithHistory(false);
                          setShowFloatingPlayer(true);
                        }}
                        className="border-purple-300 text-purple-700 hover:bg-purple-50"
                        data-testid="button-view-podcast"
                      >
                        <Play className="h-4 w-4 mr-1" /> Listen
                      </Button>
                    )}
                    {readyList.length > 1 && !showFloatingPlayer && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          if (readyList.length > 0) {
                            setSelectedPodcast(readyList[0]);
                          }
                          setOpenWithHistory(true);
                          setShowFloatingPlayer(true);
                        }}
                        className="border-purple-300 text-purple-700 hover:bg-purple-50"
                        data-testid="button-podcast-episodes"
                      >
                        <Clock className="h-4 w-4 mr-1" /> {readyList.length} Episodes
                      </Button>
                    )}
                  </>
                );
              })()}
              <Button
                onClick={() => setShowComingSoon(true)}
                className="bg-gray-400 hover:bg-gray-400 text-white shadow-md cursor-not-allowed opacity-75"
                data-testid="button-generate-podcast"
              >
                <Mic className="h-4 w-4 mr-2" /> Generate Podcast
              </Button>
            </div>
          </div>

          {showComingSoon && (
            <motion.div
              initial={{ opacity: 0, y: -5 }}
              animate={{ opacity: 1, y: 0 }}
              className="mt-3 p-3 bg-purple-50 border border-purple-200 rounded-lg text-sm text-purple-700 flex items-center justify-between"
            >
              <span>New episode generation coming soon!</span>
              <button onClick={() => setShowComingSoon(false)} className="text-purple-400 hover:text-purple-600 ml-2 text-xs font-bold" type="button">Dismiss</button>
            </motion.div>
          )}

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

          {showCodePrompt && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              className="mt-4 p-4 bg-white/90 rounded-lg border border-amber-300"
            >
              <div className="flex items-center gap-2 mb-3">
                <Lock className="h-4 w-4 text-amber-600" />
                <p className="text-sm font-medium text-amber-900">Daily limit reached</p>
              </div>
              <p className="text-xs text-amber-700 mb-3">You've already generated a podcast today. Enter the access code to generate another.</p>
              <div className="flex gap-2">
                <input
                  type="password"
                  value={codeInput}
                  onChange={(e) => { setCodeInput(e.target.value); setCodeError(false); }}
                  onKeyDown={(e) => e.key === "Enter" && handleCodeSubmit()}
                  placeholder="Enter access code"
                  className={`flex-1 px-3 py-2 text-sm border rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 ${
                    codeError ? "border-red-400 bg-red-50" : "border-gray-300"
                  }`}
                  data-testid="input-podcast-code"
                />
                <Button
                  onClick={handleCodeSubmit}
                  disabled={isGenerating || !codeInput}
                  size="sm"
                  className="bg-purple-600 hover:bg-purple-700 text-white"
                  data-testid="button-submit-code"
                >
                  {isGenerating ? <Loader2 className="h-4 w-4 animate-spin" /> : "Submit"}
                </Button>
                <Button
                  onClick={() => { setShowCodePrompt(false); setCodeInput(""); setCodeError(false); }}
                  variant="ghost"
                  size="sm"
                  data-testid="button-cancel-code"
                >
                  Cancel
                </Button>
              </div>
              {codeError && <p className="text-xs text-red-600 mt-2">Invalid code. Please try again.</p>}
            </motion.div>
          )}

          {generateMutation.isError && generateMutation.error?.message !== "daily_limit" && (
            <div className="mt-3 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
              Failed to generate podcast: {generateMutation.error?.message}
            </div>
          )}
        </motion.div>
      </div>

      {showFloatingPlayer && (() => {
        const readyPodcasts = allPodcasts.filter(p => p.status === "ready" || p.status === "transcript-only");
        const playerPodcast = (activePodcast && hasPodcast) ? activePodcast : readyPodcasts[0];
        if (!playerPodcast) return null;
        const playerHasTranscriptOnly = playerPodcast.status === "transcript-only" && !!playerPodcast.transcript;
        return (
          <FloatingPlayer
            podcast={playerPodcast}
            hasTranscriptOnly={playerHasTranscriptOnly}
            isGenerating={isGenerating}
            onRegenerate={handleGenerate}
            onClose={() => { setShowFloatingPlayer(false); setOpenWithHistory(false); }}
            allPodcasts={readyPodcasts}
            onSelectPodcast={(p) => setSelectedPodcast(p)}
            onDeletePodcast={(id) => deleteMutation.mutate(id)}
            startWithHistory={openWithHistory}
          />
        );
      })()}
    </>
  );
}
