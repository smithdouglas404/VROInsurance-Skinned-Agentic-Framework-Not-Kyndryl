import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AlertTriangle, TrendingUp, Brain, Send, Bell, Mail, MessageSquare, ChevronDown, ChevronUp, CheckCircle2, Zap } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import type { AIAlert } from "@/hooks/useCompanyData";

const severityConfig: Record<string, { bg: string; border: string; iconBg: string; iconColor: string; badge: string; label: string }> = {
  critical: { bg: "bg-red-50", border: "border-l-red-500", iconBg: "bg-red-100", iconColor: "text-red-600", badge: "bg-red-100 text-red-700", label: "Critical" },
  high: { bg: "bg-red-50", border: "border-l-red-500", iconBg: "bg-red-100", iconColor: "text-red-600", badge: "bg-red-100 text-red-700", label: "High" },
  warning: { bg: "bg-amber-50", border: "border-l-amber-500", iconBg: "bg-amber-100", iconColor: "text-amber-600", badge: "bg-amber-100 text-amber-700", label: "Warning" },
  medium: { bg: "bg-amber-50", border: "border-l-amber-500", iconBg: "bg-amber-100", iconColor: "text-amber-600", badge: "bg-amber-100 text-amber-700", label: "Medium" },
  low: { bg: "bg-blue-50", border: "border-l-blue-500", iconBg: "bg-blue-100", iconColor: "text-blue-600", badge: "bg-blue-100 text-blue-700", label: "Low" },
  info: { bg: "bg-blue-50", border: "border-l-blue-500", iconBg: "bg-blue-100", iconColor: "text-blue-600", badge: "bg-blue-100 text-blue-700", label: "Info" },
  success: { bg: "bg-green-50", border: "border-l-green-500", iconBg: "bg-green-100", iconColor: "text-green-600", badge: "bg-green-100 text-green-700", label: "Success" },
};

const channelIcons = {
  email: Mail,
  teams: MessageSquare,
  sms: Send,
};

interface AIAgentRecommendationProps {
  alert: AIAlert;
  accentColor?: string;
  defaultOpen?: boolean;
  onAction?: (alertId: string, actionLabel: string) => void;
  onNotify?: (alertId: string, recipient: string, channel: string) => boolean | void | Promise<boolean | void>;
}

