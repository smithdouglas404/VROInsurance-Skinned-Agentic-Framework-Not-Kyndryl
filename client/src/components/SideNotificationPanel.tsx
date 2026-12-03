import { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, AlertTriangle, AlertCircle, ChevronRight, ChevronLeft, Bell } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { useLocation } from 'wouter';
import { useFloatingPanels } from '@/contexts/FloatingPanelContext';
import { useCapabilities } from '@/hooks/use-capabilities';
import { tenantFetch } from '@/lib/queryClient';
import { formatFinitePercent } from '@/lib/formatters';

interface Notification {
  id: string;
  type: string;
  severity: 'critical' | 'high';
  title: string;
  description: string;
  projectName: string;
  agentSource: string;
  suggestedAction: string;
  impact: string;
  confidence: string;
}

export function SideNotificationPanel() {
  const { canEdit } = useCapabilities();
  const [location] = useLocation();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(new Set());
  const [isOpen, setIsOpenLocal] = useState(false);
  const [selectedNotification, setSelectedNotification] = useState<Notification | null>(null);
  const isHomePage = location === '/';
  const { chatOpen, notificationPanelOpen: notifOpenCtx, setNotificationPanelOpen } = useFloatingPanels();

  const setIsOpen = (open: boolean) => {
    setIsOpenLocal(open);
    setNotificationPanelOpen(open);
  };

  useEffect(() => {
    if (!notifOpenCtx && isOpen) {
      setIsOpenLocal(false);
    }
  }, [notifOpenCtx]);

  useEffect(() => {
    if (isHomePage) return;
    const fetchNotifications = async () => {
      try {
        const response = await tenantFetch('/api/interventions?status=pending');
        if (response.ok) {
          const data = await response.json();
          const list = data.interventions || [];
          
          const criticalHigh = list
            .filter((i: any) => 
              (i.severity === 'critical' || i.severity === 'high') && 
              !dismissedIds.has(i.id)
            )
            .slice(0, 7);
          
          setNotifications(criticalHigh);
        }
      } catch (error) {
        console.error('Failed to fetch notifications:', error);
      }
    };

    fetchNotifications();
    const interval = setInterval(fetchNotifications, 15000);
    return () => clearInterval(interval);
  }, [dismissedIds, isHomePage]);

  const handleDismiss = async (id: string) => {
    if (!canEdit) return;
    setDismissedIds(prev => { const next = new Set(Array.from(prev)); next.add(id); return next; });
    setNotifications(prev => prev.filter(n => n.id !== id));
    try {
      await tenantFetch('/api/interventions/dismiss', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ interventionId: id, userId: 'current-user' })
      });
    } catch (err) {
      console.error('Failed to persist dismiss:', err);
    }
  };

  const handleView = (notification: Notification) => {
    setSelectedNotification(notification);
  };

  const handleCloseDetail = () => {
    setSelectedNotification(null);
  };

  const handleAcknowledge = () => {
    if (selectedNotification) {
      handleDismiss(selectedNotification.id);
      setSelectedNotification(null);
    }
  };

  const panelRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);

  const handleClickOutside = useCallback((e: MouseEvent) => {
    const target = e.target as Node;
    if (
      panelRef.current &&
      !panelRef.current.contains(target) &&
      toggleRef.current &&
      !toggleRef.current.contains(target)
    ) {
      setIsOpen(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [isOpen, handleClickOutside]);

  useEffect(() => {
    if (notifications.length === 0 && isOpen) {
      setIsOpen(false);
    }
  }, [notifications.length]);

  if (isHomePage || notifications.length === 0) return null;

  const criticalCount = notifications.filter(n => n.severity === 'critical').length;

  const handleNotificationKeyDown = (e: React.KeyboardEvent, notification: Notification) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handleView(notification);
    }
  };

  return (
    <>
      {/* Flyout Toggle Button */}
      <button
        ref={toggleRef}
        onClick={() => setIsOpen(!isOpen)}
        className={`
          hidden md:block fixed right-0 top-24 z-40 md:z-50 p-2 rounded-l-lg shadow-lg transition-all
          ${criticalCount > 0 
            ? 'bg-red-500 hover:bg-red-600' 
            : 'bg-amber-500 hover:bg-amber-600'}
          ${chatOpen ? 'max-md:hidden' : ''}
        `}
        data-testid="notification-flyout-toggle"
        aria-label={`${isOpen ? 'Close' : 'Open'} notifications panel. ${notifications.length} alerts, ${criticalCount} critical.`}
        aria-expanded={isOpen}
      >
        <div className="flex items-center gap-1 text-white">
          {isOpen ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
          <Bell size={16} />
          <span className="text-xs font-bold">{notifications.length}</span>
        </div>
      </button>

      {/* Flyout Panel */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            ref={panelRef}
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: 'spring', damping: 25, stiffness: 200 }}
            className="fixed right-0 top-20 bottom-0 w-[calc(100vw-3rem)] max-w-80 bg-white shadow-2xl z-40 border-l border-gray-200 overflow-hidden"
            role="region"
            aria-label="Critical alerts panel"
          >
            <div className="p-3 border-b bg-gray-50 flex items-center justify-between">
              <h3 className="font-semibold text-gray-800 text-sm">Critical Alerts</h3>
              <button 
                onClick={() => setIsOpen(false)}
                className="text-gray-400 hover:text-gray-600"
                aria-label="Close notifications panel"
                data-testid="notification-panel-close"
              >
                <X size={18} />
              </button>
            </div>
            
            <div className="overflow-y-auto h-full pb-20">
              {notifications.map((notification) => (
                <div
                  key={notification.id}
                  className={`
                    p-3 border-b border-gray-100 cursor-pointer hover:brightness-95 transition-all
                    focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-blue-500
                    ${notification.severity === 'critical' 
                      ? 'bg-red-50' 
                      : 'bg-amber-50'}
                  `}
                  onClick={() => handleView(notification)}
                  onKeyDown={(e) => handleNotificationKeyDown(e, notification)}
                  tabIndex={0}
                  role="button"
                  aria-label={`${notification.severity} alert: ${notification.title}. ${notification.projectName}. Press Enter to view details.`}
                  data-testid={`flyout-notification-${notification.id}`}
                >
                  <div className="flex items-start gap-2">
                    <div className="shrink-0 mt-0.5">
                      {notification.severity === 'critical' ? (
                        <AlertCircle className="h-4 w-4 text-red-500" />
                      ) : (
                        <AlertTriangle className="h-4 w-4 text-amber-500" />
                      )}
                    </div>
                    
                    <div className="flex-1 min-w-0">
                      <span className={`text-xs font-semibold uppercase ${
                        notification.severity === 'critical' ? 'text-red-600' : 'text-amber-600'
                      }`}>
                        {notification.severity}
                      </span>
                      
                      <p className="text-sm font-medium text-gray-900 mt-0.5 line-clamp-2">
                        {notification.title}
                      </p>
                      
                      <p className="text-xs text-gray-500 mt-0.5">
                        {notification.projectName}
                      </p>
                      
                      <div className="flex items-center gap-2 mt-2">
                        <span className={`text-xs font-medium flex items-center gap-1 ${
                          notification.severity === 'critical' ? 'text-red-600' : 'text-amber-600'
                        }`}>
                          View Details <ChevronRight className="h-3 w-3" />
                        </span>
                        {canEdit && <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDismiss(notification.id);
                          }}
                          className="text-xs text-gray-400 hover:text-gray-600"
                          aria-label={`Dismiss alert: ${notification.title}`}
                        >
                          Dismiss
                        </button>}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Detail Modal */}
      <Dialog open={!!selectedNotification} onOpenChange={(open) => !open && handleCloseDetail()}>
        <DialogContent className="max-w-lg">
          {selectedNotification && (
            <>
              <DialogHeader>
                <div className="flex items-center gap-2 mb-2">
                  <Badge variant={selectedNotification.severity === 'critical' ? 'destructive' : 'default'}
                    className={selectedNotification.severity === 'critical' ? '' : 'bg-amber-500'}>
                    {selectedNotification.severity.toUpperCase()}
                  </Badge>
                  <span className="text-xs text-gray-500">{selectedNotification.agentSource}</span>
                </div>
                <DialogTitle>{selectedNotification.title}</DialogTitle>
                <DialogDescription className="text-sm text-gray-600">
                  {selectedNotification.projectName}
                </DialogDescription>
              </DialogHeader>
              
              <div className="space-y-4 mt-4">
                <div>
                  <h4 className="text-sm font-medium text-gray-700 mb-1">Description</h4>
                  <p className="text-sm text-gray-600">{selectedNotification.description}</p>
                </div>
                
                <div className="bg-blue-50 border border-blue-100 rounded-lg p-3">
                  <h4 className="text-sm font-medium text-blue-800 mb-1">Suggested Action</h4>
                  <p className="text-sm text-blue-700">{selectedNotification.suggestedAction}</p>
                </div>
                
                <div className="bg-purple-50 border border-purple-100 rounded-lg p-3">
                  <h4 className="text-sm font-medium text-purple-800 mb-1">Impact</h4>
                  <p className="text-sm text-purple-700">{selectedNotification.impact}</p>
                </div>
                
                <div className="flex items-center justify-between pt-2 border-t">
                  <span className="text-xs text-gray-500">
                    Confidence: {formatFinitePercent(parseFloat(selectedNotification.confidence || '0') * 100, 0)}
                  </span>
                  {canEdit && <button
                    onClick={handleAcknowledge}
                    className="px-4 py-2 bg-gray-900 text-white text-sm font-medium rounded-lg hover:bg-gray-800"
                  >
                    Acknowledge & Dismiss
                  </button>}
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
