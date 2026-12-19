import { strict as check } from "node:assert";
const escape = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );
// This display check intentionally reuses existing text. Never embed an edition or instructor JSON.
export function studentPreview(snapshot, credits) {
  const topics = [
    ["폰트와 서체", "typography-reading", 1, ["typeface", "font", "type-classification"]],
    [
      "글자와 글줄 사이의 간격",
      "typography-spacing",
      1,
      ["kerning", "tracking", "leading", "line-length"],
    ],
  ];
  const parts = topics.map(([title, id, index, terms], i) => {
    const guide = snapshot.guides.find((g) => g.id === id);
    const body = guide.sections[index];
    const selected = terms.map((t) => snapshot.terms.find((a) => a.id === t));
    const termSources = terms.flatMap((term) => {
      const record = snapshot.items.find((t) => t.key === "glossary:" + term);
      return [
        ...record.refs.map((ref) => snapshot.sources.find((src) => src.id === ref.sourceId).title),
        ...record.origin,
      ];
    });
    const refs = credits([
      ...guide.references.map((r) => ({ title: r.title })),
      ...termSources.map((title) => ({ title })),
    ]);
    return `<article id="part${i}" ${i ? "hidden" : ""}>
  <div class="label">A06　/　타이포그래피</div>
  <h1>${escape(title)}</h1><p class="deck">${escape(guide.summary)}</p>
  <div class="spread"><div><h2>${escape(body.title.replace(/^\d+\.\s*/, ""))}</h2>
  <p>${escape(body.body)}</p></div>
  <aside><h2>함께 볼 용어</h2>${selected.map((t) => `<details><summary>${escape(t.korean)} <span lang="en">${escape(t.english)}</span></summary><p>${escape(t.description.split("[실무 참고]")[0])}</p></details>`).join("")}</aside></div>
  <details class="refs"><summary>참고 자료 <span>${refs.length}</span></summary><ul>${refs.map((c) => `<li>${escape(c.title)}${c.author ? " · " + escape(c.author) : ""}</li>`).join("")}</ul></details></article>`;
  });
  const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
 <meta http-equiv="Content-Security-Policy" content="default-src 'none';style-src 'unsafe-inline';script-src 'unsafe-inline';base-uri 'none';form-action 'none'">
 <title>타이포그래피 · PROJECT QUEST</title><style>
 *{box-sizing:border-box}body{margin:0;background:#f6f6f1;color:#23382f;font:16px/1.85 'Pretendard','Apple SD Gothic Neo','Noto Sans CJK KR','Malgun Gothic',sans-serif;letter-spacing:-.02em;word-break:keep-all;overflow-wrap:anywhere}
 main,header,footer{width:min(1040px,92%);margin:auto}
 header,nav{display:flex;gap:12px;flex-wrap:wrap;align-items:center}
 header{padding:24px 0;justify-content:space-between;border-bottom:1px solid #c7d5ce;color:#285544;font-size:14px}
 b{font:700 15px Georgia;letter-spacing:1px}
 nav{margin:32px 0 18px}button{line-height:1.55;font-family:inherit;font-size:15px;font-weight:600;cursor:pointer;padding:12px 16px;border:1px solid #bac9c0;color:#294535;background:#fffefa;border-radius:7px}
 button[aria-pressed=true]{background:#185846;color:white;border-color:#185846}
 :focus-visible{outline:3px solid #aa5634;outline-offset:3px}
 article{border-radius:12px;border:1px solid #d6ded8;background:#fffefa;padding:clamp(20px,5vw,56px)}
 h1,h2,p{margin:0}h1{font-size:clamp(28px,4vw,42px);margin:8px 0 10px;line-height:1.35;letter-spacing:-.055em}
 .label{font-size:14px;color:#20614f;font-weight:700}
 .deck{color:#506157;line-height:1.7}
 h2{font-size:18px;line-height:1.65;margin-bottom:15px;letter-spacing:-.03em}
 .spread{display:grid;grid-template-columns:1.25fr 1fr;gap:7%;border-top:1px solid #d5dfd9;padding:32px 0;margin-top:28px}
 .spread>div p{line-height:2;color:#33453c}
 aside{background:#eef3ed;padding:18px 24px;border-radius:8px;align-self:start}aside h2{font-size:14px;color:#326450;margin-bottom:10px}
 details{border-top:1px solid #cfdacf;font-size:15px}
 details p{padding:4px 0 14px}summary{padding:11px 0;cursor:pointer;font-weight:600}
 span{font-weight:400;color:#53655d;font-size:14px;margin-left:5px}.refs{padding-top:6px;color:#40554b}.refs ul{margin:0}
 footer{padding:16px 0 26px;color:#51665a;font-size:13px}
 @media(max-width:720px){.spread{display:block;padding:20px 0}aside{margin-top:20px;padding:15px}nav{margin:18px 0 12px;gap:6px}button{font-size:13px;flex:1;padding:11px 7px;word-break:keep-all}header{padding:16px 0}body{font-size:15px}}
 </style></head><body><header><b>YEJI’S DESIGN CLASS</b>학생용 표기 검토 · 개발본</header><main>
 <nav aria-label="개념 선택">${topics.map(([n], i) => `<button aria-pressed="${i === 0}" aria-controls="part${i}">${escape(n)}</button>`).join("")}</nav>
 ${parts.join("")}</main><footer>기존 학습자료 2편에서 발췌한 화면입니다. 읽기 기록과 포인트는 저장하지 않습니다.</footer>
 <script>const buttons=[...document.querySelectorAll('button')];buttons.forEach(b=>b.onclick=()=>buttons.forEach(el=>{el.setAttribute('aria-pressed',String(el===b));document.getElementById(el.getAttribute('aria-controls')).hidden=el!==b}))</script></body></html>`;
  check(
    !/pdfPages|PDF\s*\d|\d+\s*(?:쪽|페이지)|sourceScope|correctIndex|ref-\d|drive\.google|강사용|sourceId|\.supabase\./iu.test(
      html,
    ),
  );
  return html;
}
