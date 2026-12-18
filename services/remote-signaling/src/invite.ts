/** A static invitation handoff. The fragment stays in the browser until the user opens the app. */
export function invitePage(): Response {
  const nonce = crypto.randomUUID().replaceAll('-', '');
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer"><title>Simple Games — Internet play beta</title>
<style nonce="${nonce}">
:root{font-family:system-ui,sans-serif;color:#243342;background:#f7f4ee;color-scheme:light dark}
*{box-sizing:border-box}body{margin:0;padding:24px 18px;min-height:100dvh;display:grid;place-items:center}
main{max-width:480px;width:100%;padding:28px;border:1px solid #8a9299;border-radius:20px;background:#fff}
h1{font-size:1.55rem;line-height:1.35;margin:16px 0}p{line-height:1.65;overflow-wrap:anywhere}
.badge{font-size:.85rem;font-weight:700;letter-spacing:.04em;color:#315f57}.actions{display:grid;gap:12px;margin:24px 0}
button{min-height:48px;border-radius:12px;padding:12px 16px;font:inherit;font-weight:650;cursor:pointer;border:1px solid #315f57;color:#fff;background:#315f57}
button.secondary{background:transparent;color:#315f57}button:disabled{opacity:.5;cursor:default}button:focus-visible,a:focus-visible{outline:3px solid #d98c25;outline-offset:4px}
.note{font-size:.9rem}a{color:#315f57}#status{min-height:1.5em}
@media(prefers-color-scheme:dark){:root{color:#eef2f4;background:#162026}main{background:#202e36}.badge,a,button.secondary{color:#9cdbc8}button{border-color:#9cdbc8;background:#9cdbc8;color:#102b25}button.secondary{background:transparent}}
</style></head><body><main><span class="badge">SIMPLE GAMES · BETA</span>
<h1 id="title">You have a game invitation</h1>
<p id="intro">Open this invitation in Simple Games to join. Keep the app open while playing.</p>
<p id="version" class="note">Internet play requires the latest test build. Use the TestFlight or Android internal-test version provided by the organizer.</p>
<div class="actions"><button id="open" disabled>Open in app</button><button id="copy" class="secondary" disabled>Copy invitation</button></div>
<p id="status" role="status" aria-live="polite"></p>
<p id="limits" class="note">Beta: some networks may not connect or reconnect. Connection information is exchanged through a service only when starting or reconnecting. Game and chat data travel directly between players.</p>
<a id="privacy" href="https://pixapps.ai/simple-games/privacy" rel="noreferrer">Privacy policy</a>
<noscript>Enable JavaScript to open the invitation, or copy the full invitation link into the app.</noscript>
</main><script nonce="${nonce}">
(() => {
  const ja = navigator.language.toLowerCase().startsWith('ja');
  const words = ja ? {
    title: '対戦への招待が届いています',
    intro: 'Simple Gamesでこの招待を開いて参加します。対戦中はアプリを開いたままにしてください。',
    version: 'インターネット対戦には最新のテスト版が必要です。募集した人から案内されたTestFlightまたはAndroid内部テスト版をお使いください。',
    open: 'アプリで開く', copy: '招待をコピー', privacy: 'プライバシーポリシー',
    limits: 'ベータ機能です。回線によっては接続・再接続できないことがあります。接続開始・再接続時だけサーバーで接続情報を交換し、対戦・チャットの内容は端末間で直接送ります。',
    invalid: '招待が見つかりません。募集した人から届いたリンクを開いてください。',
    copied: 'コピーしました。アプリのインターネット対戦で貼り付けられます。',
    copyFailed: 'コピーできませんでした。アドレス欄のリンク全体をコピーしてください。',
    opened: '開かない場合は、最新のテスト版を入れて招待を貼り付けてください。'
  } : {
    invalid: 'No invitation found. Open the link sent by the organizer.',
    copied: 'Copied. You can paste it into Internet play in the app.',
    copyFailed: 'Could not copy. Copy the full link from the address bar.',
    opened: 'If the app does not open, install the latest test build and paste the invitation.'
  };
  if (ja) { document.documentElement.lang = 'ja'; document.title = 'Simple Games — インターネット対戦ベータ'; }
  for (const id of ['title','intro','version','open','copy','privacy','limits']) {
    if (words[id]) document.getElementById(id).textContent = words[id];
  }
  const token = location.hash.slice(1);
  const status = document.getElementById('status');
  if (!/^[A-Za-z0-9_-]{1,16000}$/.test(token)) { status.textContent = words.invalid; return; }
  const open = document.getElementById('open');
  const copy = document.getElementById('copy');
  open.disabled = copy.disabled = false;
  open.addEventListener('click', () => {
    status.textContent = words.opened;
    location.href = 'com.pixapps.simplegames://remote#' + token;
  });
  copy.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(location.origin + '/invite#' + token); status.textContent = words.copied; }
    catch { status.textContent = words.copyFailed; }
  });
})();
</script></body></html>`;
  return new Response(html, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
      'Content-Security-Policy': `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; connect-src 'none'; img-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'`,
    },
  });
}
