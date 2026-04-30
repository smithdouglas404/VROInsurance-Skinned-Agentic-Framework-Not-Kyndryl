import type { LayoutSpec } from './componentSpec';

export function moveSectionInSpec(spec: LayoutSpec, from: number, to: number): LayoutSpec {
  const next = spec.sections.slice();
  if (from < 0 || from >= next.length || to < 0 || to >= next.length) return spec;
  const [picked] = next.splice(from, 1);
  next.splice(to, 0, picked);
  return { ...spec, sections: next };
}

export function removeSectionInSpec(spec: LayoutSpec, idx: number): LayoutSpec {
  if (idx < 0 || idx >= spec.sections.length) return spec;
  const next = spec.sections.slice();
  next.splice(idx, 1);
  return { ...spec, sections: next };
}

export function renameSectionInSpec(spec: LayoutSpec, idx: number, title: string): LayoutSpec {
  if (idx < 0 || idx >= spec.sections.length) return spec;
  const next = spec.sections.slice();
  next[idx] = { ...next[idx], title };
  return { ...spec, sections: next };
}

export function moveBlockInSpec(
  spec: LayoutSpec,
  sectionIdx: number,
  from: number,
  to: number,
): LayoutSpec {
  const section = spec.sections[sectionIdx];
  if (!section) return spec;
  if (from < 0 || from >= section.blocks.length) return spec;
  if (to < 0 || to >= section.blocks.length) return spec;
  const blocks = section.blocks.slice();
  const [picked] = blocks.splice(from, 1);
  blocks.splice(to, 0, picked);
  const sections = spec.sections.slice();
  sections[sectionIdx] = { ...section, blocks };
  return { ...spec, sections };
}

export function removeBlockInSpec(
  spec: LayoutSpec,
  sectionIdx: number,
  blockIdx: number,
): LayoutSpec {
  const section = spec.sections[sectionIdx];
  if (!section) return spec;
  if (blockIdx < 0 || blockIdx >= section.blocks.length) return spec;
  const blocks = section.blocks.slice();
  blocks.splice(blockIdx, 1);
  const sections = spec.sections.slice();
  sections[sectionIdx] = { ...section, blocks };
  return { ...spec, sections };
}

export function resizeBlockInSpec(
  spec: LayoutSpec,
  sectionIdx: number,
  blockIdx: number,
  patch: { colSpan?: 1 | 2; rowSpan?: 1 | 2 },
): LayoutSpec {
  const section = spec.sections[sectionIdx];
  if (!section) return spec;
  if (blockIdx < 0 || blockIdx >= section.blocks.length) return spec;
  const block = section.blocks[blockIdx] as { layout?: { colSpan?: 1 | 2; rowSpan?: 1 | 2 } };
  const layout = { ...(block.layout ?? {}), ...patch };
  const blocks = section.blocks.slice();
  blocks[blockIdx] = { ...block, layout } as (typeof section.blocks)[number];
  const sections = spec.sections.slice();
  sections[sectionIdx] = { ...section, blocks };
  return { ...spec, sections };
}
