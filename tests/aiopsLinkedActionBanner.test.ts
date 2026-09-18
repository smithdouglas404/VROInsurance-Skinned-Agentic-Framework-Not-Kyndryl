// Task #30 — Highlight the linked recommendation when arriving from an AIOps badge.
//
// AIOps handoff badges deep-link each signal to the destination agent dashboard
// via `?action=<id>` (see `server/aiopsSimulator.ts` `handoff()`). The
// `<AiopsLinkedActionBanner>` is rendered at the top of every agent dashboard
// (FinOps, PMO, Planning, OKR, OCM, TMO, Governance, Risk, VRO) and:
//
//   1. Reads the `?action=<id>` query param from the URL.
//   2. Renders a "Linked recommendation from AIOps" callout tagged with
//      `data-action-id="<id>"`.
//   3. The companion `useActionHighlight` hook scrolls the matching element
//      into view (preferring a real recommendation row tagged with the same
//      `data-action-id`, falling back to the banner) and applies an
//      `action-highlight-pulse` CSS class.
//
// These tests lock the contract for both pieces.

import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
  url: 'http://localhost/dashboard/finops?action=finops-reserve-shortfall-svc-123',
  pretendToBeVisual: true,
});

const g = globalThis as unknown as Record<string, unknown>;
g.window = dom.window;
g.document = dom.window.document;
g.navigator = dom.window.navigator;
g.HTMLElement = dom.window.HTMLElement;
g.HTMLAnchorElement = dom.window.HTMLAnchorElement;
g.Node = dom.window.Node;
g.Element = dom.window.Element;
g.Event = dom.window.Event;
g.location = dom.window.location;
g.history = dom.window.history;
g.addEventListener = dom.window.addEventListener.bind(dom.window);
g.removeEventListener = dom.window.removeEventListener.bind(dom.window);
g.dispatchEvent = dom.window.dispatchEvent.bind(dom.window);
g.requestAnimationFrame = (cb: FrameRequestCallback) =>
  dom.window.setTimeout(() => cb(Date.now()), 0) as unknown as number;
