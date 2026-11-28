import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const galleryRoot = new URL("./", import.meta.url);
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

const people = [
  { role: "student", name: "예시학생", id: "11111111-1111-4111-8111-111111111111" },
  { role: "instructor", name: "예시강사", id: "22222222-2222-4222-8222-222222222222" },
].map((person) => ({
  ...person,
  email: createHash("sha256").update(person.name).digest("hex") + "@login.kmove.local",
}));
const views = new Set(["/", "/sessions", "/sessions/S06", "/feedback", "/login"]);
const editions = new Set(["v3.1", "v3.2", "v3.3"]);
function account(person) {
  return {
    id: person.id,
    aud: "authenticated",
    role: "authenticated",
    email: person.email,
    user_metadata: { username: person.name },
    app_metadata: { provider: "email" },
    created_at: "2026-08-01T00:00:00Z",
  };
}
function json(res, data, status = 200) {
  res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  res.end(JSON.stringify(data));
}
function localDesignReview() {
  return {
    name: "kmove-local-design-review",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const u = new URL(req.url, "http://127.0.0.1");
        if (u.pathname === "/__design") {
          res.writeHead(302, { Location: "/__design/" + u.search });
          return res.end();
        }
        if (
          u.pathname === "/__design/" ||
          u.pathname === "/__design/mobile-tab-drag.gif" ||
          /^\/__design\/v3-captures\/v3\.[123]-(desktop|mobile)-(home|classes|workbook|choice|submit|instructor|login)\.webp$/.test(
            u.pathname,
          )
        ) {
          const gallery = u.pathname.endsWith("/");
          const file = gallery ? "index.html" : u.pathname.slice("/__design/".length);
          try {
            const content = await readFile(fileURLToPath(new URL(file, galleryRoot)));
            res.writeHead(200, {
              "Content-Type": gallery
                ? "text/html; charset=utf-8"
                : file.endsWith(".gif")
                  ? "image/gif"
                  : "image/webp",
              "Cache-Control": "no-cache",
            });
            return res.end(content);
          } catch {
            return json(res, { message: "미리보기를 찾지 못했습니다." }, 404);
          }
        }
        if (u.pathname === "/__design/enter") {
          const person = people.find((row) => row.role === u.searchParams.get("role")) || people[0];
          const view = u.searchParams.get("view");
          const edition = u.searchParams.get("edition");
          const target = new URL(views.has(view) ? view : "/", "http://127.0.0.1");
          target.searchParams.set("design", editions.has(edition) ? edition : "v3.3");
          if (view === "/feedback") {
            target.searchParams.set("week", "6");
            target.hash = "feedback-link-registration";
          }
          const destination = target.pathname + target.search + target.hash;
          res.writeHead(200, {
            "Content-Type": "text/html; charset=utf-8",
            "Cache-Control": "no-store",
          });
          return res.end(`<!doctype html><html lang="ko"><meta charset="utf-8"><title>로컬 LMS 시안</title><p role="status">예시 계정의 화면을 여는 중입니다.</p><script type="module">
          import {getSupabase} from "/src/lib/supabase.ts";
          const {error}=${view === "/login"} ? await getSupabase().auth.signOut({scope:"local"}) : await getSupabase().auth.signInWithPassword({email:${JSON.stringify(person.email)},password:"Kmove:9876"});
          if(error)document.querySelector("p").textContent="로컬 시안 연결을 확인해 주세요.";
          else location.replace(${JSON.stringify(destination)});
        </script></html>`);
        }
        const path = u.pathname;
        if (
          !path.startsWith("/auth/v1/") &&
          !path.startsWith("/rest/v1/") &&
          !path.startsWith("/functions/v1/")
        )
          return next();
        let body = "";
        for await (const chunk of req) body += chunk;
        let params = {};
        try {
          if (body) params = JSON.parse(body);
        } catch {
          return json(res, {}, 400);
        }
        const who = people.find(
          (p) => req.headers.authorization === "Bearer local-design-" + p.role,
        );
        if (path === "/auth/v1/token") {
          const person = people.find(
            (p) =>
              (params.email === p.email && params.password === "Kmove:9876") ||
              params.refresh_token === "review-refresh-" + p.role,
          );
          if (!person)
            return json(
              res,
              { code: "invalid_credentials", message: "예시 계정을 사용해 주세요." },
              400,
            );
          return json(res, {
            user: account(person),
            access_token: "local-design-" + person.role,
            refresh_token: "review-refresh-" + person.role,
            token_type: "bearer",
            expires_in: 3600,
          });
        }
        if (path === "/auth/v1/logout") return json(res, {});
        if (!who) return json(res, {}, 401);
        if (path === "/auth/v1/user") return json(res, account(who));
        if (path.endsWith("/rpc/kmove_sheet_status"))
          return json(res, {
            configured: false,
            connected: false,
            rows: [],
            spreadsheet_id: "",
            sheet_id: 0,
            last_seen_at: null,
            paired_at: null,
            pairing_expires_at: null,
          });
        if (req.method !== "GET" && req.method !== "HEAD")
          return json(res, { message: "디자인 시안에서는 예시 데이터를 읽을 수 있습니다." }, 403);
        let rows = [];
        if (path.endsWith("/kmove_profiles"))
          rows = [{ id: who.id, role: who.role, username: who.name }];
        if (path.endsWith("/kmove_enrollments"))
          rows = [
            {
              user_id: people[0].id,
              student_id: "33333333-3333-4333-8333-333333333333",
              name: people[0].name,
              status: "active",
              student_type: "regular",
            },
          ];
        res.setHeader("Content-Range", rows.length ? "0-0/1" : "*/0");
        return json(
          res,
          req.headers.accept?.includes("vnd.pgrst.object") ? (rows[0] ?? null) : rows,
        );
      });
    },
  };
}

// This entry is used only by the loopback preview. Production loads vite.config.ts.
export default defineConfig({
  plugins: [localDesignReview()],
  vite: {
    server: { host: "127.0.0.1", port: 4178, strictPort: true },
    cacheDir: "node_modules/.vite-v3-review",
    define: {
      "import.meta.env.VITE_SUPABASE_URL": JSON.stringify("http://127.0.0.1:4178"),
      "import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY": JSON.stringify("design-fixture"),
    },
  },
  tanstackStart: { server: { entry: "server" } },
});
