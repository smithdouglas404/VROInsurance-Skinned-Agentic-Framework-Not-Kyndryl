import { tenantFetch } from "@/lib/queryClient";
import { companyIdentityFact } from "@shared/companyIdentityFact";
import { documentAnalysisOptions } from "@/lib/documentAnalysisPolling";
import { isDocumentAnalysisAccessError } from "@/lib/documentUpload";
import { DocumentAnalysisRecovery } from "@/components/DocumentAnalysisRecovery";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useState, useCallback, useMemo, useEffect, useRef } from "react";
import { useLocation } from "wouter";
import { RouteBreadcrumb } from "@/components/RouteBreadcrumb";
import { formatFiniteFixed, formatFiniteNumber } from "@/lib/formatters";
import {
  getWhiteLabelDocumentAnalysis,
  retryWhiteLabelDocumentAnalysis,
  uploadWhiteLabelDocuments,
  type PublicDocumentAnalysisJob,
} from "@/lib/documentUpload";
import { DOCUMENT_MAX_SIZE_MB, DOCUMENT_MAX_FILES } from "@shared/documentUpload";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";
import {
  Building2, Upload, Brain, CheckCircle2, Rocket, ArrowRight, ArrowLeft,
  Loader2, FileText, X, AlertCircle, Palette, Users, BarChart3,
  Globe, Briefcase, Target, Shield, Leaf, Check, Clock,
  MessageSquare, HelpCircle, Sparkles, RefreshCw, Search, Plus,
  Calendar, ExternalLink, Trash2, TrendingUp
} from "lucide-react";

interface WhiteLabelConfig {
  id: string;
  companyName: string;
  industry: string | null;
  ticker: string | null;
  logoUrl: string | null;
  primaryColor: string | null;
  secondaryColor: string | null;
  accentColor: string | null;
  ceo: string | null;
  employees: number | null;
  revenue: string | null;
  currency: string | null;
  locale: string | null;
  headquarters: string | null;
  status: string | null;
  appliedAt: string | null;
  createdAt: string | null;
}

interface ResearchResult {
  companyName: string;
  industry: string;
  ticker?: string;
  headquarters: string;
  ceo: string;
  cfo: string;
  cro?: string;
  employees: number;
  revenue: string;
  currency: string;
  locale: string;
  fiscalYear: string;
  brandColors: { primary: string; secondary: string; accent: string };
  divisions: Array<{
    id: string; name: string; head?: string; revenue?: string; revenueLastYear?: string; yoyChange?: string; description: string; color: string;
    kpis?: Array<{
      name: string;
      value2023?: string;
      value2024?: string;
      value2025?: string;
      currentValue?: string;
      currentPeriod?: string;
      priorValue?: string;
      priorPeriod?: string;
      target2025?: string;
      unit?: string;
      trend?: string;
      status?: string;
      source?: string;
    }>;
    okrs?: Array<{ objective: string; keyResults: string[]; owner: string; dueDate?: string; sourceQuote?: string }>;
    risks?: Array<{ type: string; level: string; description: string; mitigation: string }>;
  }>;
  leadershipInsights?: Array<{ leader: string; role: string; quote: string; inferredOKR?: string; source?: string }>;
  strategicPlan: {
    name: string;
    period: string;
    pillars: Array<{ name: string; description: string; targets: string[] }>;
    financialTargets: Record<string, string>;
    ceoPriorities?: string[];
  };
  sustainabilityData: {
    esgRating?: string;
    carbonTargets?: string[];
    climateMetrics?: Array<{ name: string; value: string; unit: string; target?: string }>;
  };
  projects: Array<{
    id: string;
    name: string;
    description: string;
    divisionId: string;
    status: string;
    priority: string;
    budgetTotal: string;
    budgetUnit: string;
    dependsOn: string[];
    features: Array<{ name: string; description: string; stories: Array<{ name: string }> }>;
  }>;
  questions: Array<{ id: string; question: string; context: string; category: string }>;
  dataSources: string[];
  confidence: number;
  edgarData?: {
    cik: string;
    ticker?: string;
    filings: Array<{ form: string; filedDate: string; periodEnding: string; url: string }>;
    financials: Record<string, any>;
  };
  fmpData?: {
    ticker: string;
    esgScore?: number;
    environmentalScore?: number;
    socialScore?: number;
    governanceScore?: number;
    esgRiskRating?: string;
    esgDate?: string;
    executives: Array<{ name: string; title: string; pay: number | null; gender: string }>;
  };
  researchMethod?: {
    edgarAvailable: boolean;
    websiteScraped: boolean;
    documentsUploaded: boolean;
    needsUpload: boolean;
    fmpAvailable: boolean;
    fmpEsgAvailable: boolean;
    fmpExecutivesAvailable: boolean;
  };
}

const STEPS = [
  { id: 0, label: "Select", icon: Search, description: "Search or create" },
  { id: 1, label: "Company", icon: Building2, description: "Enter company details" },
  { id: 2, label: "Documents", icon: Upload, description: "Upload reports & filings" },
  { id: 3, label: "AI Research", icon: Brain, description: "Review AI findings" },
  { id: 4, label: "Approve", icon: CheckCircle2, description: "Review & confirm" },
  { id: 5, label: "Apply", icon: Rocket, description: "Build your dashboard" },
];

const DOCUMENT_CONFIG_STORAGE_KEY = "white-label-wizard-document-config-id";
const DOCUMENT_COMPLETION_STORAGE_PREFIX = "white-label-document-analysis-completed:";

