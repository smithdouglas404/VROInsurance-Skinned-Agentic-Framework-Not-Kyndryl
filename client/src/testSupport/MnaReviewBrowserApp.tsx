import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Router } from "wouter";
import { CompanyConfigProvider } from "@/lib/company-config-context";
import { SidebarProvider } from "@/hooks/useSidebar";
import MnaWorkspacePage from "@/pages/MnaWorkspacePage";
import "@/index.css";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: false, refetchOnWindowFocus: false },
    mutations: { retry: false },
  },
});

createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={queryClient}>
    <CompanyConfigProvider>
      <Router>
        <SidebarProvider>
          <MnaWorkspacePage />
        </SidebarProvider>
      </Router>
    </CompanyConfigProvider>
  </QueryClientProvider>,
);
