import React from 'react';

function renderTextWithBold(text: string, startKey: number): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  let remaining = text;
  let keyCounter = startKey;

  while (remaining.length > 0) {
    const boldMatch = remaining.match(/\*\*(.+?)\*\*/);
    if (boldMatch && boldMatch.index !== undefined) {
      if (boldMatch.index > 0) {
        parts.push(<span key={`pre${keyCounter++}`}>{remaining.slice(0, boldMatch.index)}</span>);
      }
      parts.push(<strong key={`bold${keyCounter++}`} className="font-semibold text-gray-900">{boldMatch[1]}</strong>);
      remaining = remaining.slice(boldMatch.index + boldMatch[0].length);
      continue;
    }
    parts.push(<span key={`txt${keyCounter++}`}>{remaining}</span>);
    break;
  }
  return parts;
}

function renderInline(text: string, onNavigate?: (path: string) => void): React.ReactNode {
  const parts: React.ReactNode[] = [];
  let remaining = text;
  let keyCounter = 0;

  while (remaining.length > 0) {
    if (onNavigate) {
      const linkMatch = remaining.match(/\[([^\]]+)\]\((proj-[a-z0-9-]+)\)/);
      if (linkMatch && linkMatch.index !== undefined) {
        if (linkMatch.index > 0) {
          const prefix = remaining.slice(0, linkMatch.index);
          parts.push(...renderTextWithBold(prefix, keyCounter));
          keyCounter += 10;
        }
        parts.push(
          <button
            key={`link${keyCounter++}`}
            onClick={() => onNavigate(`/project/${linkMatch[2]}`)}
            className="text-purple-600 hover:text-purple-800 underline font-medium cursor-pointer bg-purple-50 hover:bg-purple-100 px-1 py-0.5 rounded transition-colors"
          >
            {linkMatch[1]}
          </button>
        );
        remaining = remaining.slice(linkMatch.index + linkMatch[0].length);
        continue;
      }
    }

    const boldMatch = remaining.match(/\*\*(.+?)\*\*/);
    if (boldMatch && boldMatch.index !== undefined) {
      if (boldMatch.index > 0) {
        parts.push(<span key={`t${keyCounter++}`}>{remaining.slice(0, boldMatch.index)}</span>);
      }
      parts.push(<strong key={`b${keyCounter++}`} className="font-semibold text-gray-900">{boldMatch[1]}</strong>);
      remaining = remaining.slice(boldMatch.index + boldMatch[0].length);
      continue;
    }

    parts.push(<span key={`r${keyCounter++}`}>{remaining}</span>);
    break;
  }

  return parts.length > 0 ? <>{parts}</> : text;
}

function renderLine(line: string, index: number, onNavigate?: (path: string) => void): React.ReactNode {
  const trimmed = line.trim();

  if (trimmed.startsWith('### ')) {
    return (
      <h4 key={index} className="font-semibold text-purple-700 mt-4 mb-1.5 text-sm uppercase tracking-wide">
        {renderInline(trimmed.slice(4), onNavigate)}
      </h4>
    );
  }
  if (trimmed.startsWith('## ')) {
    return (
      <h3 key={index} className="font-bold text-purple-800 mt-5 mb-2 text-base border-b border-purple-100 pb-1.5">
        {renderInline(trimmed.slice(3), onNavigate)}
      </h3>
    );
  }
  if (trimmed.startsWith('# ')) {
    return (
      <h2 key={index} className="font-bold text-purple-900 text-lg mt-4 mb-3 border-b border-purple-200 pb-2">
        {renderInline(trimmed.slice(2), onNavigate)}
      </h2>
    );
  }

  const numberedMatch = trimmed.match(/^(\d+)\.\s+(.*)/);
  if (numberedMatch) {
    return (
      <div key={index} className="flex gap-3 my-1.5 ml-1">
        <span className="text-purple-600 font-semibold flex-shrink-0 min-w-[1.25rem] text-right">{numberedMatch[1]}.</span>
        <span className="flex-1">{renderInline(numberedMatch[2], onNavigate)}</span>
      </div>
    );
  }

  if (trimmed.startsWith('• ') || trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
    const bulletContent = trimmed.slice(2);
    const leadingSpaces = line.length - line.trimStart().length;
    const indentLevel = Math.floor(leadingSpaces / 2);
    return (
      <div key={index} className="flex gap-2 my-1.5" style={{ marginLeft: indentLevel * 16 }}>
        <span className="text-purple-500 flex-shrink-0 mt-0.5">•</span>
        <span className="flex-1">{renderInline(bulletContent, onNavigate)}</span>
      </div>
    );
  }

  if (trimmed === '') {
    return <div key={index} className="h-2" />;
  }

  return <p key={index} className="my-1.5 leading-relaxed">{renderInline(trimmed, onNavigate)}</p>;
}

interface MarkdownRendererProps {
  content: string;
  onNavigate?: (path: string) => void;
  className?: string;
}

export function MarkdownRenderer({ content, onNavigate, className }: MarkdownRendererProps) {
  const lines = content.split('\n');

  return (
    <div className={`text-sm leading-relaxed ${className || ''}`}>
      {lines.map((line, index) => renderLine(line, index, onNavigate))}
    </div>
  );
}
