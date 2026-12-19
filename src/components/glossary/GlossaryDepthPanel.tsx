import { LearningCredits } from "../LearningCredits";
import { GlossaryTermLink } from "./GlossaryTermLink";
import { GLOSSARY } from "@/data/glossary";
import { getGlossaryDepth } from "@/data/glossary-depth";
import { TOPICS, sourceReference } from "@/data/design-sources";
import "./glossary-depth.css";

export function GlossaryDepthPanel({ termId }: { termId: string }) {
  const profile = getGlossaryDepth(termId);
  if (!profile) return null;
  const topic = TOPICS.find((item) => item.id === profile.topic);
  return (
    <section className="gd-panel" aria-label="용어 실무 해설" data-depth-term={termId}>
      <header className="gd-heading">
        <span>{topic?.label}</span>
        <h3>왜 이렇게 설계할까?</h3>
        <p>{profile.essential}</p>
      </header>
      <details className="gd-disclosure" open>
        <summary>
          실무에 적용하기 <span>상황과 선택</span>
        </summary>
        <p className="gd-example-note">
          학습용 가상 상황 · 적용 방식은 제품과 사용자 맥락에 따라 달라집니다.
        </p>
        <dl className="gd-reading">
          <div>
            <dt>상황</dt>
            <dd>{profile.application.scenario}</dd>
          </div>
          <div>
            <dt>설계 판단</dt>
            <dd>{profile.application.decision}</dd>
          </div>
        </dl>
      </details>
      <details className="gd-disclosure">
        <summary>
          판단 기준 더 보기 <span>한계와 검증</span>
        </summary>
        <dl className="gd-reading">
          <div>
            <dt>한계·트레이드오프</dt>
            <dd>{profile.critique.tradeoff}</dd>
          </div>
          <div>
            <dt>확인할 근거</dt>
            <dd>{profile.critique.evidence}</dd>
          </div>
        </dl>
      </details>
      {profile.confusedWith.length > 0 && (
        <section className="gd-comparison" aria-label="헷갈리는 용어 구분">
          <h4>헷갈리는 용어 구분</h4>
          <ul>
            {profile.confusedWith.map((item) => {
              const other = GLOSSARY.find((entry) => entry.id === item.id);
              return other ? (
                <li key={item.id}>
                  <GlossaryTermLink termId={other.id}>
                    <span lang="en">{other.english}</span>
                    <span>{other.korean} ↗</span>
                  </GlossaryTermLink>
                  <p>{item.difference}</p>
                </li>
              ) : null;
            })}
          </ul>
        </section>
      )}
    </section>
  );
}

export function GlossarySourceDetails({ termId }: { termId: string }) {
  const profile = getGlossaryDepth(termId);
  if (!profile) return null;
  const sources = [
    ...profile.sourceRefs.map((citation) => ({ title: sourceReference(citation).title })),
    ...(profile.webReferences ?? []),
  ];
  return <LearningCredits className="gd-sources gd-source-footer" sources={sources} />;
}
