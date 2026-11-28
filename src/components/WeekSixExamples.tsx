import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Check, Copy, ExternalLink } from "lucide-react";
import { WEEK_SIX_CANDIDATES, WEEK_SIX_RUBRIC, WEEK_SIX_TEMPLATES } from "@/data/week-six-practice";

export function SourceLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a className="s06-source" href={href} target="_blank" rel="noopener noreferrer">
      {children}
      <ExternalLink size={14} aria-hidden="true" />
      <span className="sr-only"> (새 창)</span>
    </a>
  );
}

export function SheetTemplate({ index }: { index: number }) {
  const template = WEEK_SIX_TEMPLATES[index]!;
  const id = useId();
  const field = useRef<HTMLTextAreaElement>(null);
  const [state, setState] = useState<"idle" | "copied" | "manual">("idle");
  useEffect(() => {
    if (state === "manual") {
      field.current?.focus();
      field.current?.select();
    }
  }, [state]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(template.text);
      setState("copied");
    } catch {
      setState("manual");
      // A second manual copy should also reselect the full range.
      field.current?.focus();
      field.current?.select();
    }
  }
  return (
    <section className="s06-template" aria-label={template.tab + " 양식"}>
      <div className="s06-heading-row">
        <h3>{template.tab}</h3>
        <button className="s06-button" type="button" onClick={() => void copy()}>
          {state === "copied" ? (
            <Check size={16} aria-hidden="true" />
          ) : (
            <Copy size={16} aria-hidden="true" />
          )}
          {state === "copied" ? "양식 다시 복사" : "시트 양식 복사"}
        </button>
      </div>
      <p>{template.note}</p>
      <p className="s06-small">
        새 탭은 A1에 붙여넣으세요. 작성 중인 탭에는 빠진 항목만 추가하세요.
      </p>
      {state !== "idle" && (
        <p role="status">
          {state === "copied"
            ? "양식을 복사했습니다."
            : "양식 전체를 선택했습니다. 복사한 뒤 시트에 붙여넣으세요."}
        </p>
      )}
      {state === "manual" && (
        <>
          <label htmlFor={id} className="s06-small">
            수동 복사용 양식
          </label>
          <textarea
            ref={field}
            id={id}
            rows={5}
            readOnly
            value={template.text}
            className="s06-textarea"
          />
        </>
      )}
    </section>
  );
}

export function MarketExample() {
  return (
    <>
      <section className="s06-example">
        <h3>미국 설립 근거를 한 행에 쓰는 법</h3>
        <dl className="s06-definitions">
          <div>
            <dt>브랜드</dt>
            <dd>Stumptown Coffee Roasters · 스페셜티 커피</dd>
          </div>
          <div>
            <dt>설립 근거</dt>
            <dd>
              공식 연혁에서 1999년 미국 오리건주 포틀랜드에서 창업했다고 밝힌다. 이 문장이 있는
              페이지 주소를 ‘설립 근거 URL’에 넣는다.
            </dd>
          </div>
        </dl>
        <SourceLink href="https://www.stumptowncoffee.com/pages/our-story">
          Stumptown 공식 연혁 확인
        </SourceLink>
      </section>
      <section className="s06-reference">
        <h3>미국 시장 메모 작성법</h3>
        <p>
          ‘미국에서 원두의 맛과 구독을 뜻하는 두 검색어의 관심도는 같은 기간에 어떻게
          움직였을까?’라는 질문으로 시작하세요. 그래프에서 읽은 사실을 적고, 그 사실이 웹사이트의
          정보 배치에 던지는 질문을 따로 씁니다.
        </p>
        <ol className="s06-plain-list">
          <li>
            <strong>조건 설정</strong> Google Trends에서 <span lang="en">coffee tasting notes</span>
            와 <span lang="en">coffee subscription</span>을 같은 그래프에 검색어로 추가합니다.
            지역은 미국, 기간은 지난 12개월, 검색 유형은 웹 검색으로 맞추세요.
          </li>
          <li>
            <strong>근거 기록</strong> 비교한 기간·검색어·확인일과 공유 URL을 남기고, 그래프에
            실제로 보이는 변화 한 가지를 씁니다. 0~100은 선택한 범위의 상대적 검색 관심도입니다.
            판매량이나 시장점유율을 구하려면 별도 자료가 필요합니다.
          </li>
          <li>
            <strong>디자인 질문</strong> ‘원두 목록은 맛으로 고르는 방문자와 구독하려는 방문자에게
            각각 어떤 단서를 주는가?’처럼 사이트에서 직접 확인할 질문으로 끝내세요.
          </li>
        </ol>
        <div className="s06-links">
          <SourceLink href="https://trends.google.com/trends/explore?date=today%2012-m&geo=US&q=coffee%20tasting%20notes,coffee%20subscription">
            미국 검색어 비교 열기
          </SourceLink>
          <SourceLink href="https://support.google.com/trends/answer/4365533?hl=ko">
            Google Trends 지표 읽는 법
          </SourceLink>
        </div>
        <details className="s06-details">
          <summary>데이터가 적거나 Deep Research를 사용할 때</summary>
          <p>
            검색량이 적어 0이 많으면 더 넓은 업종 검색어로 다시 비교하고 변경한 조건을 기록하세요.
            Gemini Deep Research로 보완할 때는 “미국 시장에서 이 과업과 관련된 근거를 찾아 발행
            기관·날짜·원문 URL·자료의 한계를 정리해줘”라고 요청하세요. 원문을 열고 대상 시장과 조사
            기간이 맞는지 확인한 자료만 인용합니다.
          </p>
        </details>
      </section>
      <SheetTemplate index={0} />
    </>
  );
}

