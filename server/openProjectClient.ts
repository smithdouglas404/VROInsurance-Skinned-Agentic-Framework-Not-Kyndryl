import { storage, getServerCurrencySymbol } from './storage';

function cs() { return getServerCurrencySymbol(); }

export interface OpenProjectConfig {
  baseUrl: string;
  apiKey: string;
  projectId?: string;
}

export interface OpenProjectProject {
  id: number;
  name: string;
  identifier: string;
  description: string;
  status: string;
  createdAt: string;
  updatedAt: string;
}

export interface OpenProjectWorkPackage {
  id: number;
  subject: string;
  description: string;
  type: string;
  status: string;
  priority: string;
  assignee?: string;
  percentageDone: number;
  startDate?: string;
  dueDate?: string;
  estimatedTime?: string;
  spentTime?: string;
  parentId?: number;
  createdAt: string;
  updatedAt: string;
  customFields?: Record<string, any>;
}

export interface CreateWorkPackageInput {
  subject: string;
  description?: string;
  type?: string;
  status?: string;
  priority?: string;
  startDate?: string;
  dueDate?: string;
  estimatedTime?: string;
  percentageDone?: number;
  parentId?: number;
  /** Milestone-type work packages use a single `date` instead of start/due. */
  date?: string;
}

export interface SAFeMappedEntities {
  epics: Array<{ name: string; status: string; estimatedCost: number; progress: number; openProjectId: number }>;
  features: Array<{ name: string; status: string; progress: number; epicId?: number; openProjectId: number }>;
  stories: Array<{ name: string; status: string; points: number; featureId?: number; openProjectId: number }>;
  tasks: Array<{ name: string; status: string; hoursEstimated: number; hoursActual: number; openProjectId: number }>;
}

export interface SyncResult {
  success: boolean;
  syncedAt: string;
  project: string;
  counts: { epics: number; features: number; stories: number; tasks: number };
  errors: string[];
}

export class OpenProjectClient {
  private baseUrl: string;
  private authHeader: string;
  private defaultProjectId?: string;

  constructor(config: OpenProjectConfig) {
    this.baseUrl = config.baseUrl.replace(/\/+$/, '');
    this.authHeader = Buffer.from('apikey:' + config.apiKey).toString('base64');
    this.defaultProjectId = config.projectId;
  }

