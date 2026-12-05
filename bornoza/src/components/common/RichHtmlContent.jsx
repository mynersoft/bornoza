import { isHtmlString, sanitizeHtmlContent } from "@/lib/sanitizeHtml";

export function RichHtmlContent({ content, className = "" }) {
  const raw = String(content || "").trim();
  if (!raw) return null;

  if (!isHtmlString(raw)) {
    return (
      <div className={`bornoza-prose whitespace-pre-wrap ${className}`.trim()}>
        {raw}
      </div>
    );
  }

  const safeHtml = sanitizeHtmlContent(raw);
  if (!safeHtml) return null;

  return (
    <div
      className={`bornoza-prose ${className}`.trim()}
      dangerouslySetInnerHTML={{ __html: safeHtml }}
    />
  );
}
