'use client';

import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

export function MarkdownMessage({ content }: { content: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    void navigator.clipboard.writeText(content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="group relative">
      <button
        type="button"
        onClick={handleCopy}
        title="Copy response"
        className="absolute right-0 top-0 hidden rounded-md border border-slate-700 bg-slate-800/90 p-1.5 text-slate-300 hover:text-white group-hover:block"
      >
        {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
      </button>
      <div className="prose prose-invert prose-sm max-w-none prose-pre:rounded-lg prose-pre:border prose-pre:border-slate-700 prose-pre:bg-slate-950 prose-code:text-indigo-300">
        <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
      </div>
    </div>
  );
}
