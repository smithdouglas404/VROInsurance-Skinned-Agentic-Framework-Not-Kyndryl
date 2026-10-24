import test from "node:test";
import assert from "node:assert/strict";
import { createAsanaReadClient, type AsanaProxy } from "../server/asanaManagedClient";

function asanaResponse(payload: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => payload,
  };
}

test("managed Asana client reads only the private project and follows task pagination", async () => {
  const paths: string[] = [];
  const pages = [
    { data: [{ gid: "100000000001", name: "Review value baseline", completed: false }], next_page: { offset: "page-2" } },
    { data: [{ gid: "100000000002", name: "Confirm delivery owner", completed: true }], next_page: null },
  ];
  const proxy: AsanaProxy = async (path) => {
    paths.push(path);
    if (path.includes("/projects/approved-project?")) {
      return asanaResponse({ data: {
        gid: "approved-project", name: "Allianz Value Delivery",
        privacy_setting: "private_to_workspace", permalink_url: "https://app.asana.com/project/approved-project",
      } });
    }
    return asanaResponse(pages.shift());
  };

  const result = await createAsanaReadClient(proxy).getPrivateProjectAndTasks("approved-project");

  assert.equal(result.project.name, "Allianz Value Delivery");
  assert.equal(result.tasks.length, 2);
  assert.equal(result.tasks[0].gid, "100000000001");
  assert.equal(result.tasks[1].gid, "100000000002");
  assert.equal(result.truncated, false);
  assert.equal(paths.length, 3);
  assert.match(paths[2], /offset=page-2/);
});

test("managed Asana client stops if the configured project is not private", async () => {
  let taskRequestMade = false;
  const proxy: AsanaProxy = async (path) => {
    if (path.includes("/tasks?")) taskRequestMade = true;
    return asanaResponse({ data: {
      gid: "approved-project", name: "Allianz Value Delivery",
      privacy_setting: "public_to_workspace",
    } });
  };

  await assert.rejects(
    () => createAsanaReadClient(proxy).getPrivateProjectAndTasks("approved-project"),
    /no longer private/,
  );
  assert.equal(taskRequestMade, false);
});
