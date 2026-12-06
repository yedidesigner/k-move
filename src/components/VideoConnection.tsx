import { useEffect, useState } from "react";
import { getSupabase, supabaseConfig } from "@/lib/supabase";
import template from "@/lib/youtube/import.gs?raw";
import manifest from "@/lib/youtube/manifest.json?raw";

function CopyCode({ name, value }: { name: string; value: string }) {
  const [message, setMessage] = useState("");
  return (
    <div className="my-2">
      <button
        type="button"
        className="border px-3 py-2"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            setMessage("복사했습니다.");
          } catch {
            setMessage("아래 코드를 선택해 복사해 주세요.");
          }
        }}
      >
        {name} 복사
      </button>{" "}
      <span role="status">{message}</span>
      <details>
        <summary className="my-2 cursor-pointer">코드 보기</summary>
        <textarea
          aria-label={name}
          readOnly
          value={value}
          className="h-32 w-full border p-2 font-mono text-xs"
        />
      </details>
    </div>
  );
}

export function VideoConnection() {
  const [source, setSource] = useState<{ synced_at: string | null } | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState("");
  useEffect(() => {
    let active = true;
    getSupabase()
      .rpc("kmove_video_connection")
      .then(({ data, error }) => {
        if (active) {
          setSource(data);
          setBusy(false);
          if (error) setMessage("연결 상태를 불러오지 못했습니다.");
        }
      });
    return () => {
      active = false;
    };
  }, []);
  async function pair() {
    if (
      source &&
      !window.confirm("새 연결 코드를 발급하면 이전 코드의 가져오기가 중단됩니다. 계속할까요?")
    )
      return;
    setBusy(true);
    try {
      const { data, error } = await getSupabase().rpc("kmove_video_pair");
      if (error || !data) throw new Error();
      setCode(
        template
          .replace(
            "__ENDPOINT__",
            JSON.stringify(supabaseConfig.url + "/rest/v1/rpc/kmove_video_import"),
          )
          .replace("__PUBLIC_KEY__", JSON.stringify(supabaseConfig.publishableKey))
          .replace("__IMPORT_KEY__", JSON.stringify(data)),
      );
      setSource({ synced_at: null });
      setMessage("");
    } catch {
      setMessage("연결 코드 발급에 실패했습니다. 다시 시도해 주세요.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="my-5 border bg-card p-4 text-sm">
      <summary className="cursor-pointer font-semibold">
        YouTube 연결 ·{" "}
        {source?.synced_at
          ? "최근 가져오기 " + new Date(source.synced_at).toLocaleString("ko-KR")
          : "초기 설정"}
      </summary>
      <p className="my-3">
        비공개 ‘LMS-보기자료’를 15분마다 확인합니다. 저장한 계정의 자체 영상과 원본 비공개 영상은
        제외합니다.
      </p>
      <button type="button" disabled={busy} onClick={pair} className="border px-3 py-2">
        {source ? "연결 코드 재발급" : "연결 코드 발급"}
      </button>
      {message && <p role="alert">{message}</p>}
      {code && (
        <ol className="mt-4 list-decimal space-y-4 pl-5">
          <li>
            재생목록을 소유한 계정으로{" "}
            <a
              className="underline"
              href="https://script.google.com/home/projects/create"
              target="_blank"
              rel="noreferrer"
            >
              Google Apps Script 새 프로젝트
            </a>
            를 엽니다. 이 프로젝트에는 개인 연결 코드가 들어가므로 본인만 사용하세요.
          </li>
          <li>
            편집기의 Code.gs 내용을 교체하고 저장하세요.
            <CopyCode name="Code.gs" value={code} />
          </li>
          <li>
            프로젝트 설정에서 ‘편집기에 appsscript.json 매니페스트 파일 표시’를 켜고 편집기로
            돌아가세요. appsscript.json 내용을 교체하고 저장하세요.
            <CopyCode name="appsscript.json" value={manifest} />
          </li>
          <li>
            편집기에서 <strong>install</strong>을 선택해 실행하고 Google 권한을 승인하세요. 실행
            완료 후 LMS를 새로 고치면 검토 대기 영상을 확인할 수 있습니다.
          </li>
        </ol>
      )}
    </details>
  );
}
