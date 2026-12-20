// スマホのブラウザ（特に iPhone）で音が鳴るようにする。Godot の index.js より先に読み込む。
// - iPhone はマナーモード（消音スイッチ）だと Web Audio が鳴らない。
//   navigator.audioSession を "playback" にし、無音の <audio> を鳴らして「メディアの音」として扱わせる。
// - iPhone は音の開始を touchend / click の中でしか許さないので、その中で AudioContext を resume する。
// - 画面を離れて戻った時（着信・ロックなど）も、次に触れた時に resume し直す。
(function () {
  "use strict";
  var contexts = [];
  var Native = window.AudioContext || window.webkitAudioContext;
  if (!Native) return;
  function Wrapped(opts) {
    var ctx = opts === undefined ? new Native() : new Native(opts);
    contexts.push(ctx);
    return ctx;
  }
  Wrapped.prototype = Native.prototype;
  window.AudioContext = Wrapped;
  if (window.webkitAudioContext) window.webkitAudioContext = Wrapped;

  try {
    if (navigator.audioSession) navigator.audioSession.type = "playback";
  } catch (e) { /* 対応していないブラウザでは何もしない */ }

  // 0.1 秒の無音 WAV（8kHz・8bit・モノラル）
  function silentWavUrl() {
    var n = 800, buf = new ArrayBuffer(44 + n), v = new DataView(buf), i;
    function s(o, t) { for (var k = 0; k < t.length; k++) v.setUint8(o + k, t.charCodeAt(k)); }
    s(0, "RIFF"); v.setUint32(4, 36 + n, true); s(8, "WAVE"); s(12, "fmt ");
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true);
    v.setUint16(34, 8, true); s(36, "data"); v.setUint32(40, n, true);
    for (i = 0; i < n; i++) v.setUint8(44 + i, 128);
    return URL.createObjectURL(new Blob([buf], { type: "audio/wav" }));
  }
  var silent = null;

  function unlock() {
    for (var i = 0; i < contexts.length; i++) {
      var c = contexts[i];
      if (c.state !== "running" && c.state !== "closed") {
        c.resume().catch(function () {});
      }
    }
    if (!silent) {
      silent = document.createElement("audio");
      silent.setAttribute("x-webkit-airplay", "deny");
      silent.preload = "auto";
      silent.loop = true;
      silent.src = silentWavUrl();
    }
    if (silent.paused) {
      var p = silent.play();
      if (p && p.catch) p.catch(function () {});
    }
  }
  ["touchend", "click", "keydown", "pointerup"].forEach(function (t) {
    window.addEventListener(t, unlock, { capture: true, passive: true });
  });
  // 確かめる用（Playwright などから状態を見る）
  window.kuroyuriAudio = {
    contexts: contexts,
    silentPlaying: function () { return !!silent && !silent.paused; }
  };
  document.addEventListener("visibilitychange", function () {
    if (document.hidden && silent) silent.pause();
  });
})();
