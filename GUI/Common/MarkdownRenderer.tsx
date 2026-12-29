import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import './markdown.css';

export interface MarkdownRendererProps {
  content: string;
  className?: string;
}

function stripFrontmatter(markdown: string): string {
  const normalized = markdown.startsWith('\uFEFF') ? markdown.slice(1) : markdown;
  const match = normalized.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n+|$)/);
  if (!match) return normalized;
  const lines = match[1].split(/\r?\n/).filter((line) => line.trim().length > 0);
  const looksLikeYaml =
    lines.length > 0 &&
    lines.every((line) => /^[A-Za-z0-9_-]+\s*:|^\s+/.test(line));
  return looksLikeYaml ? normalized.slice(match[0].length) : normalized;
}

export function MarkdownRenderer({
  content,
  className = '',
}: MarkdownRendererProps) {
  const body = stripFrontmatter(content);

  return (
    <div className={`rd-md ${className}`.trim()}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          table: ({ children }) => (
            <div className="rd-md-table-wrap">
              <table>{children}</table>
            </div>
          ),
          a: ({ href, children }) => (
            <a href={href} target="_blank" rel="noreferrer noopener">
              {children}
            </a>
          ),
        }}
      >
        {body}
      </ReactMarkdown>
    </div>
  );
}
