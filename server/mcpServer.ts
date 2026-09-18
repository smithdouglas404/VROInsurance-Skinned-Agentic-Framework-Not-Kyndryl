import { Express, Request, Response } from "express";
import { OpenProjectClient, OpenProjectConfig, OpenProjectWorkPackage, CreateWorkPackageInput } from "./openProjectClient";
import { storage } from "./storage";
import { requirePlatformAdmin } from "./roleMiddleware";

interface MCPToolDefinition {
  name: string;
  description: string;
  inputSchema: {
    type: "object";
    properties: Record<string, any>;
    required?: string[];
  };
}

interface MCPToolCallRequest {
  jsonrpc: "2.0";
  id: string | number;
  method: "tools/call";
  params: {
    name: string;
    arguments: Record<string, any>;
  };
}

interface MCPToolListRequest {
  jsonrpc: "2.0";
  id: string | number;
  method: "tools/list";
}

interface MCPInitializeRequest {
  jsonrpc: "2.0";
  id: string | number;
  method: "initialize";
  params?: {
    protocolVersion?: string;
    capabilities?: Record<string, any>;
    clientInfo?: { name: string; version: string };
  };
}

type MCPRequest = MCPToolCallRequest | MCPToolListRequest | MCPInitializeRequest | {
  jsonrpc: "2.0";
  id: string | number;
  method: string;
  params?: Record<string, any>;
};

interface MCPConnectionState {
  connected: boolean;
  lastSync: Date | null;
  openProjectUrl: string | null;
  projectCount: number;
  workPackageCount: number;
  syncHistory: Array<{
    timestamp: Date;
    action: string;
    result: string;
    itemsSynced: number;
  }>;
}

const connectionState: MCPConnectionState = {
  connected: false,
  lastSync: null,
  openProjectUrl: null,
  projectCount: 0,
  workPackageCount: 0,
  syncHistory: [],
};

function getOpenProjectClient(): OpenProjectClient | null {
  const baseUrl = process.env.OPENPROJECT_URL || process.env.OPENPROJECT_BASE_URL;
  const apiKey = process.env.OPENPROJECT_API_KEY;

  if (!baseUrl || !apiKey) return null;

  return new OpenProjectClient({ baseUrl, apiKey });
}

const MCP_TOOLS: MCPToolDefinition[] = [
  {
    name: "openproject_list_projects",
    description: "List all projects in the connected OpenProject instance. Returns project names, identifiers, statuses, and descriptions.",
    inputSchema: {
      type: "object",
      properties: {},
    },
  },
  {
    name: "openproject_get_work_packages",
    description: "Get all work packages (epics, features, stories, tasks) for a specific OpenProject project.",
    inputSchema: {
      type: "object",
      properties: {
        projectId: { type: "string", description: "The OpenProject project identifier (slug)" },
        type: { type: "string", description: "Filter by type: Epic, Feature, Task, User story", enum: ["Epic", "Feature", "Task", "User story"] },
      },
      required: ["projectId"],
    },
  },
  {
    name: "openproject_create_work_package",
    description: "Create a new work package (epic, feature, story, or task) in an OpenProject project.",
    inputSchema: {
      type: "object",
      properties: {
        projectId: { type: "string", description: "The OpenProject project identifier" },
        subject: { type: "string", description: "Title of the work package" },
        description: { type: "string", description: "Detailed description (Markdown supported)" },
        type: { type: "string", description: "Work package type", enum: ["Epic", "Feature", "Task", "User story"] },
        status: { type: "string", description: "Initial status" },
        priority: { type: "string", description: "Priority level" },
        startDate: { type: "string", description: "Start date (YYYY-MM-DD)" },
        dueDate: { type: "string", description: "Due date (YYYY-MM-DD)" },
      },
      required: ["projectId", "subject"],
    },
  },
  {
    name: "openproject_update_work_package",
    description: "Update an existing work package by its OpenProject ID. Supports partial updates.",
    inputSchema: {
      type: "object",
      properties: {
        workPackageId: { type: "number", description: "The OpenProject work package ID" },
        subject: { type: "string", description: "Updated title" },
        description: { type: "string", description: "Updated description" },
        status: { type: "string", description: "Updated status" },
        percentageDone: { type: "number", description: "Completion percentage (0-100)" },
      },
      required: ["workPackageId"],
    },
  },
  {
    name: "openproject_sync_to_dashboard",
    description: "Sync all work packages from an OpenProject project into the Enterprise dashboard database with SAFe ontology mapping (Epics, Features, Stories, Tasks).",
    inputSchema: {
      type: "object",
      properties: {
        projectId: { type: "string", description: "The OpenProject project identifier to sync" },
      },
      required: ["projectId"],
    },
  },
  {
    name: "openproject_push_changes",
    description: "Push local dashboard changes back to OpenProject. Updates work package status, progress, and descriptions.",
    inputSchema: {
      type: "object",
      properties: {
        projectId: { type: "string", description: "The OpenProject project identifier" },
        changes: {
          type: "array",
          description: "Array of changes to push",
          items: {
            type: "object",
            properties: {
              workPackageId: { type: "number" },
              field: { type: "string" },
              newValue: { type: "string" },
            },
          },
        },
      },
      required: ["projectId"],
    },
  },
  {
    name: "openproject_test_connection",
    description: "Test the connection to the OpenProject instance and verify API credentials.",
    inputSchema: {
      type: "object",
      properties: {},
    },
  },
  {
    name: "dashboard_get_safe_hierarchy",
    description: "Get the current SAFe hierarchy from the Enterprise dashboard database: Strategic Themes → Value Streams → ARTs → Epics → Features → Stories.",
    inputSchema: {
      type: "object",
      properties: {},
    },
  },
];