export default function WhiteLabelWizardPage() {
  const [location, setLocation] = useLocation();
  const isCompanySwitcher = location === "/white-label/switch";
  const switchReturnTo = isCompanySwitcher
    ? new URLSearchParams(window.location.search).get("returnTo")
    : null;
  const safeSwitchReturnTo = switchReturnTo === "/value-office" || switchReturnTo === "/dashboard"
    ? switchReturnTo
    : "/home";
  const requestedSwitchId = isCompanySwitcher
    ? new URLSearchParams(window.location.search).get("target")
    : null;
  const queryClient = useQueryClient();
  const [switchAccessGranted, setSwitchAccessGranted] = useState(!isCompanySwitcher);
  const [switchAccessPassword, setSwitchAccessPassword] = useState("");
  const [switchAccessError, setSwitchAccessError] = useState<string | null>(null);
  const [step, setStep] = useState(0);
  const [companyName, setCompanyName] = useState("");
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [uploadedFiles, setUploadedFiles] = useState<File[]>([]);
  const [hasSavedDocuments, setHasSavedDocuments] = useState(false);
  const [research, setResearch] = useState<ResearchResult | null>(null);
  const [configId, setConfigId] = useState<string | null>(() => {
    if (isCompanySwitcher) return null;
    try { return window.localStorage.getItem(DOCUMENT_CONFIG_STORAGE_KEY); } catch { return null; }
  });
  const [userAnswers, setUserAnswers] = useState<Record<string, string>>({});
  const [applyProgress, setApplyProgress] = useState(0);
  const [applyStatus, setApplyStatus] = useState("");
  const [applyChoiceOpen, setApplyChoiceOpen] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const uploadSubmissionRef = useRef(false);
  const handledDocumentJobRef = useRef<string | null>(null);

  useEffect(() => {
    if (!configId) return;
    handledDocumentJobRef.current = null;
    try { window.localStorage.setItem(DOCUMENT_CONFIG_STORAGE_KEY, configId); } catch {}
  }, [configId]);

  useEffect(() => {
    if (!configId) return;
    let cancelled = false;
    tenantFetch(`/api/white-label/config/${configId}`).then(async res => {
      if (!res.ok || cancelled) return;
      const cfg = await res.json();
      if (cancelled) return;
      if (cfg.companyName) setCompanyName(current => current || cfg.companyName);
      if (cfg.aiResearchData) {
        try { setResearch(current => current || JSON.parse(cfg.aiResearchData)); } catch {}
      }
      setStep(current => current === 0 ? 2 : current);
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [configId]);

  const configListUrl = isCompanySwitcher
    ? "/api/white-label/switch/configs"
    : "/api/white-label/configs";
  const { data: existingConfigs = [], isLoading: loadingConfigs } = useQuery<WhiteLabelConfig[]>({
    queryKey: [configListUrl],
    queryFn: async () => {
      const res = await tenantFetch(configListUrl);
      if (!res.ok) return [];
      return res.json();
    },
    enabled: switchAccessGranted,
  });

  const researchQueueUrl = isCompanySwitcher
    ? "/api/white-label/switch/research-queue"
    : "/api/white-label/research-queue";
  const { data: activeJobs = [] } = useQuery<Array<{ id: string; companyName: string; status: string; progress: string; progressPercent: number; quotaRetryAt: string | null; quotaCheckCount: number; attempt: number; createdAt: string }>>({
    queryKey: [researchQueueUrl],
    queryFn: async () => {
      const res = await tenantFetch(researchQueueUrl);
      if (!res.ok) return [];
      const jobs = await res.json();
      return jobs.filter((j: any) => j.status === "pending" || j.status === "processing" || j.status === "quota-wait");
    },
    enabled: switchAccessGranted,
    refetchInterval: 5000,
  });

  const [switchError, setSwitchError] = useState<string | null>(null);
  const handledSwitchTargetRef = useRef<string | null>(null);

  const switchAccessMutation = useMutation({
    mutationFn: async (password: string) => {
      const res = await tenantFetch("/api/white-label/switch/access", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: "Unable to open company management." }));
        throw new Error(err.error || "Unable to open company management.");
      }
      return res.json();
    },
    onSuccess: () => {
      setSwitchAccessError(null);
      setSwitchAccessGranted(true);
      queryClient.invalidateQueries({ queryKey: ["/api/white-label/switch/configs"] });
      queryClient.invalidateQueries({ queryKey: ["/api/white-label/switch/research-queue"] });
    },
    onError: (error: Error) => setSwitchAccessError(error.message),
  });

  const switchMutation = useMutation({
    mutationFn: async ({ id }: { id: string }) => {
      setSwitchError(null);
      const res = await tenantFetch(`/api/white-label/switch/${id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: "Failed to activate this dashboard" }));
        throw new Error(err.error || "Failed to activate this dashboard");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/white-label/active"] });
      queryClient.invalidateQueries({ queryKey: ["/api/white-label/configs"] });
      queryClient.invalidateQueries({ queryKey: ["/api/white-label/switch/configs"] });
      setLocation(safeSwitchReturnTo);
    },
    onError: (err: Error) => {
      setSwitchError(err.message);
    },
    onSettled: (): void => { switchMutation.reset(); },
  });

  const requestCompanySwitch = (id: string) => {
    if (switchMutation.isPending) return;
    setSwitchError(null);
    switchMutation.mutate({ id });
  };

  useEffect(() => {
    if (!requestedSwitchId || !isCompanySwitcher || !switchAccessGranted || loadingConfigs ||
        handledSwitchTargetRef.current === requestedSwitchId) return;
    handledSwitchTargetRef.current = requestedSwitchId;
    const target = existingConfigs.find(config => config.id === requestedSwitchId);
    if (target) requestCompanySwitch(target.id);
    else setSwitchError("That company is no longer available. Choose a company to switch.");
  }, [existingConfigs, isCompanySwitcher, loadingConfigs, requestedSwitchId, switchAccessGranted]);

  const [researchJobId, setResearchJobId] = useState<string | null>(null);
  const [researchProgress, setResearchProgress] = useState<string | null>("Queued...");
  const [researchPercent, setResearchPercent] = useState(0);
  const [researchPolling, setResearchPolling] = useState(false);
  const [researchFindings, setResearchFindings] = useState<Array<{ category: string; label: string; value: string; icon: string; timestamp: number }>>([]);

  const [quotaRetryAt, setQuotaRetryAt] = useState<string | null>(null);
  const [quotaCheckCount, setQuotaCheckCount] = useState(0);
  const [quotaCountdown, setQuotaCountdown] = useState("");

  useEffect(() => {
    if (!quotaRetryAt) return;
    const tick = () => {
      const diff = new Date(quotaRetryAt).getTime() - Date.now();
      if (diff <= 0) {
        setQuotaCountdown("Checking now...");
        return;
      }
      const mins = Math.floor(diff / 60000);
      const secs = Math.floor((diff % 60000) / 1000);
      setQuotaCountdown(`${mins}m ${secs.toString().padStart(2, "0")}s`);
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [quotaRetryAt]);

  useEffect(() => {
    if (!researchJobId || !researchPolling) return;
    const interval = setInterval(async () => {
      try {
        const res = await tenantFetch(`/api/white-label/research-jobs/${researchJobId}`);
        if (!res.ok) return;
        const job = await res.json();
        setResearchProgress(job.progress || "Working...");
        setResearchPercent(job.progressPercent || 0);
        if (job.findings) {
          try { setResearchFindings(JSON.parse(job.findings)); } catch {}
        }
        if (job.quotaRetryAt) {
          setQuotaRetryAt(job.quotaRetryAt);
          setQuotaCheckCount(job.quotaCheckCount || 0);
        } else {
          setQuotaRetryAt(null);
          setQuotaCheckCount(0);
        }
        if (job.status === "completed") {
          setResearchPolling(false);
          setQuotaRetryAt(null);
          clearInterval(interval);
          const isDuplicateSkip = (job.progress || "").includes("Skipping duplicate");
          if (isDuplicateSkip && job.configId) {
            setExistingMatch({ id: job.configId, name: companyName, status: "applied" });
            setResearchJobId(null);
            setResearchProgress(null);
            setResearchPercent(0);
            setStep(1);
            return;
          }
          setConfigId(job.configId);
          if (job.configId) {
            const cfgRes = await tenantFetch(`/api/white-label/config/${job.configId}`);
            if (cfgRes.ok) {
              const cfg = await cfgRes.json();
              if (cfg.aiResearchData) {
                try { setResearch(JSON.parse(cfg.aiResearchData)); } catch {}
              }
            }
          }
          // Stay on Documents so staged reports are not silently skipped.
        } else if (job.status === "failed") {
          setResearchPolling(false);
          setQuotaRetryAt(null);
          clearInterval(interval);
          setResearchJobId(null);
          setResearchProgress(null);
          setResearchPercent(0);
          const failMsg = job.errorMessage || job.progress || "Research failed — please try again.";
          setJobFailureMessage(failMsg);
          setStep(1);
        }
      } catch {}
    }, 2000);
    return () => clearInterval(interval);
  }, [researchJobId, researchPolling]);

  const [existingMatch, setExistingMatch] = useState<{ id: string; name: string; status: string } | null>(null);
  const [jobFailureMessage, setJobFailureMessage] = useState<string | null>(null);

  const researchMutation = useMutation({
    mutationFn: async (name: string) => {
      setExistingMatch(null);
      setJobFailureMessage(null);
      const res = await tenantFetch("/api/white-label/research-jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ companyName: name }),
      });
      if (res.status === 409) {
        const data = await res.json().catch(() => ({}));
        if (data.error === "exists") {
          setExistingMatch({ id: data.existingConfigId, name: data.existingName, status: data.existingStatus });
          throw new Error(`already_exists`);
        }
      }
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `Failed to start research for "${name}"`);
      }
      return res.json();
    },
    onSuccess: (data) => {
      setResearchJobId(data.jobId);
      setResearchProgress(data.alreadyInProgress 
        ? "Research already in progress — reconnecting..." 
        : "Queued — waiting to start...");
      setResearchPercent(0);
      setResearchFindings([]);
      setResearchPolling(true);
      setStep(2);
    },
  });

  const documentStatus = useQuery(documentAnalysisOptions(configId));
  const documentAnalysisData = documentStatus.data;
  const documentAccessRequired = isDocumentAnalysisAccessError(documentStatus.error);
  const documentAnalysisJob = documentAnalysisData?.job || null;
  const documentAnalysisActive = documentAnalysisJob?.status === "queued" || documentAnalysisJob?.status === "running";

  useEffect(() => {
    const job = documentAnalysisJob;
    if (!job || job.configId !== configId || job.status !== "completed" || !job.result) return;
    if (handledDocumentJobRef.current === job.id) return;
    let persistedCompletion: string | null = null;
    try { persistedCompletion = window.localStorage.getItem(`${DOCUMENT_COMPLETION_STORAGE_PREFIX}${configId}`); } catch {}
    handledDocumentJobRef.current = job.id;
    const result = job.result;
    setHasSavedDocuments((result.totalFileCount || result.uploadedFiles?.length || 0) > 0);
    if (persistedCompletion === job.id) return;

    if (result.updatedResearch) {
      const nextResearch = result.newQuestions
        ? { ...result.updatedResearch, questions: result.newQuestions }
        : result.updatedResearch;
      setResearch(nextResearch);
    } else if (result.newQuestions) {
      setResearch(current => current ? { ...current, questions: result.newQuestions! } : current);
    }
    setUploadedFiles([]);
    setStep(current => current === 2 && !!result.updatedResearch ? 3 : current);
    try { window.localStorage.setItem(`${DOCUMENT_COMPLETION_STORAGE_PREFIX}${configId}`, job.id); } catch {}
    queryClient.invalidateQueries({ queryKey: ['/api/white-label/uploaded-files', configId] });
    queryClient.invalidateQueries({ queryKey: ['/api/white-label/configs'] });
    queryClient.invalidateQueries({ queryKey: ['/api/white-label/active'] });
  }, [documentAnalysisJob, configId, queryClient]);

  const uploadMutation = useMutation({
    mutationFn: async (files: File[]) => {
      try {
        return await uploadWhiteLabelDocuments(files, configId);
      } catch (uploadError) {
        // The request can disconnect after the server has safely accepted the
        // files. Reconnect to that job; never automatically upload them again.
        if (configId) {
          try {
            const current = await getWhiteLabelDocumentAnalysis(configId);
            if (current.job) return { job: current.job };
          } catch {}
        }
        throw uploadError;
      }
    },
    onSuccess: (data) => {
      setHasSavedDocuments(true);
      setUploadedFiles([]);
      queryClient.setQueryData(["/api/white-label/document-analysis", data.job.configId], data);
      queryClient.invalidateQueries({ queryKey: ['/api/white-label/uploaded-files', data.job.configId] });
    },
    onSettled: () => { uploadSubmissionRef.current = false; },
  });

  const retryDocumentMutation = useMutation({
    mutationFn: () => retryWhiteLabelDocumentAnalysis(configId!),
    onSuccess: data => {
      handledDocumentJobRef.current = null;
      queryClient.setQueryData(["/api/white-label/document-analysis", data.job.configId], data);
    },
  });

  const documentDraftMutation = useMutation({
    mutationFn: async (name: string) => {
      const res = await tenantFetch("/api/white-label/document-draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ companyName: name }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not start document upload.");
      return { ...data, companyName: name };
    },
    onSuccess: (data) => {
      setCompanyName(data.companyName);
      setConfigId(data.configId);
      try { window.localStorage.setItem(DOCUMENT_CONFIG_STORAGE_KEY, data.configId); } catch {}
      setResearch(null);
      setHasSavedDocuments(false);
      uploadMutation.reset();
      setStep(2);
    },
  });

  const applyMutation = useMutation({
    mutationFn: async (choice: { mode: "overlay" | "replace"; confirmReset: boolean }) => {
      setApplyProgress(10);
      setApplyStatus("Saving configuration...");

      if (configId) {
        const patchRes = await tenantFetch(`/api/white-label/config/${configId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            userAnswers: JSON.stringify(userAnswers),
            aiResearchData: JSON.stringify(research),
            // Persist strategic plan (incl. ceoPriorities edits) to the
            // dedicated `strategic_plan` column so the Transformation Hub
            // CEO Priorities widget — which reads that column via
            // company-config-context — picks up wizard edits immediately.
            strategicPlan: research?.strategicPlan ? JSON.stringify(research.strategicPlan) : undefined,
            logoUrl: logoPreview || null,
          }),
        });
        if (!patchRes.ok) {
          const err = await patchRes.json().catch(() => ({}));
          throw new Error(err.error || err.message || "Failed to save configuration — please check your inputs and try again.");
        }
      }

      setApplyProgress(30);
      setApplyStatus(choice.mode === "overlay" ? "Preserving existing data..." : "Rebuilding company data...");
      await new Promise(r => setTimeout(r, 500));

      setApplyProgress(50);
      setApplyStatus("Creating divisions and company structure...");
      await new Promise(r => setTimeout(r, 500));

      setApplyProgress(70);
      setApplyStatus("Generating projects with dependencies...");

      const res = await tenantFetch(`/api/white-label/apply/${configId}`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(choice),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || err.message || "Dashboard build failed — the configuration may be incomplete. Go back and verify the company details, then try again.");
      }

      setApplyProgress(90);
      setApplyStatus("Finalizing branding and themes...");
      await new Promise(r => setTimeout(r, 500));

      setApplyProgress(100);
      setApplyStatus("Complete!");

      queryClient.invalidateQueries({ queryKey: ["/api/white-label/active"] });
      queryClient.invalidateQueries({ queryKey: ["/api/white-label/configs"] });

      const data = await res.json();
      if (data.fullOnboardingComplete === false) {
        const gapCount = Array.isArray(data.fullOnboardingFindings) ? data.fullOnboardingFindings.length : 0;
        setApplyStatus(`Dashboard activated; ${gapCount} full-onboarding gap(s) need review.`);
      }
      return data;
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await tenantFetch(`/api/white-label/configs/${id}`, { method: "DELETE" });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to delete configuration");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/white-label/configs"] });
      queryClient.invalidateQueries({ queryKey: ["/api/white-label/active"] });
    },
  });

  const handleDeleteConfig = useCallback((e: React.MouseEvent, configId: string, configName: string) => {
    e.stopPropagation();
    if (window.confirm(`Delete "${configName}" and all its dashboard data? This cannot be undone.`)) {
      deleteMutation.mutate(configId);
    }
  }, [deleteMutation]);

  const [reresearchingId, setReresearchingId] = useState<string | null>(null);

  const handleReresearch = useCallback(async (e: React.MouseEvent, configId: string, configName: string) => {
    e.stopPropagation();
    if (!window.confirm(`Re-research "${configName}"? This will delete the current data and run a fresh AI research pipeline. The process takes 3-5 minutes.`)) return;
    setReresearchingId(configId);
    try {
      const res = await tenantFetch("/api/white-label/rerun-research", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ companyName: configName }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: "Failed" }));
        throw new Error(err.error || "Re-research failed");
      }
      const data = await res.json();
      setCompanyName(configName);
      setResearchJobId(data.jobId);
      setResearchPolling(true);
      setResearchProgress("Re-research queued — starting fresh AI pipeline...");
      setResearchPercent(0);
      setResearchFindings([]);
      setStep(2);
      queryClient.invalidateQueries({ queryKey: ["/api/white-label/configs"] });
    } catch (err: any) {
      alert(`Re-research failed: ${err.message}`);
    } finally {
      setReresearchingId(null);
    }
  }, [queryClient]);

  const handleLogoUpload = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setLogoFile(file);
      const reader = new FileReader();
      reader.onloadend = () => setLogoPreview(reader.result as string);
      reader.readAsDataURL(file);
    }
  }, []);

  const handleDocUpload = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    setUploadedFiles(prev => [...prev, ...files]);
  }, []);

  const removeDoc = useCallback((index: number) => {
    setUploadedFiles(prev => prev.filter((_, i) => i !== index));
  }, []);

  const handleStartResearch = (nameOverride?: string) => {
    const name = (nameOverride || companyName).trim();
    if (name) {
      setCompanyName(name);
      researchMutation.mutate(name);
    }
  };

  const handleUploadAndContinue = async () => {
    if (uploadSubmissionRef.current || documentAnalysisActive || documentAccessRequired) return;
    if (uploadedFiles.length > 0) {
      uploadSubmissionRef.current = true;
      try {
        await uploadMutation.mutateAsync(uploadedFiles);
      } catch {
        return; // Keep the report and error visible; never proceed after a failed upload.
      }
      return; // Analysis continues on the server and completion advances to review.
    }
    if (research) setStep(3);
  };

  const activeConfigId = useMemo(() => {
    const applied = existingConfigs.filter(c => c.status === "applied" && c.appliedAt);
    if (applied.length === 0) return null;
    const sorted = [...applied].sort((a, b) => new Date(b.appliedAt!).getTime() - new Date(a.appliedAt!).getTime());
    return sorted[0].id;
  }, [existingConfigs]);

  const handleSelectExisting = (config: WhiteLabelConfig) => {
    if (config.id === "default") {
      setLocation("/home");
    } else if (config.status !== "applied") {
      setCompanyName(config.companyName);
      setConfigId(config.id);
      setStep(2);
    } else if (config.id === activeConfigId) {
      setLocation("/home");
    } else {
      requestCompanySwitch(config.id);
    }
  };

  const handleCreateNew = () => {
    setConfigId(null);
    try { window.localStorage.removeItem(DOCUMENT_CONFIG_STORAGE_KEY); } catch {}
    setStep(1);
  };

  const handleStepClick = (targetStep: number) => {
    if (targetStep < step && targetStep < STEPS.length - 1) {
      setStep(targetStep);
    }
  };

  if (isCompanySwitcher && !switchAccessGranted) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-slate-100 text-slate-900">
        <RouteBreadcrumb />
        <main className="mx-auto flex min-h-[calc(100vh-40px)] max-w-xl items-center px-4 py-10">
          <section
            aria-labelledby="company-switch-access-title"
            className="w-full rounded-xl border border-slate-200 bg-white p-6 shadow-lg sm:p-8"
          >
            <header className="mb-6">
              <h1 id="company-switch-access-title" className="text-xl font-semibold">Verify company-switch access</h1>
              <p className="mt-2 text-sm text-slate-600">
                Enter the shared password to open the Client Dashboard Manager.
              </p>
            </header>
            <form onSubmit={(event) => {
              event.preventDefault();
              if (!switchAccessPassword || switchAccessMutation.isPending) return;
              const password = switchAccessPassword;
              setSwitchAccessPassword("");
              setSwitchAccessError(null);
              switchAccessMutation.mutate(password);
            }} className="space-y-4">
              <label htmlFor="company-switch-access-password" className="block text-sm font-medium">Password</label>
              <input
                id="company-switch-access-password"
                type="password"
                autoComplete="off"
                autoFocus
                required
                maxLength={512}
                value={switchAccessPassword}
                onChange={(event) => setSwitchAccessPassword(event.target.value)}
                disabled={switchAccessMutation.isPending}
                className="relative z-10 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                aria-describedby={switchAccessError ? "company-switch-access-error" : undefined}
                data-testid="input-company-switch-access-password"
              />
              {switchAccessError && (
                <p id="company-switch-access-error" role="alert" className="text-sm text-red-600">
                  {switchAccessError}
                </p>
              )}
              <div className="flex justify-end gap-3">
                <button type="button" onClick={() => setLocation(safeSwitchReturnTo)}
                  disabled={switchAccessMutation.isPending} className="rounded-md border px-4 py-2 text-sm">
                  Cancel
                </button>
                <button type="submit" disabled={!switchAccessPassword || switchAccessMutation.isPending}
                  className="rounded-md bg-blue-600 px-4 py-2 text-sm text-white disabled:opacity-50"
                  data-testid="button-authorize-company-switch">
                  {switchAccessMutation.isPending ? "Checking…" : "Continue"}
                </button>
              </div>
            </form>
          </section>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-slate-100 text-slate-900">
      <Dialog open={applyChoiceOpen} onOpenChange={setApplyChoiceOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>How should company data be applied?</DialogTitle>
            <DialogDescription>
              Overlay keeps existing records and financial values, fills missing delivery data, and repairs tenant relationships.
              Starting from zero removes the existing dashboard records and rebuilds them from the saved company configuration.
              Uploaded documents are retained.
            </DialogDescription>
          </DialogHeader>
          <Button data-testid="apply-overlay" onClick={() => {
            setApplyChoiceOpen(false); setStep(5);
            applyMutation.mutate({ mode: "overlay", confirmReset: false });
          }}>Overlay existing data</Button>
          <div className="rounded-md border border-red-200 p-4 space-y-3">
            <label className="flex gap-2 items-start text-sm">
              <input type="checkbox" checked={confirmReset} onChange={event => setConfirmReset(event.target.checked)} data-testid="confirm-tenant-reset" />
              I understand that starting from zero deletes existing dashboard data and edits for this company.
            </label>
            <Button variant="destructive" disabled={!confirmReset} data-testid="apply-replace" onClick={() => {
              setApplyChoiceOpen(false); setStep(5);
              applyMutation.mutate({ mode: "replace", confirmReset: true });
            }}>Remove data and start from zero</Button>
          </div>
          <Button variant="outline" onClick={() => setApplyChoiceOpen(false)}>Cancel</Button>
        </DialogContent>
      </Dialog>
      <RouteBreadcrumb />
      <header className="border-b border-slate-200 bg-white px-6 py-4 shadow-sm">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center">
              <Sparkles className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900" data-testid="text-wizard-title">{isCompanySwitcher && step === 0 ? "Switch Company" : "White-Label Setup Wizard"}</h1>
              <p className="text-sm text-slate-500">{isCompanySwitcher && step === 0 ? "Choose an existing company dashboard" : "Configure your enterprise dashboard for a new client"}</p>
            </div>
          </div>
          <button
            onClick={() => setLocation("/home")}
            className="text-sm text-slate-500 hover:text-slate-900 transition-colors"
            data-testid="button-exit-wizard"
          >
            Exit to Dashboard
          </button>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-6 py-8">
        {!(isCompanySwitcher && step === 0) && <div className="flex items-center justify-center mb-12">
          {STEPS.map((s, i, arr) => (
            <div key={s.id} className="flex items-center">
              <div className="flex flex-col items-center">
                <button
                  onClick={() => handleStepClick(s.id)}
                  disabled={s.id >= step}
                  className={`w-12 h-12 rounded-full flex items-center justify-center transition-all duration-300 ${
                    step > s.id
                      ? "bg-green-500 text-white cursor-pointer hover:bg-green-600"
                      : step === s.id
                      ? "bg-blue-500 text-white ring-4 ring-blue-500/30 cursor-default"
                      : "bg-slate-200 text-slate-400 cursor-default"
                  }`}
                  data-testid={`step-indicator-${s.id}`}
                >
                  {step > s.id ? <Check className="w-5 h-5" /> : <s.icon className="w-5 h-5" />}
                </button>
                <span className={`text-xs mt-2 font-medium ${step > s.id ? "text-green-600" : step === s.id ? "text-blue-600" : "text-slate-400"}`}>
                  {s.label}
                </span>
              </div>
              {i < arr.length - 1 && (
                <div className={`w-16 h-0.5 mx-1.5 mt-[-20px] ${step > s.id ? "bg-green-500" : "bg-slate-200"}`} />
              )}
            </div>
          ))}
        </div>}

        <AnimatePresence mode="wait">
          {step === 0 && (
            <Step0SelectCompany
              configs={existingConfigs}
              isLoading={loadingConfigs}
              isSwitching={switchMutation.isPending}
              switchingId={switchMutation.variables?.id}
              switchError={switchError}
              onSelect={handleSelectExisting}
              onCreateNew={handleCreateNew}
              onDelete={handleDeleteConfig}
              isDeletingId={deleteMutation.isPending ? (deleteMutation.variables as string) : undefined}
              onResetToDefault={() => activeConfigId ? requestCompanySwitch("default") : setLocation("/home")}
              isDefaultActive={!activeConfigId}
              onReresearch={handleReresearch}
              reresearchingId={reresearchingId}
              activeJobs={activeJobs}
              onViewJob={(jobId, companyName) => {
                setCompanyName(companyName);
                setResearchJobId(jobId);
                setResearchPolling(true);
                setStep(2);
              }}
            />
          )}
          {step === 1 && (
            <Step1CompanyInput
              companyName={companyName}
              setCompanyName={setCompanyName}
              logoPreview={logoPreview}
              onLogoUpload={handleLogoUpload}
              onNext={handleStartResearch}
              onDocuments={(name) => documentDraftMutation.mutate(name)}
              onBack={() => setStep(0)}
              isLoading={researchMutation.isPending || documentDraftMutation.isPending}
              error={documentDraftMutation.error?.message || jobFailureMessage || (researchMutation.error?.message === "already_exists" ? undefined : researchMutation.error?.message)}
              existingMatch={existingMatch}
              onSwitchToExisting={(configId) => {
                if (configId === activeConfigId) {
                  setLocation("/home");
                } else {
                  requestCompanySwitch(configId);
                }
              }}
            />
          )}
          {step === 2 && (
            <Step2DocumentUpload
              uploadedFiles={uploadedFiles}
              onUpload={handleDocUpload}
              onRemove={removeDoc}
              onNext={handleUploadAndContinue}
              onBack={() => setStep(1)}
              isUploading={uploadMutation.isPending}
              error={uploadMutation.error?.message}
              analysisJob={documentAccessRequired ? null : documentAnalysisJob}
              analysisActive={documentAnalysisActive || documentAccessRequired}
              accessRequired={documentAccessRequired}
              recovery={<DocumentAnalysisRecovery error={documentStatus.error} reconnecting={documentStatus.isFetching} onReconnect={() => { void documentStatus.refetch(); }} />}
              isRetrying={retryDocumentMutation.isPending}
              retryError={retryDocumentMutation.error?.message}
              onRetry={() => retryDocumentMutation.mutate()}
              hasResearch={!!research}
              researchPolling={researchPolling}
              researchProgress={researchProgress}
              researchPercent={researchPercent}
              researchFindings={researchFindings}
              quotaRetryAt={quotaRetryAt}
              configId={configId || undefined}
              quotaCountdown={quotaCountdown}
              quotaCheckCount={quotaCheckCount}
            />
          )}
          {step === 3 && research && (
            <Step3AIResearch
              research={research}
              setResearch={setResearch}
              userAnswers={userAnswers}
              setUserAnswers={setUserAnswers}
              onNext={() => setStep(4)}
              onBack={() => setStep(2)}
              hasDocuments={hasSavedDocuments || uploadedFiles.length > 0}
              onUploadDocs={() => setStep(2)}
            />
          )}
          {step === 4 && research && (
            <Step4Review
              research={research}
              logoPreview={logoPreview}
              userAnswers={userAnswers}
              onApprove={() => { setConfirmReset(false); setApplyChoiceOpen(true); }}
              onBack={() => setStep(3)}
            />
          )}
          {step === 5 && (
            <Step5Apply
              progress={applyProgress}
              status={applyStatus}
              isComplete={applyMutation.isSuccess}
              error={applyMutation.error?.message}
              companyName={research?.companyName || companyName}
              configId={configId || undefined}
              onGoToDashboard={() => setLocation("/home")}
            />
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

function Step0SelectCompany({
  configs, isLoading, isSwitching, switchingId, switchError, onSelect, onCreateNew, onDelete, isDeletingId, onResetToDefault, isDefaultActive, onReresearch, reresearchingId, activeJobs, onViewJob,
}: {
  configs: WhiteLabelConfig[];
  isLoading: boolean;
  isSwitching: boolean;
  switchingId?: string;
  switchError?: string | null;
  onSelect: (config: WhiteLabelConfig) => void;
  onCreateNew: () => void;
  onDelete: (e: React.MouseEvent, configId: string, configName: string) => void;
  isDeletingId?: string;
  onResetToDefault: () => void;
  isDefaultActive: boolean;
  onReresearch?: (e: React.MouseEvent, configId: string, configName: string) => void;
  reresearchingId?: string | null;
  activeJobs?: Array<{ id: string; companyName: string; status: string; progress: string; progressPercent: number; quotaRetryAt: string | null; quotaCheckCount: number; attempt: number; createdAt: string }>;
  onViewJob?: (jobId: string, companyName: string) => void;
}) {
  const [searchQuery, setSearchQuery] = useState("");

  const filtered = useMemo(() => {
    if (!searchQuery.trim()) return configs;
    const q = searchQuery.toLowerCase();
    return configs.filter(c =>
      c.companyName.toLowerCase().includes(q) ||
      (c.industry && c.industry.toLowerCase().includes(q)) ||
      (c.ticker && c.ticker.toLowerCase().includes(q))
    );
  }, [configs, searchQuery]);

  const appliedConfigs = filtered.filter(c => c.status === "applied");
  const draftConfigs = filtered
    .filter(c => c.status !== "applied")
    .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());

  const activeConfigId = useMemo(() => {
    const applied = configs.filter(c => c.status === "applied" && c.appliedAt);
    if (applied.length === 0) return null;
    applied.sort((a, b) => new Date(b.appliedAt!).getTime() - new Date(a.appliedAt!).getTime());
    return applied[0].id;
  }, [configs]);

  return (
    <motion.div
      key="step0"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -20 }}
      className="max-w-4xl mx-auto"
    >
      <div className="text-center mb-8">
        <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-blue-50 to-purple-50 flex items-center justify-center mx-auto mb-4">
          <Building2 className="w-10 h-10 text-blue-500" />
        </div>
        <h2 className="text-2xl font-bold mb-3 text-slate-900" data-testid="text-step0-title">Client Dashboard Manager</h2>
        <p className="text-slate-500 max-w-lg mx-auto">
          Search for an existing company dashboard to continue your demo, or create a new skinned version for a client.
        </p>
      </div>

      <div className="flex items-center gap-3 mb-6">
        <div className="flex-1 relative">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search by company name, industry, or ticker..."
            className="w-full pl-12 pr-4 py-3.5 bg-white border border-slate-200 rounded-xl text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent shadow-sm"
            data-testid="input-search-companies"
          />
        </div>
        <button
          onClick={onCreateNew}
          className="flex items-center gap-2 px-6 py-3.5 bg-gradient-to-r from-blue-500 to-purple-600 hover:from-blue-600 hover:to-purple-700 rounded-xl font-medium whitespace-nowrap transition-all text-white"
          data-testid="button-create-new"
        >
          <Plus className="w-5 h-5" />
          New Client
        </button>
      </div>

      {switchError && (
        <div className="flex items-center gap-2 text-red-600 bg-red-50 border border-red-200 rounded-xl p-3 mb-4">
          <AlertCircle className="w-5 h-5 flex-shrink-0" />
          <span className="text-sm">{switchError}</span>
        </div>
      )}

      {isLoading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="w-8 h-8 text-blue-500 animate-spin" />
          <span className="ml-3 text-slate-500">Loading existing dashboards...</span>
        </div>
      ) : configs.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center shadow-sm">
          <div className="w-16 h-16 rounded-full bg-slate-100 flex items-center justify-center mx-auto mb-4">
            <Building2 className="w-8 h-8 text-slate-400" />
          </div>
          <h3 className="text-xl font-semibold mb-2 text-slate-900">No Client Dashboards Yet</h3>
          <p className="text-slate-500 mb-6 max-w-md mx-auto">
            Create your first client-specific dashboard by clicking "New Client" above. The AI will research the company and build a fully branded version.
          </p>
          <button
            onClick={onCreateNew}
            className="inline-flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-blue-500 to-purple-600 hover:from-blue-600 hover:to-purple-700 rounded-xl font-medium transition-all text-white"
            data-testid="button-create-first"
          >
            <Sparkles className="w-5 h-5" />
            Create First Client Dashboard
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {draftConfigs.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold text-amber-700 uppercase tracking-wider mb-3 flex items-center gap-2">
                <AlertCircle className="w-4 h-4" />
                Saved drafts — resume setup ({draftConfigs.length})
              </h3>
              <div className="grid gap-3">
                {draftConfigs.map(config => (
                  <CompanyCard
                    key={config.id}
                    config={config}
                    isActive={false}
                    isCurrentlyActive={false}
                    isSwitching={false}
                    isDeleting={isDeletingId === config.id}
                    onSelect={() => onSelect(config)}
                    onDelete={(e) => onDelete(e, config.id, config.companyName)}
                    onReresearch={onReresearch ? (e) => onReresearch(e, config.id, config.companyName) : undefined}
                    isReresearching={reresearchingId === config.id}
                  />
                ))}
              </div>
            </div>
          )}

          {appliedConfigs.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold text-slate-500 uppercase tracking-wider mb-3 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-green-500" />
                Ready Dashboards ({appliedConfigs.length})
              </h3>
              <div className="grid gap-3">
                {appliedConfigs.map(config => (
                  <CompanyCard
                    key={config.id}
                    config={config}
                    isActive={true}
                    isCurrentlyActive={config.id === activeConfigId}
                    isSwitching={isSwitching && switchingId === config.id}
                    isDeleting={isDeletingId === config.id}
                    onSelect={() => onSelect(config)}
                    onDelete={(e) => onDelete(e, config.id, config.companyName)}
                    onReresearch={onReresearch ? (e) => onReresearch(e, config.id, config.companyName) : undefined}
                    isReresearching={reresearchingId === config.id}
                  />
                ))}
              </div>
            </div>
          )}

          {activeJobs && activeJobs.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold text-slate-500 uppercase tracking-wider mb-3 flex items-center gap-2">
                <Loader2 className="w-4 h-4 text-amber-500 animate-spin" />
                Active Research ({activeJobs.length})
              </h3>
              <div className="grid gap-3">
                {activeJobs.map(job => (
                  <div
                    key={job.id}
                    className={`bg-white border rounded-xl p-5 flex items-center gap-4 shadow-sm ${
                      job.status === "quota-wait" ? "border-amber-300 ring-1 ring-amber-100" : "border-blue-300 ring-1 ring-blue-100"
                    }`}
                    data-testid={`card-active-job-${job.id}`}
                  >
                    <div className="flex-shrink-0">
                      <div className={`w-14 h-14 rounded-xl flex items-center justify-center ${
                        job.status === "quota-wait" ? "bg-gradient-to-br from-amber-50 to-orange-50" : "bg-gradient-to-br from-blue-50 to-purple-50"
                      }`}>
                        {job.status === "quota-wait" ? (
                          <Clock className="w-7 h-7 text-amber-500" />
                        ) : (
                          <Brain className="w-7 h-7 text-blue-500 animate-pulse" />
                        )}
                      </div>
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <h3 className="font-semibold text-slate-900 truncate">{job.companyName}</h3>
                        <span className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium flex-shrink-0 ${
                          job.status === "quota-wait"
                            ? "bg-amber-50 text-amber-700"
                            : job.status === "processing"
                            ? "bg-blue-50 text-blue-700"
                            : "bg-slate-50 text-slate-600"
                        }`}>
                          {job.status === "quota-wait" ? (
                            <><Clock className="w-3 h-3" /> Waiting for API quota</>
                          ) : job.status === "processing" ? (
                            <><Loader2 className="w-3 h-3 animate-spin" /> Researching</>
                          ) : (
                            <><Clock className="w-3 h-3" /> Queued</>
                          )}
                        </span>
                      </div>
                      <p className="text-sm text-slate-500 truncate">{job.progress}</p>
                      {job.status === "quota-wait" && job.quotaCheckCount > 0 && (
                        <p className="text-xs text-amber-600 mt-1">
                          Quota check {job.quotaCheckCount}/60 — auto-resumes when API is available
                        </p>
                      )}
                      <div className="mt-2 w-full bg-slate-100 rounded-full h-1.5">
                        <div
                          className={`h-1.5 rounded-full transition-all ${
                            job.status === "quota-wait" ? "bg-amber-400" : "bg-blue-500"
                          }`}
                          style={{ width: `${Math.max(job.progressPercent, 3)}%` }}
                        />
                      </div>
                    </div>
                    <div className="flex-shrink-0">
                      <button
                        onClick={() => onViewJob?.(job.id, job.companyName)}
                        className="flex items-center gap-2 px-4 py-2 rounded-lg font-medium text-sm bg-slate-100 text-slate-600 hover:bg-slate-200 transition-all"
                        data-testid={`button-view-job-${job.id}`}
                      >
                        <ExternalLink className="w-4 h-4" />
                        View Progress
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {!searchQuery && (
            <div>
              <h3 className="text-sm font-semibold text-slate-500 uppercase tracking-wider mb-3 flex items-center gap-2">
                <Shield className="w-4 h-4 text-slate-400" />
                Reference Demo
              </h3>
              <div
                className={`bg-white border rounded-xl p-5 flex items-center gap-4 cursor-pointer hover:bg-slate-50 transition-all group shadow-sm ${
                  isDefaultActive ? "border-blue-400 ring-2 ring-blue-100" : "border-slate-200 hover:border-blue-300"
                }`}
                onClick={isDefaultActive ? () => onSelect({ id: "default", companyName: "Demo Insurance Group (Reference)" } as WhiteLabelConfig) : onResetToDefault}
                data-testid="card-company-default"
              >
                <div className="flex-shrink-0">
                  <div className="w-14 h-14 rounded-xl flex items-center justify-center bg-gradient-to-br from-slate-100 to-slate-200">
                    <Building2 className="w-7 h-7 text-slate-500" />
                  </div>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <h3 className="font-semibold text-slate-900 truncate">Insurance Group (Reference Demo)</h3>
                    {isDefaultActive && (
                      <span className="flex items-center gap-1 px-2 py-0.5 bg-blue-50 text-blue-600 rounded-full text-xs font-medium flex-shrink-0">
                        <CheckCircle2 className="w-3 h-3" /> Currently Active
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-slate-500">Pre-built showcase dashboard with sample data, 7 divisions, 21 projects</p>
                </div>
                <div className="flex-shrink-0">
                  {isSwitching && switchingId === "default" ? (
                    <Loader2 className="w-5 h-5 text-blue-500 animate-spin" />
                  ) : (
                    <button className={`flex items-center gap-2 px-4 py-2 rounded-lg font-medium text-sm transition-all ${
                      isDefaultActive ? "bg-blue-50 text-blue-700 hover:bg-blue-100" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}>
                      {isDefaultActive ? (
                        <><ExternalLink className="w-4 h-4" /> View Dashboard</>
                      ) : (
                        <><RefreshCw className="w-4 h-4" /> Use Reference Demo</>
                      )}
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {filtered.length === 0 && searchQuery && (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center shadow-sm">
              <Search className="w-8 h-8 text-slate-400 mx-auto mb-3" />
              <p className="text-slate-500">No companies match "{searchQuery}"</p>
              <button
                onClick={onCreateNew}
                className="inline-flex items-center gap-2 mt-4 px-4 py-2 bg-blue-50 text-blue-600 rounded-lg hover:bg-blue-100 transition-colors"
                data-testid="button-create-from-search"
              >
                <Plus className="w-4 h-4" />
                Create dashboard for a new company
              </button>
            </div>
          )}
        </div>
      )}
    </motion.div>
  );
}

