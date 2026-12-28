# Lesson video fix (2026-12-29)

## What students saw

In a lesson (for example Module 5 lesson 1 "Pest Problem Diagnosis") the video box was grey with Chrome's own text: "The webpage at https://www.youtube-nocookie.com/embed/05ITJlgPcR0?... might be temporarily down or it may have moved permanently to a new web address."

## What was checked

- Video id: the lesson uses 05ITJlgPcR0 (small letter L, FuseSchool "Plant Disease"). YouTube's oEmbed answers 200: it exists and allows embedding. (05ITJIgPcR0 with a capital i, as read from the screenshot, does not exist; it is not used anywhere.) `npm run check:lesson-videos` found all 18 lesson videos embeddable.
- Headers: the only policy is in frontend/vercel.json: `Content-Security-Policy: frame-src 'self' blob: https://www.youtube-nocookie.com https://player.vimeo.com`. No Permissions-Policy, Referrer-Policy, COEP or COOP header, no CSP meta tag in index.html, no service worker. The backend sends no CSP for the site.
- Player address: the IFrame API builds `https://www.youtube-nocookie.com/embed/<id>?autoplay=1&controls=0&...&enablejsapi=1&origin=<site>&widgetid=1`. The origin is `window.location.origin`, so on the live site it is https://agricore-web.vercel.app. playsinline=1 is set.
- Reproduced with puppeteer and the exact live CSP header: in a clean Chrome the player loads and fires onReady, so the address, the id and our CSP for youtube-nocookie.com are fine. A frame blocked by our CSP shows a different page ("This content is blocked"), so the CSP did not cause the reported text.

## The real cause

The text in the report is Chrome's network error page (net errors such as ERR_FAILED or a QUIC or HTTP/2 protocol error) for the youtube-nocookie.com frame: that browser, on that network, could not load the youtube-nocookie.com page. Some school and mobile networks, filters and extensions block or break youtube-nocookie.com while youtube.com works. Our code made it worse in two ways:

1. A browser error page inside a frame sends no event, so the player never fired onReady or onError and the lesson kept the grey error page forever, with the raw address on screen.
2. There was no second try, and the site CSP allowed only youtube-nocookie.com, so even a fallback to www.youtube.com/embed would have been blocked.

## The fix

- frontend/vercel.json: frame-src now also allows https://www.youtube.com (for the fallback only).
- utils/videoLoad.js: the load steps (poster, loading, ready, failed) as a small tested state machine.
- YouTubePlayer.jsx: a poster first (the video's still picture from i.ytimg.com, a play button and the title); the player loads only after the tap. It tries youtube-nocookie.com first; on onError or when it is not ready in 10 seconds it tries www.youtube.com/embed once; if that fails too it shows a card in the same 16:9 box with the picture, "This video is not available right now. You can keep reading the lesson." and "Try again". No raw address or error text is shown. Our controls (play, replay, volume, speed, fullscreen) are unchanged.
- VideoEmbed.jsx: YouTube videos inside the lesson text use the same safe player.
- WatchCard.jsx: YouTube and Vimeo cards no longer link to the video site ("Open the source" stays only for hosted files with an open licence). Nothing sends the student to YouTube.
- No change to lesson progress or XP.

## Checking the videos

```
cd backend
npm run check:lesson-videos            # the lesson data files, no database
DOTENV_CONFIG_PATH=<path to the real backend/.env> npm run check:lesson-videos -- --db   # lessons and every lesson version (read only)
```

It prints lesson, title and id for each video and flags the ones that cannot be embedded. The --db run was not done on the live database.
