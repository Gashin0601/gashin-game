// GASHIN GAME 共通：拡大させない・ホーム画面アプリ（PWA）・オフライン。
// メニュー（/index.html）と 3D の温泉（/onsen/index.html）の両方から最初に読む。
(function () {
  "use strict";
  var opt = { passive: false };
  // 1) iOS Safari は user-scalable=no を無視する。スティックとボタンを両手の親指で同時に押すと
  //    「2本指＝ピンチ」と取られてページごと拡大される（2026-12-12 本人のスクショ）。指2本以上の動きは全部止める。
  ["gesturestart", "gesturechange", "gestureend"].forEach(function (ev) {
    document.addEventListener(ev, function (e) { e.preventDefault(); }, opt);
  });
  document.addEventListener("touchstart", function (e) { if (e.touches.length > 1) e.preventDefault(); }, opt);
  document.addEventListener("touchmove", function (e) {
    if (e.touches.length > 1 || (typeof e.scale === "number" && e.scale !== 1)) e.preventDefault();
  }, opt);
  // ダブルタップ拡大：350ms 以内の2回目の指離しを止める（ボタンは pointerdown で動くので操作は消えない）
  var lastEnd = 0;
  document.addEventListener("touchend", function (e) {
    var now = Date.now();
    if (now - lastEnd < 350 && e.touches.length === 0) e.preventDefault();
    lastEnd = now;
  }, opt);
  document.addEventListener("dblclick", function (e) { e.preventDefault(); }, opt);
  // 2) それでも拡大されてしまったら（OS の拡大操作など）、viewport を書き直して等倍に戻す
  var meta = document.querySelector('meta[name="viewport"]');
  var base = meta ? meta.getAttribute("content") : "";
  function unzoom() {
    var vv = window.visualViewport;
    if (!meta || !vv || vv.scale <= 1.01) return;
    meta.setAttribute("content", base.replace(/,?\s*maximum-scale=[^,]*/, "") + ", maximum-scale=1.0001");
    setTimeout(function () { meta.setAttribute("content", base); window.scrollTo(0, 0); }, 60);
  }
  if (window.visualViewport) {
    var t = 0;
    window.visualViewport.addEventListener("resize", function () { clearTimeout(t); t = setTimeout(unzoom, 120); });
  }
  document.documentElement.style.webkitTextSizeAdjust = "100%";
  // 3) Service Worker（オフラインで遊べる・2回目から即起動）。サイトの根に1つだけ置き、/onsen/ も同じ範囲に入れる
  if ("serviceWorker" in navigator && location.protocol === "https:") {
    var root = document.currentScript && document.currentScript.src ? new URL("./", document.currentScript.src).href : "/";
    // 開いて 10 秒たってから登録する。登録すると全ゲーム（約5MB）を裏で取りに行くので、
    // すぐ登録すると遅い回線で画面を出すための絵と取り合いになる（2026-12-12）
    window.addEventListener("load", function () {
      setTimeout(function () { navigator.serviceWorker.register(root + "sw.js", { scope: root }).catch(function () {}); }, 10000);
    });
  }
})();
