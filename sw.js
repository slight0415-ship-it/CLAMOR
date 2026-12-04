const CACHE_NAME = '53db-shell-v100';

self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  // 페이지 진입(navigate) 요청만 오프라인 폴백 처리, Firebase/Kakao/Cloudflare API는 100% 실시간 통과
  if (event.request.mode !== 'navigate') return;

  event.respondWith(
    fetch(event.request).catch(() =>
      new Response(
        '<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>53데시벨</title><style>body{font-family:sans-serif;display:flex;flex-direction:column;align-items:center;justify-content:center;height:100vh;margin:0;background:#F8FAFC;color:#0F172A;text-align:center;padding:24px;}h1{font-size:20px;margin-bottom:8px;color:#1E3A8A;}p{font-size:14px;color:#475569;line-height:1.5;}button{margin-top:16px;padding:12px 24px;border:none;border-radius:10px;background:#1E3A8A;color:#fff;font-weight:700;font-size:15px;}</style></head><body><h1>인터넷 연결을 확인해 주세요</h1><p>53데시벨은 실시간 동네 소음 지도와 데이터를 불러옵니다.<br>네트워크 연결 후 다시 시도해 주세요.</p><button onclick="location.reload()">다시 시도</button></body></html>',
        { headers: { 'Content-Type': 'text/html; charset=utf-8' } }
      )
    )
  );
});
