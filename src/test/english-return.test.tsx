import { StrictMode } from "react";
import { render } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { AuthRedirect } from "@/components/AuthRedirect";
const { navigate } = vi.hoisted(() => ({ navigate: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => navigate }));
vi.mock("@/components/lms", () => ({ Spinner: () => null }));

test("pending route updates preserve the selected English project through login", () => {
  const guard = render(
    <StrictMode>
      <AuthRedirect to="/login" english="mew" />
    </StrictMode>,
  );
  guard.rerender(
    <StrictMode>
      <AuthRedirect to="/login" />
    </StrictMode>,
  );
  expect(navigate.mock.calls).toEqual([
    [{ to: "/login", search: { english: "mew" }, replace: true }],
  ]);
  guard.unmount();
  const afterLogin = render(
    <StrictMode>
      <AuthRedirect to="/" english="mew" />
    </StrictMode>,
  );
  afterLogin.rerender(
    <StrictMode>
      <AuthRedirect to="/" />
    </StrictMode>,
  );
  expect(navigate).toHaveBeenCalledTimes(2);
  expect(navigate).toHaveBeenLastCalledWith({
    to: "/english-lab",
    search: { app: "mew" },
    replace: true,
  });
});
