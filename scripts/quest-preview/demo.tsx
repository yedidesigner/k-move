import { NotebookPreview } from "./notebook";
import { isNotebook, preparePracticeAccount } from "./notebook-fixture";
import { createRoot } from "react-dom/client";
import { QuestProvider, useQuestV1 } from "../../src/quest/lib/quest-provider";
import Workspace from "../../src/quest/app/Workspace";
import { PreviewEditor } from "./preview-catalog";
import { createCollection } from "./collection";
import { isInstructor, isStudy, isLibrary, student, isCollection } from "./offline";
import { demoHelperAddBooks } from "../../src/lib/preview-demo";
import { adoptInitialPet } from "../../src/quest/lib/engine";
import type { PetLevel } from "../../src/quest/lib/v2-assets";

const studyKey = "quest-v2-test:local:student:offline-study-01";
const storeAvailable = (() => {
  try {
    localStorage.getItem(studyKey);
    if (isNotebook) preparePracticeAccount();
    if (isCollection) {
      const track = "local:student:offline-collection-07";
      const key = "quest-v2-test:" + track;
      if (!localStorage.getItem(key))
        localStorage.setItem(key, JSON.stringify(createCollection("preview:" + track)));
    }
    if (isStudy && !localStorage.getItem(studyKey)) {
      // Reuse the test account engine without modifying the regular QA workspace.
      const actor = "preview:local:student:offline-study-01";
      const books = demoHelperAddBooks("fixture-" + crypto.randomUUID(), "수강생K", 91);
      const adopted = adoptInitialPet(books, {
        avatarStyle: "bob",
        species: "cat",
        variant: "cat-ginger",
        name: "별이",
        pledged: true,
        nowIso: new Date().toISOString(),
      });
      localStorage.setItem(studyKey, JSON.stringify({ ...adopted.state, ownerId: actor }));
    }
    return true;
  } catch {
    return false;
  }
})();
function Demo() {
  const quest = useQuestV1();
  if (!quest?.sandbox || quest.loading) return <p>테스트 계정을 불러오는 중입니다.</p>;
  if (isNotebook)
    return storeAvailable ? (
      <NotebookPreview />
    ) : (
      <p>
        바로 체험에는 브라우저 저장 공간이 필요합니다.{" "}
        <a href="./index.html?library">학생 도서관 열기</a>
      </p>
    );
  function showLevel(level: PetLevel) {
    const current = JSON.parse(localStorage.getItem(studyKey) ?? "null");
    if (current?.ownerId !== "preview:local:student:offline-study-01") return;
    localStorage.setItem(studyKey, JSON.stringify({ ...current, petLevel: level }));
    location.reload();
  }
  return (
    <>
      <aside className="qa-bar">
        오프라인 테스트 ·{" "}
        {isInstructor ? "강사" : isStudy ? "서재" : isCollection ? "410권 소장" : "학생"} ·
        {storeAvailable
          ? "이 브라우저에만 저장됩니다."
          : "저장소가 차단되어 새로고침하면 기록이 사라질 수 있어요."}
        <a
          href={
            "./index.html?library&" +
            (isInstructor
              ? "teacher"
              : isStudy
                ? "study"
                : isCollection
                  ? "collection"
                  : "student=" + student)
          }
        >
          도서관 바로가기
        </a>
        <a
          href={
            "./index.html?resources&" +
            (isInstructor
              ? "teacher"
              : isStudy
                ? "study"
                : isCollection
                  ? "collection"
                  : "student=" + student)
          }
        >
          학습자료 바로가기
        </a>
        <a href="./index.html?notebook">따라쓰기 바로 체험</a>
        {!isCollection && <a href="./index.html?collection">410권 소장 체험</a>}
        {!isStudy && !isInstructor && !isCollection && (
          <select
            aria-label="가상 학생 선택"
            value={student}
            onChange={(e) => {
              location.href = "./index.html?library&student=" + e.target.value;
            }}
          >
            {Array.from({ length: 15 }, (_, i) => String(i + 1).padStart(2, "0")).map((id) => (
              <option key={id} value={id}>
                가상 학생 {id}
              </option>
            ))}
          </select>
        )}
        {isStudy || isCollection ? (
          <a href="./index.html">학생 체험으로 돌아가기</a>
        ) : (
          <a href="./index.html?study">91권 서재 체험</a>
        )}
        {isStudy && storeAvailable && (
          <>
            반려동물 미리보기{" "}
            {([1, 2, 3] as const).map((level) => (
              <button
                key={level}
                aria-pressed={quest.account.petLevel === level}
                onClick={() => showLevel(level)}
              >
                Lv.{level}
              </button>
            ))}
          </>
        )}
        <a
          href={
            isLibrary
              ? isInstructor
                ? "./index.html?library"
                : "./index.html?library&teacher"
              : isInstructor
                ? "./index.html"
                : "./index.html?teacher"
          }
        >
          {isInstructor ? "학생" : "강사"} 체험으로 전환
        </a>
        {isInstructor && <PreviewEditor />}
      </aside>
      <Workspace
        demoHome="./index.html"
        sandbox={quest.sandbox}
        preview={false}
        instructor={isInstructor}
        initialTab={isLibrary ? 6 : 4}
      />
    </>
  );
}
createRoot(document.getElementById("root")!).render(
  <QuestProvider>
    <Demo />
  </QuestProvider>,
);
