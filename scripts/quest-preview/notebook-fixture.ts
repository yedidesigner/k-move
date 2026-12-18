export const notebookUser = "offline-notebook-11";
export const isNotebook = (() => {
  const params = new URLSearchParams(location.search);
  return (
    params.has("notebook") && !["teacher", "study", "collection"].some((key) => params.has(key))
  );
})();
import { mergeGlossary, mergeGuides } from "../../src/lib/content-model";
import {
  createInitialAccountState,
  defaultGameSettings,
  recordReadingExposure,
} from "../../src/quest/lib/engine";
import { indexLibrary } from "../../src/quest/lib/resource-library";
export const scope = "local:student:" + notebookUser;
const bank = () => {
  const terms = mergeGlossary([]);
  return indexLibrary(terms, mergeGuides([], terms), {});
};
let cache: ReturnType<typeof bank> | undefined;
export const getBank = () => (cache ??= bank());

export function preparePracticeAccount() {
  const key = "quest-v2-test:" + scope;
  if (localStorage.getItem(key)) return;
  let account = createInitialAccountState("preview:" + scope, "따라쓰기 체험");
  account.pointsBalance = 1500;
  const settings = defaultGameSettings();
  for (const { mission } of getBank().items.values()) {
    const deltaSeconds =
      mission.contentKind === "guide"
        ? settings.resource_read_seconds
        : settings.glossary_read_seconds;
    account = recordReadingExposure(account, {
      ...mission,
      deltaSeconds,
      deviceId: "notebook-fixture",
      nowMs: 1,
    }).state;
  }
  localStorage.setItem(key, JSON.stringify(account));
}
