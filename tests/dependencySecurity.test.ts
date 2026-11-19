import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { once } from "node:events";
import { createRequire } from "node:module";
import path from "node:path";
import test from "node:test";
import express from "express";
import yaml from "js-yaml";

const manifest = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const lock = JSON.parse(readFileSync(new URL("../package-lock.json", import.meta.url), "utf8"));

function atLeast(version: string, floor: string) {
  const actual = version.split(".").map(Number);
  const minimum = floor.split(".").map(Number);
  for (let i = 0; i < 3; i++) {
    if (actual[i] !== minimum[i]) return actual[i] > minimum[i];
  }
  return true;
}

test("the production Node runtime supports the patched Claude CLI", () => {
  const config = readFileSync(new URL("../.replit", import.meta.url), "utf8");
  assert.match(config.split("\n")[0], /"nodejs-22"/);
  assert.doesNotMatch(config.split("\n")[0], /"nodejs-20"/);
  assert.equal(manifest.engines.node, ">=22.12.0");
  assert.ok(Number(process.versions.node.split(".")[0]) >= 22);
  const workflow = yaml.load(readFileSync(new URL("../.github/workflows/test.yml", import.meta.url), "utf8")) as {
    jobs: Record<string, { steps: { uses?: string; with?: Record<string, string> }[] }>;
  };
  for (const [name, job] of Object.entries(workflow.jobs)) {
    const setup = job.steps.find(step => step.uses?.startsWith("actions/setup-node@"));
    assert.ok(setup, `${name} configures the supported Node runtime`);
    assert.match(String(setup.with?.["node-version"]), /^22(?:\.|$)/, `${name} must use the supported Node 22 line`);
  }
});

test("npm's canonical lockfile matches every declared application dependency", () => {
  assert.equal(existsSync(new URL("../pnpm-lock.yaml", import.meta.url)), false,
    "Do not restore the obsolete alternate graph without an explicit package-manager migration");
  for (const section of ["dependencies", "devDependencies", "optionalDependencies"]) {
    assert.deepEqual(lock.packages[""][section], manifest[section]);
  }
  for (const [name, pkg] of Object.entries(lock.packages) as [string, { resolved?: string }][]) {
    assert.ok(!pkg.resolved?.includes("package-firewall.replit.internal"),
      `${name} must not pin a Replit-only download URL in the public CI lockfile`);
  }
});

test("all copies of the affected dependency lines retain the patched version floors", () => {
  const floors: Record<string, string> = {
    "@anthropic-ai/claude-code": "2.1.251",
    "@ai-sdk/provider-utils": "4.0.33",
    "@protobufjs/utf8": "1.1.1",
    "baseline-browser-mapping": "2.11.0",
    "body-parser": "1.20.9",
    "brace-expansion": "2.1.8",
    "browserslist": "4.28.7",
    "drizzle-orm": "0.45.2",
    "esbuild": "0.25.0",
    "form-data": "4.0.6",
    "js-yaml": "4.3.2",
    "lodash": "4.18.0",
    "multer": "2.5.0",
    "nanoid": "3.3.18",
    "path-to-regexp": "0.1.13",
    "picomatch": "4.0.4",
    "postcss": "8.5.23",
    "protobufjs": "7.6.5",
    "proxy-addr": "2.0.8",
    "qs": "6.16.1",
    "rollup": "4.59.0",
    "source-map-js": "1.2.2",
    "uuid": "11.1.1",
    "vite": "7.3.7",
    "ws": "8.21.0",
  };
  const checked = new Set<string>();
  for (const [path, pkg] of Object.entries(lock.packages) as [string, { version?: string }][]) {
    if (!path || !pkg.version) continue;
    const name = path.split("node_modules/").at(-1)!;
    const floor = name === "undici"
      ? (pkg.version.startsWith("6.") ? "6.29.1" : "7.30.1")
      : floors[name];
    if (!floor) continue;
    // Distinct unaffected major lines (e.g. picomatch 2) keep their own API.
    if (name === "picomatch" && pkg.version.startsWith("2.")) continue;
    checked.add(name);
    assert.ok(atLeast(pkg.version, floor), `${path}@${pkg.version} must be >= ${floor}`);
  }
  for (const required of ["@anthropic-ai/claude-code", "proxy-addr", "protobufjs", "multer", "undici"])
    assert.ok(checked.has(required), `${required} was checked, not removed to hide an advisory`);
});

test("runtime resolution uses patched copies, not stale dependencies from an earlier package manager", () => {
  const require = createRequire(import.meta.url);
  for (const [parent, dependency, floor] of [
    ["express", "proxy-addr", "2.0.8"],
    ["@google/genai", "protobufjs", "7.6.5"],
    ["recharts", "lodash", "4.18.0"],
    ["jsdom", "undici", "7.30.1"],
    ["drizzle-kit", "esbuild", "0.25.0"],
    ["vite", "postcss", "8.5.23"],
  ]) {
    const parentRequire = createRequire(require.resolve(parent));
    let directory = path.dirname(parentRequire.resolve(dependency));
    let found = false;
    while (directory !== path.dirname(directory)) {
      const filename = path.join(directory, "package.json");
      if (existsSync(filename)) {
        const pkg = JSON.parse(readFileSync(filename, "utf8"));
        if (pkg.name === dependency) {
          assert.ok(atLeast(pkg.version, floor), `${parent} resolves vulnerable ${dependency}@${pkg.version}`);
          found = true;
          break;
        }
      }
      directory = path.dirname(directory);
    }
    assert.ok(found, `Resolved ${parent}'s actual ${dependency} package`);
  }
});

test("patched Express routing, proxy handling and request parsing retain their behavior", async () => {
  const app = express();
  app.set("trust proxy", "loopback");
  app.use(express.json({ limit: "1kb" }));
  app.post("/items/:id", (req, res) => res.json({ id: req.params.id, ip: req.ip, body: req.body }));
  app.use((error: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    res.status(error.status || 500).json({ error: error.type });
  });
  const server = createServer(app);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const address = server.address();
    assert.ok(address && typeof address !== "string");
    const url = `http://127.0.0.1:${address.port}/items/opportunity-42`;
    const response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.42" },
      body: JSON.stringify({ value: 42 }),
    });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { id: "opportunity-42", ip: "203.0.113.42", body: { value: 42 } });
    const oversized = await fetch(url, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ value: "x".repeat(2048) }),
    });
    assert.equal(oversized.status, 413);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
});

test("patched YAML still parses skill metadata without executing custom JavaScript tags", () => {
  assert.deepEqual(yaml.load("name: Gatekeeper\nadvisory: true\n"), { name: "Gatekeeper", advisory: true });
  assert.throws(() => yaml.load("run: !!js/function 'function () { return 1; }'"), /unknown tag/);
});
