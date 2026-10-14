import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Router } from "wouter";
import { CompanyConfigProvider } from "@/lib/company-config-context";
import { SidebarProvider } from "@/hooks/useSidebar";
import { SimulationProvider } from "@/components/SimulationProvider";
import { SimulationProvider as EventSimulationProvider } from "@/contexts/SimulationContext";
import { CurrencyProvider } from "@/lib/currency-context";
import { WebSocketProvider } from "@/contexts/WebSocketContext";
import { PageContextProvider } from "@/contexts/PageContext";
import { TooltipProvider } from "@/components/ui/tooltip";
import { FloatingPanelProvider } from "@/contexts/FloatingPanelContext";
import MnaWorkspacePage from "@/pages/MnaWorkspacePage";
import "@/index.css";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: false, refetchOnWindowFocus: false },
    mutations: { retry: false },
  },
});

(window as any).__setMnaFinanceApprovalsForTest = (dealId: string, data: unknown) => {
  const queries = queryClient.getQueryCache().getAll().filter(({ queryKey }) =>
    Array.isArray(queryKey) && queryKey[0] === "/api/mna/deals" && queryKey.includes(dealId) && queryKey.at(-1) === "finance-approvals");
  queries.forEach(({ queryKey }) => queryClient.setQueryData(queryKey, data as any));
  return queries.length;
};

createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={queryClient}>
    <CompanyConfigProvider>
      <CurrencyProvider>
        <WebSocketProvider>
          <SimulationProvider>
            <EventSimulationProvider>
              <PageContextProvider>
                <SidebarProvider>
                  <TooltipProvider>
                    <FloatingPanelProvider>
                      <Router>
                        <MnaWorkspacePage />
                      </Router>
                    </FloatingPanelProvider>
                  </TooltipProvider>
                </SidebarProvider>
              </PageContextProvider>
            </EventSimulationProvider>
          </SimulationProvider>
        </WebSocketProvider>
      </CurrencyProvider>
    </CompanyConfigProvider>
  </QueryClientProvider>,
);
