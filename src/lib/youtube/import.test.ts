import { runInNewContext } from "node:vm";
import { describe, expect, it, vi } from "vitest";
import script from "./import.gs?raw";

describe("private playlist import", () => {
  it("sends only the original metadata of accessible third-party videos", () => {
    const archive = {
      id: "private-list",
      snippet: { title: "LMS-보기자료", channelId: "curator" },
      status: { privacyStatus: "private" },
    };
    const video = (id: string, channelId: string, privacyStatus: string) => ({
      id,
      snippet: {
        channelId,
        channelTitle: "original channel",
        title: "title",
        publishedAt: "2025-04-01T12:00:00Z",
      },
      status: { privacyStatus },
      statistics: { viewCount: "1234" },
    });
    const send = vi.fn(() => ({ getResponseCode: () => 204 }));
    const releaseLock = vi.fn();
    const trigger = { everyMinutes: vi.fn().mockReturnThis(), create: vi.fn() };
    runInNewContext(script + "\ninstall()", {
      __IMPORT_KEY__: "scoped-key",
      __PUBLIC_KEY__: "public",
      __ENDPOINT__: "https://lms.invalid/import",
      LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock }) },
      ScriptApp: { getProjectTriggers: () => [], newTrigger: () => ({ timeBased: () => trigger }) },
      UrlFetchApp: { fetch: send },
      YouTube: {
        Playlists: { list: () => ({ items: [archive] }) },
        PlaylistItems: {
          list: (_: string, args: { pageToken?: string }) =>
            args.pageToken
              ? { items: [] }
              : { items: [{ contentDetails: { videoId: "third-party" } }], nextPageToken: "next" },
        },
        Videos: {
          list: () => ({
            items: [
              video("third-party", "author", "public"),
              video("mine", "curator", "public"),
              video("hidden", "author", "private"),
            ],
          }),
        },
      },
    });
    expect(send).toHaveBeenCalledTimes(2);
    const calls = send.mock.calls as unknown as [string, { payload: string }][];
    expect(calls.map((call) => JSON.parse(call[1].payload))).toEqual([
      {
        p_key: "scoped-key",
        p_finished: false,
        p_videos: [
          {
            video_id: "third-party",
            title: "title",
            channel_name: "original channel",
            youtube_published_at: "2025-04-01T12:00:00Z",
            youtube_view_count: "1234",
          },
        ],
      },
      { p_key: "scoped-key", p_finished: true, p_videos: [] },
    ]);
    expect(releaseLock).toHaveBeenCalled();
    expect(trigger.everyMinutes).toHaveBeenCalledWith(15);
  });
});
