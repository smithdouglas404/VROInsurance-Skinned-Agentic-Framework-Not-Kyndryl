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
  const [notificationPanelOpen, setNotificationPanelOpenRaw] = useState(false);
  const [chatOpen, setChatOpenRaw] = useState(false);

  const setNotificationPanelOpen = useCallback((open: boolean) => {
    setNotificationPanelOpenRaw(open);
    if (open) setChatOpenRaw(false);
  }, []);

  const setChatOpen = useCallback((open: boolean) => {
    setChatOpenRaw(open);
    if (open) setNotificationPanelOpenRaw(false);
  }, []);

  return (
    <FloatingPanelContext.Provider value={{
      notificationPanelOpen,
      chatOpen,
      setNotificationPanelOpen,
      setChatOpen,
    }}>
      {children}
    </FloatingPanelContext.Provider>
  );
}

export function useFloatingPanels() {
  return useContext(FloatingPanelContext);
}
