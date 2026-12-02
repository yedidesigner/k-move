import { useNavigate } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { Spinner } from "./lms";

export function englishDestination(value: unknown) {
  return value === "arcade" || value === "mew" || value === "giu" || value === "all"
    ? value
    : undefined;
}

export function AuthRedirect({
  to,
  english,
}: {
  to: "/" | "/login" | "/password" | "/sessions";
  english?: string | undefined;
}) {
  const navigate = useNavigate();
  const issuedFor = useRef<string | null>(null);
  useEffect(() => {
    // A pending navigation updates the router location while this guard is still mounted.
    // Keep its first destination until the guard unmounts or the auth target changes.
    if (issuedFor.current === to) return;
    issuedFor.current = to;
    const destination = englishDestination(english);
    if (to === "/login" && destination) {
      void navigate({ to: "/login", search: { english: destination }, replace: true });
    } else if (to === "/" && destination) {
      void navigate({
        to: "/english-lab",
        search: destination === "all" ? {} : { app: destination },
        replace: true,
      });
    } else {
      void navigate({ to, replace: true });
    }
  }, [navigate, to, english]);
  return <Spinner label="화면 이동 중" />;
}