async function handleToolCall(name: string, args: Record<string, any>): Promise<{ content: Array<{ type: string; text: string }>; isError?: boolean }> {
  const client = getOpenProjectClient();

  switch (name) {
    case "openproject_test_connection": {
      if (!client) {
        return {
          content: [{ type: "text", text: JSON.stringify({ success: false, error: "OpenProject not configured. Set OPENPROJECT_URL and OPENPROJECT_API_KEY environment variables." }) }],
          isError: true,
        };
      }
      const result = await client.testConnection();
      if (result.success) {
        connectionState.connected = true;
        connectionState.openProjectUrl = process.env.OPENPROJECT_URL || null;
      }
      return { content: [{ type: "text", text: JSON.stringify(result) }] };
    }

    case "openproject_list_projects": {
      if (!client) {
        return { content: [{ type: "text", text: "OpenProject not configured." }], isError: true };
      }
      const projects = await client.getProjects();
      connectionState.projectCount = projects.length;
      return { content: [{ type: "text", text: JSON.stringify({ projects, count: projects.length }) }] };
    }

    case "openproject_get_work_packages": {
      if (!client) {
        return { content: [{ type: "text", text: "OpenProject not configured." }], isError: true };
      }
      let workPackages: OpenProjectWorkPackage[];
      if (args.type) {
        workPackages = await client.getWorkPackagesByType(args.projectId, args.type);
      } else {
        workPackages = await client.getWorkPackages(args.projectId);
      }
      connectionState.workPackageCount = workPackages.length;
      return { content: [{ type: "text", text: JSON.stringify({ workPackages, count: workPackages.length }) }] };
    }

    case "openproject_create_work_package": {
      if (!client) {
        return { content: [{ type: "text", text: "OpenProject not configured." }], isError: true };
      }
      const input: CreateWorkPackageInput = {
        subject: args.subject,
        description: args.description,
        type: args.type,
        status: args.status,
        priority: args.priority,
        startDate: args.startDate,
        dueDate: args.dueDate,
      };
      const wp = await client.createWorkPackage(args.projectId, input);
      connectionState.syncHistory.push({
        timestamp: new Date(),
        action: "create_work_package",
        result: `Created: ${wp.subject} (ID: ${wp.id})`,
        itemsSynced: 1,
      });
      return { content: [{ type: "text", text: JSON.stringify(wp) }] };
    }

    case "openproject_update_work_package": {
      if (!client) {
        return { content: [{ type: "text", text: "OpenProject not configured." }], isError: true };
      }
      const updateData: Partial<CreateWorkPackageInput> = {};
      if (args.subject) updateData.subject = args.subject;
      if (args.description) updateData.description = args.description;
      if (args.status) updateData.status = args.status;
      if (args.percentageDone !== undefined) updateData.percentageDone = args.percentageDone;

      const updated = await client.updateWorkPackage(args.workPackageId, updateData);
      connectionState.syncHistory.push({
        timestamp: new Date(),
        action: "update_work_package",
        result: `Updated: ${updated.subject} (ID: ${updated.id})`,
        itemsSynced: 1,
      });
      return { content: [{ type: "text", text: JSON.stringify(updated) }] };
    }

    case "openproject_sync_to_dashboard": {
      if (!client) {
        return { content: [{ type: "text", text: "OpenProject not configured." }], isError: true };
      }
      const syncResult = await client.syncFromOpenProject(args.projectId);
      connectionState.lastSync = new Date();
      const totalSynced = syncResult.counts.epics + syncResult.counts.features + syncResult.counts.stories + syncResult.counts.tasks;
      connectionState.syncHistory.push({
        timestamp: new Date(),
        action: "sync_from_openproject",
        result: `Synced ${totalSynced} items from project ${args.projectId}`,
        itemsSynced: totalSynced,
      });
      return { content: [{ type: "text", text: JSON.stringify(syncResult) }] };
    }

    case "openproject_push_changes": {
      if (!client) {
        return { content: [{ type: "text", text: "OpenProject not configured." }], isError: true };
      }
      const results: any[] = [];
      const changes = args.changes || [];
      for (const change of changes) {
        try {
          const updatePayload: any = {};
          updatePayload[change.field] = change.newValue;
          const updated = await client.updateWorkPackage(change.workPackageId, updatePayload);
          results.push({ workPackageId: change.workPackageId, success: true, subject: updated.subject });
        } catch (err: any) {
          results.push({ workPackageId: change.workPackageId, success: false, error: err.message });
        }
      }
      connectionState.syncHistory.push({
        timestamp: new Date(),
        action: "push_to_openproject",
        result: `Pushed ${results.filter(r => r.success).length}/${results.length} changes`,
        itemsSynced: results.filter(r => r.success).length,
      });
      return { content: [{ type: "text", text: JSON.stringify({ results, pushed: results.filter(r => r.success).length, failed: results.filter(r => !r.success).length }) }] };
    }

    case "dashboard_get_safe_hierarchy": {
      try {
        const [themes, streams, arts, epics] = await Promise.all([
          storage.getStrategicThemes(),
          storage.getValueStreams(),
          storage.getArts(),
          storage.getEpics(),
        ]);
        return {
          content: [{
            type: "text",
            text: JSON.stringify({
              strategicThemes: themes.length,
              valueStreams: streams.length,
              arts: arts.length,
              epics: epics.length,
              hierarchy: {
                themes: themes.map(t => ({ id: t.id, name: t.name })),
                valueStreams: streams.map(v => ({ id: v.id, name: v.name })),
                arts: arts.map(a => ({ id: a.id, name: a.name })),
                epics: epics.map(e => ({ id: e.id, name: e.name, status: e.status })),
              },
            }),
          }],
        };
      } catch {
        return { content: [{ type: "text", text: JSON.stringify({ strategicThemes: 0, valueStreams: 0, arts: 0, epics: 0, hierarchy: {} }) }] };
      }
    }

    default:
      return { content: [{ type: "text", text: `Unknown tool: ${name}` }], isError: true };
  }
}

