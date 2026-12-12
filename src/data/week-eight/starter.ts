import questions from "./questions.json";
import template from "./starter.html?raw";
import styles from "./starter.css?raw";
import { createStoreZip } from "@/lib/browser-zip";

export const sampleQuestions = JSON.stringify(questions, null, 2);
export const starterFiles = {
  "index.html": template.replace("/*QUESTIONS*/[]", () =>
    sampleQuestions.replaceAll("<", "\\u003c"),
  ),
  "style.css": styles,
  "package.json": JSON.stringify(
    {
      name: "english-lab",
      private: true,
      type: "module",
      scripts: { dev: "vite", build: "vite build" },
      devDependencies: { vite: "8.1.5" },
    },
    null,
    2,
  ),
};

export function starterZip() {
  const encoder = new TextEncoder();
  return createStoreZip(
    Object.entries(starterFiles).map(([name, content]) => ({
      name,
      data: encoder.encode(content),
    })),
  );
}

// Deliberately fail on an existing table. Never overwrite a student's edits.
export const questionSql = `-- 개인 실습용 새 프로젝트에서 한 번만 실행합니다.
begin;
create table public.english_lab_questions (
  id text primary key,
  content jsonb not null,
  published boolean not null default false
);
alter table public.english_lab_questions enable row level security;
revoke all on public.english_lab_questions from public, anon, authenticated;
grant select on public.english_lab_questions to anon;
create policy "Read published practice questions"
  on public.english_lab_questions for select to anon
  using (published is true);

insert into public.english_lab_questions (id, content, published)
values
${questions.map(({ id, ...data }) => "  ('" + id + "', '" + JSON.stringify(data).replaceAll("'", "''") + "'::jsonb, true)").join(",\n")};
commit;

select count(*) as published_count from public.english_lab_questions where published;`;
