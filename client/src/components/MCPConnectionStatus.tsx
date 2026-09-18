import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Network, CheckCircle2, XCircle, RefreshCw, Server, ArrowLeftRight, Clock, Loader2 } from "lucide-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { tenantFetch } from "@/lib/queryClient";

interface MCPStatus {
  configured: boolean;
  connected: boolean;
  openProjectUrl: string | null;
  lastSync: string | null;
  projectCount: number;
  workPackageCount: number;
  syncHistory: Array<{
    timestamp: string;
    action: string;
    result: string;
    itemsSynced: number;
  }>;
  serverInfo: {
    name: string;
    version: string;
    protocol: string;
    tools: number;
  };
}

export function MCPConnectionStatus() {
  const [showConnect, setShowConnect] = useState(false);
  const [opUrl, setOpUrl] = useState("");
  const [opKey, setOpKey] = useState("");
  const queryClient = useQueryClient();

  const { data: status, isLoading } = useQuery<MCPStatus>({
    queryKey: ["/api/mcp/connection-status"],
    refetchInterval: 10000,
  });

  const connectMutation = useMutation({
    mutationFn: async () => {
      const res = await tenantFetch("/api/mcp/connect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ openProjectUrl: opUrl, apiKey: opKey }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Connection failed");
      }
      return res.json();
    },
    onSuccess: (data) => {
      toast.success(`Connected to OpenProject — ${data.projects?.length || 0} projects found`);
      queryClient.invalidateQueries({ queryKey: ["/api/mcp/connection-status"] });
      setShowConnect(false);
    },
    onError: (err: Error) => {
      toast.error(`Connection failed: ${err.message}`);
    },
  });

  const testToolMutation = useMutation({
    mutationFn: async () => {
      const res = await tenantFetch("/mcp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: "test-1",
          method: "tools/list",
        }),
      });
      return res.json();
    },
    onSuccess: (data) => {
      const tools = data.result?.tools?.length || 0;
      toast.success(`MCP Server responding — ${tools} tools available`);
    },
  });

  if (isLoading) {
    return (
      <Card className="border-purple-200 bg-purple-50/50">
        <CardContent className="p-4 flex items-center gap-2">
          <Loader2 className="h-4 w-4 animate-spin text-purple-500" />
          <span className="text-sm text-purple-700">Loading MCP status...</span>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="border-purple-200 bg-gradient-to-r from-purple-50/80 to-blue-50/50" data-testid="mcp-connection-status">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Network className="h-5 w-5 text-purple-600" />
            <CardTitle className="text-base">MCP Server — OpenProject Integration</CardTitle>
          </div>
          <div className="flex items-center gap-2">
            {status?.connected ? (
              <Badge className="bg-green-100 text-green-700 border-green-200">
                <CheckCircle2 className="h-3 w-3 mr-1" /> Connected
              </Badge>
            ) : status?.configured ? (
              <Badge className="bg-amber-100 text-amber-700 border-amber-200">
                <RefreshCw className="h-3 w-3 mr-1" /> Configured
              </Badge>
            ) : (
              <Badge className="bg-gray-100 text-gray-600 border-gray-200">
                <XCircle className="h-3 w-3 mr-1" /> Not Connected
              </Badge>
            )}
            <Badge variant="outline" className="text-xs">
              {status?.serverInfo?.protocol || "MCP 2024-11-05"}
            </Badge>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="bg-white rounded-lg p-3 border">
            <div className="flex items-center gap-1.5 mb-1">
              <Server className="h-3.5 w-3.5 text-purple-500" />
              <span className="text-xs text-gray-500">MCP Tools</span>
            </div>
            <span className="text-lg font-bold" data-testid="mcp-tools-count">{status?.serverInfo?.tools || 8}</span>
          </div>
          <div className="bg-white rounded-lg p-3 border">
            <div className="flex items-center gap-1.5 mb-1">
              <ArrowLeftRight className="h-3.5 w-3.5 text-blue-500" />
              <span className="text-xs text-gray-500">Projects</span>
            </div>
            <span className="text-lg font-bold" data-testid="mcp-project-count">{status?.projectCount || 0}</span>
          </div>
          <div className="bg-white rounded-lg p-3 border">
            <div className="flex items-center gap-1.5 mb-1">
              <RefreshCw className="h-3.5 w-3.5 text-green-500" />
              <span className="text-xs text-gray-500">Work Packages</span>
            </div>
            <span className="text-lg font-bold" data-testid="mcp-wp-count">{status?.workPackageCount || 0}</span>
          </div>
          <div className="bg-white rounded-lg p-3 border">
            <div className="flex items-center gap-1.5 mb-1">
              <Clock className="h-3.5 w-3.5 text-amber-500" />
              <span className="text-xs text-gray-500">Last Sync</span>
            </div>
            <span className="text-sm font-medium" data-testid="mcp-last-sync">
              {status?.lastSync ? new Date(status.lastSync).toLocaleTimeString() : "—"}
            </span>
          </div>
        </div>

        {status?.openProjectUrl && (
          <div className="text-xs text-gray-500 flex items-center gap-1">
            <Server className="h-3 w-3" />
            <span>Endpoint: {status.openProjectUrl}</span>
          </div>
        )}

        {status?.syncHistory && status.syncHistory.length > 0 && (
          <div className="space-y-1">
            <span className="text-xs font-medium text-gray-600">Recent Sync Activity</span>
            <div className="max-h-24 overflow-y-auto space-y-1">
              {status.syncHistory.slice(-3).reverse().map((entry, i) => (
                <div key={i} className="flex items-center gap-2 text-xs text-gray-500 bg-white/80 rounded px-2 py-1">
                  <CheckCircle2 className="h-3 w-3 text-green-500 flex-shrink-0" />
                  <span className="truncate">{entry.result}</span>
                  <span className="text-gray-400 flex-shrink-0">{new Date(entry.timestamp).toLocaleTimeString()}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="flex items-center gap-2 pt-1">
          <Button
            size="sm"
            variant="outline"
            onClick={() => testToolMutation.mutate()}
            disabled={testToolMutation.isPending}
            data-testid="mcp-test-btn"
          >
            {testToolMutation.isPending ? <Loader2 className="h-3 w-3 mr-1 animate-spin" /> : <RefreshCw className="h-3 w-3 mr-1" />}
            Test MCP Server
          </Button>
          <Button
            size="sm"
            variant={showConnect ? "secondary" : "default"}
            onClick={() => setShowConnect(!showConnect)}
            className={showConnect ? "" : "bg-purple-600 hover:bg-purple-700"}
            data-testid="mcp-connect-btn"
          >
            <Network className="h-3 w-3 mr-1" />
            {showConnect ? "Cancel" : "Connect OpenProject"}
          </Button>
        </div>

        {showConnect && (
          <div className="space-y-2 p-3 bg-white rounded-lg border border-purple-200">
            <Input
              placeholder="OpenProject URL (e.g., https://myorg.openproject.com)"
              value={opUrl}
              onChange={e => setOpUrl(e.target.value)}
              data-testid="mcp-url-input"
            />
            <Input
              type="password"
              placeholder="API Key"
              value={opKey}
              onChange={e => setOpKey(e.target.value)}
              data-testid="mcp-key-input"
            />
            <Button
              size="sm"
              onClick={() => connectMutation.mutate()}
              disabled={connectMutation.isPending || !opUrl || !opKey}
              className="bg-purple-600 hover:bg-purple-700"
              data-testid="mcp-submit-btn"
            >
              {connectMutation.isPending ? <Loader2 className="h-3 w-3 mr-1 animate-spin" /> : <CheckCircle2 className="h-3 w-3 mr-1" />}
              Connect & Test
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
