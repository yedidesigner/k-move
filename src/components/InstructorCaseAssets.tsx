import { useEffect, useState } from "react";
import { getSupabase } from "@/lib/supabase";
import type { InstructorCaseCatalog } from "./ServiceCaseStudies";

async function getPrivateFile(name: string, signal: AbortSignal, range?: string) {
  const { data, error } = await getSupabase().auth.getSession();
  if (error || !data.session) throw new Error("로그인 상태를 확인해 주세요.");
  const response = await fetch("/api/instructor/service-cases/" + encodeURIComponent(name), {
    headers: {
      Authorization: "Bearer " + data.session.access_token,
      ...(range ? { Range: range } : {}),
    },
    cache: "no-store",
    signal,
  });
  if (!response.ok) throw new Error("비공개 자료를 열 수 없습니다.");
  return response;
}

export async function getInstructorCaseCatalog(
  signal: AbortSignal,
): Promise<InstructorCaseCatalog> {
  const response = await getPrivateFile("instructor-cases.json", signal);
  return response.json();
}

async function getPrivateBlob(name: string, signal: AbortSignal) {
  if (!name.endsWith(".zip")) return (await getPrivateFile(name, signal)).blob();
  const chunkSize = 2 * 1024 * 1024;
  const parts: Blob[] = [];
  let offset = 0;
  let total = 0;
  do {
    const response = await getPrivateFile(
      name,
      signal,
      `bytes=${offset}-${offset + chunkSize - 1}`,
    );
    if (response.status === 200 && offset === 0) return response.blob();
    const range = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(response.headers.get("Content-Range") ?? "");
    const blob = await response.blob();
    const end = Number(range?.[2]);
    const size = Number(range?.[3]);
    if (
      !range ||
      Number(range[1]) !== offset ||
      end >= size ||
      blob.size !== end - offset + 1 ||
      !blob.size ||
      (offset > 0 && size !== total)
    ) {
      throw new Error("압축 파일을 완전히 받지 못했습니다.");
    }
    parts.push(blob);
    offset = end + 1;
    total = size;
  } while (offset < total);
  return new Blob(parts, { type: "application/zip" });
}

function usePrivateBlobUrl(name: string) {
  const [attempt, setAttempt] = useState(0);
  const [file, setFile] = useState<{ name: string; url?: string; failed?: boolean }>();
  useEffect(() => {
    const controller = new AbortController();
    let url: string | undefined;
    setFile(undefined);
    getPrivateBlob(name, controller.signal)
      .then((blob) => {
        if (controller.signal.aborted) return;
        url = URL.createObjectURL(blob);
        setFile({ name, url });
      })
      .catch(() => {
        if (!controller.signal.aborted) setFile({ name, failed: true });
      });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [name, attempt]);
  return { file: file?.name === name ? file : undefined, retry: () => setAttempt((n) => n + 1) };
}

export function InstructorCaseImage({
  name,
  alt,
  className,
}: {
  name: string;
  alt: string;
  className: string;
}) {
  const { file } = usePrivateBlobUrl(name);
  return file?.url ? (
    <img src={file.url} alt={alt} className={className} />
  ) : (
    <div className={className + " bg-muted"} aria-hidden />
  );
}

export function InstructorCaseFile({ name }: { name: string }) {
  const { file, retry } = usePrivateBlobUrl(name);
  return (
    <section className="space-y-4" aria-label="강사용 자료">
      <a href="/materials?guide=service-case-studies" className="underline">
        서비스 제작 사례로 돌아가기
      </a>
      <h1 className="text-2xl font-semibold">{name}</h1>
      {file?.failed ? (
        <div role="alert">
          비공개 자료를 열지 못했습니다.{" "}
          <button className="underline" onClick={retry}>
            다시 시도
          </button>
        </div>
      ) : !file?.url ? (
        <p role="status">자료를 불러오는 중…</p>
      ) : (
        <>
          <a className="inline-block underline" href={file.url} download={name}>
            파일 다운로드
          </a>
          {name.endsWith(".html") && (
            <iframe
              src={file.url}
              sandbox="allow-scripts"
              title="서비스 제작 실습"
              className="block h-[82vh] w-full border"
            />
          )}
          {name.endsWith(".pdf") && (
            <iframe src={file.url} title="강의 PDF" className="block h-[82vh] w-full border" />
          )}
          {/\.jpe?g$/i.test(name) && <img src={file.url} alt={name} className="max-w-full" />}
        </>
      )}
    </section>
  );
}
