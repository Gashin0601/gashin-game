// ---- kit：HTML 1枚で GASHIN GAME と同じ画面・コントローラを出す（ここは DOM を作るだけ。下に engine.js が続く）----
(function () {
  const head = document.head || document.getElementsByTagName("head")[0];
  const meta = (name, content) => { const m = document.createElement("meta"); m.name = name; m.content = content; head.appendChild(m); };
  if (!document.querySelector('meta[name="viewport"]')) meta("viewport", "width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover");
  meta("apple-mobile-web-app-capable", "yes");
  meta("theme-color", "#14183a");
  const st = document.createElement("style"); st.textContent = __KIT_CSS__; head.appendChild(st);
  const app = document.createElement("div"); app.id = "app";
  app.innerHTML = '<div id="screen-wrap"><div id="loading">よみこみ中…</div>' +
    '<canvas id="screen" width="256" height="256" aria-label="ゲーム画面"></canvas></div>' +
    '<div id="pad" role="group" aria-label="コントローラー"><div class="brand"><span class="led"></span><span class="brand-name"></span></div></div>';
  window.__kitApp = app; window.__kitCanvas = app.querySelector("#screen");
  // <head> で読まれても <body> で読まれても動くように、<body> ができてから差し込む
  const put = () => document.body.insertBefore(app, document.body.firstChild);
  if (document.body) put(); else document.addEventListener("DOMContentLoaded", put);
})();
