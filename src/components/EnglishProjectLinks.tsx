import { useEffect, useState } from "react";
import { ChevronRight, ExternalLink } from "lucide-react";
import { getSupabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";

const projects = [
  {
    id: "giu",
    title: "GIU English Studio",
    description: "시스템 완성 + 디자인 수정중",
    href: "/english-lab?app=giu",
  },
  {
    id: "mew",
    title: "mew · 매일 조금씩 영어 회화",
    description: "시안 완성 + 진행중",
    href: "/english-lab?app=mew",
  },
  {
    id: "arcade",
    title: "Grammar Arcade Lab",
    description: "시안 완성 + 진행중",
    href: "/english-lab?app=arcade",
  },
];

export function EnglishProjectLinks({ selected }: { selected?: string | undefined }) {
  const { user, studentPreviewTrack } = useAuth();
  if (studentPreviewTrack && studentPreviewTrack !== "K")
    return <p className="text-sm text-muted-foreground">K-MOVE 수강생 전용 프로젝트입니다.</p>;
  return user && <StudentLinks key={user.id} selected={selected} />;
}
function StudentLinks({ selected }: { selected?: string | undefined }) {
  const { isStudentPreview } = useAuth();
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
        {isStudentPreview
          ? "미리보기에서 연습한 내용은 저장되지 않습니다."
          : "프로젝트를 선택하면 새 탭에서 열립니다. 학습 기록은 내 K-MOVE 계정에 저장됩니다."}
      </p>
      <ul className="divide-y divide-border border-y border-border">
        {items.map((p) => (
          <li key={p.id}>
            <a
              href={p.href}
              target={isStudentPreview ? undefined : "_blank"}
              rel="noopener noreferrer"
              className="flex items-center justify-between gap-4 px-3 py-5 hover:bg-muted focus-visible:outline-2"
            >
              <span>
                <strong className="block">{p.title}</strong>
                <span className="mt-1 block text-sm text-muted-foreground">{p.description}</span>
              </span>
              {isStudentPreview ? (
                <ChevronRight aria-hidden className="h-4 w-4 shrink-0" />
              ) : (
                <ExternalLink aria-label="새 탭에서 열기" className="h-4 w-4 shrink-0" />
              )}
            </a>
          </li>
        ))}
      </ul>
    </>
  );
}
