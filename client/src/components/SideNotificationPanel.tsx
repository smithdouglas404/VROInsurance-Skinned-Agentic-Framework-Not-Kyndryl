import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, AlertTriangle, AlertCircle, ChevronRight } from 'lucide-react';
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
    // Navigate to the agent dashboard based on the agent source
    const agentRoute = notification.agentSource.toLowerCase();
    if (agentRoute.includes('tmo')) {
      setLocation('/dashboard/tmo');
    } else if (agentRoute.includes('finops')) {
      setLocation('/dashboard/finops');
    } else if (agentRoute.includes('ocm')) {
      setLocation('/dashboard/ocm');
    } else if (agentRoute.includes('planning')) {
      setLocation('/dashboard/planning');
    } else if (agentRoute.includes('governance')) {
      setLocation('/dashboard/governance');
    } else if (agentRoute.includes('okr')) {
      setLocation('/dashboard/okr');
    } else {
      setLocation('/dashboard');
    }
  };

  if (notifications.length === 0) return null;

  return (
    <div className="fixed right-4 top-20 z-50 flex flex-col gap-2 w-80">
      <AnimatePresence>
        {notifications.map((notification) => (
          <motion.div
            key={notification.id}
            initial={{ opacity: 0, x: 100 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 100 }}
            transition={{ duration: 0.3 }}
            className={`
              rounded-lg shadow-lg border-l-4 p-3 bg-white
              ${notification.severity === 'critical' 
                ? 'border-l-red-500 bg-gradient-to-r from-red-50 to-white' 
                : 'border-l-amber-500 bg-gradient-to-r from-amber-50 to-white'}
            `}
            data-testid={`side-notification-${notification.id}`}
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
                <div className="flex items-center justify-between gap-2">
                  <span className={`text-xs font-semibold uppercase ${
                    notification.severity === 'critical' ? 'text-red-600' : 'text-amber-600'
                  }`}>
                    {notification.severity}
                  </span>
                  <button
                    onClick={() => handleDismiss(notification.id)}
                    className="text-gray-400 hover:text-gray-600 transition-colors"
                    data-testid={`dismiss-notification-${notification.id}`}
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                
                <p className="text-sm font-medium text-gray-900 mt-1 line-clamp-2">
                  {notification.title}
                </p>
                
                <p className="text-xs text-gray-500 mt-0.5">
                  {notification.projectName}
                </p>
                
                <button
                  onClick={() => handleDrillIn(notification)}
                  className={`
                    mt-2 text-xs font-medium flex items-center gap-1
                    ${notification.severity === 'critical' 
                      ? 'text-red-600 hover:text-red-800' 
                      : 'text-amber-600 hover:text-amber-800'}
                  `}
                  data-testid={`drill-in-${notification.id}`}
                >
                  View Details <ChevronRight className="h-3 w-3" />
                </button>
              </div>
            </div>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
