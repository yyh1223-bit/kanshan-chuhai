type SourceLinkProps = {
  url?: string;
  label?: string;
  className?: string;
};

/** 只放行 http/https，避免把 javascript: 之类的地址渲染成可点链接 */
function safeHref(url?: string): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

/**
 * 标题旁的「原文 ↗」入口。
 * 页面正文会被翻译成中文，英文原文不再占版面，所以每条来源都要留一个能回到原文的入口。
 */
export function SourceLink({ url, label = '原文', className = '' }: SourceLinkProps) {
  const href = safeHref(url);
  if (!href) return null;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={`inline-flex items-center gap-0.5 text-xs font-medium text-[#1D4ED8] hover:underline ${className}`}
    >
      {label}
      <span aria-hidden="true">↗</span>
    </a>
  );
}
