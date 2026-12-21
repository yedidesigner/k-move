import { useEffect, useState } from "react";
import { FeedbackWorkspace } from "@/components/FeedbackWorkspace";
import { getCourseData } from "@/lib/course-data";
import type { Enrollment } from "@/lib/instructor-api";

type Props = {
  enrollments: Enrollment[];
  userId: string;
  week: number;
  preview?: boolean;
  revision?: number;
  onUploadBusyChange?: (busy: boolean) => void;
};

export function TutoringFeedback({ enrollments, userId, week, preview = false, revision = 0, onUploadBusyChange }: Props) {
  const [uploading, setUploading] = useState(false);
  const [selection, setSelection] = useState("");
  const [testId, setTestId] = useState<string | null>();
  useEffect(() => {
    let active = true;
    async function loadTestStudent() {
      try {
        const { data, error } = await getCourseData(true)
          .from("kmove_feedback_students")
          .select("id")
          .eq("name", "수강생T")
          .maybeSingle();
        if (active) setTestId(error ? null : (data?.id ?? null));
      } catch {
        if (active) setTestId(null);
      }
    }
    void loadTestStudent();
    return () => { active = false; };
  }, [revision]);

  const students = enrollments.filter((row) => row.student_type === "private" && row.status === "active");
  const test = preview || selection === "test";
  const selected = students.find((row) => row.student_id === selection);
  const studentId = test ? testId : selected?.student_id;
  const name = test ? "수강생T" : selected?.name;

  return (
    <section className="iw-section" aria-label="튜터링 자료와 피드백">
      {preview ? (
        <p className="iw-muted">수강생T의 테스트 자료입니다. 직접 업로드하려면 수강생T로 로그인하세요.</p>
      ) : (
        <label className="iw-label max-w-sm">
          튜터링 수강생
          <select className="iw-input" disabled={uploading} value={selection} onChange={(event) => setSelection(event.target.value)}>
            <option value="">수강생 선택</option>
            {students.map((row) => (
              <option key={row.student_id} value={row.student_id}>{row.name}</option>
            ))}
            {testId && <option value="test">수강생T · 테스트 전용</option>}
          </select>
        </label>
      )}
      {testId === null && <p className="iw-muted" role="status">수강생T 테스트 자료를 불러오지 못했습니다.</p>}
      {test && testId === undefined && <p role="status">테스트 자료를 불러오는 중…</p>}
      {studentId && name && (
        <div className="mt-5">
          <h2 className="iw-section-title">{name} · {week}회차{test ? " · 테스트 전용" : ""}</h2>
          <FeedbackWorkspace
            key={revision}
            studentId={studentId}
            studentName={name}
            week={week}
            userId={userId}
            instructor={!preview}
            readOnly={preview}
            imagesOnly
            testFeedback={test}
            onUploadBusyChange={(value) => {
              setUploading(value);
              onUploadBusyChange?.(value);
            }}
          />
        </div>
      )}
    </section>
  );
}
