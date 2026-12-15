/* MYSTIX single-track audio controller. All participating pages share this lock. */
(() => {
  const audio = document.getElementById("intro-music");
  const button = document.getElementById("intro-music-toggle");
  if (!audio || !button) return;
  const key = "mystix.music.v1.preferences";
  const lockName = "mystix.music.v1.exclusive";
  let release = null, pending = false, generation = 0;
  audio.autoplay = false;
  audio.removeAttribute("autoplay");
  audio.pause();
  const panel = document.createElement("div");
  panel.style.cssText = "display:flex;flex-wrap:wrap;gap:12px;align-items:center;color:#fff;background:#181818;padding:12px;border-radius:8px;font:16px system-ui";
  const mute = document.createElement("button");
  mute.type = "button";
  mute.style.cssText = "min-height:48px;padding:8px 16px;font:inherit;color:white;background:#333;border:2px solid white;border-radius:6px";
  const label = document.createElement("label");
  label.textContent = "Music volume ";
  const volume = document.createElement("input");
  volume.type = "range"; volume.min = "0"; volume.max = "100"; volume.step = "1";
  volume.style.cssText = "min-height:48px;max-width:100%;width:140px;vertical-align:middle";
  label.append(volume);
  const status = document.createElement("span");
  status.setAttribute("role","status");
  status.setAttribute("aria-live","polite");
  panel.append(mute,label,status);
  button.insertAdjacentElement("afterend",panel);
  button.style.minHeight = "48px";
  function sync(message) {
    const active = !!release && !audio.paused;
    button.textContent = pending ? "CANCEL MUSIC" : active ? "PAUSE MUSIC" : "PLAY MUSIC";
    button.setAttribute("aria-label", pending ? "Cancel music request" : active ? "Pause Elysium by Jester" : "Play Elysium by Jester");
    button.setAttribute("aria-pressed",String(active));
    mute.textContent = audio.muted ? "Unmute music" : "Mute music";
    mute.setAttribute("aria-pressed",String(audio.muted));
    volume.value = String(Math.round(audio.volume * 100));
    if (message !== undefined) status.textContent = message;
  }
  function read() {
    try {
      const p = JSON.parse(localStorage.getItem(key));
      if (p) {
        if (typeof p.volume === "number" && p.volume >= 0 && p.volume <= 1 && audio.volume !== p.volume) audio.volume = p.volume;
        if (typeof p.muted === "boolean" && audio.muted !== p.muted) audio.muted = p.muted;
      }
    } catch {}
    sync();
  }
  function save() {
    try { localStorage.setItem(key,JSON.stringify({volume:audio.volume,muted:audio.muted})); } catch {}
    sync();
  }
  function pause(message = "Music paused") {
    ++generation;
    audio.pause();
    const unlock = release;
    release = null;
    pending = false;
    if (unlock) unlock();
    sync(message);
  }
  async function play() {
    if (pending || release) return;
    if (!navigator.locks) { sync("Exclusive playback unavailable in this browser."); return; }
    const g = ++generation;
    pending = true;
    sync("Requesting playback");
    try {
      await navigator.locks.request(lockName,{ifAvailable:true},async lock => {
        if (g !== generation) return;
        if (!lock) { pending = false; sync("Music is active in another tab. Pause it there and retry."); return; }
        let unlock;
        const hold = new Promise(resolve => { unlock = resolve; });
        release = unlock;
        try {
          await audio.play();
          if (g !== generation) return;
          pending = false;
          sync("Music playing");
          await hold;
        } catch {
          if (g === generation) pause("Playback blocked or failed. Tap Play to retry.");
        } finally {
          if (g === generation) pause();
        }
      });
    } catch {
      if (g === generation) pause("Exclusive playback unavailable.");
    }
  }
  button.addEventListener("click", () => { if (pending || release) pause(); else play(); });
  mute.addEventListener("click", () => { audio.muted = !audio.muted; save(); });
  volume.addEventListener("input", () => {
    try { audio.volume = Number(volume.value) / 100; } catch {}
    save();
    if (Math.round(audio.volume * 100) !== Number(volume.value)) sync("Use your device volume controls.");
  });
  audio.addEventListener("volumechange", () => sync());
  audio.addEventListener("play", () => { if (!release) audio.pause(); });
  audio.addEventListener("playing", () => { if (!release) audio.pause(); else sync(); });
  audio.addEventListener("pause", () => { if (audio.paused && release) pause(); });
  audio.addEventListener("ended", () => pause("Music finished"));
  audio.addEventListener("error", () => pause("Audio unavailable. Tap Play to retry."));
  window.addEventListener("storage", e => { if (e.key === key || e.key === null) read(); });
  window.addEventListener("pagehide", () => pause());
  // Never resume on pageshow or unrelated gestures.
  read();
  sync("Music paused");
})();