g.cancelAnimationFrame = (id: number) => dom.window.clearTimeout(id as unknown as ReturnType<typeof setTimeout>);
// React 18 act() warns unless this is set in a test environment.
(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as React from 'react';
(globalThis as unknown as { React: unknown }).React = React;
import { renderToStaticMarkup } from 'react-dom/server';
import { createRoot } from 'react-dom/client';
import { act } from 'react';
import { AiopsLinkedActionBanner } from '../client/src/components/AiopsLinkedActionBanner';
import { useActionHighlight } from '../client/src/hooks/useActionHighlight';

const wait = (ms: number) => new Promise<void>((r) => dom.window.setTimeout(r, ms));
const appSource = readFileSync(new URL('../client/src/App.tsx', import.meta.url), 'utf8');
const canonicalAiopsRoute = appSource.match(
  /<Route path="(\/aiops-observability)" component=\{AiopsObservabilityPage\}/,
)?.[1];

assert.equal(
  canonicalAiopsRoute,
  '/aiops-observability',
  'the test must derive the canonical AIOps route from App.tsx',
);

test('AiopsLinkedActionBanner renders the linked action with a data-action-id when ?action= is present', () => {
  const html = renderToStaticMarkup(React.createElement(AiopsLinkedActionBanner));

  assert.ok(
    html.includes('data-action-id="finops-reserve-shortfall-svc-123"'),
    'banner should tag itself with data-action-id matching the URL param so the highlight hook can find it',
  );
  assert.ok(
    html.includes('Linked recommendation from AIOps'),
    'banner should announce the AIOps origin so the user knows where they landed',
  );
  assert.ok(
    html.includes('Finops Reserve Shortfall Svc 123'),
    'banner should derive a human-readable label from the action id',
  );
  assert.ok(
    html.includes('href="/aiops-observability"'),
    'banner should offer a Back-to-AIOps link so users can return to the originating signal',
  );
});

test('AiopsLinkedActionBanner prefers ?from= label over slugified action id (Task #35)', () => {
  dom.reconfigure({
    url: 'http://localhost/dashboard/finops?action=finops-reserve-shortfall-svc-123&from=FinOps%3A%20reserve-shortfall%20intervention&src=resource-allocation',
  });

  const html = renderToStaticMarkup(React.createElement(AiopsLinkedActionBanner));

  assert.ok(
    html.includes('FinOps: reserve-shortfall intervention'),
    'banner should display the AIOps-authored label from ?from= instead of slugifying the action id',
  );
  assert.ok(
    !html.includes('Finops Reserve Shortfall Svc 123'),
    'banner should NOT show the slugified id when a real label is supplied',
  );
  assert.ok(
    html.includes('href="/aiops-observability#section-resource-allocation"'),
    'Back-to-AIOps link should preserve the originating section as a hash anchor',
  );
});

test('AiopsLinkedActionBanner links all four known ?src= sections to canonical AIOps anchors', () => {
  const sections = [
    'resource-allocation',
    'automation',
    'value-management',
    'governance',
  ];

  for (const section of sections) {
    dom.reconfigure({
      url: `http://localhost/dashboard/finops?action=finops-x&src=${section}`,
    });

    const html = renderToStaticMarkup(React.createElement(AiopsLinkedActionBanner));
    assert.ok(
      html.includes(`href="${canonicalAiopsRoute}#section-${section}"`),
      `${section} should link to its section anchor on the canonical route from App.tsx`,
    );
  }
});

test('AiopsLinkedActionBanner uses the canonical AIOps route when ?src= is missing', () => {
  dom.reconfigure({
    url: 'http://localhost/dashboard/finops?action=finops-x',
  });

  const html = renderToStaticMarkup(React.createElement(AiopsLinkedActionBanner));

  assert.ok(
    html.includes(`href="${canonicalAiopsRoute}"`),
    'a missing section should link to the canonical AIOps page without a hash',
  );
});

test('AiopsLinkedActionBanner shows the originating signal title and the action label (Task #38)', () => {
  dom.reconfigure({
    url: 'http://localhost/dashboard/finops?action=finops-reserve-shortfall-svc-123&from=FinOps%3A%20reserve-shortfall%20intervention&src=resource-allocation&signal=Over-provisioned%20compute%20on%20payments-api',
  });

  const html = renderToStaticMarkup(React.createElement(AiopsLinkedActionBanner));

  assert.ok(
    html.includes('Over-provisioned compute on payments-api'),
    'banner should display the originating AIOps signal title from ?signal=',
  );
  assert.ok(
    html.includes('FinOps: reserve-shortfall intervention'),
    'banner should still display the agent action label alongside the signal',
  );
  assert.ok(
    html.includes('you were sent here from'),
    'banner should explain the handoff with "you were sent here from <signal> → <action>"',
  );
  assert.ok(
    html.includes('data-testid="text-aiops-linked-signal"'),
    'banner should expose the signal as its own testable element',
  );
});

test('AiopsLinkedActionBanner ignores an unknown ?src= section and falls back to the canonical AIOps route (Task #35)', () => {
  dom.reconfigure({
    url: 'http://localhost/dashboard/finops?action=finops-x&from=Whatever&src=evil%20thing',
  });

  const html = renderToStaticMarkup(React.createElement(AiopsLinkedActionBanner));

  assert.ok(
    html.includes(`href="${canonicalAiopsRoute}"`),
    'unknown section value must link to the canonical AIOps page without a hash',
  );
  assert.ok(!html.includes('section-evil'), 'unknown section value must be ignored, not echoed into href');
});

test('clicking the shared Link navigates to the canonical AIOps pathname and section hash', async () => {
  dom.reconfigure({
    url: 'http://localhost/dashboard/finops?action=finops-x&src=value-management',
  });

  const host = dom.window.document.getElementById('root')!;
  const root = createRoot(host as unknown as Element);
  await act(async () => {
    root.render(React.createElement(AiopsLinkedActionBanner));
  });

  const link = host.querySelector<HTMLAnchorElement>('[data-testid="link-back-to-aiops"]');
  assert.ok(link, 'the banner should render the shared wouter Link');
  assert.equal(
    link.getAttribute('href'),
    `${canonicalAiopsRoute}#section-value-management`,
    'the DOM link href should use the canonical App.tsx route',
  );

  await act(async () => {
    link.dispatchEvent(new dom.window.MouseEvent('click', {
      bubbles: true,
      cancelable: true,
      button: 0,
    }));
  });

  assert.equal(dom.window.location.pathname, canonicalAiopsRoute);
  assert.equal(dom.window.location.hash, '#section-value-management');

  await act(async () => {
    root.unmount();
  });
});

test('AiopsLinkedActionBanner renders nothing when no ?action= param is present', () => {
  dom.reconfigure({ url: 'http://localhost/dashboard/finops' });

  const html = renderToStaticMarkup(React.createElement(AiopsLinkedActionBanner));

  assert.equal(html, '', 'banner should not render anything when there is no AIOps deep-link');
});

test('useActionHighlight scrolls the matching data-action-id row into view and pulses it', async () => {
  // Put the URL back so the hook has an action id to chase.
  dom.reconfigure({ url: 'http://localhost/dashboard/finops?action=finops-reserve-shortfall-svc-123' });

  // Drop a fake "recommendation row" tagged with the same data-action-id —
  // this simulates a real `<ToolCallIntervention actionId={iv.id}>` row inside
  // PendingInterventionsSidecar / ActionItemsPanel on a destination dashboard.
  const target = dom.window.document.createElement('div');
  target.setAttribute('data-action-id', 'finops-reserve-shortfall-svc-123');
  target.textContent = 'Reserve shortfall recommendation';
  dom.window.document.body.appendChild(target);

  let scrollCount = 0;
  (target as unknown as { scrollIntoView: (opts?: ScrollIntoViewOptions) => void }).scrollIntoView = () => {
    scrollCount++;
  };

  // Mount a tiny consumer that drives the real hook end-to-end.
  const Consumer = () => {
    useActionHighlight('finops-reserve-shortfall-svc-123');
    return null;
  };

  const host = dom.window.document.getElementById('root')!;
  const root = createRoot(host as unknown as Element);
  await act(async () => {
    root.render(React.createElement(Consumer));
  });

  // The hook waits one rAF tick before its first selector attempt, then polls
  // every 100ms. Give it a couple of frames + a tick.
  await act(async () => {
    await wait(50);
  });

  assert.equal(scrollCount, 1, 'hook should have called scrollIntoView exactly once on the matching row');
  assert.ok(
    target.classList.contains('action-highlight-pulse'),
    'hook should add the action-highlight-pulse class to the matching row',
  );

  // The pulse class is removed automatically after 2.4s — verify the
  // self-cleanup is wired up.
  await act(async () => {
    await wait(2500);
  });
  assert.equal(
    target.classList.contains('action-highlight-pulse'),
    false,
    'hook should remove the pulse class after the animation window',
  );

  await act(async () => {
    root.unmount();
  });
  target.remove();
});

test('useActionHighlight prefers a real recommendation row over the AIOps banner when both share the same action id', async () => {
  const id = 'finops-precedence-svc-456';
  dom.reconfigure({ url: `http://localhost/dashboard/finops?action=${id}` });

  // The banner (rendered at the top of every dashboard) and the real
  // recommendation row both carry the same data-action-id. The banner is
  // tagged with `data-action-banner` so the hook can de-prioritize it. The
  // contract: the row scrolls/pulses, NOT the banner.
  const banner = dom.window.document.createElement('div');
  banner.setAttribute('data-action-id', id);
  banner.setAttribute('data-action-banner', '');
  banner.textContent = 'Linked recommendation from AIOps';
  dom.window.document.body.appendChild(banner);

  const row = dom.window.document.createElement('div');
  row.setAttribute('data-action-id', id);
  row.textContent = 'Real recommendation row';
  dom.window.document.body.appendChild(row);

  let bannerScrolled = 0;
  let rowScrolled = 0;
  (banner as unknown as { scrollIntoView: () => void }).scrollIntoView = () => {
    bannerScrolled++;
  };
  (row as unknown as { scrollIntoView: () => void }).scrollIntoView = () => {
    rowScrolled++;
  };

  const Consumer = () => {
    useActionHighlight(id);
    return null;
  };
  const host = dom.window.document.getElementById('root')!;
  const root = createRoot(host as unknown as Element);
  await act(async () => {
    root.render(React.createElement(Consumer));
  });
  await act(async () => {
    await wait(50);
  });

  assert.equal(rowScrolled, 1, 'real recommendation row should be the scroll target');
  assert.equal(bannerScrolled, 0, 'banner must NOT win when a real row is present');
  assert.ok(row.classList.contains('action-highlight-pulse'), 'pulse should land on the row');
  assert.equal(
    banner.classList.contains('action-highlight-pulse'),
    false,
    'banner should not be pulsed when a row matches',
  );

  await act(async () => {
    root.unmount();
  });
  banner.remove();
  row.remove();
});

test('useActionHighlight falls back to the AIOps banner when no real row is present', async () => {
  const id = 'finops-fallback-svc-789';
  dom.reconfigure({ url: `http://localhost/dashboard/finops?action=${id}` });

  // Only the banner is on the page — no real recommendation row mounted.
  // After polling exhausts the row-only selector, the hook must fall back to
  // the banner so users still get a visible confirmation.
  const banner = dom.window.document.createElement('div');
  banner.setAttribute('data-action-id', id);
  banner.setAttribute('data-action-banner', '');
  banner.textContent = 'Linked recommendation from AIOps';
  dom.window.document.body.appendChild(banner);

  let bannerScrolled = 0;
  (banner as unknown as { scrollIntoView: () => void }).scrollIntoView = () => {
    bannerScrolled++;
  };

  const Consumer = () => {
    useActionHighlight(id);
    return null;
  };
  const host = dom.window.document.getElementById('root')!;
  const root = createRoot(host as unknown as Element);
  await act(async () => {
    root.render(React.createElement(Consumer));
  });
  // Hook polls 80 times at 100ms ⇒ ~8s before fallback kicks in.
  await act(async () => {
    await wait(8500);
  });

  assert.equal(bannerScrolled, 1, 'banner should be used as fallback when no row matches');
  assert.ok(
    banner.classList.contains('action-highlight-pulse'),
    'fallback banner should still receive the highlight pulse',
  );

  await act(async () => {
    root.unmount();
  });
  banner.remove();
});

test('useActionHighlight matches a row that lists the action id in data-action-ids (multi-id)', async () => {
  // Task #34 — One AIOps callout/intervention row often maps to multiple
  // handoff action-ids (e.g. an AIOps cost-savings callout triggers FinOps,
  // PMO, *and* Planning actions; an OKR intervention row on project X
  // matches `okr-realign-X`). Such rows tag themselves with
  // `data-action-ids="<id1> <id2> ..."` and the hook must locate them via the
  // `~=` selector.
  const id = 'pmo-cost-savings-svc-multi';
  dom.reconfigure({ url: `http://localhost/dashboard/pmo?action=${id}` });

  const row = dom.window.document.createElement('div');
  row.setAttribute(
    'data-action-ids',
    `finops-reserve-shortfall-svc-multi ${id} planning-rightsize-svc-multi`,
  );
  row.textContent = 'Multi-handoff intervention row';
  dom.window.document.body.appendChild(row);

  let rowScrolled = 0;
  (row as unknown as { scrollIntoView: () => void }).scrollIntoView = () => {
    rowScrolled++;
  };

  const Consumer = () => {
    useActionHighlight(id);
    return null;
  };
  const host = dom.window.document.getElementById('root')!;
  const root = createRoot(host as unknown as Element);
  await act(async () => {
    root.render(React.createElement(Consumer));
  });
  await act(async () => {
    await wait(50);
  });

  assert.equal(rowScrolled, 1, 'multi-id row should be the scroll target');
  assert.ok(row.classList.contains('action-highlight-pulse'), 'pulse should land on the multi-id row');

  await act(async () => {
    root.unmount();
  });
  row.remove();
});

test('useActionHighlight is a no-op when no element matches the action id', async () => {
  dom.reconfigure({ url: 'http://localhost/dashboard/finops?action=finops-no-such-row' });

  // No matching element in the DOM. Hook should poll quietly and exit without
  // throwing.
  const Consumer = () => {
    useActionHighlight('finops-no-such-row');
    return null;
  };

  const host = dom.window.document.getElementById('root')!;
  const root = createRoot(host as unknown as Element);
  await act(async () => {
    root.render(React.createElement(Consumer));
  });
  await act(async () => {
    await wait(50);
  });
  await act(async () => {
    root.unmount();
  });

  assert.equal(
    dom.window.document.querySelector('.action-highlight-pulse'),
    null,
    'no element should be pulsed when nothing matches',
  );
});
