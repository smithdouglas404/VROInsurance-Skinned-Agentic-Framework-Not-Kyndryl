import { storage } from "./storage";

export interface MondayConfig {
  apiKey: string;
  apiVersion?: string;
  fetcher?: typeof fetch;
}

export const MONDAY_PREVIEW_MAX_ITEMS = 5_000;

/** Monday's direct GraphQL API accepts a personal API token in Authorization. */
export function getMondayApiToken(env: NodeJS.ProcessEnv = process.env): string | null {
  const token = env.MONDAY_API_TOKEN?.trim();
  return token || null;
}

export interface MondayBoard {
  id: string;
  name: string;
  description: string;
  state: string;
  board_kind: string;
  owner: { id: string; name: string };
  workspace?: { id: string; name: string } | null;
}

export interface MondayGroup {
  id: string;
  title: string;
  color: string;
  position: string;
}

export interface MondayBoardColumn {
  id: string;
  title: string;
  type: string;
}

export interface MondayItem {
  id: string;
  name: string;
  state: string;
  updated_at?: string;
  board?: { id: string; columns?: MondayBoardColumn[] };
  group: { id: string; title: string };
  column_values: MondayColumnValue[];
  subitems?: MondayItem[];
  parent_item?: { id: string };
}

export interface MondayColumnValue {
  id: string;
  title: string;
  text: string;
  value: string;
  type: string;
}

export interface MondayBoardColumn {
  id: string;
  title: string;
  type: string;
}

export interface MondayConnectionIdentity {
  userId: string;
  userName: string;
  isAdmin: boolean;
  account: { id: string; name: string; slug: string | null } | null;
}

export interface MondaySyncResult {
  projectsCreated: number;
  featuresCreated: number;
  storiesCreated: number;
  tasksCreated: number;
  errors: string[];
}

export class MondayClient {
  private baseUrl = 'https://api.monday.com/v2';
  private apiKey: string;
  private apiVersion: string;
  private fetcher: typeof fetch;

  constructor(config: MondayConfig) {
    this.apiKey = config.apiKey;
    this.apiVersion = config.apiVersion || '2024-01';
    this.fetcher = config.fetcher || fetch;
  }

