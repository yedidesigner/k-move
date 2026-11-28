import { useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { Spinner } from "./lms";

export function AuthRedirect({ to }: { to: "/" | "/login" | "/password" }) {
  const navigate = useNavigate();
  // Router updates can re-render the auth guard while its destination is loading.
  useEffect(() => {
    const key = "kmove-english-return";
    try {
      if (to === "/login" && window.location.pathname === "/english-lab") {
        const app = new URLSearchParams(window.location.search).get("app");
        sessionStorage.setItem(key, ["arcade", "mew", "giu"].includes(app ?? "") ? app! : "all");
      }
      if (to === "/" && window.location.pathname === "/login") {
        const app = sessionStorage.getItem(key);
        sessionStorage.removeItem(key);
        if (app && ["all", "arcade", "mew", "giu"].includes(app)) {
          void navigate({
            to: "/english-lab",
            search: app === "all" ? {} : { app },
            replace: true,
          });
          return;
        }
      }
    } catch {
      /* Login still works when browser storage is unavailable. */
    }
    void navigate({ to, replace: true });
  }, [navigate, to]);
  return <Spinner label="화면 이동 중" />;
}
