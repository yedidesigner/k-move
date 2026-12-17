// QA-only fixture. Use the actual reading, award and shelf rules for every baseline publication.
import { mergeGlossary, mergeGuides } from "../../src/lib/content-model";
import {
  createInitialAccountState,
  recordReadingExposure,
  completeLibraryMission,
  defaultGameSettings,
} from "../../src/quest/lib/engine";
import { indexLibrary } from "../../src/quest/lib/resource-library";

export function createCollection(ownerId: string) {
  const glossary = mergeGlossary([]);
  const index = indexLibrary(glossary, mergeGuides([], glossary), {});
  const settings = defaultGameSettings();
  let account = createInitialAccountState(ownerId, "전체 소장 체험");
  account.pointsBalance = 1500;
  const nowMs = Date.now(),
    nowIso = new Date(nowMs).toISOString();
  for (const { mission } of index.items.values()) {
    const deltaSeconds =
      mission.contentKind === "guide"
        ? settings.resource_read_seconds
        : settings.glossary_read_seconds;
    const read = recordReadingExposure(account, {
      ...mission,
      deltaSeconds,
      deviceId: "collection-fixture",
      nowMs,
    });
    const reward = completeLibraryMission(read.state, settings, {
      ...mission,
      copiedSentence: mission.keySentence.trim().replace(/\s+/g, " ").slice(0, 140),
      nowIso,
      quizPassed: true,
    });
    if (!reward.granted) throw Error("Cannot prepare QA collection");
    account = reward.state;
  }
  return account;
}