const coffees = [
  { name: "Daybreak", flavor: "오렌지 · 재스민", color: "sun" },
  { name: "Nightfall", flavor: "코코아 · 헤이즐넛", color: "night" },
] as const;

export function ObservationExample() {
  const [variant, setVariant] = useState<"current" | "proposal">("current");
  const [detail, setDetail] = useState<number | null>(null);
  const [returns, setReturns] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const productButtons = useRef<(HTMLButtonElement | null)[]>([]);
  const returnFocus = useRef<number | null>(null);
  useEffect(() => {
    if (detail !== null) heading.current?.focus();
    else if (returnFocus.current !== null) {
      productButtons.current[returnFocus.current]?.focus();
      returnFocus.current = null;
    }
  }, [detail]);
  function switchVariant(next: typeof variant) {
    if (next === variant) return;
    returnFocus.current = null;
    setVariant(next);
    setDetail(null);
    setReturns(0);
  }
  const product = detail === null ? null : coffees[detail];
  return (
    <>
      <section className="s06-example">
        <h3>두 원두의 향미를 직접 찾아보세요</h3>
        <p>
          가상 원두몰 A의 연습 화면입니다. 현재 목록에서 두 상품의 향미를 확인한 뒤, 개선 시안에서
          같은 일을 해 보세요.
        </p>
        <div role="group" aria-label="연습 화면 선택" className="s06-switch">
          <button
            type="button"
            aria-pressed={variant === "current"}
            onClick={() => switchVariant("current")}
          >
            현재 목록
          </button>
          <button
            type="button"
            aria-pressed={variant === "proposal"}
            onClick={() => switchVariant("proposal")}
          >
            개선 시안
          </button>
        </div>
        <div className="s06-demo" role="group" aria-label="원두 비교 연습">
          <div className="s06-demo-top">
            <span>원두몰 A · {product ? "상품 상세" : "상품 목록"}</span>
            <span aria-live="polite">목록 복귀 {returns}회</span>
          </div>
          {product && detail !== null ? (
            <div className="s06-coffee-detail">
              <h4 ref={heading} tabIndex={-1} lang="en">
                {product.name}
              </h4>
              <p>향미 · {product.flavor}</p>
              <p className="s06-small">홀빈 · 200 g</p>
              <button
                type="button"
                className="s06-button"
                onClick={() => {
                  returnFocus.current = detail;
                  setReturns((n) => n + 1);
                  setDetail(null);
                }}
              >
                목록으로 돌아가기
              </button>
            </div>
          ) : (
            <div className="s06-coffees">
              {coffees.map((coffee, i) => (
                <div key={coffee.name} className="s06-coffee">
                  <span className={"s06-swatch " + coffee.color} aria-hidden="true" />
                  <strong lang="en">{coffee.name}</strong>
                  <span className="s06-small">홀빈 · 200 g</span>
                  {variant === "proposal" && (
                    <span className="s06-flavor">향미 · {coffee.flavor}</span>
                  )}
                  <button
                    ref={(node) => {
                      productButtons.current[i] = node;
                    }}
                    type="button"
                    className="s06-text-button"
                    aria-label={coffee.name + " 상세 보기"}
                    onClick={() => setDetail(i)}
                  >
                    상세 보기
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
        <dl className="s06-definitions">
          <div>
            <dt>관찰한 사실</dt>
            <dd>
              현재 목록에는 이름과 중량이 보인다. 두 향미를 확인하려면 첫 상세를 열고 목록으로
              돌아와 두 번째 상세를 연다.
            </dd>
          </div>
          <div>
            <dt>예상되는 어려움</dt>
            <dd>
              첫 원두의 맛을 기억하면서 두 번째 원두와 비교해야 할 수 있다. 실제 방문자가 얼마나
              어려워하는지는 추가 관찰이 필요하다.
            </dd>
          </div>
          <div>
            <dt>개선 가설</dt>
            <dd>
              같은 위치에 향미를 한 줄씩 표시하면 목록에서 두 원두의 차이를 설명할 수 있을 것이다.
            </dd>
          </div>
        </dl>
      </section>
      <section className="s06-reference">
        <h3>실제 사이트에서 비교할 요소</h3>
        <p>
          Counter Culture Coffee의 원두 목록에서 Big Trouble과 Hologram을 찾아보세요. 각 제품에 어떤
          향미 단어가 붙어 있는지, 모바일에서도 목록에서 두 제품을 비교할 수 있는지 확인하세요.
        </p>
        <SourceLink href="https://counterculturecoffee.com/collections/coffee">
          Counter Culture Coffee 원두 목록
        </SourceLink>
        <details className="s06-details">
          <summary>캡처에서 디자이너가 짚을 세 가지</summary>
          <dl className="s06-definitions">
            <div>
              <dt>정보 위계</dt>
              <dd>
                제품명·향미·가격이 어떤 순서와 크기로 보이는가? 모바일에서 첫 화면 밖으로 밀린
                정보도 적는다.
              </dd>
            </div>
            <div>
              <dt>상호작용</dt>
              <dd>
                필터를 선택한 상태와 해제 방법이 보이는가? 상세에서 돌아왔을 때 선택과 목록 위치가
                유지되는지 직접 확인한다.
              </dd>
            </div>
            <div>
              <dt>접근성</dt>
              <dd>
                색과 함께 향미를 설명하는 텍스트가 있는가? PC에서 Tab 키를 눌러 어느 상품에 포커스가
                있는지 볼 수 있는가?
              </dd>
            </div>
          </dl>
        </details>
      </section>
    </>
  );
}

export function ComparisonExample() {
  return (
    <>
      <section>
        <h3>후보 선정 기준표</h3>
        <p className="s06-section-intro">
          높은 점수는 이번 개인 리디자인의 대상으로 삼을 이유가 크다는 뜻입니다. 세 기준의 비중은
          같고, 합계는 9점입니다.
        </p>
        <div className="s06-rubric">
          {WEEK_SIX_RUBRIC.map((criterion) => (
            <div key={criterion.name}>
              <h4>{criterion.name}</h4>
              <dl>
                {[criterion.low, criterion.middle, criterion.high].map((anchor, i) => (
                  <div key={anchor}>
                    <dt>{i + 1}점</dt>
                    <dd>{anchor}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ))}
        </div>
      </section>
      <section className="s06-example">
        <h3>같은 과업으로 평가한 세 후보</h3>
        <p>가상 원두몰 세 곳에서 ‘두 원두의 향미 비교’를 시도한 경우입니다.</p>
        <table className="s06-scores">
          <caption className="sr-only">가상 후보 3곳의 항목별 점수와 총점</caption>
          <thead>
            <tr>
              <th scope="col">후보</th>
              {WEEK_SIX_RUBRIC.map((c) => (
                <th scope="col" key={c.name}>
                  {c.short}
                </th>
              ))}
              <th scope="col">합계</th>
            </tr>
          </thead>
          <tbody>
            {WEEK_SIX_CANDIDATES.map((c) => (
              <tr key={c.name}>
                <th scope="row">{c.name}</th>
                {c.scores.map((score, i) => (
                  <td key={WEEK_SIX_RUBRIC[i]!.short}>{score}</td>
                ))}
                <td>
                  <strong>{c.scores.reduce<number>((a, b) => a + b, 0)}점</strong>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <dl className="s06-definitions">
          {WEEK_SIX_CANDIDATES.map((c) => (
            <div key={c.name}>
              <dt>{c.name}</dt>
              <dd>{c.reason}</dd>
            </div>
          ))}
        </dl>
      </section>
      <details className="s06-details">
        <summary>경쟁사와 벤치마크는 어떻게 활용하나?</summary>
        <p>
          직접 경쟁사는 같은 방문자의 같은 일을 해결하는 브랜드입니다. 세 후보를 비교할 때는 과업과
          조건을 맞춥니다. 벤치마크는 다른 업종에서도 찾을 수 있습니다. 예를 들어 향수를 향조로
          구분하는 카드에서 원두 향미의 표시 방식을 참고할 수 있습니다. 주소·참고할 원리·우리
          브랜드에 맞게 바꿀 점을 함께 적으세요.
        </p>
      </details>
      <SheetTemplate index={1} />
    </>
  );
}

export function BriefExample() {
  return (
    <>
      <section className="s06-example">
        <h3>완성 예시 · 원두몰 A의 리디자인 브리프</h3>
        <p>가상 사례입니다. 앞 교시의 캡처와 점수에서 출발해 실제로 만들 화면까지 정했습니다.</p>
        <dl className="s06-definitions">
          <div>
            <dt>방문자와 목표</dt>
            <dd>
              원두를 선물하려는 첫 구매자가 맛이 다른 두 상품을 고르고, 선택 이유를 향미 한
              가지씩으로 설명한다.
            </dd>
          </div>
          <div>
            <dt>선정 이유</dt>
            <dd>
              A는 맛을 비교할 때 상세 두 곳을 오간 기록이 있고 목록과 상세만 수정해도 된다. B는
              목록에서 이미 비교할 수 있고, C는 회원 추천 시스템까지 손봐야 한다.
            </dd>
          </div>
          <div>
            <dt>유지할 특징</dt>
            <dd>
              Daybreak와 Nightfall을 구분하는 패키지 색과 제품명은 살린다. 기존 구매자가 제품을
              알아보는 단서이기 때문이다.
            </dd>
          </div>
          <div>
            <dt>바꿀 화면</dt>
            <dd>
              PC 목록에서는 두 카드의 향미를 같은 줄에 놓는다. 모바일에서는 각 카드의 제품명 바로
              아래에 향미를 보인다. 상세 첫 화면에서도 같은 단어와 순서를 쓴다. 결제와 구독은 이번
              범위에서 제외한다.
            </dd>
          </div>
          <div>
            <dt>검증 계획</dt>
            <dd>
              시안 제작 후 3명에게 도움 없이 두 원두의 향미를 설명해 달라고 한다. ‘두 상품에 맞는
              향미를 각각 하나 말함’을 성공으로 정하고, 성공 인원/3명과 목록 복귀 횟수를 기록한다.
              현재 사용자 성공률은 미측정이다.
            </dd>
          </div>
        </dl>
      </section>
      <details className="s06-details">
        <summary>선택 실습 · 브리프를 Gemini 기획안과 Stitch 시안으로 연결하기</summary>
        <p>
          03 탭에서 근거·범위·검증 계획을 Gemini에 붙이고 “각 화면에서 필요한 정보, 순서, 방문자가
          할 행동을 표로 정리해줘. 내가 정한 범위 밖의 기능은 별도 제안으로 표시해줘”라고
          요청하세요. 이 표를 Stitch의 PC·모바일 시안 지시문으로 사용하고, 처음 정한 과업으로 두
          시안을 점검합니다.
        </p>
      </details>
      <SheetTemplate index={2} />
    </>
  );
}

export function SubmissionChecks() {
  return (
    <section className="s06-example">
      <h3>제출 직전, 세 탭에서 확인할 것</h3>
      <dl className="s06-definitions">
        <div>
          <dt>01 조사표</dt>
          <dd>
            미국에서 시작한 브랜드 10곳 이상. 공식 설립 근거와 직접 본 페이지 주소, 화면 관찰,
            출처가 있는 미국 시장 메모가 있다.
          </dd>
        </div>
        <div>
          <dt>02 비교표</dt>
          <dd>
            후보 세 곳에 같은 과업을 적용했다. 각각 캡처와 화면 주소, 유지할 요소, 세 항목의 점수와
            이유가 있다.
          </dd>
        </div>
        <div>
          <dt>03 브리프</dt>
          <dd>
            한 곳을 정한 이유와 다른 두 곳의 보류 이유가 있다. 바꿀 PC·모바일 화면과 나중에 확인할
            성공 기준을 짚을 수 있다.
          </dd>
        </div>
      </dl>
    </section>
  );
}
