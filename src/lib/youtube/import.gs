// 예지님의 비공개 Google Apps Script 프로젝트에서 실행합니다.
const LMS_ENDPOINT = __ENDPOINT__;
const PUBLIC_API_KEY = __PUBLIC_KEY__;
const IMPORT_KEY = __IMPORT_KEY__;
const PLAYLIST_NAME = 'LMS-보기자료';

function install() {
  syncVideos();
  if (!ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'syncVideos')) {
    ScriptApp.newTrigger('syncVideos').timeBased().everyMinutes(15).create();
  }
}

function findArchive() {
  const matches = [];
  let pageToken;
  do {
    const page = YouTube.Playlists.list('snippet,status', { mine: true, maxResults: 50, pageToken });
    for (const list of page.items || []) {
      if (list.snippet.title === PLAYLIST_NAME && list.status.privacyStatus === 'private') matches.push(list);
    }
    pageToken = page.nextPageToken;
  } while (pageToken);
  if (matches.length !== 1) throw new Error('이 계정에서 비공개 LMS-보기자료 재생목록 한 개를 확인해 주세요.');
  return matches[0];
}

function sendVideos(videos, finished) {
  const result = UrlFetchApp.fetch(LMS_ENDPOINT, {
    method: 'post', contentType: 'application/json',
    headers: { apikey: PUBLIC_API_KEY },
    payload: JSON.stringify({ p_key: IMPORT_KEY, p_videos: videos, p_finished: finished }),
    muteHttpExceptions: true
  });
  if (result.getResponseCode() >= 300) throw new Error('LMS 연결 상태를 확인해 주세요. HTTP ' + result.getResponseCode());
}

function syncVideos() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;
  try {
    const archive = findArchive();
    let pageToken;
    do {
      const page = YouTube.PlaylistItems.list('contentDetails', { playlistId: archive.id, maxResults: 50, pageToken });
      const ids = (page.items || []).map(item => item.contentDetails.videoId).filter(Boolean);
      const items = ids.length ? YouTube.Videos.list('snippet,status,statistics', { id: ids.join(',') }).items || [] : [];
      const videos = items.filter(video => video.status.privacyStatus !== 'private' &&
        video.snippet.channelId !== archive.snippet.channelId).map(video => ({
        video_id: video.id, title: video.snippet.title, channel_name: video.snippet.channelTitle,
        youtube_published_at: video.snippet.publishedAt || null,
        youtube_view_count: video.statistics?.viewCount ?? null
      }));
      pageToken = page.nextPageToken;
      sendVideos(videos, !pageToken);
    } while (pageToken);
  } finally { lock.releaseLock(); }
}
