import { test } from "node:test";
import assert from "node:assert/strict";
import { METLIFE_DEALS } from "../server/metlifeMnaDeals";
import { METLIFE_NEWS, METLIFE_PROJECTS } from "../shared/metlifeProfile";

test("MetLife deals cite verified news and link to real projects", () => {
  const newsKeys = new Set(METLIFE_NEWS.map(n => n.key));
  const projectSlugs = new Set(METLIFE_PROJECTS.map(p => p.slug));
  assert.ok(METLIFE_DEALS.length >= 3);
  for (const d of METLIFE_DEALS) {
    assert.ok(d.news.length && d.news.every(k => newsKeys.has(k)), d.slug);
    assert.ok(projectSlugs.has(d.projectSlug), d.slug);
    const ws = new Set(d.workstreams.map(w => w.key));
    assert.ok([...d.opportunities, ...d.risks].every(x => ws.has(x.ws)), d.slug);
    assert.ok(d.opportunities.every(o => o.forecast <= o.target), d.slug);
  }
});
