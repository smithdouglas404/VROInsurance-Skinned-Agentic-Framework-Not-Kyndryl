import { ReplitConnectors } from "@replit/connectors-sdk";

export const ALLIANZ_ASANA_PROJECT_GID = "1219844405350146";

export type AsanaProjectSummary = {
  gid: string;
  name: string;
  privacy_setting: string;
  permalink_url?: string | null;
};

export type AsanaDeliveryTask = {
  gid: string;
  name: string;
  completed: boolean;
  due_on?: string | null;
  assignee?: { name?: string | null } | null;
  permalink_url?: string | null;
  memberships?: Array<{ section?: { name?: string | null } | null }>;
};

type AsanaEnvelope<T> = {
  data?: T;
  next_page?: { offset?: string | null } | null;
};

type ProxyResponse = Pick<Response, "ok" | "status" | "json">;
export type AsanaProxy = (path: string) => Promise<ProxyResponse>;

export class AsanaReadError extends Error {
  constructor(message: string, readonly status = 502) {
    super(message);
    this.name = "AsanaReadError";
  }
}

async function readEnvelope<T>(proxy: AsanaProxy, path: string): Promise<AsanaEnvelope<T>> {
  let response: ProxyResponse;
  try {
    response = await proxy(path);
  } catch {
    throw new AsanaReadError("The managed Asana connection could not be reached.");
  }
  if (!response.ok) {
    throw new AsanaReadError(
      response.status === 401 || response.status === 403
        ? "Reconnect the Asana integration to read the approved project."
        : "Asana could not return the approved project data.",
      response.status === 401 || response.status === 403 ? 503 : 502,
    );
  }
  try {
    return await response.json() as AsanaEnvelope<T>;
  } catch {
    throw new AsanaReadError("Asana returned an unreadable response.");
  }
}

export function createAsanaReadClient(proxy: AsanaProxy) {
  return {
    async getPrivateProjectAndTasks(projectGid: string): Promise<{
      project: AsanaProjectSummary;
      tasks: AsanaDeliveryTask[];
      truncated: boolean;
    }> {
      const projectResult = await readEnvelope<AsanaProjectSummary>(
        proxy,
        `/api/1.0/projects/${encodeURIComponent(projectGid)}?opt_fields=gid,name,privacy_setting,permalink_url`,
      );
      const project = projectResult.data;
      if (!project || project.gid !== projectGid || typeof project.name !== "string") {
        throw new AsanaReadError("The approved Asana project could not be found.", 404);
      }
      if (typeof project.privacy_setting !== "string" || !project.privacy_setting.toLowerCase().startsWith("private")) {
        throw new AsanaReadError("The configured Asana project is no longer private; sync is paused.", 409);
      }

      const tasks: AsanaDeliveryTask[] = [];
      let offset: string | null | undefined;
      let pageCount = 0;
      let truncated = false;
      do {
        const query = new URLSearchParams({
          opt_fields: "gid,name,completed,due_on,assignee.name,permalink_url,memberships.section.name",
          limit: "100",
        });
        if (offset) query.set("offset", offset);
        const taskResult = await readEnvelope<AsanaDeliveryTask[]>(
          proxy,
          `/api/1.0/projects/${encodeURIComponent(projectGid)}/tasks?${query.toString()}`,
        );
        if (!Array.isArray(taskResult.data)) {
          throw new AsanaReadError("Asana returned an invalid task list.");
        }
        tasks.push(...taskResult.data.filter((task) =>
          !!task && typeof task.gid === "string" && typeof task.name === "string",
        ));
        offset = taskResult.next_page?.offset;
        pageCount++;
        if (offset && pageCount >= 100) {
          truncated = true;
          break;
        }
      } while (offset);

      return { project, tasks, truncated };
    },
  };
}

const connectors = new ReplitConnectors();
const managedProxy: AsanaProxy = async (path) =>
  await connectors.proxy("asana", path) as ProxyResponse;

export const asanaReadClient = createAsanaReadClient(managedProxy);