  /**
   * Perform an authenticated request to the OpenProject API.
   * Handles HAL+JSON responses and provides detailed error messages for common HTTP status codes.
   */
  private async request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
    const url = `${this.baseUrl}${endpoint}`;
    // Hard 30s timeout so a single stalled request can never hang a whole sync.
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 30_000);
    let response: Response;
    try {
      response = await fetch(url, {
        ...options,
        signal: controller.signal,
        headers: {
          'Authorization': `Basic ${this.authHeader}`,
          'Accept': 'application/hal+json',
          'Content-Type': 'application/json',
          ...options.headers,
        },
      });
    } catch (e: any) {
      throw new Error(e?.name === 'AbortError' ? `Request timed out after 30s: ${endpoint}` : e.message);
    } finally {
      clearTimeout(timer);
    }

    if (!response.ok) {
      const errorText = await response.text();
      let message: string;
      switch (response.status) {
        case 401:
          message = 'Authentication failed. Please verify your OpenProject API key.';
          break;
        case 403:
          message = 'Permission denied. The API key does not have access to this resource.';
          break;
        case 404:
          message = `Resource not found: ${endpoint}`;
          break;
        case 429:
          message = 'Rate limit exceeded. Please wait before making additional requests.';
          break;
        default:
          message = `OpenProject API error (${response.status}): ${errorText}`;
      }
      throw new Error(message);
    }

    return response.json();
  }

  /**
   * Test the connection to the OpenProject instance.
   * Returns the authenticated user name and API version on success.
   */
  async testConnection(): Promise<{ success: boolean; user?: string; version?: string; error?: string }> {
    try {
      const root = await this.request<any>('/api/v3');
      const user = root?._links?.user?.title || root?._links?.user?.href || 'Unknown';
      const version = root?.coreVersion || root?.instanceName || 'Unknown';
      return { success: true, user, version };
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  }

  /**
   * Retrieve all projects from the OpenProject instance.
   * Returns up to 100 projects mapped to simplified project objects.
   */
  async getProjects(): Promise<OpenProjectProject[]> {
    try {
      const response = await this.request<any>('/api/v3/projects?pageSize=100');
      const elements = response?._embedded?.elements || [];
      return elements.map((p: any) => this.mapProject(p));
    } catch (error: any) {
      throw new Error(`Failed to fetch projects: ${error.message}`);
    }
  }

  /**
   * Retrieve work packages for a specific project.
   * Supports optional filters and returns up to 200 work packages.
   */
  async getWorkPackages(projectId: string, filters?: object): Promise<OpenProjectWorkPackage[]> {
    try {
      let url = `/api/v3/projects/${encodeURIComponent(projectId)}/work_packages?pageSize=200`;
      if (filters) {
        const filterParam = JSON.stringify(filters);
        url += `&filters=${encodeURIComponent(filterParam)}`;
      }
      const response = await this.request<any>(url);
      const elements = response?._embedded?.elements || [];
      return elements.map((wp: any) => this.mapWorkPackage(wp));
    } catch (error: any) {
      throw new Error(`Failed to fetch work packages for project ${projectId}: ${error.message}`);
    }
  }

  /**
   * Retrieve ALL work packages for a project, following offset pagination.
   * Needed for idempotent pushes on projects with more than one page of items.
   */
  async getAllWorkPackages(projectId: string): Promise<OpenProjectWorkPackage[]> {
    const all: OpenProjectWorkPackage[] = [];
    const pageSize = 200;
    let offset = 1;
    try {
      for (;;) {
        const url = `/api/v3/projects/${encodeURIComponent(projectId)}/work_packages?pageSize=${pageSize}&offset=${offset}`;
        const response = await this.request<any>(url);
        const elements = response?._embedded?.elements || [];
        all.push(...elements.map((wp: any) => this.mapWorkPackage(wp)));
        const total = Number(response?.total ?? all.length);
        if (all.length >= total || elements.length === 0) break;
        offset += 1;
      }
      return all;
    } catch (error: any) {
      throw new Error(`Failed to fetch all work packages for project ${projectId}: ${error.message}`);
    }
  }

  /**
   * Retrieve work packages filtered by type for a specific project.
   * Common types: Epic, Feature, Task, User story
   */
  async getWorkPackagesByType(projectId: string, type: string): Promise<OpenProjectWorkPackage[]> {
    const filters = [
      { type: { operator: '=', values: [type] } }
    ];
    try {
      let url = `/api/v3/projects/${encodeURIComponent(projectId)}/work_packages?pageSize=200`;
      url += `&filters=${encodeURIComponent(JSON.stringify(filters))}`;
      const response = await this.request<any>(url);
      const elements = response?._embedded?.elements || [];
      return elements.map((wp: any) => this.mapWorkPackage(wp));
    } catch (error: any) {
      throw new Error(`Failed to fetch work packages of type "${type}" for project ${projectId}: ${error.message}`);
    }
  }

  /**
   * Create a new work package in the specified project.
   * Maps input fields to the OpenProject HAL+JSON payload format.
   */
  async createWorkPackage(projectId: string, data: CreateWorkPackageInput): Promise<OpenProjectWorkPackage> {
    try {
      const payload: any = {
        subject: data.subject,
        description: data.description ? { format: 'markdown', raw: data.description } : undefined,
        startDate: data.startDate || undefined,
        dueDate: data.dueDate || undefined,
        date: data.date || undefined,
        estimatedTime: data.estimatedTime || undefined,
        percentageDone: data.percentageDone ?? undefined,
        _links: {} as any,
      };

      if (data.type) {
        payload._links.type = { href: `/api/v3/types/${data.type}` };
      }
      if (data.status) {
        payload._links.status = { href: `/api/v3/statuses/${data.status}` };
      }
      if (data.priority) {
        payload._links.priority = { href: `/api/v3/priorities/${data.priority}` };
      }
      if (data.parentId) {
        payload._links.parent = { href: `/api/v3/work_packages/${data.parentId}` };
      }

      Object.keys(payload).forEach(key => payload[key] === undefined && delete payload[key]);

      const response = await this.request<any>(
        `/api/v3/projects/${encodeURIComponent(projectId)}/work_packages`,
        { method: 'POST', body: JSON.stringify(payload) }
      );
      return this.mapWorkPackage(response);
    } catch (error: any) {
      throw new Error(`Failed to create work package in project ${projectId}: ${error.message}`);
    }
  }

  /**
   * Update an existing work package by ID.
   * Sends a PATCH request with the changed fields.
   */
  async updateWorkPackage(id: number, data: Partial<CreateWorkPackageInput>): Promise<OpenProjectWorkPackage> {
    try {
      const payload: any = {};
      const links: any = {};

      if (data.subject !== undefined) payload.subject = data.subject;
      if (data.description !== undefined) payload.description = { format: 'markdown', raw: data.description };
      if (data.startDate !== undefined) payload.startDate = data.startDate;
      if (data.dueDate !== undefined) payload.dueDate = data.dueDate;
      if (data.estimatedTime !== undefined) payload.estimatedTime = data.estimatedTime;
      if (data.percentageDone !== undefined) payload.percentageDone = data.percentageDone;

      if (data.type) links.type = { href: `/api/v3/types/${data.type}` };
      if (data.status) links.status = { href: `/api/v3/statuses/${data.status}` };
      if (data.priority) links.priority = { href: `/api/v3/priorities/${data.priority}` };
      if (data.parentId) links.parent = { href: `/api/v3/work_packages/${data.parentId}` };

      if (Object.keys(links).length > 0) {
        payload._links = links;
      }

      // OpenProject requires the current lockVersion for optimistic locking.
      const current = await this.request<any>(`/api/v3/work_packages/${id}`);
      payload.lockVersion = current.lockVersion;

      const response = await this.request<any>(
        `/api/v3/work_packages/${id}`,
        { method: 'PATCH', body: JSON.stringify(payload) }
      );
      return this.mapWorkPackage(response);
    } catch (error: any) {
      throw new Error(`Failed to update work package ${id}: ${error.message}`);
    }
  }

  /**
   * Add a comment (activity) to a work package.
   * Used by the AI review agent to push insights/recommendations back to OpenProject.
   */
  async addComment(workPackageId: number, text: string): Promise<void> {
    try {
      await this.request<any>(
        `/api/v3/work_packages/${workPackageId}/activities`,
        { method: 'POST', body: JSON.stringify({ comment: { format: 'markdown', raw: text } }) }
      );
    } catch (error: any) {
      throw new Error(`Failed to add comment to work package ${workPackageId}: ${error.message}`);
    }
  }

  /**
   * Retrieve all available statuses from the OpenProject instance.
   * Returns status ID, name, and whether it represents a closed state.
   */
  async getStatuses(): Promise<{ id: number; name: string; isClosed: boolean }[]> {
    try {
      const response = await this.request<any>('/api/v3/statuses');
      const elements = response?._embedded?.elements || [];
      return elements.map((s: any) => ({
        id: s.id,
        name: s.name,
        isClosed: s.isClosed || false,
      }));
    } catch (error: any) {
      throw new Error(`Failed to fetch statuses: ${error.message}`);
    }
  }

  /**
   * Retrieve the work package types ENABLED for a specific project.
   * Creating a work package with a type outside this list fails with a 422.
   */
  async getProjectTypes(projectId: string): Promise<{ id: number; name: string }[]> {
    try {
      const response = await this.request<any>(`/api/v3/projects/${encodeURIComponent(projectId)}/types`);
      const elements = response?._embedded?.elements || [];
      return elements.map((t: any) => ({ id: t.id, name: t.name }));
    } catch (error: any) {
      throw new Error(`Failed to fetch types for project ${projectId}: ${error.message}`);
    }
  }

  /**
   * Retrieve all available work package types from the OpenProject instance.
   * Returns type ID and name.
   */
  async getTypes(): Promise<{ id: number; name: string }[]> {
    try {
      const response = await this.request<any>('/api/v3/types');
      const elements = response?._embedded?.elements || [];
      return elements.map((t: any) => ({
        id: t.id,
        name: t.name,
      }));
    } catch (error: any) {
      throw new Error(`Failed to fetch types: ${error.message}`);
    }
  }

  /**
   * Map OpenProject work packages to SAFe ontology entities.
   * Categorizes by type: Epic → Portfolio Epic, Feature → Feature, User story → Story, Task → Task.
   * Extracts budget, dates, progress, and assignee information.
   */
  mapToSAFeEntities(workPackages: OpenProjectWorkPackage[]): SAFeMappedEntities {
    const epics: SAFeMappedEntities['epics'] = [];
    const features: SAFeMappedEntities['features'] = [];
    const stories: SAFeMappedEntities['stories'] = [];
    const tasks: SAFeMappedEntities['tasks'] = [];

    const epicIdMap = new Map<number, number>();

    for (const wp of workPackages) {
      const typeLower = wp.type.toLowerCase();

      if (typeLower === 'epic') {
        const estimatedCost = this.parseTimeToEurCost(wp.estimatedTime);
        epics.push({
          name: wp.subject,
          status: this.mapStatusToSAFe(wp.status),
          estimatedCost,
          progress: wp.percentageDone,
          openProjectId: wp.id,
        });
        epicIdMap.set(wp.id, wp.id);
      } else if (typeLower === 'feature') {
        features.push({
          name: wp.subject,
          status: this.mapStatusToSAFe(wp.status),
          progress: wp.percentageDone,
          epicId: wp.parentId && epicIdMap.has(wp.parentId) ? wp.parentId : undefined,
          openProjectId: wp.id,
        });
      } else if (typeLower === 'user story' || typeLower === 'user_story') {
        const points = this.parseStoryPoints(wp.estimatedTime);
        stories.push({
          name: wp.subject,
          status: this.mapStatusToSAFe(wp.status),
          points,
          featureId: wp.parentId || undefined,
          openProjectId: wp.id,
        });
      } else if (typeLower === 'task') {
        const hoursEstimated = this.parseHours(wp.estimatedTime);
        const hoursActual = this.parseHours(wp.spentTime);
        tasks.push({
          name: wp.subject,
          status: this.mapStatusToSAFe(wp.status),
          hoursEstimated,
          hoursActual,
          openProjectId: wp.id,
        });
      }
    }

    return { epics, features, stories, tasks };
  }

  /**
   * Perform a full sync from OpenProject to the dashboard.
   * Fetches all work packages for the given project, maps them to SAFe entities,
   * and returns counts of synced items along with any errors encountered.
   */
  async syncFromOpenProject(projectId: string): Promise<SyncResult> {
    const errors: string[] = [];
    const result: SyncResult = {
      success: false,
      syncedAt: new Date().toISOString(),
      project: projectId,
      counts: { epics: 0, features: 0, stories: 0, tasks: 0 },
      errors,
    };

    try {
      const workPackages = await this.getWorkPackages(projectId);
      const mapped = this.mapToSAFeEntities(workPackages);

      result.counts.epics = mapped.epics.length;
      result.counts.features = mapped.features.length;
      result.counts.stories = mapped.stories.length;
      result.counts.tasks = mapped.tasks.length;
      result.success = true;

      try {
        await storage.createNotification({
          type: 'success',
          title: 'OpenProject Sync Complete',
          message: `Synced ${mapped.epics.length} epics, ${mapped.features.length} features, ${mapped.stories.length} stories, ${mapped.tasks.length} tasks from project "${projectId}"`,
          severity: errors.length > 0 ? 'warning' : 'info',
          source: 'openproject_sync',
          sourceId: projectId,
        });
      } catch (notifError: any) {
        errors.push(`Failed to create sync notification: ${notifError.message}`);
      }

    } catch (error: any) {
      errors.push(`Sync failed: ${error.message}`);
      result.success = false;

      try {
        await storage.createNotification({
          type: 'sync_failure',
          title: 'OpenProject Sync Failed',
          message: error.message,
          severity: 'error',
          source: 'openproject_sync',
          sourceId: projectId,
        });
      } catch (notifError: any) {
        errors.push(`Failed to create failure notification: ${notifError.message}`);
      }
    }

    return result;
  }

  /**
   * Map a raw OpenProject project HAL+JSON object to a simplified OpenProjectProject.
   */
  private mapProject(raw: any): OpenProjectProject {
    return {
      id: raw.id,
      name: raw.name || '',
      identifier: raw.identifier || '',
      description: raw.description?.raw || raw.description?.html || '',
      status: raw.status || raw._links?.status?.title || 'unknown',
      createdAt: raw.createdAt || '',
      updatedAt: raw.updatedAt || '',
    };
  }

  /**
   * Map a raw OpenProject work package HAL+JSON object to a simplified OpenProjectWorkPackage.
   */
  private mapWorkPackage(raw: any): OpenProjectWorkPackage {
    const parentHref = raw._links?.parent?.href;
    let parentId: number | undefined;
    if (parentHref) {
      const match = parentHref.match(/\/work_packages\/(\d+)/);
      if (match) parentId = parseInt(match[1], 10);
    }

    return {
      id: raw.id,
      subject: raw.subject || '',
      description: raw.description?.raw || raw.description?.html || '',
      type: raw._links?.type?.title || raw._embedded?.type?.name || 'Unknown',
      status: raw._links?.status?.title || raw._embedded?.status?.name || 'Unknown',
      priority: raw._links?.priority?.title || raw._embedded?.priority?.name || 'Normal',
      assignee: raw._links?.assignee?.title || raw._embedded?.assignee?.name || undefined,
      percentageDone: raw.percentageDone ?? 0,
      startDate: raw.startDate || undefined,
      dueDate: raw.dueDate || undefined,
      estimatedTime: raw.estimatedTime || undefined,
      spentTime: raw.spentTime || undefined,
      parentId,
      createdAt: raw.createdAt || '',
      updatedAt: raw.updatedAt || '',
      customFields: this.extractCustomFields(raw),
    };
  }

  /**
   * Extract custom fields from a raw HAL+JSON work package object.
   * Custom fields in OpenProject follow the pattern customField_N.
   */
  private extractCustomFields(raw: any): Record<string, any> {
    const customFields: Record<string, any> = {};
    for (const key of Object.keys(raw)) {
      if (key.startsWith('customField') || key.startsWith('custom_field')) {
        customFields[key] = raw[key];
      }
    }
    return Object.keys(customFields).length > 0 ? customFields : {};
  }

  /**
   * Map an OpenProject status name to a SAFe-compatible status string.
   */
  private mapStatusToSAFe(status: string): string {
    const lower = status.toLowerCase();
    if (lower.includes('closed') || lower.includes('done') || lower.includes('completed') || lower.includes('resolved')) {
      return 'completed';
    }
    if (lower.includes('progress') || lower.includes('active') || lower.includes('implementation') || lower.includes('develop')) {
      return 'in-progress';
    }
    if (lower.includes('review') || lower.includes('testing') || lower.includes('verification')) {
      return 'in-review';
    }
    if (lower.includes('blocked') || lower.includes('on hold')) {
      return 'blocked';
    }
    return 'not-started';
  }

  /**
   * Parse an ISO 8601 duration string (e.g. "PT8H") to an estimated cost in EUR.
   * Uses a standard rate of ${cs()}85/hour for estimation purposes.
   */
  private parseTimeToEurCost(duration?: string): number {
    if (!duration) return 0;
    const hours = this.parseHours(duration);
    const hourlyRate = 85;
    return Math.round(hours * hourlyRate);
  }

  /**
   * Parse an ISO 8601 duration string to hours.
   * Handles PT format: PT8H, PT30M, PT1H30M, P1D, P1DT2H, etc.
   */
  private parseHours(duration?: string): number {
    if (!duration) return 0;
    let hours = 0;
    const dayMatch = duration.match(/(\d+)D/);
    const hourMatch = duration.match(/(\d+)H/);
    const minuteMatch = duration.match(/(\d+)M/);
    if (dayMatch) hours += parseInt(dayMatch[1], 10) * 8;
    if (hourMatch) hours += parseInt(hourMatch[1], 10);
    if (minuteMatch) hours += parseInt(minuteMatch[1], 10) / 60;
    return Math.round(hours * 100) / 100;
  }

  /**
   * Parse estimated time to approximate story points.
   * Uses a rough heuristic: 1 story point ≈ 4 hours of work.
   */
  private parseStoryPoints(duration?: string): number {
    if (!duration) return 0;
    const hours = this.parseHours(duration);
    return Math.max(1, Math.round(hours / 4));
  }
}

/**
 * Create an OpenProjectClient instance from a stored MCP adapter configuration.
 * Returns null if the adapter is not found or is not of type 'openproject'.
 */
export async function createOpenProjectClientFromAdapter(adapterId: string): Promise<OpenProjectClient | null> {
  const adapters = await storage.getMcpAdapters();
  const adapter = adapters.find(a => a.id === adapterId);
  if (!adapter || adapter.adapterType !== 'openproject') {
    return null;
  }

  try {
    const config = JSON.parse(adapter.configuration || '{}');
    return new OpenProjectClient({
      baseUrl: config.baseUrl,
      apiKey: config.apiKey,
      projectId: config.projectId,
    });
  } catch (error) {
    console.error('Failed to create OpenProject client:', error);
    return null;
  }
}
