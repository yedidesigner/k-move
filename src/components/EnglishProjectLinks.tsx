import { useEffect, useState } from "react";
import { ExternalLink } from "lucide-react";
import { getSupabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";

const projects = [
  {
    id: "arcade",
    title: "Grammar Arcade Lab",
    description: "게임으로 익히는 영문법",
    href: "https://grammar-arcade-lab.vercel.app/",
  },
  {
    id: "mew",
    title: "mew · 매일 조금씩 영어 회화",
    description: "고양이 코치와 함께하는 상황별 영어 회화",
    href: "https://mew-english-yeji.yedi-design.chatgpt.site/",
  },
  {
    id: "giu",
    title: "GIU English Studio",
    description: "직접 쓰고 복습하는 115개 문법 단원",
    href: "https://yeji-english-giu.yedi-design.chatgpt.site/",
  },
];

export function EnglishProjectLinks({ selected }: { selected?: string }) {
  const { user } = useAuth();
  return user && <StudentLinks key={user.id} selected={selected} />;
}
function StudentLinks({ selected }: { selected?: string }) {
  const [state, setState] = useState<"loading" | "eligible" | "unavailable" | "error">("loading");
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let mounted = true;
    async function load() {
      setState("loading");
      const { data, error } = await getSupabase().rpc("kmove_can_study_english");
      if (mounted) setState(error ? "error" : data === true ? "eligible" : "unavailable");
    }
    load().catch(() => {
      if (mounted) setState("error");
    });
    return () => {
      mounted = false;
    };
  }, [attempt]);
  if (state === "loading")
    return (
      <p role="status" className="text-sm">
        수강 권한 확인 중…
      </p>
    );
  if (state === "error")
    return (
      <button onClick={() => retry((n) => n + 1)} className="text-sm underline">
        수강 권한 다시 확인
      </button>
    );
  if (state === "unavailable")
    return <p className="text-sm text-muted-foreground">K-MOVE 수강생 전용 프로젝트입니다.</p>;
  const items = projects.some((p) => p.id === selected)
    ? projects.filter((p) => p.id === selected)
    : projects;
  return (
    <>
      <p className="mb-4 text-sm text-muted-foreground">
        각 프로젝트가 새 탭에서 열립니다. 사이트별 접근 권한이 필요합니다.
      </p>
      <ul className="divide-y divide-border border-y border-border">
        {items.map((p) => (
          <li key={p.id}>
            <a
              href={p.href}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between gap-4 px-3 py-5 hover:bg-muted focus-visible:outline-2"
            >
              <span>
                <strong className="block">{p.title}</strong>
                <span className="mt-1 block text-sm text-muted-foreground">{p.description}</span>
              </span>
              <ExternalLink aria-label="새 탭에서 열기" className="h-4 w-4 shrink-0" />
            </a>
          </li>
        ))}
      </ul>
    </>
  );
}