export function AIAgentRecommendation({ alert, accentColor = "#1E40AF", defaultOpen = false, onAction, onNotify }: AIAgentRecommendationProps) {
  const [open, setOpen] = useState(defaultOpen);
  const [routingOpen, setRoutingOpen] = useState(false);
  const [sentNotifications, setSentNotifications] = useState<Set<string>>(new Set());
  const [sendingNotifications, setSendingNotifications] = useState<Set<string>>(new Set());
  const [notificationErrors, setNotificationErrors] = useState<Record<string, string>>({});
  const config = severityConfig[alert.severity] || severityConfig.info;

  const handleNotify = async (label: string, recipient: string, channel: string) => {
    if (!onNotify) return;
    const key = `${alert.id}-${recipient}-${channel}`;
    if (sendingNotifications.has(key) || sentNotifications.has(key)) return;
    setSendingNotifications(prev => new Set(prev).add(key));
    try {
      const result = await onNotify(alert.id, recipient, channel);
      if (result !== false) {
        setSentNotifications(prev => new Set(prev).add(key));
        setNotificationErrors(prev => {
          const next = { ...prev };
          delete next[key];
          return next;
        });
      } else {
        setNotificationErrors(prev => ({ ...prev, [key]: "Notification was not sent." }));
      }
    } catch (error) {
      setNotificationErrors(prev => ({
        ...prev,
        [key]: error instanceof Error ? error.message : "Notification was not sent.",
      }));
    } finally {
      setSendingNotifications(prev => {
        const next = new Set(prev);
        next.delete(key);
        return next;
      });
    }
  };

  const isSent = (recipient: string, channel: string) => sentNotifications.has(`${alert.id}-${recipient}-${channel}`);

  const sev = alert.severity as string;
  const SeverityIcon = sev === "success" ? TrendingUp : sev === "info" || sev === "low" ? Brain : AlertTriangle;

  return (
    <Card className={`border-l-4 ${config.border} overflow-hidden transition-shadow ${open ? 'shadow-md' : 'shadow-sm hover:shadow-md'}`} data-testid={`agent-rec-${alert.id}`}>
      <CardContent className="p-0">
        <button
          type="button"
          className={`w-full text-left px-5 py-3.5 ${config.bg} cursor-pointer transition-colors`}
          onClick={() => setOpen(!open)}
          data-testid={`agent-rec-toggle-${alert.id}`}
          aria-expanded={open}
          aria-label={`${open ? 'Collapse' : 'Expand'} recommendation: ${alert.title}`}
        >
          <div className="flex items-center gap-3">
            <div className={`p-1.5 rounded-full ${config.iconBg} shrink-0`} aria-label={`Severity: ${config.label}`}>
              <SeverityIcon className={`h-4 w-4 ${config.iconColor}`} />
            </div>
            <div className="flex-1 min-w-0 flex items-center gap-2 flex-wrap">
              <h3 className="font-semibold text-gray-900 text-sm" data-testid={`agent-rec-title-${alert.id}`}>{alert.title}</h3>
              <Badge className={`text-[10px] px-1.5 py-0 ${config.badge} border-0`} aria-label={`Alert type: ${alert.type}`}>{alert.type}</Badge>
              <Badge variant="outline" className="text-[10px] px-1.5 py-0" aria-label={`Confidence: ${alert.confidence}%`}>{alert.confidence}%</Badge>
            </div>
            <div className="shrink-0 text-gray-400">
              {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </div>
          </div>
        </button>

        <AnimatePresence initial={false}>
          {open && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2, ease: "easeInOut" }}
              className="overflow-hidden"
            >
              <div className="px-5 py-4 space-y-3 bg-white">
                <p className="text-sm text-gray-700 leading-relaxed">{alert.description}</p>

                <div className="p-3 bg-purple-50/60 rounded-lg border border-purple-100">
                  <div className="flex items-center gap-1.5 mb-1.5">
                    <TrendingUp className="h-3.5 w-3.5 text-purple-600" />
                    <span className="text-xs font-semibold text-purple-700 uppercase tracking-wide">Prediction</span>
                  </div>
                  <p className="text-sm text-gray-800 leading-relaxed" data-testid={`agent-rec-prediction-${alert.id}`}>{alert.prediction}</p>
                </div>

                <div className="p-3 bg-blue-50/60 rounded-lg border border-blue-100">
                  <div className="flex items-center gap-1.5 mb-1.5">
                    <Zap className="h-3.5 w-3.5 text-blue-600" />
                    <span className="text-xs font-semibold text-blue-700 uppercase tracking-wide">Recommendation</span>
                  </div>
                  <p className="text-sm text-gray-800 leading-relaxed">{alert.recommendation}</p>
                </div>

                <div className="flex items-center gap-3 text-xs text-gray-500">
                  <span>{alert.targetPersona}</span>
                  <span className="text-gray-300">|</span>
                  <span>{alert.source}</span>
                  <span className="text-gray-300">|</span>
                  <span>{alert.metric}: {alert.value}</span>
                </div>

                <div className="flex items-center gap-2 flex-wrap pt-1">
                  {alert.actions.map((action, i) => (
                    <Button
                      key={i}
                      size="sm"
                      variant={action.type === "primary" ? "default" : "outline"}
                      style={action.type === "primary" ? { backgroundColor: accentColor } : {}}
                      onClick={(e) => { e.stopPropagation(); onAction?.(alert.id, action.label); }}
                      data-testid={`agent-action-${alert.id}-${i}`}
                    >
                      {action.label}
                    </Button>
                  ))}

                  {alert.notifications.length > 0 && (
                    <div className="ml-auto">
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-xs text-gray-500 gap-1"
                        onClick={(e) => { e.stopPropagation(); setRoutingOpen(!routingOpen); }}
                        data-testid={`agent-notify-toggle-${alert.id}`}
                        aria-expanded={routingOpen}
                        aria-label={`${routingOpen ? 'Hide' : 'Show'} notification routing options`}
                      >
                        <Bell className="h-3.5 w-3.5" />
                        Route to ({alert.notifications.length})
                        {routingOpen ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                      </Button>
                    </div>
                  )}
                </div>

                <AnimatePresence>
                  {routingOpen && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.15 }}
                      className="overflow-hidden"
                    >
                      <div className="p-3 bg-gray-50 rounded-lg border border-gray-100 space-y-2">
                        <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">Route to Executive</p>
                        {alert.notifications.map((notif, i) => {
                          const ChannelIcon = channelIcons[notif.channel];
                          const sent = isSent(notif.recipient, notif.channel);
                          const sending = sendingNotifications.has(`${alert.id}-${notif.recipient}-${notif.channel}`);
                          return (
                            <div key={i} className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 text-sm text-gray-700">
                                <ChannelIcon className="h-3.5 w-3.5 text-gray-400" />
                                <span>{notif.recipient}</span>
                                <Badge variant="outline" className="text-[10px] px-1 py-0">{notif.channel}</Badge>
                              </div>
                              <Button
                                size="sm"
                                variant={sent ? "ghost" : "outline"}
                                className={`text-xs h-7 ${sent ? "text-green-600" : ""}`}
                                disabled={sent || sending || !onNotify}
                                onClick={(e) => { e.stopPropagation(); handleNotify(notif.label, notif.recipient, notif.channel); }}
                                data-testid={`agent-notify-${alert.id}-${i}`}
                              >
                                {sent ? (
                                  <>
                                    <CheckCircle2 className="h-3 w-3 mr-1" />
                                    Sent
                                  </>
                                ) : !onNotify ? (
                                  <>Unavailable</>
                                ) : sending ? (
                                  <>Sending…</>
                                ) : (
                                  <>
                                    <Send className="h-3 w-3 mr-1" />
                                    {notif.label}
                                  </>
                                )}
                              </Button>
                              {notificationErrors[`${alert.id}-${notif.recipient}-${notif.channel}`] && (
                                <p className="mt-1 text-right text-[11px] text-red-700" role="alert">
                                  {notificationErrors[`${alert.id}-${notif.recipient}-${notif.channel}`]}
                                </p>
                              )}
                            </div>
                          );
                        })}
                        {!onNotify && (
                          <p className="pt-1 text-xs text-amber-700" role="status">
                            Notification delivery is not configured here. Nothing was sent.
                          </p>
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </CardContent>
    </Card>
  );
}
