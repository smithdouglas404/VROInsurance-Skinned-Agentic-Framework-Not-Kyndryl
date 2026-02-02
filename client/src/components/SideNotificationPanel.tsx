import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, AlertTriangle, AlertCircle, ChevronRight, ChevronLeft, Bell } from 'lucide-react';
import { useLocation } from 'wouter';

interface Notification {
  id: string;
  type: string;
  severity: 'critical' | 'high';
  title: string;
  projectName: string;
  agentSource: string;
}

export function SideNotificationPanel() {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [, setLocation] = useLocation();
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(new Set());
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    const fetchNotifications = async () => {
      try {
        const response = await fetch('/api/interventions?status=pending');
        if (response.ok) {
          const data = await response.json();
          const list = data.interventions || [];
          
          const criticalHigh = list
            .filter((i: any) => 
              (i.severity === 'critical' || i.severity === 'high') && 
              !dismissedIds.has(i.id)
            )
            .slice(0, 3);
          
          setNotifications(criticalHigh);
        }
      } catch (error) {
        console.error('Failed to fetch notifications:', error);
      }
    };

    fetchNotifications();
    const interval = setInterval(fetchNotifications, 15000);
    return () => clearInterval(interval);
  }, [dismissedIds]);

  const handleDismiss = (id: string) => {
    setDismissedIds(prev => new Set([...prev, id]));
    setNotifications(prev => prev.filter(n => n.id !== id));
  };

  const handleDrillIn = (notification: Notification) => {
    handleDismiss(notification.id);
    setIsOpen(false);
    const agentRoute = (notification.agentSource || '').toLowerCase();
    let destination = '/dashboard';
    
    if (agentRoute.includes('tmo')) {
      destination = '/dashboard/tmo';
    } else if (agentRoute.includes('finops')) {
      destination = '/dashboard/finops';
    } else if (agentRoute.includes('ocm')) {
      destination = '/dashboard/ocm';
    } else if (agentRoute.includes('planning')) {
      destination = '/dashboard/planning';
    } else if (agentRoute.includes('governance')) {
      destination = '/dashboard/governance';
    } else if (agentRoute.includes('okr')) {
      destination = '/dashboard/okr';
    } else if (agentRoute.includes('risk')) {
      destination = '/risk-center';
    } else if (agentRoute.includes('integrated')) {
      destination = '/agent-command-center';
    }
    
    // Force navigation
    window.location.href = destination;
  };

  if (notifications.length === 0) return null;

  const criticalCount = notifications.filter(n => n.severity === 'critical').length;

  return (
    <>
      {/* Flyout Toggle Button */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className={`
          fixed right-0 top-24 z-50 p-2 rounded-l-lg shadow-lg transition-all
          ${criticalCount > 0 
            ? 'bg-red-500 hover:bg-red-600' 
            : 'bg-amber-500 hover:bg-amber-600'}
        `}
        data-testid="notification-flyout-toggle"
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
            initial={{ x: 320 }}
            animate={{ x: 0 }}
            exit={{ x: 320 }}
            transition={{ type: 'spring', damping: 25, stiffness: 200 }}
            className="fixed right-0 top-20 bottom-0 w-80 bg-white shadow-2xl z-40 border-l border-gray-200 overflow-hidden"
          >
            <div className="p-3 border-b bg-gray-50 flex items-center justify-between">
              <h3 className="font-semibold text-gray-800 text-sm">Critical Alerts</h3>
              <button 
                onClick={() => setIsOpen(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <X size={18} />
              </button>
            </div>
            
            <div className="overflow-y-auto h-full pb-20">
              {notifications.map((notification) => (
                <div
                  key={notification.id}
                  className={`
                    p-3 border-b border-gray-100
                    ${notification.severity === 'critical' 
                      ? 'bg-red-50' 
                      : 'bg-amber-50'}
                  `}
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
                        <button
                          onClick={() => handleDrillIn(notification)}
                          className={`
                            text-xs font-medium flex items-center gap-1
                            ${notification.severity === 'critical' 
                              ? 'text-red-600 hover:text-red-800' 
                              : 'text-amber-600 hover:text-amber-800'}
                          `}
                          data-testid={`drill-in-${notification.id}`}
                        >
                          View <ChevronRight className="h-3 w-3" />
                        </button>
                        <button
                          onClick={() => handleDismiss(notification.id)}
                          className="text-xs text-gray-400 hover:text-gray-600"
                          data-testid={`dismiss-${notification.id}`}
                        >
                          Dismiss
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
