import { useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { Spinner } from "./lms";

export function englishDestination(value: unknown) {
  return value === "arcade" || value === "mew" || value === "giu" || value === "all" ? value : undefined;
}

export function AuthRedirect({ to, english }: { to: "/" | "/login" | "/password"; english?: string | undefined }) {
  const navigate = useNavigate();
  useEffect(() => {
    const destination = englishDestination(english);
    if (to === "/login" && destination) {
      void navigate({ to: "/login", search: { english: destination }, replace: true });
    } else if (to === "/" && destination) {
      void navigate({ to: "/english-lab", search: destination === "all" ? {} : { app: destination }, replace: true });
    } else {
      void navigate({ to, replace: true });
    }
  }, [navigate, to, english]);
  return <Spinner label="화면 이동 중" />;
}