export function registerMCPServer(app: Express): void {
  // Rehydrate connection state from the persisted adapter so a saved
  // OpenProject connection survives server restarts.
  storage.getMcpAdapters().then(adapters => {
    const saved = adapters.find(a => a.adapterType === 'openproject' && a.status === 'active');
    if (saved) {
      try {
        const cfg = JSON.parse(saved.configuration || '{}');
        if (cfg.baseUrl && cfg.apiKey) {
          connectionState.connected = true;
          connectionState.openProjectUrl = cfg.baseUrl;
        }
      } catch {}
    }
  }).catch(() => {});

  app.post("/mcp", requirePlatformAdmin(), async (req: Request, res: Response) => {
    const request = req.body as MCPRequest;

    if (!request.jsonrpc || request.jsonrpc !== "2.0") {
      res.status(400).json({
        jsonrpc: "2.0",
        id: request.id || null,
        error: { code: -32600, message: "Invalid JSON-RPC request" },
      });
      return;
    }

    try {
      switch (request.method) {
        case "initialize": {
          res.json({
            jsonrpc: "2.0",
            id: request.id,
            result: {
              protocolVersion: "2024-11-05",
              capabilities: {
                tools: { listChanged: false },
              },
              serverInfo: {
                name: "enterprise-openproject-mcp",
                version: "1.0.0",
                description: "Enterprise Transformation Dashboard MCP Server — OpenProject bidirectional sync with SAFe ontology mapping",
              },
            },
          });
          return;
        }

        case "tools/list": {
          res.json({
            jsonrpc: "2.0",
            id: request.id,
            result: { tools: MCP_TOOLS },
          });
          return;
        }

        case "tools/call": {
          const { name, arguments: args } = (request as MCPToolCallRequest).params;
          const tool = MCP_TOOLS.find(t => t.name === name);
          if (!tool) {
            res.json({
              jsonrpc: "2.0",
              id: request.id,
              error: { code: -32601, message: `Tool not found: ${name}` },
            });
            return;
          }

          const result = await handleToolCall(name, args || {});
          res.json({
            jsonrpc: "2.0",
            id: request.id,
            result,
          });
          return;
        }

        case "notifications/initialized": {
          res.json({ jsonrpc: "2.0", id: request.id, result: {} });
          return;
        }

        default: {
          res.json({
            jsonrpc: "2.0",
            id: request.id,
            error: { code: -32601, message: `Method not found: ${request.method}` },
          });
        }
      }
    } catch (error: any) {
      res.json({
        jsonrpc: "2.0",
        id: request.id,
        error: { code: -32603, message: error.message || "Internal error" },
      });
    }
  });

  app.get("/mcp", requirePlatformAdmin(), (_req: Request, res: Response) => {
    res.json({
      name: "enterprise-openproject-mcp",
      version: "1.0.0",
      protocol: "MCP (Model Context Protocol)",
      protocolVersion: "2024-11-05",
      description: "Enterprise Transformation Dashboard — OpenProject bidirectional sync with SAFe PPM-ART ontology mapping. Connects to OpenProject API for project data synchronization and stores all synced data in PostgreSQL.",
      transport: "HTTP JSON-RPC",
      endpoint: "/mcp",
      tools: MCP_TOOLS.map(t => ({ name: t.name, description: t.description })),
      connection: {
        configured: !!process.env.OPENPROJECT_URL && !!process.env.OPENPROJECT_API_KEY,
        openProjectUrl: process.env.OPENPROJECT_URL || null,
      },
      state: connectionState,
    });
  });

  app.get("/api/mcp/connection-status", (_req: Request, res: Response) => {
    const configured = !!process.env.OPENPROJECT_URL && !!process.env.OPENPROJECT_API_KEY;
    res.json({
      configured,
      connected: connectionState.connected,
      openProjectUrl: connectionState.openProjectUrl || process.env.OPENPROJECT_URL || null,
      lastSync: connectionState.lastSync,
      projectCount: connectionState.projectCount,
      workPackageCount: connectionState.workPackageCount,
      syncHistory: connectionState.syncHistory.slice(-10),
      serverInfo: {
        name: "enterprise-openproject-mcp",
        version: "1.0.0",
        protocol: "MCP 2024-11-05",
        tools: MCP_TOOLS.length,
      },
    });
  });

  app.post("/api/mcp/connect", requirePlatformAdmin(), async (req: Request, res: Response) => {
    const { openProjectUrl, apiKey } = req.body;

    if (!openProjectUrl || !apiKey) {
      res.status(400).json({ error: "openProjectUrl and apiKey are required" });
      return;
    }

    try {
      const client = new OpenProjectClient({ baseUrl: openProjectUrl, apiKey });
      const testResult = await client.testConnection();

      if (testResult.success) {
        connectionState.connected = true;
        connectionState.openProjectUrl = openProjectUrl;

        const projects = await client.getProjects();
        connectionState.projectCount = projects.length;

        // Persist the connection as an MCP adapter so it survives restarts
        // and powers the scheduled AI-review sync + project push features.
        try {
          const adapters = await storage.getMcpAdapters();
          const existing = adapters.find(a => a.adapterType === 'openproject');
          let existingProjectId = '';
          if (existing) {
            try { existingProjectId = JSON.parse(existing.configuration || '{}').projectId || ''; } catch {}
          }
          const projectId = existingProjectId || (projects.length === 1 ? String(projects[0].identifier || projects[0].id) : '');
          const configuration = JSON.stringify({ baseUrl: openProjectUrl, apiKey, projectId });
          if (existing) {
            await storage.updateMcpAdapter(existing.id, { serverUrl: openProjectUrl, configuration, status: 'active', healthStatus: 'healthy' });
          } else {
            await storage.createMcpAdapter({
              name: 'OpenProject MCP Adapter',
              adapterType: 'openproject',
              serverUrl: openProjectUrl,
              status: 'active',
              healthStatus: 'healthy',
              configuration,
            });
          }
        } catch (persistError: any) {
          console.error('[MCP Server] Failed to persist OpenProject connection:', persistError.message);
        }

        connectionState.syncHistory.push({
          timestamp: new Date(),
          action: "connect",
          result: `Connected to ${openProjectUrl} — ${projects.length} projects found`,
          itemsSynced: 0,
        });

        res.json({
          success: true,
          user: testResult.user,
          version: testResult.version,
          projects: projects.map(p => ({ id: p.id, name: p.name, identifier: p.identifier, status: p.status })),
        });
      } else {
        res.status(401).json({ success: false, error: testResult.error });
      }
    } catch (error: any) {
      res.status(500).json({ success: false, error: error.message });
    }
  });

  console.log("[MCP Server] OpenProject MCP server registered at /mcp (JSON-RPC) and /api/mcp/connection-status (REST)");
}
