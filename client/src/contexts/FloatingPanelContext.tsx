import { createContext, useContext, useState, useCallback, type ReactNode } from 'react';

interface FloatingPanelState {
  notificationPanelOpen: boolean;
  chatOpen: boolean;
  setNotificationPanelOpen: (open: boolean) => void;
  setChatOpen: (open: boolean) => void;
}

const FloatingPanelContext = createContext<FloatingPanelState>({
  notificationPanelOpen: false,
  chatOpen: false,
  setNotificationPanelOpen: () => {},
  setChatOpen: () => {},
});

export function FloatingPanelProvider({ children }: { children: ReactNode }) {
  const [notificationPanelOpen, setNotificationPanelOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);

  return (
    <FloatingPanelContext.Provider value={{
      notificationPanelOpen,
      chatOpen,
      setNotificationPanelOpen: useCallback((open: boolean) => setNotificationPanelOpen(open), []),
      setChatOpen: useCallback((open: boolean) => setChatOpen(open), []),
    }}>
      {children}
    </FloatingPanelContext.Provider>
  );
}

export function useFloatingPanels() {
  return useContext(FloatingPanelContext);
}
