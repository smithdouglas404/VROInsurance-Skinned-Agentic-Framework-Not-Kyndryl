import { useId, useState, type ReactNode } from 'react';
import { ChevronDown, ChevronRight, Wrench, Brain, Link as LinkIcon, AlertCircle, Loader2, CheckCircle2, Database } from 'lucide-react';
import type { UIMessage } from 'ai';
import { MarkdownRenderer } from '@/components/MarkdownRenderer';
import { agentFirstTokens } from '@/lib/designTokens';

/**
 * Renders every part type the AI SDK v5 UIMessage protocol can carry:
 * text, reasoning, tool-* (with state + collapsible input/result),
 * source-url, source-document, data-*, step-start, file. Unknown types
 * are dropped silently so future SDK additions don't crash the chat.
 */

type AnyPart = UIMessage['parts'][number];

interface MessagePartsProps {
  parts: AnyPart[];
  /** Test-id prefix so consumers can scope queries to a specific message. */
  testIdPrefix?: string;
  /** Compact mode tightens spacing for use inside small dialogs. */
  compact?: boolean;
  /**
   * Optional in-app navigation callback forwarded to the markdown renderer
   * so links like `[…](/project/123)` can route via wouter instead of a
   * full page navigation. FullScreenChat passes this to keep its existing
   * link behavior when we render UIMessage parts directly.
   */
  onNavigate?: (path: string) => void;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function partKey(part: AnyPart, index: number) {
  const t = typeof (part as { type?: unknown }).type === 'string' ? (part as { type: string }).type : 'unknown';
  return `${t}-${index}`;
}

/** Remove binary floating-point noise in displayed data, without changing it. */
export function formatToolData(value: unknown): string | undefined {
  if (typeof value === 'string') return value;
  return JSON.stringify(value, (_key, item) =>
    typeof item === 'number' && Number.isFinite(item) && !Number.isInteger(item)
      ? Number(item.toPrecision(15))
      : item,
  2);
}

function CollapsibleBlock({
  icon,
  label,
  children,
  defaultOpen = false,
  testId,
}: {
  icon: ReactNode;
  label: ReactNode;
  children: ReactNode;
  defaultOpen?: boolean;
  testId?: string;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const contentId = useId();
  return (
    <div className="rounded-md border border-slate-200 bg-slate-50 text-xs" data-testid={testId}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={contentId}
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center gap-2 px-2.5 py-1.5 hover:bg-slate-100 rounded-t-md text-slate-700"
      >
        {open ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
        {icon}
        <span className="font-medium">{label}</span>
      </button>
      {open && <div id={contentId} className="px-3 pb-2 pt-1">{children}</div>}
    </div>
  );
}

function ToolPart({ part, testId }: { part: AnyPart; testId?: string }) {
  // Tool part type is `tool-<name>`; lifecycle state is one of
  // input-streaming, input-available, output-available, output-error.
  const p = part as Record<string, unknown>;
  const type = typeof p.type === 'string' ? p.type : 'tool';
  const toolName = type.startsWith('tool-') ? type.slice(5) : type;
  const state = typeof p.state === 'string' ? p.state : 'unknown';
  const input = p.input;
  const output = p.output ?? p.result;
  const resultError = isObject(output) && (output.error || output.ok === false)
    ? (typeof output.error === 'string' ? output.error : 'This data lookup failed; its result was not used.')
    : undefined;
  const errorText = typeof p.errorText === 'string' ? p.errorText : resultError;

  const isError = state === 'output-error' || !!errorText;
  const isDone = state === 'output-available' || state === 'done';
  const isStreaming = state === 'input-streaming' || state === 'input-available';

  return (
    <div className="space-y-1" data-testid={testId}>
      {isStreaming && !isError && (
        <div role="status" className="flex items-center gap-2 text-xs text-slate-500">
          <Loader2 className="h-3 w-3 animate-spin" />
          Checking data…
        </div>
      )}
      {isError && (
        <div role="alert" className="flex items-center gap-2 text-xs text-rose-700">
          <AlertCircle className="h-3 w-3" />
          {errorText || 'Unable to complete this step. Please try again.'}
        </div>
      )}
      <CollapsibleBlock
        icon={<Database className="h-3 w-3" />}
        label={isDone && !isError ? 'Show data used' : 'Show tool details'}
        defaultOpen={false}
      >
    <div
      className="rounded-md border bg-white text-xs overflow-hidden"
      style={{ borderColor: agentFirstTokens.intervention.pending.border }}
    >
      <header
        className="flex items-center gap-2 px-3 py-2"
        style={{ background: agentFirstTokens.intervention.pending.bg }}
      >
        <Wrench className="h-3.5 w-3.5" style={{ color: agentFirstTokens.intervention.pending.accent }} />
        <span className="font-mono text-[11px] font-semibold" style={{ color: agentFirstTokens.intervention.pending.fg }}>
          {toolName}()
        </span>
        <span className="ml-auto flex items-center gap-1 text-[10px] uppercase tracking-wide">
          {isStreaming && (
            <>
              <Loader2 className="h-3 w-3 animate-spin" />
              streaming
            </>
          )}
          {isDone && (
            <>
              <CheckCircle2 className="h-3 w-3 text-emerald-600" />
              done
            </>
          )}
          {isError && (
            <>
              <AlertCircle className="h-3 w-3 text-rose-600" />
              error
            </>
          )}
        </span>
      </header>
      <div className="px-3 py-2 space-y-2">
        {input !== undefined && (
          <CollapsibleBlock icon={<ChevronRight className="h-3 w-3" />} label="Input" defaultOpen={false}>
            <pre className="whitespace-pre-wrap break-words text-[11px] text-slate-700">
              {formatToolData(input)}
            </pre>
          </CollapsibleBlock>
        )}
        {output !== undefined && !isError && (
          <CollapsibleBlock icon={<ChevronRight className="h-3 w-3" />} label="Result" defaultOpen={isDone}>
            <pre className="whitespace-pre-wrap break-words text-[11px] text-slate-700 max-h-48 overflow-auto">
              {formatToolData(output)}
            </pre>
          </CollapsibleBlock>
        )}
      </div>
    </div>
      </CollapsibleBlock>
    </div>
  );
}

function SourcePart({ part, testId }: { part: AnyPart; testId?: string }) {
  const p = part as Record<string, unknown>;
  const url = typeof p.url === 'string' ? p.url : undefined;
  const title = typeof p.title === 'string' ? p.title : url ?? 'Source';
  const sourceId = typeof p.sourceId === 'string' ? p.sourceId : undefined;

  if (url) {
    return (
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1 text-[11px] text-indigo-700 hover:underline bg-indigo-50 border border-indigo-200 rounded px-2 py-0.5 mr-1 mb-1"
        data-testid={testId}
      >
        <LinkIcon className="h-3 w-3" />
        {title}
      </a>
    );
  }
  return (
    <span
      className="inline-flex items-center gap-1 text-[11px] text-slate-700 bg-slate-100 border border-slate-200 rounded px-2 py-0.5 mr-1 mb-1"
      data-testid={testId}
    >
      <LinkIcon className="h-3 w-3" />
      {title}
      {sourceId && <span className="opacity-60">#{sourceId}</span>}
    </span>
  );
}

function ReasoningPart({ part, testId }: { part: AnyPart; testId?: string }) {
  const p = part as Record<string, unknown>;
  const text = typeof p.text === 'string' ? p.text : '';
  return (
    <CollapsibleBlock
      icon={<Brain className="h-3 w-3 text-indigo-500" />}
      label="Reasoning"
      defaultOpen={false}
      testId={testId}
    >
      <p className="whitespace-pre-wrap text-[11px] text-slate-700 italic">{text}</p>
    </CollapsibleBlock>
  );
}

function DataPart({ part, testId }: { part: AnyPart; testId?: string }) {
  const p = part as Record<string, unknown>;
  const type = typeof p.type === 'string' ? p.type : 'data';
  const name = type.startsWith('data-') ? type.slice(5) : type;
  const data = p.data;
  return (
    <CollapsibleBlock
      icon={<Database className="h-3 w-3 text-slate-500" />}
      label={`Data: ${name}`}
      defaultOpen={false}
      testId={testId}
    >
      <pre className="whitespace-pre-wrap break-words text-[11px] text-slate-700">
        {typeof data === 'string' ? data : JSON.stringify(data, null, 2)}
      </pre>
    </CollapsibleBlock>
  );
}

export function MessageParts({ parts, testIdPrefix = 'msg-part', compact = false, onNavigate }: MessagePartsProps) {
  if (!Array.isArray(parts) || parts.length === 0) return null;

  return (
    <div className={compact ? 'space-y-1.5' : 'space-y-2'}>
      {parts.map((part, idx) => {
        const t = isObject(part) && typeof part.type === 'string' ? part.type : 'unknown';
        const key = partKey(part, idx);
        const testId = `${testIdPrefix}-${key}`;

        if (t === 'text') {
          const text = (part as { text?: unknown }).text;
          if (typeof text !== 'string' || text.length === 0) return null;
          return (
            <MarkdownRenderer key={key} content={text} className="text-sm text-slate-800" onNavigate={onNavigate} />
          );
        }
        if (t === 'reasoning') {
          return <ReasoningPart key={key} part={part} testId={testId} />;
        }
        if (t === 'source-url' || t === 'source-document') {
          return <SourcePart key={key} part={part} testId={testId} />;
        }
        if (t.startsWith('tool-')) {
          return <ToolPart key={key} part={part} testId={testId} />;
        }
        if (t.startsWith('data-')) {
          return <DataPart key={key} part={part} testId={testId} />;
        }
        if (t === 'step-start') {
          return (
            <div key={key} className="border-t border-dashed border-slate-200 my-2" data-testid={testId} />
          );
        }
        if (t === 'file') {
          const p = part as Record<string, unknown>;
          const url = typeof p.url === 'string' ? p.url : undefined;
          const filename = typeof p.filename === 'string' ? p.filename : url ?? 'file';
          return (
            <a
              key={key}
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[11px] text-slate-700 bg-slate-100 border border-slate-200 rounded px-2 py-0.5"
              data-testid={testId}
            >
              {filename}
            </a>
          );
        }
        return null;
      })}
    </div>
  );
}

export default MessageParts;
