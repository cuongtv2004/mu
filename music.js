'use strict';
/* Nhạc khi mở app. Giai điệu là bài dân ca Mỹ thế kỷ 19 ("John Brown's Body"), đã hết bản quyền,
   do app tự chơi bằng Web Audio. */
const Music = (() => {
  const KEY = 'mu:music', BPM = 132;
  // [nốt MIDI, số phách]
  const TUNE = [[67,1.5],[65,.5],[64,1.5],[67,.5],[72,1.5],[74,.5],[76,1],[72,1], [69,1.5],[71,.5],[72,1.5],[71,.5],[72,1.5],[69,.5],[67,1],[64,1],
    [67,1.5],[65,.5],[64,1.5],[67,.5],[72,1.5],[74,.5],[76,1],[72,.5],[72,.5], [74,1.5],[74,.5],[72,1],[71,1],[72,3]];
  const CHORDS = [[48,4],[48,4],[53,4],[48,4],[48,4],[48,4],[50,2],[43,2],[48,3]];
  let ctx = null, stopNow = null, onchange = () => {};
  const on = () => { try{ return localStorage.getItem(KEY) !== 'off'; }catch{ return true; } };
  const setOn = v => { try{ localStorage.setItem(KEY, v ? 'on' : 'off'); }catch{} };

  function schedule(ac, out, t0){
    const beat = 60 / BPM, hz = n => 440 * 2 ** ((n - 69) / 12);
    const tone = (n, t, len, type, vol, cut) => { const o = ac.createOscillator(), g = ac.createGain(), f = ac.createBiquadFilter();
      o.type = type; o.frequency.value = hz(n); f.type = 'lowpass'; f.frequency.value = cut;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .025); g.gain.setValueAtTime(vol * .8, t + len * .7); g.gain.linearRampToValueAtTime(0, t + len);
      o.connect(f).connect(g).connect(out); o.start(t); o.stop(t + len + .02); };
    let t = t0; for(const [n, b] of TUNE){ const d = b * beat * .94; tone(n, t, d, 'sawtooth', .16, 2200); tone(n - 12, t, d, 'square', .06, 1200); t += b * beat; }
    const end = t; t = t0; for(const [n, b] of CHORDS){ for(let i = 0; i < b; i++){ const at = t + i * beat; if(i % 2 === 0) tone(i % 4 === 2 && b === 4 ? n - 5 : n, at, beat * .8, 'triangle', .3, 900); else for(const k of n === 50 ? [12, 15, 19] : [12, 16, 19]) tone(n + k, at, beat * .35, 'triangle', .07, 1800); } t += b * beat; }
    return end - t0;
  }
  try{ indexedDB.deleteDatabase('lich-mu'); }catch{} // dọn file mp3 mà bản trước từng lưu trên máy

  // Dựng sẵn một vòng nhạc rồi cho lặp, để chỗ nối không bị hụt nhịp.
  const LOOP = 32 * 60 / BPM; let tape = null;
  const render = () => tape ??= (async () => { const OC = window.OfflineAudioContext || window.webkitOfflineAudioContext, oc = new OC(1, Math.round(LOOP * 44100), 44100); schedule(oc, oc.destination, 0); return oc.startRendering(); })();

  let wanted = false, asleep = false, turn = 0; // wanted: người dùng đang muốn nghe, kể cả khi app tạm ẩn
  function halt(){ turn++; const f = stopNow; stopNow = null; if(f) f(); onchange(); }
  function stop(){ wanted = false; halt(); }
  // Trả về false nếu trình duyệt chặn tiếng (chưa có lần chạm nào).
  async function play(){
    halt(); const me = turn; wanted = true;
    const AC = window.AudioContext || window.webkitAudioContext; if(!AC) return false;
    ctx ??= new AC(); const woke = ctx.resume().catch(() => {});
    const buf = await render(); await Promise.race([woke, new Promise(r => setTimeout(r, 400))]);
    if(me !== turn || ctx.state !== 'running') return false;
    const g = ctx.createGain(), n = ctx.createBufferSource(); g.gain.value = .8; n.buffer = buf; n.loop = true; n.connect(g).connect(ctx.destination); n.start();
    stopNow = () => { g.gain.setTargetAtTime(0, ctx.currentTime, .03); n.stop(ctx.currentTime + .2); }; onchange(); return true;
  }
  // App bị ẩn thì im, mở lại thì phát tiếp nếu lúc đó đang phát.
  function sleep(){ if(stopNow){ asleep = true; halt(); } }
  function wake(){ if(asleep && wanted){ asleep = false; return play(); } asleep = false; }
  return {on, setOn, play, stop, sleep, wake, render, wanted: () => wanted, schedule, playing: () => !!stopNow, listen: f => onchange = f};
})();
