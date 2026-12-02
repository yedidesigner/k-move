import { useState, type ReactNode } from "react";
import { ContentManager } from "./ContentManager";
import { ClassroomManager } from "./ClassroomManager";
import { ClassroomTestTools } from "./ClassroomTestTools";
import { PageTitle } from "@/components/lms";
import { TutoringScheduleSettings } from "./TutoringScheduleSettings";
import { cn } from "@/lib/utils";

export function SessionManager({
  initialKey,
  testAccountTools,
}: {
  initialKey?: string;
  testAccountTools?: ReactNode;
}) {
  const [tab, setTab] = useState<"classrooms" | "legacy" | "tutoring">(
    initialKey ? "legacy" : "classrooms",
  );
  const [openedSettings, setOpenedSettings] = useState(false);
  return (
    <div>
      <header className="mb-7 border-b border-neutral-300 pb-5">
        <PageTitle
          title="CLASSES"
          description="프로젝트·개인·그룹 교실의 수업과 등록 학생을 관리합니다. 시간은 한국 시간을 기준으로 합니다."
        />
      </header>
      <div
        className="mb-6 flex flex-wrap gap-2 border-b border-border pb-4"
        role="group"
        aria-label="수업 관리 방식"
      >
        {(
          [
            { value: "classrooms", label: "교실 관리" },
            { value: "legacy", label: "K-MOVE 기존 커리큘럼" },
            { value: "tutoring", label: "TUTORING 일정 설정" },
          ] as const
        ).map((item) => (
          <button
            key={item.value}
            type="button"
            aria-pressed={tab === item.value}
            onClick={() => {
              setTab(item.value);
              if (item.value === "tutoring") setOpenedSettings(true);
            }}
            className={cn(
              "min-h-11 border border-border px-4 text-sm",
              tab === item.value ? "bg-foreground text-background" : "bg-card hover:bg-muted",
            )}
          >
            {item.label}
          </button>
        ))}
      </div>
      {tab === "classrooms" && (
        <ClassroomManager
          onLegacyCurriculum={() => setTab("legacy")}
          testAccountTools={testAccountTools ?? <ClassroomTestTools />}
        />
      )}
      {tab === "legacy" && (
        <ContentManager
          key={initialKey ?? "default"}
          initialKind="session"
          sessionOnly
          {...(initialKey ? { initialKey } : {})}
        />
      )}
      {openedSettings && (
        <div hidden={tab !== "tutoring"}>
          <TutoringScheduleSettings />
        </div>
      )}
    </div>
  );
}
