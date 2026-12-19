import { learningCredits } from "@/lib/learning-credits";

export function LearningCredits({
  sources,
  className,
}: {
  sources: readonly { title: string; url?: string }[];
  className: string;
}) {
  const entries = learningCredits(sources);
  if (!entries.length) return null;
  return (
    <details className={className}>
      <summary>참고 자료</summary>
      <ul>
        {entries.map((c) => (
          <li key={JSON.stringify([c.title, c.url])}>
            <strong>
              {c.url ? (
                <a href={c.url} target="_blank" rel="noopener noreferrer">
                  {c.title} ↗<span className="sr-only"> (새 탭)</span>
                </a>
              ) : (
                c.title
              )}
            </strong>
            {c.author && <span>{c.author}</span>}
          </li>
        ))}
      </ul>
    </details>
  );
}