  async graphql<T>(query: string, variables?: Record<string, unknown>): Promise<T> {
    const response = await this.fetcher(this.baseUrl, {
      method: 'POST',
      headers: {
        'Authorization': this.apiKey,
        'Content-Type': 'application/json',
        'API-Version': this.apiVersion,
      },
      body: JSON.stringify({ query, variables }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Monday.com API error (${response.status}): ${errorText}`);
    }

    const result = await response.json() as { data?: T; errors?: unknown[] };
    if (result.errors?.length) {
      throw new Error(`Monday.com GraphQL error: ${JSON.stringify(result.errors)}`);
    }

    if (!result.data) throw new Error('Monday.com returned an empty GraphQL response.');
    return result.data;
  }

  async testConnection(): Promise<{ success: boolean; message: string }> {
    try {
      await this.graphql(`query { me { id name } }`);
      return { success: true, message: 'Successfully connected to Monday.com' };
    } catch (error: any) {
      return { success: false, message: error.message };
    }
  }

  /**
   * Read-only provider verification. Proves the token authenticates against the
   * real Monday API and reads back the authorized identity and account, rather
   * than trusting that a credential is merely present. Throws on any failure so
   * callers can mark the connection errored instead of falsely "connected".
   * Email is intentionally not requested or returned — the account-identity
   * read-back exposes only user and account IDs/names.
   */
  async verifyConnection(): Promise<MondayConnectionIdentity> {
    const data = await this.graphql<{
      me: {
        id?: string | number;
        name?: string;
        is_admin?: boolean;
        account?: { id?: string | number; name?: string; slug?: string | null } | null;
      } | null;
    }>(`query { me { id name is_admin account { id name slug } } }`);
    const me = data.me;
    if (!me?.id) {
      throw new Error('Monday did not return an authenticated identity for the provided token.');
    }
    return {
      userId: String(me.id),
      userName: me.name ?? '',
      isAdmin: Boolean(me.is_admin),
      account: me.account?.id
        ? { id: String(me.account.id), name: me.account.name ?? '', slug: me.account.slug ?? null }
        : null,
    };
  }

  async getBoards(): Promise<MondayBoard[]> {
    const query = `
      query {
        boards(limit: 50) {
          id
          name
          description
          state
          board_kind
          workspace {
            id
            name
          }
          owner {
            id
            name
          }
        }
      }
    `;
    const data = await this.graphql<{ boards: MondayBoard[] }>(query);
    return data.boards || [];
  }

  async getBoard(boardId: string): Promise<MondayBoard> {
    const query = `
      query($boardId: [ID!]) {
        boards(ids: $boardId) {
          id
          name
          description
          state
          board_kind
          workspace {
            id
            name
          }
          owner {
            id
            name
          }
        }
      }
    `;
    const data = await this.graphql<{ boards: MondayBoard[] }>(query, { boardId: [boardId] });
    if (!data.boards || data.boards.length === 0) {
      throw new Error(`Board not found: ${boardId}`);
    }
    return data.boards[0];
  }

  async getGroups(boardId: string): Promise<MondayGroup[]> {
    const query = `
      query($boardId: [ID!]) {
        boards(ids: $boardId) {
          groups {
            id
            title
            color
            position
          }
        }
      }
    `;
    const data = await this.graphql<{ boards: { groups: MondayGroup[] }[] }>(query, { boardId: [boardId] });
    return data.boards[0]?.groups || [];
  }

  async getBoardColumns(boardId: string): Promise<MondayBoardColumn[]> {
    const data = await this.graphql<{
      boards: Array<{ id: string; columns?: MondayBoardColumn[] }>;
    }>(`
      query($boardId: ID!) {
        boards(ids: [$boardId]) {
          id
          columns {
            id
            title
            type
          }
        }
      }
    `, { boardId });
    const board = data.boards?.find(candidate => String(candidate.id) === String(boardId));
    if (!board) throw new Error("Monday board was not found for the configured VRO mapping.");
    return board.columns || [];
  }

  async getItems(boardId: string): Promise<MondayItem[]> {
    const query = `
      query($boardId: [ID!]) {
        boards(ids: $boardId) {
          items_page(limit: 500) {
            items {
              id
              name
              state
              updated_at
              group {
                id
                title
              }
              column_values {
                id
                title: text
                text
                value
                type
              }
              subitems {
                id
                name
                state
                column_values {
                  id
                  title: text
                  text
                  value
                  type
                }
              }
            }
          }
        }
      }
    `;
    const data = await this.graphql<{ boards: { items_page: { items: MondayItem[] } }[] }>(query, { boardId: [boardId] });
    return data.boards[0]?.items_page?.items || [];
  }

  async getItemsForPreview(
    boardId: string,
    maxItems = MONDAY_PREVIEW_MAX_ITEMS,
  ): Promise<{ items: MondayItem[]; limited: boolean }> {
    const boundedLimit = Math.trunc(maxItems);
    if (!Number.isFinite(boundedLimit) || boundedLimit < 1 || boundedLimit > MONDAY_PREVIEW_MAX_ITEMS) {
      throw new RangeError(`Monday preview item limit must be between 1 and ${MONDAY_PREVIEW_MAX_ITEMS}.`);
    }
    const itemFields = `
      id
      name
      state
      updated_at
      group { id title }
      column_values {
        id
        title: text
        text
        value
        type
      }
      subitems {
        id
        name
        state
        column_values {
          id
          title: text
          text
          value
          type
        }
      }
    `;
    const firstPage = await this.graphql<{
      boards: Array<{ items_page: { cursor: string | null; items: MondayItem[] } }>;
    }>(`
      query($boardId: [ID!]) {
        boards(ids: $boardId) {
          items_page(limit: 500) {
            cursor
            items { ${itemFields} }
          }
        }
      }
    `, { boardId: [boardId] });
    const first = firstPage.boards[0]?.items_page;
    const items = (first?.items || []).slice(0, boundedLimit);
    let cursor = first?.cursor || null;
    const seenCursors = new Set<string>();
    while (cursor && items.length < boundedLimit) {
      if (seenCursors.has(cursor)) throw new Error("Monday returned a repeated pagination cursor.");
      seenCursors.add(cursor);
      const nextPage = await this.graphql<{
        next_items_page: { cursor: string | null; items: MondayItem[] };
      }>(`
        query($cursor: String!) {
          next_items_page(limit: 500, cursor: $cursor) {
            cursor
            items { ${itemFields} }
          }
        }
      `, { cursor });
      const page = nextPage.next_items_page;
      items.push(...(page?.items || []).slice(0, boundedLimit - items.length));
      cursor = page?.cursor || null;
    }
    return { items, limited: Boolean(cursor) };
  }

  async getItem(boardId: string, itemId: string): Promise<MondayItem> {
    const query = `
      query($itemIds: [ID!]) {
        items(ids: $itemIds) {
          id
          name
          state
          updated_at
          board {
            id
            columns {
              id
              title
            }
          }
          group { id title }
          column_values {
            id
            text
            value
            type
          }
        }
      }
    `;
    const data = await this.graphql<{ items: MondayItem[] }>(query, { itemIds: [itemId] });
    const item = data.items?.[0];
    if (!item || String(item.board?.id || "") !== String(boardId)) {
      throw new Error("Monday item was not found on the configured VRO board.");
    }
    const columnTitles = new Map((item.board?.columns || []).map(column => [column.id, column.title]));
    return {
      ...item,
      column_values: item.column_values.map(column => ({
        ...column,
        title: columnTitles.get(column.id) || column.id,
      })),
    };
  }

  async changeItemColumnValues(
    boardId: string,
    itemId: string,
    columnValues: Record<string, string>,
  ): Promise<void> {
    if (!Object.keys(columnValues).length) throw new Error("At least one Monday column value is required.");
    const data = await this.graphql<{
      change_multiple_column_values?: { id?: string } | null;
    }>(`
      mutation($boardId: ID!, $itemId: ID, $columnValues: JSON!) {
        change_multiple_column_values(
          board_id: $boardId,
          item_id: $itemId,
          column_values: $columnValues
        ) {
          id
        }
      }
    `, {
      boardId,
      itemId,
      columnValues: JSON.stringify(columnValues),
    });
    if (String(data.change_multiple_column_values?.id || "") !== String(itemId)) {
      throw new Error("Monday did not confirm the requested item column update.");
    }
  }

  private getColumnValue(item: MondayItem, columnTitle: string): string {
    const col = item.column_values?.find(c => 
      c.id.toLowerCase().includes(columnTitle.toLowerCase()) ||
      (c.title && c.title.toLowerCase().includes(columnTitle.toLowerCase()))
    );
    return col?.text || '';
  }

  private mapMondayStateToSafe(state: string, statusText: string): string {
    const combined = `${state} ${statusText}`.toLowerCase();
    if (combined.includes('done') || combined.includes('complete') || combined.includes('closed')) {
      return 'completed';
    }
    if (combined.includes('working') || combined.includes('progress') || combined.includes('active')) {
      return 'in-progress';
    }
    return 'not-started';
  }

  private mapMondayPriorityToSafe(priority: string): string {
    const priorityLower = priority.toLowerCase();
    if (priorityLower.includes('critical') || priorityLower.includes('urgent')) {
      return 'critical';
    }
    if (priorityLower.includes('high')) {
      return 'high';
    }
    if (priorityLower.includes('low')) {
      return 'low';
    }
    return 'medium';
  }

  async syncBoard(boardId: string, sourceSystemId: string): Promise<MondaySyncResult> {
    const result: MondaySyncResult = {
      projectsCreated: 0,
      featuresCreated: 0,
      storiesCreated: 0,
      tasksCreated: 0,
      errors: [],
    };

    try {
      const board = await this.getBoard(boardId);

      const existingProjects = await storage.getProjects();
      let project = existingProjects.find(p => p.name === board.name);

      if (!project) {
        project = await storage.createProject({
          name: board.name,
          description: board.description || `Imported from Monday.com`,
          status: 'green',
        });
        result.projectsCreated++;
      }

      const groups = await this.getGroups(boardId);
      const groupIdMap: Record<string, string> = {};

      for (const group of groups) {
        try {
          const feature = await storage.createFeature({
            projectId: project.id,
            name: group.title,
            description: `Group from Monday.com board`,
            status: 'not-started',
            priority: 'medium',
          });
          groupIdMap[group.id] = feature.id;
          result.featuresCreated++;
        } catch (error: any) {
          result.errors.push(`Failed to create feature from group ${group.title}: ${error.message}`);
        }
      }

      const items = await this.getItems(boardId);
      const itemIdMap: Record<string, string> = {};

      for (const item of items) {
        try {
          const featureId = item.group?.id ? groupIdMap[item.group.id] : Object.values(groupIdMap)[0];
          
          if (!featureId) {
            result.errors.push(`Item ${item.name} has no parent group, skipping`);
            continue;
          }

          const statusText = this.getColumnValue(item, 'status');
          const priority = this.getColumnValue(item, 'priority');
          const assignee = this.getColumnValue(item, 'person') || this.getColumnValue(item, 'owner');

          const story = await storage.createStory({
            projectId: project.id,
            featureId,
            name: item.name,
            description: '',
            status: this.mapMondayStateToSafe(item.state, statusText),
            assignedTeam: assignee,
          });
          itemIdMap[item.id] = story.id;
          result.storiesCreated++;

          if (item.subitems && item.subitems.length > 0) {
            for (const subitem of item.subitems) {
              try {
                const subStatusText = this.getColumnValue(subitem, 'status');
                const subAssignee = this.getColumnValue(subitem, 'person') || this.getColumnValue(subitem, 'owner');

                await storage.createTask({
                  projectId: project.id,
                  featureId,
                  storyId: story.id,
                  name: subitem.name,
                  description: '',
                  status: this.mapMondayStateToSafe(subitem.state, subStatusText),
                  priority: 'medium',
                  assignee: subAssignee,
                });
                result.tasksCreated++;
              } catch (error: any) {
                result.errors.push(`Failed to create task from subitem ${subitem.name}: ${error.message}`);
              }
            }
          }
        } catch (error: any) {
          result.errors.push(`Failed to create story from item ${item.name}: ${error.message}`);
        }
      }

      await storage.createNotification({
        type: 'success',
        title: 'Monday.com Sync Complete',
        message: `Synced ${result.projectsCreated} projects, ${result.featuresCreated} features, ${result.storiesCreated} stories, ${result.tasksCreated} tasks from ${board.name}`,
        severity: result.errors.length > 0 ? 'warning' : 'info',
        source: 'monday_sync',
        sourceId: boardId,
      });

    } catch (error: any) {
      result.errors.push(`Sync failed: ${error.message}`);

      await storage.createNotification({
        type: 'sync_failure',
        title: 'Monday.com Sync Failed',
        message: error.message,
        severity: 'error',
        source: 'monday_sync',
        sourceId: boardId,
      });
    }

    return result;
  }
}

export async function createMondayClientFromAdapter(adapterId: string): Promise<MondayClient | null> {
  const adapters = await storage.getMcpAdapters();
  const adapter = adapters.find(a => a.id === adapterId);
  if (!adapter || adapter.adapterType !== 'monday') {
    console.error(`Monday.com adapter not found or wrong type: ${adapterId}`);
    return null;
  }

  try {
    const config = JSON.parse(adapter.configuration || '{}');
    const apiKey = getMondayApiToken();
    if (!apiKey) {
      console.error('Monday.com API token is not configured in Replit Secrets (MONDAY_API_TOKEN).');
      return null;
    }
    
    return new MondayClient({
      apiKey,
      apiVersion: typeof config.apiVersion === 'string' ? config.apiVersion : undefined,
    });
  } catch (error) {
    console.error('Failed to create Monday.com client:', error);
    return null;
  }
}
