/**
 * components/chat/MarkdownContent.tsx
 *
 * Renders assistant message content as Markdown using react-markdown + remark-gfm.
 * Supports: headings, lists, tables, code blocks, inline code, blockquotes,
 *           bold, italic, links, horizontal rules.
 *
 * All rendering is memoised — the markdown only re-parses when content changes.
 * Pure presentation — no hooks, no API calls.
 */

import React, { memo } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { cn } from "@/lib/utils";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface MarkdownContentProps {
  readonly content: string;
  readonly className?: string;
}

// ---------------------------------------------------------------------------
// Custom renderers
// ---------------------------------------------------------------------------

const renderers = {
  // Headings
  h1: ({ children }: { children?: React.ReactNode }) => (
    <h1 className="mb-3 mt-4 text-base font-bold text-slate-900 first:mt-0">{children}</h1>
  ),
  h2: ({ children }: { children?: React.ReactNode }) => (
    <h2 className="mb-2 mt-3 text-sm font-bold text-slate-900 first:mt-0">{children}</h2>
  ),
  h3: ({ children }: { children?: React.ReactNode }) => (
    <h3 className="mb-1.5 mt-2.5 text-sm font-semibold text-slate-800 first:mt-0">{children}</h3>
  ),

  // Paragraphs
  p: ({ children }: { children?: React.ReactNode }) => (
    <p className="mb-2 leading-relaxed text-slate-700 last:mb-0">{children}</p>
  ),

  // Lists
  ul: ({ children }: { children?: React.ReactNode }) => (
    <ul className="mb-2 ml-4 list-disc space-y-0.5 text-slate-700">{children}</ul>
  ),
  ol: ({ children }: { children?: React.ReactNode }) => (
    <ol className="mb-2 ml-4 list-decimal space-y-0.5 text-slate-700">{children}</ol>
  ),
  li: ({ children }: { children?: React.ReactNode }) => (
    <li className="leading-relaxed">{children}</li>
  ),

  // Code
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  code: ({ inline, className, children, ...props }: any) => {
    const isInline = inline as boolean | undefined;
    const lang = (className ?? "").replace("language-", "");
    if (isInline) {
      return (
        <code
          className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-indigo-700"
          {...props}
        >
          {children}
        </code>
      );
    }
    return (
      <div className="mb-3 overflow-hidden rounded-lg border border-slate-200">
        {lang && (
          <div className="flex items-center justify-between border-b border-slate-200 bg-slate-100 px-3 py-1.5">
            <span className="font-mono text-[10px] text-slate-500">{lang}</span>
          </div>
        )}
        <pre className="overflow-x-auto bg-slate-900 p-3.5">
          <code
            className="font-mono text-xs leading-relaxed text-slate-100"
            {...props}
          >
            {children}
          </code>
        </pre>
      </div>
    );
  },

  // Blockquote
  blockquote: ({ children }: { children?: React.ReactNode }) => (
    <blockquote className="mb-2 border-l-2 border-indigo-300 pl-3 text-slate-600 italic">
      {children}
    </blockquote>
  ),

  // Table
  table: ({ children }: { children?: React.ReactNode }) => (
    <div className="mb-3 overflow-x-auto rounded-lg border border-slate-200">
      <table className="w-full text-xs">{children}</table>
    </div>
  ),
  thead: ({ children }: { children?: React.ReactNode }) => (
    <thead className="bg-slate-50 text-slate-600">{children}</thead>
  ),
  tbody: ({ children }: { children?: React.ReactNode }) => (
    <tbody className="divide-y divide-slate-100">{children}</tbody>
  ),
  tr: ({ children }: { children?: React.ReactNode }) => (
    <tr className="hover:bg-slate-50/50 transition-colors">{children}</tr>
  ),
  th: ({ children }: { children?: React.ReactNode }) => (
    <th className="px-3 py-2 text-left font-semibold text-slate-700">{children}</th>
  ),
  td: ({ children }: { children?: React.ReactNode }) => (
    <td className="px-3 py-2 text-slate-600">{children}</td>
  ),

  // Horizontal rule
  hr: () => <hr className="my-3 border-slate-200" />,

  // Links — open in new tab, security hardened
  a: ({ href, children }: { href?: string; children?: React.ReactNode }) => (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="text-indigo-600 underline underline-offset-2 hover:text-indigo-800 transition-colors"
    >
      {children}
    </a>
  ),

  // Strong / Em
  strong: ({ children }: { children?: React.ReactNode }) => (
    <strong className="font-semibold text-slate-900">{children}</strong>
  ),
  em: ({ children }: { children?: React.ReactNode }) => (
    <em className="italic text-slate-700">{children}</em>
  ),
};

// ---------------------------------------------------------------------------
// Component — memoised so it only re-renders when content changes
// ---------------------------------------------------------------------------

function MarkdownContentInner({ content, className }: MarkdownContentProps) {
  return (
    <div className={cn("text-sm leading-relaxed", className)}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={renderers}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}

const MarkdownContent = memo(MarkdownContentInner);
MarkdownContent.displayName = "MarkdownContent";
export default MarkdownContent;