function CompanyCard({
  config, isActive, isCurrentlyActive, isSwitching, isDeleting, onSelect, onDelete, onReresearch, isReresearching,
}: {
  config: WhiteLabelConfig;
  isActive: boolean;
  isCurrentlyActive: boolean;
  isSwitching: boolean;
  isDeleting: boolean;
  onSelect: () => void;
  onDelete: (e: React.MouseEvent) => void;
  onReresearch?: (e: React.MouseEvent) => void;
  isReresearching?: boolean;
}) {
  const currencySymbol = getCurrencySymbol(config.currency || "USD");
  const [docsOpen, setDocsOpen] = useState(false);

  return (
    <div
      className={`bg-white border rounded-xl p-5 flex items-center gap-4 cursor-pointer hover:bg-slate-50 transition-all group shadow-sm ${
        isCurrentlyActive ? "border-blue-400 ring-2 ring-blue-100 hover:border-blue-500" :
        isActive ? "border-green-300 hover:border-green-400" : "border-slate-200 hover:border-blue-300"
      } ${isDeleting ? "opacity-50 pointer-events-none" : ""}`}
      onClick={onSelect}
      data-testid={`card-company-${config.id}`}
    >
      <div className="flex-shrink-0">
        {config.logoUrl ? (
          <div className="w-14 h-14 rounded-xl bg-slate-50 p-1.5 flex items-center justify-center border border-slate-100">
            <img src={config.logoUrl} alt={config.companyName} className="max-w-full max-h-full object-contain" />
          </div>
        ) : (
          <div className="w-14 h-14 rounded-xl flex items-center justify-center" style={{ backgroundColor: (config.primaryColor || "#183A56") + "15" }}>
            <Building2 className="w-7 h-7" style={{ color: config.primaryColor || "#183A56" }} />
          </div>
        )}
      </div>

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <h4 className="font-semibold text-slate-900 truncate" data-testid={`text-company-name-${config.id}`}>{config.companyName}</h4>
          {companyIdentityFact(config.ticker) && <span className="text-xs text-slate-400 font-mono">{companyIdentityFact(config.ticker)}</span>}
          {isCurrentlyActive && (
            <span className="px-2 py-0.5 bg-blue-50 text-blue-700 rounded text-xs font-semibold border border-blue-200">Currently Active</span>
          )}
          {isActive && !isCurrentlyActive && (
            <span className="px-2 py-0.5 bg-green-50 text-green-600 rounded text-xs font-medium">Ready</span>
          )}
        </div>
        <div className="flex items-center gap-3 mt-1 text-sm text-slate-500">
          {config.industry && <span>{config.industry}</span>}
          {companyIdentityFact(config.headquarters) && <span>{companyIdentityFact(config.headquarters)}</span>}
          {companyIdentityFact(config.revenue) && <span>{companyIdentityFact(config.revenue)}</span>}
        </div>
        <div className="flex items-center gap-3 mt-1.5">
          {config.primaryColor && (
            <div className="flex items-center gap-1">
              <div className="w-3 h-3 rounded-full border border-slate-200" style={{ backgroundColor: config.primaryColor }} />
              <div className="w-3 h-3 rounded-full border border-slate-200" style={{ backgroundColor: config.secondaryColor || "#ccc" }} />
              <div className="w-3 h-3 rounded-full border border-slate-200" style={{ backgroundColor: config.accentColor || "#ccc" }} />
            </div>
          )}
          {config.currency && (
            <span className="text-xs text-slate-400">{currencySymbol} {config.currency}</span>
          )}
          {config.createdAt && (
            <span className="text-xs text-slate-400 flex items-center gap-1">
              <Calendar className="w-3 h-3" />
              {new Date(config.createdAt).toLocaleDateString()}
            </span>
          )}
        </div>
      </div>

      <div className="flex-shrink-0 flex items-center gap-2">
        {isActive && (
          <button
            onClick={(e) => { e.stopPropagation(); setDocsOpen(true); }}
            className="p-2 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-all"
            title={`Manage documents for ${config.companyName}`}
            data-testid={`button-documents-${config.id}`}
          >
            <FileText className="w-4 h-4" />
          </button>
        )}
        {onReresearch && (
          <button
            onClick={onReresearch}
            className="p-2 rounded-lg text-slate-400 hover:text-purple-600 hover:bg-purple-50 transition-all"
            title={`Re-research ${config.companyName}`}
            data-testid={`button-reresearch-${config.id}`}
            disabled={isReresearching}
          >
            {isReresearching ? <Loader2 className="w-4 h-4 animate-spin text-purple-500" /> : <RefreshCw className="w-4 h-4" />}
          </button>
        )}
        <button
          onClick={onDelete}
          className="p-2 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 transition-all"
          title={`Delete ${config.companyName}`}
          data-testid={`button-delete-${config.id}`}
        >
          {isDeleting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
        </button>
        {isSwitching ? (
          <Loader2 className="w-5 h-5 text-blue-500 animate-spin" />
        ) : (
          <button
            className={`flex items-center gap-2 px-4 py-2 rounded-lg font-medium text-sm transition-all ${
              isCurrentlyActive
                ? "bg-blue-50 text-blue-700 hover:bg-blue-100 group-hover:bg-blue-100"
                : isActive
                ? "bg-green-50 text-green-600 hover:bg-green-100 group-hover:bg-green-100"
                : "bg-blue-50 text-blue-600 hover:bg-blue-100 group-hover:bg-blue-100"
            }`}
            data-testid={`button-activate-${config.id}`}
          >
            {isCurrentlyActive ? (
              <>
                <ExternalLink className="w-4 h-4" />
                View Dashboard
              </>
            ) : isActive ? (
              <>
                <ExternalLink className="w-4 h-4" />
                Launch Demo
              </>
            ) : (
              <>
                {config.status === "needs-review" ? (
                  <>
                    <FileText className="w-4 h-4" />
                    Resume setup
                  </>
                ) : (
                  <>
                    <Rocket className="w-4 h-4" />
                    Continue setup
                  </>
                )}
              </>
            )}
          </button>
        )}
      </div>
      {docsOpen && (
        <DocumentsManagerModal
          configId={config.id}
          companyName={config.companyName}
          onClose={() => setDocsOpen(false)}
        />
      )}
    </div>
  );
}

function DocumentsManagerModal({ configId, companyName, onClose }: { configId: string; companyName: string; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [staged, setStaged] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState<string>("");
  const [result, setResult] = useState<{ totalFileCount?: number; groundedFacts?: any; reapplyResult?: any } | null>(null);
  const documentStatus = useQuery(documentAnalysisOptions(configId));
  const analysisData = documentStatus.data;
  const accessRequired = isDocumentAnalysisAccessError(documentStatus.error);
  const analysisJob = analysisData?.job || null;
  const analyzing = accessRequired || analysisJob?.status === "queued" || analysisJob?.status === "running";

  useEffect(() => {
    if (analysisJob?.status !== "completed" || !analysisJob.result) return;
    setResult(analysisJob.result);
    setProgress(analysisJob.result.reapplyResult?.reapplied ? "Dashboard updated with new grounded data." : "Files saved and grounding refreshed.");
    queryClient.invalidateQueries({ queryKey: ['/api/white-label/uploaded-files', configId] });
    queryClient.invalidateQueries({ queryKey: ['/api/white-label/configs'] });
  }, [analysisJob?.id, analysisJob?.status]);

  const { data: persistedData, isLoading } = useQuery<{ files: Array<{ id: string; filename: string; fileSize: number; pageCount: number | null; uploadedAt: string }> }>({
    queryKey: ['/api/white-label/uploaded-files', configId],
    queryFn: async () => {
      const r = await tenantFetch(`/api/white-label/uploaded-files/${configId}`);
      if (!r.ok) throw new Error('Failed to load files');
      return r.json();
    },
  });
  const persisted = persistedData?.files || [];

  const handleSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const fs = Array.from(e.target.files || []);
    setStaged(prev => [...prev, ...fs]);
    e.target.value = "";
  };

  const handleUpload = async () => {
    if (staged.length === 0 || analyzing || uploading || accessRequired) return;
    setUploading(true);
    setProgress(`Uploading ${staged.length} file(s)…`);
    setResult(null);
    try {
      setProgress("Saving documents…");
      const data = await uploadWhiteLabelDocuments(staged, configId);
      setStaged([]);
      setProgress("Documents saved. Analysis is queued and can continue in the background.");
      queryClient.setQueryData(["/api/white-label/document-analysis", configId], data);
      queryClient.invalidateQueries({ queryKey: ['/api/white-label/uploaded-files', configId] });
      queryClient.invalidateQueries({ queryKey: ['/api/white-label/configs'] });
    } catch (err: any) {
      setProgress(`Error: ${err.message}`);
    } finally {
    setUploading(false);
    }
  };

  const handleDelete = async (fileId: string) => {
    if (analyzing || !confirm("Delete this file? Grounding will be re-extracted from remaining files.")) return;
    setProgress("Deleting and re-extracting grounding…");
    const r = await tenantFetch(`/api/white-label/uploaded-files/${configId}/${fileId}`, { method: "DELETE" });
    if (r.ok) {
      queryClient.invalidateQueries({ queryKey: ['/api/white-label/uploaded-files', configId] });
      setProgress("File removed. Grounding refreshed from remaining documents.");
    } else {
      setProgress("Delete failed.");
    }
  };

  return (
    <div
      className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4"
      onClick={onClose}
      data-testid="modal-documents"
    >
      <div
        className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[85vh] overflow-hidden flex flex-col cursor-default"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between p-6 border-b border-slate-200">
          <div>
            <h2 className="text-xl font-bold text-slate-900">Documents</h2>
            <p className="text-sm text-slate-500 mt-0.5">{companyName}</p>
          </div>
          <button onClick={onClose} className="p-2 rounded-lg hover:bg-slate-100" data-testid="button-close-documents">
            <X className="w-5 h-5 text-slate-500" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 text-xs text-blue-900">
            Upload new annual reports, sustainability supplements, or strategic plans anytime. Each upload is appended and the grounding system re-extracts authoritative facts from <b>all</b> documents together.
          </div>

          <label className="block border-2 border-dashed border-slate-300 hover:border-blue-400 rounded-xl p-6 text-center cursor-pointer transition-colors bg-slate-50 hover:bg-blue-50/30">
            <Upload className="w-8 h-8 text-slate-400 mx-auto mb-2" />
            <p className="text-sm text-slate-700 font-medium">Drop PDFs or click to add more</p>
            <p className="text-xs text-slate-400 mt-0.5">Up to {DOCUMENT_MAX_FILES} PDFs, max {DOCUMENT_MAX_SIZE_MB} MB each</p>
            <input type="file" accept=".pdf" multiple disabled={uploading || analyzing} onChange={handleSelect} className="hidden" data-testid="input-add-documents" />
          </label>

          {staged.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-sm font-medium text-slate-700">Staged ({staged.length})</h3>
              {staged.map((f, i) => (
                <div key={i} className="flex items-center justify-between bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <FileText className="w-4 h-4 text-blue-500 flex-shrink-0" />
                    <span className="text-sm text-slate-900 truncate">{f.name}</span>
                    <span className="text-xs text-slate-400 flex-shrink-0">{(f.size / 1024 / 1024).toFixed(1)} MB</span>
                  </div>
                  <button onClick={() => setStaged(prev => prev.filter((_, idx) => idx !== i))} className="text-slate-400 hover:text-red-500" disabled={uploading}>
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ))}
              <button
                onClick={handleUpload}
                disabled={uploading || analyzing}
                className="w-full mt-2 bg-blue-600 text-white py-2.5 rounded-lg font-medium hover:bg-blue-700 disabled:opacity-50 flex items-center justify-center gap-2"
                data-testid="button-upload-additional"
              >
                {uploading ? <><Loader2 className="w-4 h-4 animate-spin" /> Processing…</> : <><Upload className="w-4 h-4" /> Upload & Re-ground</>}
              </button>
            </div>
          )}

          {progress && (
            <div className={`text-sm rounded-lg px-3 py-2 ${progress.startsWith("Error") ? "bg-red-50 text-red-700" : "bg-slate-50 text-slate-700"}`} data-testid="text-docs-progress">
              {progress}
            </div>
          )}

          <DocumentAnalysisRecovery error={documentStatus.error} reconnecting={documentStatus.isFetching} onReconnect={() => { void documentStatus.refetch(); }} />
          {analysisJob && !accessRequired && (
            <div className={`text-sm rounded-lg px-3 py-3 ${analysisJob.status === "failed" ? "bg-red-50 text-red-700" : "bg-blue-50 text-blue-800"}`} data-testid="text-document-analysis-modal">
              <div>{analysisJob.phase} — {analysisJob.progressPercent}%</div>
              {analysisJob.errorMessage && <div className="mt-1">{analysisJob.errorMessage}</div>}
              {analysisJob.status === "failed" && analysisJob.retryable && (
                <button
                  className="mt-2 px-3 py-1.5 bg-red-600 text-white rounded"
                  onClick={async () => {
                    try {
                      const data = await retryWhiteLabelDocumentAnalysis(configId);
                      queryClient.setQueryData(["/api/white-label/document-analysis", configId], data);
                    } catch (err: any) {
                      setProgress(`Error: ${err.message}`);
                    }
                  }}
                  data-testid="button-retry-document-analysis-modal"
                >
                  Retry analysis using saved documents
                </button>
              )}
            </div>
          )}

          {result?.groundedFacts && (
            <div className="bg-green-50 border border-green-200 rounded-lg p-3 text-xs text-green-900">
              <b>Grounding refreshed</b> from {result.totalFileCount} document(s):{" "}
              {result.groundedFacts.executives?.length || 0} executives,{" "}
              {result.groundedFacts.financialKpis?.length || 0} KPIs,{" "}
              {result.groundedFacts.policies?.length || 0} policies,{" "}
              {result.groundedFacts.climateMetrics?.length || 0} climate metrics,{" "}
              {result.groundedFacts.enterpriseRisks?.length || 0} enterprise risks.
              {result.reapplyResult?.reapplied && " Dashboard re-applied automatically."}
            </div>
          )}

          {(() => {
            const coverage = result?.groundedFacts?.coverage;
            const gaps: any[] = coverage?.gaps || [];
            const unscanned: any[] = coverage?.unscannedWindows || [];
            if (!gaps.length && !unscanned.length) return null;
            return (
              <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-900" data-testid="text-grounding-coverage-gaps">
                <b>Partial coverage.</b>{" "}
                {gaps.length > 0 && (
                  <>
                    {gaps.length} report section(s) could not be read
                    ({gaps.slice(0, 3).map(gap => `${gap.document} ${gap.window} – ${gap.group}`).join("; ")}
                    {gaps.length > 3 ? "; …" : ""}).{" "}
                  </>
                )}
                {unscanned.length > 0 && (
                  <>{unscanned.length} later part(s) of the documents were not scanned because of the analysis size limit.{" "}</>
                )}
                Facts from those parts are missing, not estimated.
              </div>
            );
          })()}

          <div className="space-y-2">
            <h3 className="text-sm font-medium text-slate-700 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-green-600" />
              Saved Documents ({persisted.length})
            </h3>
            {isLoading && <p className="text-sm text-slate-400">Loading…</p>}
            {!isLoading && persisted.length === 0 && (
              <p className="text-sm text-slate-400 italic">No documents uploaded yet for this client.</p>
            )}
            {persisted.map((f) => (
              <div key={f.id} className="flex items-center justify-between bg-green-50 border border-green-200 rounded-lg px-3 py-2" data-testid={`saved-doc-${f.id}`}>
                <div className="flex items-center gap-2 min-w-0">
                  <FileText className="w-4 h-4 text-green-600 flex-shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm text-slate-900 truncate">{f.filename}</p>
                    <p className="text-xs text-slate-500">{(f.fileSize / 1024 / 1024).toFixed(1)} MB · {new Date(f.uploadedAt).toLocaleDateString()}</p>
                  </div>
                </div>
                <button disabled={analyzing} onClick={() => handleDelete(f.id)} className="text-slate-400 hover:text-red-500 flex-shrink-0 disabled:opacity-40" data-testid={`button-delete-saved-${f.id}`}>
                  <X className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

interface CompanyCandidate {
  name: string;
  ticker?: string;
  exchange?: string;
  currency?: string;
  source: string;
}

function Step1CompanyInput({
  companyName, setCompanyName, logoPreview, onLogoUpload, onNext, onBack, isLoading, error,
  existingMatch, onSwitchToExisting, onDocuments,
}: {
  companyName: string;
  setCompanyName: (v: string) => void;
  logoPreview: string | null;
  onLogoUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onNext: (nameOverride?: string) => void;
  onDocuments: (name: string) => void;
  onBack: () => void;
  isLoading: boolean;
  error?: string;
  existingMatch?: { id: string; name: string; status: string } | null;
  onSwitchToExisting?: (configId: string) => void;
}) {
  const [searchQuery, setSearchQuery] = useState(companyName || "");
  const [candidates, setCandidates] = useState<CompanyCandidate[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [selectedCandidate, setSelectedCandidate] = useState<CompanyCandidate | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);
  const handleSearch = async () => {
    const q = searchQuery.trim();
    if (q.length < 2) return;
    setIsSearching(true);
    setSearchError(null);
    setCandidates([]);
    setSelectedCandidate(null);
    setHasSearched(false);
    setCompanyName("");
    try {
      const res = await tenantFetch("/api/white-label/search-company", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: q }),
      });
      if (!res.ok) {
        if (res.status === 401) throw new Error("The request was not authorized. Reload the page and try again.");
        if (res.status === 429) throw new Error("Too many searches — please wait a moment and try again.");
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || "Search failed");
      }
      const data = await res.json();
      const results = data.candidates || [];
      setCandidates(results);
      setHasSearched(true);
      if (results.length === 0) {
        setCompanyName("");
      }
    } catch (err: any) {
      setSearchError(err.message || "Search failed");
      setHasSearched(true);
    } finally {
      setIsSearching(false);
    }
  };

  const handleSelectCandidate = (c: CompanyCandidate) => {
    setSelectedCandidate(c);
    setCompanyName(c.name);
  };

  const handleProceedWithSearchName = () => {
    const name = searchQuery.trim();
    if (name) {
      setCompanyName(name);
      onNext(name);
    }
  };

  return (
    <motion.div
      key="step1"
      initial={{ opacity: 0, x: 50 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -50 }}
      className="max-w-2xl mx-auto"
    >
      <div className="bg-white border border-slate-200 rounded-2xl p-8 shadow-sm">
        <div className="text-center mb-8">
          <div className="w-16 h-16 rounded-2xl bg-blue-50 flex items-center justify-center mx-auto mb-4">
            <Building2 className="w-8 h-8 text-blue-500" />
          </div>
          <h2 className="text-2xl font-bold mb-2 text-slate-900" data-testid="text-step1-title">Find your company</h2>
          <p className="text-slate-500">Search for the company to make sure we research the right one</p>
        </div>

        <div className="space-y-6">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">Search Company Name</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="e.g. JPMorgan, Allianz, Tesla, Enterprise..."
                className="flex-1 px-4 py-3 bg-white border border-slate-300 rounded-xl text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                data-testid="input-company-search"
                onKeyDown={e => e.key === "Enter" && handleSearch()}
              />
              <button
                onClick={handleSearch}
                disabled={searchQuery.trim().length < 2 || isSearching}
                className="px-5 py-3 bg-blue-500 hover:bg-blue-600 disabled:opacity-50 disabled:cursor-not-allowed rounded-xl font-medium flex items-center gap-2 transition-colors text-white"
                data-testid="button-search-company"
              >
                {isSearching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                Search
              </button>
            </div>
          </div>

          {searchError && (
            <div className="flex items-start gap-2 text-amber-700 bg-amber-50 border border-amber-200 rounded-xl p-3">
              <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
              <span className="text-sm">{searchError}</span>
            </div>
          )}

          <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 space-y-3">
            <p className="text-sm text-slate-700">Have an annual report? Start with your documents. Company search and a stock ticker are optional.</p>
            <button
              onClick={() => onDocuments(searchQuery.trim())}
              disabled={isLoading || searchQuery.trim().length < 2}
              className="w-full py-3 px-4 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-semibold flex items-center justify-center gap-2 disabled:opacity-50"
              data-testid="button-upload-report-first"
            >
              {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
              Upload annual report
            </button>
            <p className="text-xs text-slate-500">Enter the company name above, then upload its PDF. No need to wait for web research.</p>
          </div>

          {hasSearched && candidates.length > 0 && (
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Select the right company ({candidates.length} found)
              </label>
              <div className="space-y-2 max-h-64 overflow-y-auto border border-slate-200 rounded-xl p-2">
                {candidates.map((c, i) => (
                  <button
                    key={`${c.name}-${c.ticker}-${i}`}
                    onClick={() => handleSelectCandidate(c)}
                    className={`w-full text-left px-4 py-3 rounded-lg transition-all flex items-center justify-between gap-3 ${
                      selectedCandidate?.name === c.name && selectedCandidate?.ticker === c.ticker
                        ? "bg-blue-50 border-2 border-blue-500 ring-2 ring-blue-500/20"
                        : "bg-slate-50 border border-slate-200 hover:bg-slate-100 hover:border-slate-300"
                    }`}
                    data-testid={`button-candidate-${i}`}
                  >
                    <div className="flex-1 min-w-0">
                      <div className="font-medium text-slate-900 truncate" data-testid={`text-candidate-name-${i}`}>{c.name}</div>
                      <div className="text-xs text-slate-500 flex items-center gap-2 mt-0.5">
                        {c.ticker && <span className="font-mono bg-slate-200 px-1.5 py-0.5 rounded text-slate-600">{c.ticker}</span>}
                        {c.exchange && <span>{c.exchange}</span>}
                        {c.currency && <span>{c.currency}</span>}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <span className={`text-xs px-2 py-0.5 rounded-full ${
                        c.source === "EDGAR" ? "bg-green-100 text-green-700" : c.source === "Perplexity" ? "bg-purple-100 text-purple-700" : "bg-blue-100 text-blue-700"
                      }`}>
                        {c.source}
                      </span>
                      {selectedCandidate?.name === c.name && selectedCandidate?.ticker === c.ticker && (
                        <CheckCircle2 className="w-5 h-5 text-blue-500" />
                      )}
                    </div>
                  </button>
                ))}
              </div>
              <p className="mt-2 text-xs text-slate-500 text-center">
                Don't see your company? Try a different search term (e.g., parent company name or ticker symbol).
              </p>
            </div>
          )}

          {searchQuery.trim().length >= 2 && (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-center">
              <p className="text-sm text-slate-600 mb-2">Prefer to start with web research?</p>
              <div className="border-t border-slate-200 pt-4">
                <p className="text-sm font-medium text-slate-700 mb-3">Or continue with this company name:</p>
                <button
                  onClick={handleProceedWithSearchName}
                  disabled={isLoading || !searchQuery.trim()}
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-blue-500 to-purple-600 hover:from-blue-600 hover:to-purple-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl font-medium transition-all"
                  data-testid="button-proceed-not-found"
                >
                  {isLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Brain className="w-4 h-4" />
                  )}
                  Research "{searchQuery.trim()}" with AI
                  <ArrowRight className="w-4 h-4" />
                </button>
                <p className="text-xs text-slate-400 mt-2">The AI will research using this name. You can also upload documents in the next step.</p>
              </div>
            </div>
          )}

          {companyName && (
            <div className="bg-blue-50 border border-blue-200 rounded-xl p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-blue-900">Ready to research: {companyName}</p>
                  {selectedCandidate?.ticker && (
                    <p className="text-xs text-blue-700 mt-0.5">
                      {selectedCandidate.ticker} · {selectedCandidate.exchange} · {selectedCandidate.source}
                    </p>
                  )}
                </div>
                <CheckCircle2 className="w-5 h-5 text-blue-500" />
              </div>
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              Corporate Logo <span className="text-slate-400">(optional)</span>
            </label>
            <div className="flex items-center gap-4">
              {logoPreview ? (
                <div className="w-20 h-20 rounded-xl bg-slate-50 p-2 flex items-center justify-center border border-slate-200">
                  <img src={logoPreview} alt="Logo preview" className="max-w-full max-h-full object-contain" data-testid="img-logo-preview" />
                </div>
              ) : (
                <div className="w-20 h-20 rounded-xl bg-slate-50 border-2 border-dashed border-slate-300 flex items-center justify-center">
                  <Building2 className="w-8 h-8 text-slate-400" />
                </div>
              )}
              <div>
                <label className="inline-flex items-center gap-2 px-4 py-2 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer transition-colors text-slate-700">
                  <Upload className="w-4 h-4" />
                  <span className="text-sm">Upload Logo</span>
                  <input type="file" accept="image/*" onChange={onLogoUpload} className="hidden" data-testid="input-logo-upload" />
                </label>
                <p className="text-xs text-slate-400 mt-1">PNG, SVG, or JPG. Must be corporate approved.</p>
              </div>
            </div>
          </div>

          {existingMatch && (
            <div className="flex items-start gap-3 bg-amber-50 border border-amber-200 rounded-xl p-4" data-testid="existing-match-banner">
              <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5 text-amber-600" />
              <div className="flex-1">
                <p className="text-sm font-medium text-amber-800">
                  "{existingMatch.name}" already has a dashboard
                </p>
                <p className="text-xs text-amber-600 mt-1">
                  This company was already researched. You can switch to its existing dashboard or delete it from the company list first.
                </p>
                <button
                  onClick={() => onSwitchToExisting?.(existingMatch.id)}
                  className="mt-2 px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white text-sm rounded-lg font-medium transition-colors"
                  data-testid="button-switch-existing"
                >
                  Go to {existingMatch.name} Dashboard
                </button>
              </div>
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2 text-red-700 bg-red-50 border border-red-200 rounded-xl p-3">
              <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
              <span className="text-sm">{error}</span>
            </div>
          )}

          <div className="flex gap-3">
            <button
              onClick={onBack}
              className="flex-1 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-medium flex items-center justify-center gap-2"
              data-testid="button-step1-back"
            >
              <ArrowLeft className="w-4 h-4" /> Back
            </button>
            <button
              onClick={() => onNext()}
              disabled={!selectedCandidate || isLoading}
              className="flex-[2] py-4 bg-gradient-to-r from-blue-500 to-purple-600 hover:from-blue-600 hover:to-purple-700 disabled:opacity-50 disabled:cursor-not-allowed rounded-xl font-semibold text-lg flex items-center justify-center gap-3 transition-all text-white"
              data-testid="button-start-research"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  AI is researching {companyName}...
                </>
              ) : (
                <>
                  <Brain className="w-5 h-5" />
                  Research with AI
                  <ArrowRight className="w-5 h-5" />
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      <div className="mt-6 bg-slate-50 border border-slate-200 rounded-xl p-6">
        <h3 className="text-sm font-semibold text-slate-700 mb-3 flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-purple-500" />
          What the AI will research
        </h3>
        <div className="grid grid-cols-2 gap-3 text-sm text-slate-500">
          {[
            { icon: BarChart3, text: "Annual reports & 10-K filings" },
            { icon: Users, text: "Organization structure & leadership" },
            { icon: Target, text: "Strategic plan & objectives" },
            { icon: Leaf, text: "Sustainability & ESG data" },
            { icon: Shield, text: "Risk profile & compliance" },
            { icon: Palette, text: "Brand colors & identity" },
            { icon: Briefcase, text: "Business divisions & segments" },
            { icon: Globe, text: "Market position & competitors" },
          ].map(({ icon: Icon, text }) => (
            <div key={text} className="flex items-center gap-2">
              <Icon className="w-4 h-4 text-slate-400" />
              {text}
            </div>
          ))}
        </div>
      </div>
    </motion.div>
  );
}

function Step2DocumentUpload({
  uploadedFiles, onUpload, onRemove, onNext, onBack, isUploading,
  researchPolling, researchProgress, researchPercent, researchFindings,
  quotaRetryAt, quotaCountdown, quotaCheckCount, configId, error, hasResearch,
  analysisJob, analysisActive, isRetrying, retryError, onRetry, recovery, accessRequired,
}: {
  uploadedFiles: File[];
  onUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onRemove: (i: number) => void;
  onNext: () => void;
  onBack: () => void;
  isUploading: boolean;
  error?: string;
  analysisJob?: PublicDocumentAnalysisJob | null;
  analysisActive: boolean;
  isRetrying: boolean;
  retryError?: string;
  onRetry: () => void;
  recovery?: React.ReactNode;
  accessRequired?: boolean;
  hasResearch: boolean;
  researchPolling?: boolean;
  researchProgress?: string | null;
  researchPercent?: number;
  researchFindings?: Array<{ category: string; label: string; value: string; icon: string; timestamp: number }>;
  quotaRetryAt?: string | null;
  quotaCountdown?: string;
  quotaCheckCount?: number;
  configId?: string;
}) {
  const queryClient = useQueryClient();
  const { data: persistedData } = useQuery<{ files: Array<{ id: string; filename: string; fileSize: number; pageCount: number | null; uploadedAt: string }> }>({
    queryKey: ['/api/white-label/uploaded-files', configId],
    queryFn: async () => {
      const r = await tenantFetch(`/api/white-label/uploaded-files/${configId}`);
      if (!r.ok) throw new Error('Failed to load files');
      return r.json();
    },
    enabled: !!configId,
  });
  const persistedFiles = persistedData?.files || [];

  const deleteFile = async (fileId: string) => {
    if (!configId) return;
    if (!confirm('Delete this file? Grounding will be re-extracted from remaining files.')) return;
    const r = await tenantFetch(`/api/white-label/uploaded-files/${configId}/${fileId}`, { method: 'DELETE' });
    if (r.ok) {
      queryClient.invalidateQueries({ queryKey: ['/api/white-label/uploaded-files', configId] });
    }
  };
  return (
    <motion.div
      key="step2"
      initial={{ opacity: 0, x: 50 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -50 }}
      className="max-w-2xl mx-auto"
    >
      <div className="bg-white border border-slate-200 rounded-2xl p-8 shadow-sm">
        <div className="text-center mb-8">
          <div className="w-16 h-16 rounded-2xl bg-green-50 flex items-center justify-center mx-auto mb-4">
            <Upload className="w-8 h-8 text-green-500" />
          </div>
          <h2 className="text-2xl font-bold mb-2 text-slate-900" data-testid="text-step2-title">Upload Annual Reports & Documents</h2>
          <p className="text-slate-500">Upload annual reports, 10-K filings, sustainability reports, or strategic plans to enhance AI analysis</p>
        </div>

        <div className="space-y-6">
          <label className="block border-2 border-dashed border-slate-300 hover:border-blue-400 rounded-xl p-8 text-center cursor-pointer transition-colors bg-slate-50 hover:bg-blue-50/30">
            <FileText className="w-12 h-12 text-slate-400 mx-auto mb-3" />
            <p className="text-blue-700 font-semibold">Click to choose your annual report PDF</p>
            <p className="text-sm text-slate-400 mt-1">Up to {DOCUMENT_MAX_FILES} PDFs, max {DOCUMENT_MAX_SIZE_MB} MB each</p>
            <input
              type="file"
              accept=".pdf"
              multiple
              disabled={isUploading || analysisActive}
              onChange={onUpload}
              className="hidden"
              data-testid="input-document-upload"
            />
          </label>

          {persistedFiles.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-sm font-medium text-slate-700 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-green-600" />
                Already Saved ({persistedFiles.length}) — used in grounding
              </h3>
              {persistedFiles.map((f) => (
                <div key={f.id} className="flex items-center justify-between bg-green-50 border border-green-200 rounded-lg px-4 py-3" data-testid={`persisted-file-${f.id}`}>
                  <div className="flex items-center gap-3">
                    <FileText className="w-5 h-5 text-green-600" />
                    <div>
                      <p className="text-sm text-slate-900">{f.filename}</p>
                      <p className="text-xs text-slate-500">{(f.fileSize / 1024 / 1024).toFixed(1)} MB · uploaded {new Date(f.uploadedAt).toLocaleDateString()}</p>
                    </div>
                  </div>
                  <button disabled={analysisActive} onClick={() => deleteFile(f.id)} className="text-slate-400 hover:text-red-500 disabled:opacity-40" data-testid={`button-delete-persisted-${f.id}`}>
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {uploadedFiles.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-sm font-medium text-slate-700">Staged for Upload ({uploadedFiles.length})</h3>
              {uploadedFiles.map((file, i) => (
                <div key={i} className="flex items-center justify-between bg-slate-50 border border-slate-200 rounded-lg px-4 py-3">
                  <div className="flex items-center gap-3">
                    <FileText className="w-5 h-5 text-blue-500" />
                    <div>
                      <p className="text-sm text-slate-900" data-testid={`text-file-name-${i}`}>{file.name}</p>
                      <p className="text-xs text-slate-400">{(file.size / 1024 / 1024).toFixed(1)} MB</p>
                    </div>
                  </div>
                  <button disabled={analysisActive} onClick={() => onRemove(i)} className="text-slate-400 hover:text-red-500 disabled:opacity-40" data-testid={`button-remove-file-${i}`}>
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {researchPolling && (
            <div className={`border rounded-xl p-6 ${quotaRetryAt ? "bg-gradient-to-r from-amber-50 to-orange-50 border-amber-300" : "bg-gradient-to-r from-blue-50 to-purple-50 border-blue-200"}`} data-testid="research-progress-panel">
              {quotaRetryAt ? (
                <>
                  <div className="flex items-center gap-3 mb-3">
                    <Clock className="w-5 h-5 text-amber-600" />
                    <h3 className="font-semibold text-amber-900">Research Paused — API Quota Limit</h3>
                  </div>
                  <p className="text-sm text-amber-700 mb-3" data-testid="text-research-progress">{researchProgress}</p>
                  <div className="bg-amber-100 border border-amber-200 rounded-lg p-4 mb-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-xs font-semibold text-amber-800 uppercase tracking-wider">Next Retry In</p>
                        <p className="text-2xl font-bold text-amber-900 tabular-nums" data-testid="text-quota-countdown">{quotaCountdown}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-xs text-amber-600">Check {quotaCheckCount}/60</p>
                        <p className="text-xs text-amber-500">Auto-resume when available</p>
                      </div>
                    </div>
                    <div className="w-full bg-amber-200 rounded-full h-1.5 mt-3">
                      <div
                        className="bg-amber-500 h-1.5 rounded-full transition-all duration-1000"
                        style={{ width: `${Math.max(2, ((new Date(quotaRetryAt).getTime() - Date.now()) / (5 * 60 * 1000)) * 100)}%` }}
                      />
                    </div>
                  </div>
                  <p className="text-xs text-amber-500">The research API has a usage limit. Research will automatically resume once the quota resets. You can leave this page open.</p>
                </>
              ) : (
                <>
                  <div className="flex items-center gap-3 mb-3">
                    <Loader2 className="w-5 h-5 text-blue-600 animate-spin" />
                    <h3 className="font-semibold text-blue-900">AI Research in Progress</h3>
                  </div>
                  <p className="text-sm text-blue-700 mb-3" data-testid="text-research-progress">{researchProgress}</p>
                  <div className="w-full bg-blue-100 rounded-full h-2.5 mb-1">
                    <div
                      className="bg-gradient-to-r from-blue-500 to-purple-600 h-2.5 rounded-full transition-all duration-500"
                      style={{ width: `${researchPercent || 0}%` }}
                      data-testid="progress-research-bar"
                    />
                  </div>
                  <p className="text-xs text-blue-500 mb-4">{researchPercent || 0}% complete — you can upload documents while research runs</p>
                </>
              )}

              {researchFindings && researchFindings.length > 0 && (
                <div className="space-y-3" data-testid="research-findings-panel">
                  {(() => {
                    const sources = researchFindings.filter(f => f.category === "source");
                    const extractions = researchFindings.filter(f => f.category === "extraction");
                    return (
                      <>
                        {sources.length > 0 && (
                          <div>
                            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Data Sources Checked</p>
                            <div className="grid grid-cols-1 gap-1.5">
                              {sources.map((f, i) => (
                                <div key={`s-${i}`} className="flex items-start gap-2 text-xs bg-white/60 rounded-lg px-3 py-2 border border-blue-100" data-testid={`finding-source-${i}`}>
                                  <span className="flex-shrink-0 text-base leading-none mt-0.5">{f.icon}</span>
                                  <div className="min-w-0">
                                    <span className="font-medium text-slate-800">{f.label}</span>
                                    <span className="text-slate-500 ml-1.5">{f.value}</span>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                        {extractions.length > 0 && (
                          <div>
                            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Key Findings</p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                              {extractions.map((f, i) => (
                                <div key={`e-${i}`} className="flex items-start gap-2 text-xs bg-white/60 rounded-lg px-3 py-2 border border-purple-100" data-testid={`finding-extraction-${i}`}>
                                  <span className="flex-shrink-0 text-base leading-none mt-0.5">{f.icon}</span>
                                  <div className="min-w-0">
                                    <span className="font-medium text-slate-800">{f.label}:</span>
                                    <span className="text-slate-600 ml-1">{f.value}</span>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </>
                    );
                  })()}
                </div>
              )}
            </div>
          )}

          {error && <p role="alert" className="p-3 rounded-lg bg-red-50 text-red-700">{error}</p>}
          {recovery}
          {analysisJob && (
            <div
              className={`border rounded-xl p-4 ${analysisJob.status === "failed" ? "bg-red-50 border-red-200" : analysisJob.status === "completed" ? "bg-green-50 border-green-200" : "bg-blue-50 border-blue-200"}`}
              data-testid="document-analysis-progress"
            >
              <div className="flex items-center gap-2 font-medium">
                {analysisActive && <Loader2 className="w-4 h-4 animate-spin text-blue-600" />}
                {analysisJob.status === "completed" && <CheckCircle2 className="w-4 h-4 text-green-600" />}
                {analysisJob.status === "failed" && <AlertCircle className="w-4 h-4 text-red-600" />}
                <span data-testid="text-document-analysis-phase">{analysisJob.phase || "Document analysis"}</span>
              </div>
              <div className="w-full bg-white/70 rounded-full h-2 mt-3">
                <div className="bg-blue-600 h-2 rounded-full transition-all" style={{ width: `${analysisJob.progressPercent}%` }} />
              </div>
              <p className="text-xs mt-1">{analysisJob.progressPercent}% complete</p>
              {analysisJob.errorMessage && <p role="alert" className="text-sm text-red-700 mt-2">{analysisJob.errorMessage}</p>}
              {analysisJob.status === "failed" && analysisJob.retryable && (
                <button
                  type="button"
                  onClick={onRetry}
                  disabled={isRetrying}
                  className="mt-3 px-3 py-2 rounded-lg bg-red-600 text-white disabled:opacity-50 flex items-center gap-2"
                  data-testid="button-retry-document-analysis"
                >
                  {isRetrying && <Loader2 className="w-4 h-4 animate-spin" />}
                  Retry analysis using saved documents
                </button>
              )}
              {retryError && <p role="alert" className="text-sm text-red-700 mt-2">{retryError}</p>}
            </div>
          )}
          {!hasResearch && !researchPolling && uploadedFiles.length === 0 && (
            <p className="text-sm text-slate-600">Choose a report above to build this company's research from its documents.</p>
          )}
          <div className="flex gap-3">
            <button onClick={onBack} disabled={researchPolling || isUploading} className="flex-1 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-medium flex items-center justify-center gap-2 disabled:opacity-50" data-testid="button-step2-back">
              <ArrowLeft className="w-4 h-4" /> Back
            </button>
            <button
              onClick={onNext}
              disabled={isUploading || analysisActive || researchPolling || (!hasResearch && uploadedFiles.length === 0)}
              className="flex-1 py-3 bg-gradient-to-r from-blue-500 to-purple-600 hover:from-blue-600 hover:to-purple-700 rounded-xl font-medium flex items-center justify-center gap-2 text-white disabled:opacity-50"
              data-testid="button-step2-next"
            >
              {isUploading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              {accessRequired ? "Access required — status checks paused" : isUploading ? "Saving report..." : analysisActive ? "Analysing saved documents..." : researchPolling ? "Research running — files can be selected above" : (uploadedFiles.length > 0 ? "Upload & Analyse Report" : "Continue to Review")}
              {!researchPolling && <ArrowRight className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>

      <div className="mt-6 bg-blue-50 border border-blue-200 rounded-xl p-4">
        <p className="text-sm text-blue-700 flex items-center gap-2">
          <HelpCircle className="w-4 h-4 flex-shrink-0" />
          Uploading documents improves accuracy. The AI will extract financial data, org charts, strategic priorities, and sustainability commitments.
        </p>
      </div>
    </motion.div>
  );
}

function Step3AIResearch({
  research, setResearch, userAnswers, setUserAnswers, onNext, onBack, hasDocuments, onUploadDocs,
}: {
  research: ResearchResult;
  setResearch: (r: ResearchResult) => void;
  userAnswers: Record<string, string>;
  setUserAnswers: (v: Record<string, string>) => void;
  onNext: () => void;
  onBack: () => void;
  hasDocuments: boolean;
  onUploadDocs: () => void;
}) {
  const [activeTab, setActiveTab] = useState<"overview" | "divisions" | "leadership" | "projects" | "sources" | "questions">("overview");

  return (
    <motion.div
      key="step3"
      initial={{ opacity: 0, x: 50 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -50 }}
      className="max-w-5xl mx-auto"
    >
      <div className="bg-white border border-slate-200 rounded-2xl p-8 shadow-sm">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h2 className="text-2xl font-bold flex items-center gap-3 text-slate-900" data-testid="text-step3-title">
              <Brain className="w-7 h-7 text-purple-500" />
              AI Research Results
            </h2>
            <p className="text-slate-500 mt-1">
              Review the AI findings below before proceeding
            </p>
          </div>
          {!hasDocuments && (
            <button onClick={onUploadDocs} className="flex items-center gap-2 px-4 py-2 bg-blue-50 text-blue-600 rounded-lg hover:bg-blue-100 transition-colors" data-testid="button-upload-docs-prompt">
              <Upload className="w-4 h-4" />
              Upload Documents for Better Results
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6 bg-gradient-to-r from-blue-50 to-purple-50 border border-blue-100 rounded-xl p-5" data-testid="summary-card">
          <div className="text-center">
            <p className="text-2xl font-bold text-slate-900">{research.companyName}</p>
            <p className="text-xs text-slate-500 mt-0.5">{research.industry}</p>
          </div>
          <div className="text-center">
            <p className="text-2xl font-bold text-green-600">{Math.round((research.confidence || 0.8) * 100)}%</p>
            <p className="text-xs text-slate-500 mt-0.5">Confidence Score</p>
          </div>
          <div className="text-center">
            <p className="text-2xl font-bold text-slate-900">{research.divisions?.length || 0} / {research.projects?.length || 0}</p>
            <p className="text-xs text-slate-500 mt-0.5">Divisions / Projects</p>
          </div>
          <div className="text-center">
            <div className="flex items-center justify-center gap-1.5 flex-wrap">
              {research.edgarData && <span className="px-2 py-0.5 bg-emerald-100 text-emerald-700 rounded text-xs font-medium" data-testid="badge-edgar-verified">SEC</span>}
              {research.fmpData && <span className="px-2 py-0.5 bg-violet-100 text-violet-700 rounded text-xs font-medium">FMP</span>}
              {research.researchMethod?.websiteScraped && <span className="px-2 py-0.5 bg-blue-100 text-blue-700 rounded text-xs font-medium">Web</span>}
              {!research.edgarData && !research.fmpData && <span className="px-2 py-0.5 bg-amber-100 text-amber-700 rounded text-xs font-medium">AI-estimated</span>}
            </div>
            <p className="text-xs text-slate-500 mt-1">Data Sources ({research.dataSources?.length || 0})</p>
          </div>
        </div>

        <div className="flex gap-2 mb-6 border-b border-slate-200 pb-3 flex-wrap">
          {(["overview", "divisions", "leadership", "projects", "sources", "questions"] as const).map(tab => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                activeTab === tab ? "bg-blue-500 text-white" : "text-slate-500 hover:text-slate-900 hover:bg-slate-100"
              }`}
              data-testid={`button-tab-${tab}`}
            >
              {tab === "overview" && "Company Overview"}
              {tab === "divisions" && `Divisions (${research.divisions?.length || 0})`}
              {tab === "leadership" && `Leadership Insights (${research.leadershipInsights?.length || 0})`}
              {tab === "projects" && `Projects (${research.projects?.length || 0})`}
              {tab === "sources" && (
                <span className="flex items-center gap-1.5">
                  Data Sources
                  {research.edgarData && <span className="w-2 h-2 rounded-full bg-emerald-500" />}
                </span>
              )}
              {tab === "questions" && `AI Questions (${research.questions?.length || 0})`}
            </button>
          ))}
        </div>

        <div className="min-h-[400px]">
          {activeTab === "overview" && (
            <div className="grid grid-cols-2 gap-6">
              <InfoCard label="Company" value={research.companyName} icon={Building2} />
              <InfoCard label="Industry" value={research.industry} icon={Globe} />
              <InfoCard label="CEO" value={research.ceo} icon={Users} />
              <InfoCard label="CFO" value={research.cfo} icon={Users} />
              <InfoCard label="Employees" value={formatFiniteNumber(research.employees)} icon={Users} />
              {companyIdentityFact(research.revenue) && <InfoCard label="Revenue" value={companyIdentityFact(research.revenue)} icon={BarChart3} />}
              {companyIdentityFact(research.headquarters) && <InfoCard label="Headquarters" value={companyIdentityFact(research.headquarters)} icon={Globe} />}
              <InfoCard label="Currency / Locale" value={`${research.currency} (${getCurrencySymbol(research.currency)}) / ${research.locale}`} icon={Globe} />
              
              <div className="col-span-2 bg-slate-50 border border-slate-200 rounded-xl p-4">
                <h4 className="text-sm font-medium text-slate-700 mb-3 flex items-center gap-2">
                  <Palette className="w-4 h-4" /> Brand Colors (Detected)
                </h4>
                <div className="flex gap-4">
                  {Object.entries(research.brandColors || {}).map(([key, color]) => (
                    <div key={key} className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-lg border border-slate-200" style={{ backgroundColor: color }} />
                      <div>
                        <p className="text-xs text-slate-500 capitalize">{key}</p>
                        <p className="text-sm font-mono text-slate-700">{color}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {research.strategicPlan && (
                <div className="col-span-2 bg-slate-50 border border-slate-200 rounded-xl p-4">
                  <h4 className="text-sm font-medium text-slate-700 mb-3 flex items-center gap-2">
                    <Target className="w-4 h-4" /> Strategic Plan: {research.strategicPlan.name}
                  </h4>
                  <p className="text-xs text-slate-500 mb-3">Period: {research.strategicPlan.period}</p>
                  <div className="grid grid-cols-2 gap-3">
                    {research.strategicPlan.pillars?.map((pillar, i) => (
                      <div key={i} className="bg-white border border-slate-200 rounded-lg p-3">
                        <p className="text-sm font-medium text-slate-900">{pillar.name}</p>
                        <p className="text-xs text-slate-500 mt-1">{pillar.description}</p>
                      </div>
                    ))}
                  </div>

                  <CEOPrioritiesEditor
                    priorities={research.strategicPlan.ceoPriorities || []}
                    onChange={(next) => setResearch({
                      ...research,
                      strategicPlan: { ...research.strategicPlan, ceoPriorities: next },
                    })}
                  />
                </div>
              )}

              {research.sustainabilityData && (
                <div className="col-span-2 bg-slate-50 border border-slate-200 rounded-xl p-4">
                  <h4 className="text-sm font-medium text-slate-700 mb-3 flex items-center gap-2">
                    <Leaf className="w-4 h-4 text-green-500" /> Sustainability & ESG
                  </h4>
                  {research.sustainabilityData.esgRating && (
                    <p className="text-sm text-slate-500 mb-2">ESG Rating: <span className="text-green-600 font-medium">{research.sustainabilityData.esgRating}</span></p>
                  )}
                  {research.sustainabilityData.carbonTargets && (
                    <div className="flex flex-wrap gap-2">
                      {research.sustainabilityData.carbonTargets.map((t, i) => (
                        <span key={i} className="px-2 py-1 bg-green-50 text-green-700 border border-green-200 rounded text-xs">{t}</span>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {activeTab === "divisions" && (
            <div className="space-y-4 max-h-[600px] overflow-y-auto pr-2">
              {research.divisions?.map((div, i) => (
                <div key={i} className="bg-slate-50 border border-slate-200 rounded-xl p-5">
                  <div className="flex items-start gap-4 mb-4">
                    <div className="w-4 h-4 rounded-full mt-1 flex-shrink-0" style={{ backgroundColor: div.color }} />
                    <div className="flex-1">
                      <div className="flex items-center justify-between">
                        <h4 className="font-semibold text-slate-900 text-lg" data-testid={`text-division-${i}`}>{div.name}</h4>
                        <div className="text-right">
                          {div.revenue && <span className="text-sm text-slate-900 font-medium">{div.revenue}</span>}
                          {div.yoyChange && <span className={`ml-2 text-xs ${div.yoyChange.startsWith('+') ? 'text-green-400' : 'text-red-400'}`}>{div.yoyChange}</span>}
                        </div>
                      </div>
                      {div.head && <p className="text-sm text-slate-500 mt-0.5">Head: {div.head}</p>}
                      <p className="text-xs text-slate-400 mt-1">{div.description}</p>
                    </div>
                  </div>

                  {div.kpis && div.kpis.length > 0 && (
                    <div className="mb-3">
                      <h5 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                        <BarChart3 className="w-3 h-3" /> KPIs ({div.kpis.length})
                      </h5>
                      <div className="grid grid-cols-2 lg:grid-cols-3 gap-2">
                        {div.kpis.map((kpi, ki) => (
                          <div key={ki} className="bg-white border border-slate-200 rounded-lg p-2.5">
                            <p className="text-xs text-slate-500 truncate">{kpi.name}</p>
                            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 mt-1">
                              {(kpi.priorValue || (kpi.value2025 ? kpi.value2024 : kpi.value2023)) && (
                                <span className="text-sm font-semibold text-slate-900">
                                  {kpi.priorPeriod ? `FY${kpi.priorPeriod}` : kpi.value2025 ? "FY2024" : "FY2023"}: {kpi.priorValue || (kpi.value2025 ? kpi.value2024 : kpi.value2023)}
                                </span>
                              )}
                              {(kpi.currentValue || kpi.value2025 || kpi.value2024) && (
                                <span className="text-xs font-semibold text-slate-700">
                                  {kpi.currentPeriod ? `FY${kpi.currentPeriod}` : kpi.value2025 ? "FY2025" : "FY2024"} actual: {kpi.currentValue || kpi.value2025 || kpi.value2024}
                                </span>
                              )}
                              {kpi.target2025 && <span className="text-xs text-blue-600">FY2025 target: {kpi.target2025}</span>}
                            </div>
                            <div className="flex flex-wrap items-center gap-2 mt-1">
                              {kpi.status && (
                                <span className={`text-xs px-1.5 py-0.5 rounded ${
                                  kpi.status === 'on-track' ? 'bg-green-100 text-green-700' :
                                  kpi.status === 'at-risk' ? 'bg-yellow-100 text-yellow-700' :
                                  'bg-red-100 text-red-700'
                                }`}>{kpi.status}</span>
                              )}
                              {kpi.unit && <span className="text-xs text-slate-500">{kpi.unit}</span>}
                              {kpi.source && <span className="basis-full text-[9px] leading-snug text-slate-500">{kpi.source}</span>}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {div.okrs && div.okrs.length > 0 && (
                    <div className="mb-3">
                      <h5 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                        <Target className="w-3 h-3" /> OKRs ({div.okrs.length})
                      </h5>
                      {div.okrs.map((okr, oi) => (
                        <div key={oi} className="bg-white border border-slate-200 rounded-lg p-3 mb-2">
                          <p className="text-sm font-medium text-slate-900">{okr.objective}</p>
                          <p className="text-xs text-slate-500 mt-1">Owner: {okr.owner}{okr.dueDate ? ` | Due: ${okr.dueDate}` : ''}</p>
                          {okr.sourceQuote && (
                            <p className="text-xs text-purple-600/80 italic mt-1.5 border-l-2 border-purple-300 pl-2">
                              "{okr.sourceQuote}"
                            </p>
                          )}
                          <ul className="mt-2 space-y-1">
                            {okr.keyResults?.map((kr, kri) => (
                              <li key={kri} className="text-xs text-slate-500 flex items-start gap-1.5">
                                <CheckCircle2 className="w-3 h-3 text-blue-500 mt-0.5 flex-shrink-0" />
                                {kr}
                              </li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>
                  )}

                  {div.risks && div.risks.length > 0 && (
                    <div>
                      <h5 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                        <Shield className="w-3 h-3" /> Risks ({div.risks.length})
                      </h5>
                      <div className="space-y-1.5">
                        {div.risks.map((risk, ri) => (
                          <div key={ri} className="flex items-start gap-2 bg-white border border-slate-200 rounded-lg p-2.5">
                            <span className={`text-xs px-1.5 py-0.5 rounded font-medium mt-0.5 ${
                              risk.level === 'high' ? 'bg-red-500/20 text-red-400' :
                              risk.level === 'medium' ? 'bg-yellow-500/20 text-yellow-400' :
                              'bg-green-500/20 text-green-400'
                            }`}>{risk.level}</span>
                            <div className="flex-1">
                              <p className="text-xs text-slate-800"><span className="text-slate-400">{risk.type}:</span> {risk.description}</p>
                              <p className="text-xs text-slate-400 mt-0.5">Mitigation: {risk.mitigation}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {activeTab === "leadership" && (
            <div className="space-y-4 max-h-[500px] overflow-y-auto pr-2">
              {research.leadershipInsights && research.leadershipInsights.length > 0 ? (
                <>
                  <p className="text-sm text-slate-500 mb-2">
                    Strategic insights extracted from leadership statements, earnings calls, and annual reports.
                    OKRs are inferred from the voice and priorities of each leader.
                  </p>
                  {research.leadershipInsights.map((insight, i) => (
                    <div key={i} className="bg-slate-50 border border-slate-200 rounded-xl p-5">
                      <div className="flex items-start gap-4">
                        <div className="w-10 h-10 rounded-full bg-purple-50 flex items-center justify-center flex-shrink-0">
                          <Users className="w-5 h-5 text-purple-500" />
                        </div>
                        <div className="flex-1">
                          <div className="flex items-center gap-2">
                            <h4 className="font-medium text-slate-900">{insight.leader}</h4>
                            <span className="text-xs px-2 py-0.5 bg-slate-100 text-slate-600 rounded">{insight.role}</span>
                          </div>
                          {insight.source && (
                            <p className="text-xs text-slate-500 mt-0.5">{insight.source}</p>
                          )}
                          <blockquote className="mt-3 text-sm text-slate-600 italic border-l-2 border-purple-300 pl-3 py-1">
                            "{insight.quote}"
                          </blockquote>
                          {insight.inferredOKR && (
                            <div className="mt-3 bg-blue-50 border border-blue-200 rounded-lg p-3">
                              <p className="text-xs text-blue-600 font-medium flex items-center gap-1.5">
                                <Target className="w-3 h-3" /> Inferred OKR
                              </p>
                              <p className="text-sm text-slate-600 mt-1">{insight.inferredOKR}</p>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </>
              ) : (
                <div className="text-center py-12">
                  <Users className="w-12 h-12 text-slate-300 mx-auto mb-3" />
                  <p className="text-slate-500">No leadership insights available yet.</p>
                  <p className="text-sm text-slate-400 mt-1">Upload annual reports or earnings presentations — the AI will extract CEO, CFO, and division leader statements and infer OKRs from their priorities.</p>
                </div>
              )}
            </div>
          )}

          {activeTab === "projects" && (
            <div className="space-y-3 max-h-[500px] overflow-y-auto pr-2">
              {research.projects?.map((proj, i) => (
                <div key={i} className="bg-slate-50 border border-slate-200 rounded-xl p-4">
                  <div className="flex items-start justify-between">
                    <div>
                      <h4 className="font-medium text-slate-900" data-testid={`text-project-${i}`}>{proj.name}</h4>
                      <p className="text-xs text-slate-500 mt-1">{proj.description?.substring(0, 120)}...</p>
                    </div>
                    <div className="flex gap-2">
                      <span className={`px-2 py-0.5 rounded text-xs font-medium ${
                        proj.status === "active" ? "bg-green-500/20 text-green-400" :
                        proj.status === "at-risk" ? "bg-yellow-500/20 text-yellow-400" :
                        proj.status === "delayed" ? "bg-red-500/20 text-red-400" :
                        "bg-blue-500/20 text-blue-400"
                      }`}>
                        {proj.status}
                      </span>
                      <span className={`px-2 py-0.5 rounded text-xs font-medium ${
                        proj.priority === "high" ? "bg-red-500/10 text-red-400" :
                        proj.priority === "critical" ? "bg-red-500/20 text-red-300" :
                        "bg-slate-500/20 text-slate-400"
                      }`}>
                        {proj.priority}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-4 mt-2 text-xs text-slate-500">
                    <span>Division: {proj.divisionId}</span>
                    <span>Budget: {getCurrencySymbol(research.currency)}{proj.budgetTotal}</span>
                    <span>Features: {proj.features?.length || 0}</span>
                    {proj.dependsOn?.length > 0 && (
                      <span className="text-amber-400">Dependencies: {proj.dependsOn.join(", ")}</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {activeTab === "sources" && (
            <div className="space-y-6">
              {research.edgarData && (
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-5">
                  <h4 className="font-semibold text-emerald-700 flex items-center gap-2 mb-4" data-testid="text-edgar-section">
                    <Shield className="w-5 h-5" />
                    SEC EDGAR — Official Filings
                  </h4>
                  <div className="grid grid-cols-2 gap-4 mb-4">
                    <div className="bg-white border border-emerald-100 rounded-lg p-3">
                      <p className="text-xs text-slate-500">CIK Number</p>
                      <p className="text-sm text-slate-900 font-mono">{research.edgarData.cik}</p>
                    </div>
                    {research.edgarData.ticker && (
                      <div className="bg-white border border-emerald-100 rounded-lg p-3">
                        <p className="text-xs text-slate-500">Ticker</p>
                        <p className="text-sm text-slate-900 font-mono">{research.edgarData.ticker}</p>
                      </div>
                    )}
                  </div>

                  <h5 className="text-sm font-medium text-slate-700 mb-2">SEC Filings Used</h5>
                  <div className="space-y-2 mb-4">
                    {research.edgarData.filings.map((f, i) => (
                      <div key={i} className="flex items-center justify-between bg-white border border-slate-100 rounded-lg px-4 py-2">
                        <div className="flex items-center gap-3">
                          <span className="px-2 py-0.5 bg-emerald-100 text-emerald-700 rounded text-xs font-mono font-medium">{f.form}</span>
                          <div>
                            <span className="text-sm text-slate-900">Filed {f.filedDate}</span>
                            <span className="text-xs text-slate-500 ml-2">Period ending {f.periodEnding}</span>
                          </div>
                        </div>
                        <a href={f.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-xs text-blue-400 hover:text-blue-300 transition-colors" data-testid={`link-filing-${i}`}>
                          View on SEC.gov <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    ))}
                  </div>

                  {research.edgarData.financials && (
                    <>
                      <h5 className="text-sm font-medium text-slate-700 mb-2">XBRL Financial Data (Verified)</h5>
                      <div className="grid grid-cols-2 gap-2">
                        {research.edgarData.financials.revenue && (
                          <div className="bg-white border border-slate-100 rounded-lg p-3">
                            <p className="text-xs text-slate-500">Revenue</p>
                            <p className="text-sm text-slate-900 font-medium">{formatEdgarValue(research.edgarData.financials.revenue.value, research.edgarData.financials.revenue.unit)}</p>
                            <p className="text-xs text-slate-400">{research.edgarData.financials.revenue.period}</p>
                          </div>
                        )}
                        {research.edgarData.financials.netIncome && (
                          <div className="bg-white border border-slate-100 rounded-lg p-3">
                            <p className="text-xs text-slate-500">Net Income</p>
                            <p className="text-sm text-slate-900 font-medium">{formatEdgarValue(research.edgarData.financials.netIncome.value, research.edgarData.financials.netIncome.unit)}</p>
                            <p className="text-xs text-slate-400">{research.edgarData.financials.netIncome.period}</p>
                          </div>
                        )}
                        {research.edgarData.financials.totalAssets && (
                          <div className="bg-white border border-slate-100 rounded-lg p-3">
                            <p className="text-xs text-slate-500">Total Assets</p>
                            <p className="text-sm text-slate-900 font-medium">{formatEdgarValue(research.edgarData.financials.totalAssets.value, research.edgarData.financials.totalAssets.unit)}</p>
                            <p className="text-xs text-slate-400">{research.edgarData.financials.totalAssets.period}</p>
                          </div>
                        )}
                        {research.edgarData.financials.cash && (
                          <div className="bg-white border border-slate-100 rounded-lg p-3">
                            <p className="text-xs text-slate-500">Cash & Equivalents</p>
                            <p className="text-sm text-slate-900 font-medium">{formatEdgarValue(research.edgarData.financials.cash.value, research.edgarData.financials.cash.unit)}</p>
                            <p className="text-xs text-slate-400">{research.edgarData.financials.cash.period}</p>
                          </div>
                        )}
                        {research.edgarData.financials.equity && (
                          <div className="bg-white border border-slate-100 rounded-lg p-3">
                            <p className="text-xs text-slate-500">Stockholders Equity</p>
                            <p className="text-sm text-slate-900 font-medium">{formatEdgarValue(research.edgarData.financials.equity.value, research.edgarData.financials.equity.unit)}</p>
                            <p className="text-xs text-slate-400">{research.edgarData.financials.equity.period}</p>
                          </div>
                        )}
                        {research.edgarData.financials.longTermDebt && (
                          <div className="bg-white border border-slate-100 rounded-lg p-3">
                            <p className="text-xs text-slate-500">Long-Term Debt</p>
                            <p className="text-sm text-slate-900 font-medium">{formatEdgarValue(research.edgarData.financials.longTermDebt.value, research.edgarData.financials.longTermDebt.unit)}</p>
                            <p className="text-xs text-slate-400">{research.edgarData.financials.longTermDebt.period}</p>
                          </div>
                        )}
                        {research.edgarData.financials.eps && (
                          <div className="bg-white border border-slate-100 rounded-lg p-3">
                            <p className="text-xs text-slate-500">EPS (Basic)</p>
                            <p className="text-sm text-slate-900 font-medium">{Number.isFinite(research.edgarData.financials.eps.value) ? `${getCurrencySymbol((research.edgarData.financials.eps.unit || "USD").split("/")[0])}${formatFiniteFixed(research.edgarData.financials.eps.value, 2)}` : "—"}</p>
                            <p className="text-xs text-slate-400">{research.edgarData.financials.eps.period}</p>
                          </div>
                        )}
                        {research.edgarData.financials.employees && (
                          <div className="bg-white border border-slate-100 rounded-lg p-3">
                            <p className="text-xs text-slate-500">Employees</p>
                            <p className="text-sm text-slate-900 font-medium">{formatFiniteNumber(research.edgarData.financials.employees)}</p>
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </div>
              )}

              {research.fmpData && (
                <div className="bg-violet-50 border border-violet-200 rounded-xl p-5">
                  <h4 className="font-semibold text-violet-700 flex items-center gap-2 mb-4" data-testid="text-fmp-section">
                    <TrendingUp className="w-5 h-5" />
                    Financial Modeling Prep — Market Intelligence
                  </h4>

                  {research.fmpData.esgScore != null && (
                    <>
                      <h5 className="text-sm font-medium text-slate-700 mb-2">ESG Risk Rating (Verified)</h5>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-4">
                        <div className="bg-white border border-violet-100 rounded-lg p-3 text-center">
                          <p className="text-xs text-slate-500">Overall ESG</p>
                          <p className="text-lg text-slate-900 font-bold">{research.fmpData.esgScore}</p>
                          <p className="text-[10px] text-violet-600">{research.fmpData.esgRiskRating}</p>
                        </div>
                        <div className="bg-white border border-violet-100 rounded-lg p-3 text-center">
                          <p className="text-xs text-slate-500">Environmental</p>
                          <p className="text-lg text-green-600 font-bold">{research.fmpData.environmentalScore}</p>
                        </div>
                        <div className="bg-white border border-violet-100 rounded-lg p-3 text-center">
                          <p className="text-xs text-slate-500">Social</p>
                          <p className="text-lg text-blue-600 font-bold">{research.fmpData.socialScore}</p>
                        </div>
                        <div className="bg-white border border-violet-100 rounded-lg p-3 text-center">
                          <p className="text-xs text-slate-500">Governance</p>
                          <p className="text-lg text-amber-600 font-bold">{research.fmpData.governanceScore}</p>
                        </div>
                      </div>
                      {research.fmpData.esgDate && (
                        <p className="text-xs text-slate-500 mb-4">Rating date: {research.fmpData.esgDate}</p>
                      )}
                    </>
                  )}

                  {research.fmpData.executives.length > 0 && (
                    <>
                      <h5 className="text-sm font-medium text-slate-700 mb-2">Key Executives (Verified)</h5>
                      <div className="space-y-1 max-h-64 overflow-y-auto">
                        {research.fmpData.executives.map((exec, i) => (
                          <div key={i} className="flex items-center justify-between bg-white border border-slate-100 rounded-lg px-4 py-2">
                            <div className="flex items-center gap-3">
                              <span className="px-2 py-0.5 bg-violet-100 text-violet-700 rounded text-xs font-medium">{(exec.title || "Executive").split(",")[0].split(" -")[0].substring(0, 30)}</span>
                              <span className="text-sm text-slate-900">{exec.name || "Unknown"}</span>
                            </div>
                            <div className="flex items-center gap-3 text-xs text-slate-500">
                              {exec.pay != null && exec.pay > 0 && (
                                <span>{Number.isFinite(exec.pay) ? `$${formatFiniteFixed(exec.pay / 1e6, 2)}M` : "—"}</span>
                              )}
                              {exec.gender && <span>{exec.gender}</span>}
                            </div>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              )}

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-5">
                <h4 className="font-semibold text-slate-700 flex items-center gap-2 mb-3">
                  <FileText className="w-5 h-5" />
                  All Data Sources
                </h4>
                <div className="space-y-2">
                  {research.dataSources?.map((source, i) => (
                    <div key={i} className="flex items-center gap-2 text-sm">
                      {source.includes("SEC EDGAR") || source.includes("SEC Filing") ? (
                        <span className="w-2 h-2 rounded-full bg-emerald-400 flex-shrink-0" />
                      ) : source.includes("FMP") ? (
                        <span className="w-2 h-2 rounded-full bg-violet-400 flex-shrink-0" />
                      ) : (
                        <span className="w-2 h-2 rounded-full bg-blue-400 flex-shrink-0" />
                      )}
                      <span className="text-slate-700">{source}</span>
                      {(source.includes("SEC EDGAR") || source.includes("SEC Filing")) && (
                        <span className="px-1.5 py-0.5 bg-emerald-100 text-emerald-700 rounded text-[10px] font-medium">VERIFIED</span>
                      )}
                      {source.includes("FMP") && (
                        <span className="px-1.5 py-0.5 bg-violet-100 text-violet-700 rounded text-[10px] font-medium">VERIFIED</span>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {!research.edgarData && !research.fmpData && (
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
                  <p className="text-sm text-amber-700 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 flex-shrink-0" />
                    No SEC EDGAR data was found for this company. Financial figures are AI-estimated from public sources.
                    This typically means the company is not publicly traded in the US, or files under a different name.
                  </p>
                </div>
              )}
            </div>
          )}

          {activeTab === "questions" && (
            <div className="space-y-4">
              <p className="text-sm text-slate-500 mb-4">
                The AI has some questions to improve the accuracy of your dashboard. Answering these is optional but recommended.
              </p>
              {research.questions?.map((q) => (
                <div key={q.id} className="bg-slate-50 border border-slate-200 rounded-xl p-4">
                  <div className="flex items-start gap-3">
                    <MessageSquare className="w-5 h-5 text-purple-500 flex-shrink-0 mt-0.5" />
                    <div className="flex-1">
                      <p className="text-sm font-medium text-slate-900">{q.question}</p>
                      <p className="text-xs text-slate-500 mt-1">{q.context}</p>
                      <span className="inline-block px-2 py-0.5 bg-slate-100 text-xs text-slate-500 rounded mt-2">{q.category}</span>
                      <textarea
                        value={userAnswers[q.id] || ""}
                        onChange={e => setUserAnswers({ ...userAnswers, [q.id]: e.target.value })}
                        placeholder="Your answer (optional)..."
                        className="w-full mt-3 px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-purple-500 resize-none"
                        rows={2}
                        data-testid={`input-answer-${q.id}`}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex gap-3 mt-8 pt-6 border-t border-slate-200">
          <button onClick={onBack} className="flex-1 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-medium flex items-center justify-center gap-2" data-testid="button-step3-back">
            <ArrowLeft className="w-4 h-4" /> Back
          </button>
          <button
            onClick={onNext}
            className="flex-[2] py-3 bg-gradient-to-r from-blue-500 to-purple-600 hover:from-blue-600 hover:to-purple-700 rounded-xl font-medium flex items-center justify-center gap-2 text-white"
            data-testid="button-step3-next"
          >
            Proceed to Review
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </motion.div>
  );
}

function Step4Review({
  research, logoPreview, userAnswers, onApprove, onBack,
}: {
  research: ResearchResult;
  logoPreview: string | null;
  userAnswers: Record<string, string>;
  onApprove: () => void;
  onBack: () => void;
}) {
  const answeredCount = Object.values(userAnswers).filter(v => v.trim()).length;

  return (
    <motion.div
      key="step4"
      initial={{ opacity: 0, x: 50 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -50 }}
      className="max-w-3xl mx-auto"
    >
      <div className="bg-white border border-slate-200 rounded-2xl p-8 shadow-sm">
        <div className="text-center mb-8">
          <div className="w-16 h-16 rounded-2xl bg-green-50 flex items-center justify-center mx-auto mb-4">
            <CheckCircle2 className="w-8 h-8 text-green-500" />
          </div>
          <h2 className="text-2xl font-bold mb-2 text-slate-900" data-testid="text-step4-title">Review & Approve</h2>
          <p className="text-slate-500">Confirm the following changes before applying to your dashboard</p>
        </div>

        <div className="space-y-4">
          <ReviewSection title="Company Identity" icon={Building2}>
            <div className="flex items-center gap-4">
              {logoPreview && (
                <div className="w-16 h-16 rounded-xl bg-slate-50 p-2 flex items-center justify-center border border-slate-200">
                  <img src={logoPreview} alt="Logo" className="max-w-full max-h-full object-contain" />
                </div>
              )}
              <div>
                <p className="text-slate-900 font-medium">{research.companyName}</p>
                <p className="text-sm text-slate-500">
                  {[research.industry, companyIdentityFact(research.headquarters)].filter(Boolean).join(" | ")}
                </p>
                <p className="text-sm text-slate-500">Currency: {getCurrencySymbol(research.currency)} ({research.currency}) | Locale: {research.locale}</p>
              </div>
            </div>
          </ReviewSection>

          <ReviewSection title="Brand Colors" icon={Palette}>
            <div className="flex gap-4">
              {Object.entries(research.brandColors || {}).map(([key, color]) => (
                <div key={key} className="flex items-center gap-2">
                  <div className="w-6 h-6 rounded border border-slate-200" style={{ backgroundColor: color }} />
                  <span className="text-sm text-slate-500 capitalize">{key}</span>
                </div>
              ))}
            </div>
          </ReviewSection>

          <ReviewSection title="Data Sources" icon={FileText}>
            <div className="space-y-2">
              {research.edgarData ? (
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  <span className="text-sm text-emerald-600 font-medium">SEC EDGAR Verified</span>
                  <span className="text-xs text-slate-500">CIK {research.edgarData.cik}{research.edgarData.ticker ? ` (${research.edgarData.ticker})` : ''}</span>
                  <span className="text-xs text-slate-500">| {research.edgarData.filings?.length || 0} filings sourced</span>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-blue-500" />
                  <span className="text-sm text-blue-600">AI-estimated (no SEC filings found)</span>
                </div>
              )}
              <p className="text-xs text-slate-500">{research.dataSources?.join(" | ")}</p>
            </div>
          </ReviewSection>

          <ReviewSection title="Data to be Created" icon={BarChart3}>
            <div className="grid grid-cols-3 gap-4">
              <StatBox label="Divisions" value={research.divisions?.length || 0} />
              <StatBox label="Projects" value={research.projects?.length || 0} />
              <StatBox
                label="KPIs"
                value={research.divisions?.reduce((sum, d) => sum + (d.kpis?.length || 0), 0) || 0}
              />
              <StatBox
                label="OKRs"
                value={research.divisions?.reduce((sum, d) => sum + (d.okrs?.length || 0), 0) || 0}
              />
              <StatBox
                label="Division Risks"
                value={research.divisions?.reduce((sum, d) => sum + (d.risks?.length || 0), 0) || 0}
              />
              <StatBox
                label="Features"
                value={research.projects?.reduce((sum, p) => sum + (p.features?.length || 0), 0) || 0}
              />
              <StatBox label="Strategic Pillars" value={research.strategicPlan?.pillars?.length || 0} />
              <StatBox
                label="Dependencies"
                value={research.projects?.reduce((sum, p) => sum + (p.dependsOn?.length || 0), 0) || 0}
              />
              <StatBox label="Questions Answered" value={`${answeredCount}/${research.questions?.length || 0}`} />
            </div>
          </ReviewSection>

          <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
            <div className="flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-amber-500 flex-shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-amber-800">This will replace all existing data</p>
                <p className="text-xs text-amber-600 mt-1">
                  All current projects, divisions, company data, and metrics will be replaced with the new {research.companyName} data.
                  The logo will be updated on all pages. Currency will switch to {getCurrencySymbol(research.currency)} ({research.currency}).
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="flex gap-3 mt-8 pt-6 border-t border-slate-200">
          <button onClick={onBack} className="flex-1 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-medium flex items-center justify-center gap-2" data-testid="button-step4-back">
            <ArrowLeft className="w-4 h-4" /> Back
          </button>
          <button
            onClick={onApprove}
            className="flex-[2] py-4 bg-gradient-to-r from-green-500 to-emerald-600 hover:from-green-600 hover:to-emerald-700 rounded-xl font-bold text-lg flex items-center justify-center gap-3 text-white"
            data-testid="button-approve-apply"
          >
            <Rocket className="w-5 h-5" />
            Approve & Build Dashboard
          </button>
        </div>
      </div>
    </motion.div>
  );
}

function Step5Apply({
  progress, status, isComplete, error, companyName, configId, onGoToDashboard,
}: {
  progress: number;
  status: string;
  isComplete: boolean;
  error?: string;
  companyName: string;
  configId?: string;
  onGoToDashboard: () => void;
}) {
  const queryClient = useQueryClient();
  const [audit, setAudit] = useState<any>(null);
  const [auditLoading, setAuditLoading] = useState(false);
  const [resolving, setResolving] = useState<string | null>(null);
  const [editValues, setEditValues] = useState<Record<string, string>>({});
  const [resolvedIds, setResolvedIds] = useState<Set<string>>(new Set());
  const [docUploading, setDocUploading] = useState(false);
  const [docUploadStatus, setDocUploadStatus] = useState<string | null>(null);
  const [auditRefreshKey, setAuditRefreshKey] = useState(0);
  const { data: step5Analysis } = useQuery({
    queryKey: ["/api/white-label/document-analysis", configId],
    queryFn: () => getWhiteLabelDocumentAnalysis(configId!),
    enabled: !!configId,
    refetchInterval: query => {
      const state = query.state.data?.job?.status;
      return state === "queued" || state === "running" ? 1500 : false;
    },
  });
  const step5Job = step5Analysis?.job;
  const step5Analyzing = step5Job?.status === "queued" || step5Job?.status === "running";

  useEffect(() => {
    if (step5Job?.status === "completed") {
      setDocUploading(false);
      setDocUploadStatus(step5Job.result?.reapplyResult?.reapplied
        ? "Documents analyzed and dashboard updated. Re-running quality check..."
        : "Documents analyzed and research data updated. Re-running quality check...");
      refreshAudit();
    } else if (step5Job?.status === "failed") {
      setDocUploading(false);
      setDocUploadStatus(`Analysis failed: ${step5Job.errorMessage || "Unknown error"}`);
    }
  }, [step5Job?.id, step5Job?.status]);

  function refreshAudit() {
    if (!configId) return;
    setAuditLoading(true);
    setResolvedIds(new Set());
    tenantFetch(`/api/white-label/audit/${configId}`)
      .then(r => {
        if (!r.ok) throw new Error("Failed to load audit");
        return r.json();
      })
      .then(data => setAudit(data))
      .catch(() => setAudit(null))
      .finally(() => setAuditLoading(false));
  }

  useEffect(() => {
    if (isComplete && configId) {
      refreshAudit();
    }
  }, [isComplete, configId]);

  async function handleDocUpload(files: FileList) {
    if (!configId || files.length === 0 || docUploading || step5Analyzing) return;
    setDocUploading(true);
    let accepted = false;
    setDocUploadStatus(`Uploading ${files.length} document${files.length > 1 ? "s" : ""}...`);
    try {
      setDocUploadStatus("Saving documents…");
      const data = await uploadWhiteLabelDocuments(Array.from(files), configId);
      accepted = true;
      queryClient.setQueryData(["/api/white-label/document-analysis", configId], data);
      setDocUploadStatus("Documents saved. Analysis continues in the background.");
    } catch (err: any) {
      setDocUploadStatus(`Upload failed: ${err.message}`);
      setTimeout(() => setDocUploadStatus(null), 5000);
    }
    if (!accepted) setDocUploading(false);
  }

  async function handleResolve(issue: any) {
    if (!configId) return;
    const val = editValues[issue.id];
    if (!val?.trim()) return;
    setResolving(issue.id);
    try {
      const res = await tenantFetch(`/api/white-label/audit/${configId}/resolve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ issueId: issue.id, newValue: val.trim(), entityId: issue.entityId }),
      });
      if (res.ok) {
        setResolvedIds(prev => new Set([...prev, issue.id]));
        setEditValues(prev => { const copy = {...prev}; delete copy[issue.id]; return copy; });
      }
    } catch {}
    setResolving(null);
  }

  const severityColors: Record<string, { bg: string; text: string; border: string; badge: string }> = {
    critical: { bg: "bg-red-50", text: "text-red-700", border: "border-red-200", badge: "bg-red-100 text-red-700" },
    warning: { bg: "bg-amber-50", text: "text-amber-700", border: "border-amber-200", badge: "bg-amber-100 text-amber-700" },
    info: { bg: "bg-blue-50", text: "text-blue-700", border: "border-blue-200", badge: "bg-blue-100 text-blue-700" },
  };

  return (
    <motion.div
      key="step5"
      initial={{ opacity: 0, x: 50 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -50 }}
      className="max-w-3xl mx-auto"
    >
      <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center shadow-sm">
        {error ? (
          <>
            <div className="w-16 h-16 rounded-full bg-red-50 flex items-center justify-center mx-auto mb-4">
              <AlertCircle className="w-8 h-8 text-red-500" />
            </div>
            <h2 className="text-2xl font-bold mb-2 text-slate-900">Something went wrong</h2>
            <p className="text-red-600 text-sm mb-4">{error}</p>
            <p className="text-xs text-slate-500">You can go back to review your settings, or try again. If the problem persists, try uploading documents directly instead of relying on automated research.</p>
          </>
        ) : isComplete ? (
          <>
            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ type: "spring", stiffness: 200, damping: 15 }}
              className="w-20 h-20 rounded-full bg-green-50 flex items-center justify-center mx-auto mb-6"
            >
              <CheckCircle2 className="w-10 h-10 text-green-500" />
            </motion.div>
            <h2 className="text-2xl font-bold mb-2 text-slate-900" data-testid="text-apply-complete">Dashboard Ready!</h2>
            <p className="text-slate-500 mb-4">
              Your {companyName} enterprise transformation dashboard has been built successfully.
            </p>

            {auditLoading && (
              <div className="flex items-center justify-center gap-2 text-slate-500 text-sm mb-4" data-testid="audit-loading">
                <RefreshCw className="w-4 h-4 animate-spin" />
                Running data quality audit...
              </div>
            )}

            {audit && audit.issues?.length > 0 && (
              <div className="mt-4 mb-6 text-left" data-testid="data-quality-panel">
                <div className={`rounded-xl border p-4 mb-4 ${audit.score >= 80 ? "bg-green-50 border-green-200" : audit.score >= 50 ? "bg-amber-50 border-amber-200" : "bg-red-50 border-red-200"}`}>
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="font-semibold text-slate-900 flex items-center gap-2">
                      <Shield className="w-5 h-5" />
                      Data Quality Score: {audit.score}%
                    </h3>
                    <span className="text-sm text-slate-500">{audit.passedChecks}/{audit.totalChecks} checks passed</span>
                  </div>
                  <div className="w-full bg-white/50 rounded-full h-2.5">
                    <div
                      className={`h-2.5 rounded-full ${audit.score >= 80 ? "bg-green-500" : audit.score >= 50 ? "bg-amber-500" : "bg-red-500"}`}
                      style={{ width: `${audit.score}%` }}
                    />
                  </div>
                </div>

                <p className="text-sm text-slate-600 mb-3">
                  {audit.issues.length - resolvedIds.size} item{audit.issues.length - resolvedIds.size !== 1 ? "s" : ""} need review. Fix the values below or go to the dashboard and update later.
                </p>

                <div className="space-y-2 max-h-[400px] overflow-y-auto">
                  {audit.issues.filter((i: any) => !resolvedIds.has(i.id)).map((issue: any) => {
                    const colors = severityColors[issue.severity] || severityColors.info;
                    return (
                      <div key={issue.id} className={`${colors.bg} ${colors.border} border rounded-lg p-3`} data-testid={`issue-${issue.id}`}>
                        <div className="flex items-start gap-2">
                          <div className="flex-1">
                            <div className="flex items-center gap-2 mb-1">
                              <span className={`px-2 py-0.5 rounded text-xs font-medium ${colors.badge}`}>
                                {issue.severity}
                              </span>
                              <span className="text-xs text-slate-500 capitalize">{issue.category}</span>
                            </div>
                            <p className={`text-sm font-medium ${colors.text}`}>{issue.description}</p>
                            <p className="text-xs text-slate-500 mt-1">
                              Current: <code className="bg-white/60 px-1 rounded">{issue.currentValue}</code>
                              {" · "}{issue.suggestedAction}
                            </p>
                            <div className="flex items-center gap-2 mt-2">
                              <input
                                type="text"
                                placeholder="Enter correct value..."
                                value={editValues[issue.id] || ""}
                                onChange={(e) => setEditValues(prev => ({ ...prev, [issue.id]: e.target.value }))}
                                className="flex-1 px-3 py-1.5 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                                data-testid={`input-fix-${issue.id}`}
                              />
                              <button
                                onClick={() => handleResolve(issue)}
                                disabled={!editValues[issue.id]?.trim() || resolving === issue.id}
                                className="px-3 py-1.5 text-sm bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white rounded-lg font-medium transition-colors"
                                data-testid={`button-fix-${issue.id}`}
                              >
                                {resolving === issue.id ? "Saving..." : "Fix"}
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {resolvedIds.size > 0 && (
                  <div className="flex items-center justify-between mt-3">
                    <p className="text-sm text-green-600 flex items-center gap-1">
                      <CheckCircle2 className="w-4 h-4" />
                      {resolvedIds.size} issue{resolvedIds.size !== 1 ? "s" : ""} resolved
                    </p>
                    <button
                      onClick={refreshAudit}
                      disabled={auditLoading}
                      className="text-xs px-3 py-1.5 rounded-lg bg-blue-50 text-blue-600 hover:bg-blue-100 font-medium flex items-center gap-1"
                      data-testid="button-recheck-quality"
                    >
                      <RefreshCw className={`w-3 h-3 ${auditLoading ? "animate-spin" : ""}`} />
                      Re-check Quality
                    </button>
                  </div>
                )}
              </div>
            )}

            {audit && audit.issues?.length === 0 && (
              <div className="bg-green-50 border border-green-200 rounded-xl p-4 mb-6 text-left" data-testid="audit-passed">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-green-600" />
                  <p className="text-sm font-medium text-green-700">All data quality checks passed ({audit.totalChecks} checks)</p>
                </div>
              </div>
            )}

            {audit && audit.issues?.length > 0 && (
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 mb-6 text-left" data-testid="doc-upload-panel">
                <div className="flex items-center gap-2 mb-2">
                  <Upload className="w-5 h-5 text-blue-600" />
                  <h4 className="font-semibold text-slate-800">Upload Documents to Fill Gaps</h4>
                </div>
                <p className="text-sm text-slate-500 mb-3">
                  Upload annual reports, 10-K filings, investor presentations, or other documents. The AI will extract data to fix the issues above and rebuild the dashboard automatically.
                </p>
                <div className="flex items-center gap-3">
                  <label
                    className={`flex items-center gap-2 px-4 py-2.5 rounded-lg cursor-pointer font-medium text-sm transition-all ${
                      docUploading
                        ? "bg-slate-200 text-slate-400 cursor-not-allowed"
                        : "bg-blue-600 hover:bg-blue-700 text-white"
                    }`}
                    data-testid="button-upload-docs-step5"
                  >
                    <FileText className="w-4 h-4" />
                    {docUploading ? "Processing..." : "Choose PDFs"}
                    <input
                      type="file"
                      accept=".pdf"
                      multiple
                      className="hidden"
                      disabled={docUploading}
                      onChange={(e) => {
                        if (e.target.files && e.target.files.length > 0) {
                          handleDocUpload(e.target.files);
                          e.target.value = "";
                        }
                      }}
                      data-testid="input-upload-docs-step5"
                    />
                  </label>
                  <span className="text-xs text-slate-400">Up to {DOCUMENT_MAX_FILES} PDFs, max {DOCUMENT_MAX_SIZE_MB} MB each</span>
                </div>
                {docUploadStatus && (
                  <div className={`mt-3 flex items-center gap-2 text-sm ${
                    docUploadStatus.startsWith("Upload failed") ? "text-red-600" : "text-blue-600"
                  }`}>
                    {!docUploadStatus.startsWith("Upload failed") && !docUploadStatus.includes("Re-running") && (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    )}
                    {docUploadStatus.includes("Re-running") && (
                      <CheckCircle2 className="w-3.5 h-3.5 text-green-600" />
                    )}
                    {docUploadStatus}
                  </div>
                )}
                {step5Job && (
                  <div className="mt-2 text-xs text-slate-600" data-testid="document-analysis-step5-status">
                    {step5Job.phase} — {step5Job.progressPercent}%
                    {step5Job.status === "failed" && step5Job.retryable && (
                      <button
                        className="ml-3 px-2 py-1 rounded bg-red-600 text-white"
                        onClick={async () => {
                          if (!configId || docUploading) return;
                          setDocUploading(true);
                          try {
                            const data = await retryWhiteLabelDocumentAnalysis(configId);
                            queryClient.setQueryData(["/api/white-label/document-analysis", configId], data);
                            setDocUploadStatus("Retry queued using the saved documents.");
                          } catch (err: any) {
                            setDocUploading(false);
                            setDocUploadStatus(`Upload failed: ${err.message}`);
                          }
                        }}
                        data-testid="button-retry-document-analysis-step5"
                      >
                        Retry analysis
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            <button
              onClick={onGoToDashboard}
              className="px-8 py-4 bg-gradient-to-r from-blue-500 to-purple-600 hover:from-blue-600 hover:to-purple-700 rounded-xl font-semibold text-lg flex items-center justify-center gap-3 mx-auto text-white"
              data-testid="button-go-to-dashboard"
            >
              <Rocket className="w-5 h-5" />
              Go to {companyName} Dashboard
            </button>
          </>
        ) : (
          <>
            <div className="w-16 h-16 rounded-full bg-blue-50 flex items-center justify-center mx-auto mb-6">
              <RefreshCw className="w-8 h-8 text-blue-500 animate-spin" />
            </div>
            <h2 className="text-2xl font-bold mb-2 text-slate-900">Building Your Dashboard</h2>
            <p className="text-lg text-blue-600 font-medium mb-2">Please wait — creating a new skinned version for {companyName}</p>
            <p className="text-slate-500 mb-8">{status}</p>
            
            <div className="w-full bg-slate-100 rounded-full h-3 mb-4">
              <motion.div
                className="h-3 rounded-full bg-gradient-to-r from-blue-500 to-purple-600"
                initial={{ width: 0 }}
                animate={{ width: `${progress}%` }}
                transition={{ duration: 0.5 }}
              />
            </div>
            <p className="text-sm text-slate-500">{progress}% complete</p>
          </>
        )}
      </div>
    </motion.div>
  );
}

function InfoCard({ label, value, icon: Icon }: { label: string; value?: string | number; icon: any }) {
  return (
    <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
      <div className="flex items-center gap-2 mb-1">
        <Icon className="w-4 h-4 text-slate-400" />
        <span className="text-xs text-slate-500">{label}</span>
      </div>
      <p className="text-slate-900 font-medium" data-testid={`text-info-${label.toLowerCase().replace(/\s/g, "-")}`}>
        {value || "N/A"}
      </p>
    </div>
  );
}

function ReviewSection({ title, icon: Icon, children }: { title: string; icon: any; children: React.ReactNode }) {
  return (
    <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
      <h4 className="text-sm font-medium text-slate-700 mb-3 flex items-center gap-2">
        <Icon className="w-4 h-4" /> {title}
      </h4>
      {children}
    </div>
  );
}

function StatBox({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="bg-white border border-slate-200 rounded-lg p-3 text-center">
      <p className="text-2xl font-bold text-slate-900">{value}</p>
      <p className="text-xs text-slate-500 mt-1">{label}</p>
    </div>
  );
}

function CEOPrioritiesEditor({
  priorities,
  onChange,
}: {
  priorities: string[];
  onChange: (next: string[]) => void;
}) {
  const update = (i: number, value: string) => {
    const next = priorities.slice();
    next[i] = value;
    onChange(next);
  };
  const remove = (i: number) => {
    const next = priorities.slice();
    next.splice(i, 1);
    onChange(next);
  };
  const move = (i: number, delta: number) => {
    const j = i + delta;
    if (j < 0 || j >= priorities.length) return;
    const next = priorities.slice();
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };
  const add = () => onChange([...priorities, ""]);

  return (
    <div className="mt-4 pt-4 border-t border-slate-200" data-testid="ceo-priorities-editor">
      <div className="flex items-center justify-between mb-2">
        <h5 className="text-xs font-semibold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
          <Target className="w-3 h-3" /> CEO Priorities ({priorities.length})
        </h5>
        <button
          type="button"
          onClick={add}
          className="flex items-center gap-1 px-2 py-1 text-xs bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-md font-medium"
          data-testid="button-add-ceo-priority"
        >
          <Plus className="w-3 h-3" /> Add priority
        </button>
      </div>
      {priorities.length === 0 ? (
        <p className="text-xs italic text-slate-500" data-testid="text-ceo-priorities-empty">
          No CEO priorities yet — add the strategic agenda items the CEO is publicly committed to.
        </p>
      ) : (
        <ul className="space-y-1.5">
          {priorities.map((p, i) => (
            <li key={i} className="flex items-center gap-2" data-testid={`row-ceo-priority-${i}`}>
              <span className="w-6 text-xs font-semibold text-slate-500 text-right">{i + 1}.</span>
              <input
                type="text"
                value={p}
                onChange={(e) => update(i, e.target.value)}
                placeholder="e.g. Digital Transformation"
                className="flex-1 px-2.5 py-1.5 bg-white border border-slate-200 rounded-md text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-500"
                data-testid={`input-ceo-priority-${i}`}
              />
              <button
                type="button"
                onClick={() => move(i, -1)}
                disabled={i === 0}
                className="px-1.5 py-1 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded disabled:opacity-30 disabled:cursor-not-allowed"
                aria-label="Move up"
                data-testid={`button-ceo-priority-up-${i}`}
              >
                <ArrowLeft className="w-3 h-3 rotate-90" />
              </button>
              <button
                type="button"
                onClick={() => move(i, 1)}
                disabled={i === priorities.length - 1}
                className="px-1.5 py-1 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded disabled:opacity-30 disabled:cursor-not-allowed"
                aria-label="Move down"
                data-testid={`button-ceo-priority-down-${i}`}
              >
                <ArrowRight className="w-3 h-3 rotate-90" />
              </button>
              <button
                type="button"
                onClick={() => remove(i)}
                className="px-1.5 py-1 text-red-500 hover:text-red-700 hover:bg-red-50 rounded"
                aria-label="Remove priority"
                data-testid={`button-ceo-priority-remove-${i}`}
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="text-[10px] text-slate-400 mt-2">
        Persisted to <code className="font-mono">strategic_plan.ceoPriorities</code>. Surfaces on the Transformation Hub
        CEO Priorities widget once you apply this configuration.
      </p>
    </div>
  );
}

function formatEdgarValue(value: number, unit?: string): string {
  if (!Number.isFinite(value)) return "—";
  const currencyUnit = (unit || "USD").split("/")[0];
  const sym = getCurrencySymbol(currencyUnit);
  const abs = Math.abs(value);
  if (abs >= 1e12) return `${sym}${(value / 1e12).toFixed(1)}T`;
  if (abs >= 1e9) return `${sym}${(value / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${sym}${(value / 1e6).toFixed(0)}M`;
  if (abs >= 1e3) return `${sym}${(value / 1e3).toFixed(0)}K`;
  return `${sym}${value}`;
}

function getCurrencySymbol(currency?: string): string {
  const symbols: Record<string, string> = {
    USD: "$", EUR: "\u20AC", GBP: "\u00A3", JPY: "\u00A5", CNY: "\u00A5",
    CHF: "CHF", CAD: "CA$", AUD: "A$", INR: "\u20B9", KRW: "\u20A9",
    BRL: "R$", MXN: "MX$", SEK: "kr", NOK: "kr", DKK: "kr",
    PLN: "z\u0142", CZK: "K\u010D", HUF: "Ft", TRY: "\u20BA", ZAR: "R",
    SGD: "S$", HKD: "HK$", TWD: "NT$", THB: "\u0E3F", IDR: "Rp",
    MYR: "RM", PHP: "\u20B1", VND: "\u20AB", AED: "AED", SAR: "SAR",
    ILS: "\u20AA", RUB: "\u20BD", NZD: "NZ$", CLP: "CL$", COP: "CO$",
    ARS: "AR$", PEN: "S/ ", EGP: "E\u00A3", NGN: "\u20A6",
  };
  return symbols[(currency || "USD").toUpperCase()] || currency || "$";
}
