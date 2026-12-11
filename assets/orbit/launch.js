const motion = matchMedia("(prefers-reduced-motion: reduce)");
const launch = document.querySelector(".launch");
const video = launch?.querySelector("[data-engine]");

if (video) {
  const intro = launch.querySelector(".intro");
  const controls = launch.querySelector(".playback");
  const pause = controls.querySelector("[data-pause]");
  const replay = controls.querySelector("[data-replay]");
  const cinema = controls.querySelector("[data-cinema]");
  const seek = controls.querySelector("[data-seek]");
  const time = controls.querySelector("[data-time]");

  // Keep the visitor's choice separate from temporary pauses during a seek,
  // a scroll past the hero, or a tab switch. Audio follows native video events.
  let wantsPlay = !motion.matches;
  let visible = !("IntersectionObserver" in window);
  let scrubbing = false;
  let away = false;

  function label(button, text) {
    button.setAttribute("aria-label", text);
    button.title = text;
  }

  function setCinema(active) {
    launch.classList.toggle("cinema", active);
    intro.inert = active;
    intro.setAttribute("aria-hidden", String(active));
    cinema.setAttribute("aria-pressed", String(active));
    label(cinema, active ? "Exit cinema mode" : "Enter cinema mode");
  }

  function updateButton() {
    launch.classList.toggle("paused", video.paused);
    label(pause, video.paused ? "Play animation" : "Pause animation");
  }

  function syncPlayback() {
    if (video.error || !wantsPlay || !visible || away || document.hidden || scrubbing) {
      video.pause();
    } else if (video.paused) {
      video.play().catch(error => {
        // An interrupted play request is expected when the page goes offscreen.
        // If autoplay was denied, leave the poster and manual play button ready.
        if (video.paused && error.name !== "AbortError") wantsPlay = false;
        updateButton();
      });
    }
    updateButton();
  }

  function format(seconds) {
    const minutes = Math.floor(seconds / 60);
    const remainder = Math.floor(seconds % 60);
    return String(minutes).padStart(2, "0") + ":" + String(remainder).padStart(2, "0");
  }

  function updateTime() {
    const duration = Number.isFinite(video.duration) ? video.duration : 0;
    seek.disabled = !duration;
    const percent = duration ? video.currentTime / duration * 100 : 0;
    if (!scrubbing) seek.value = percent;
    controls.style.setProperty("--progress", seek.value + "%");
    const text = format(video.currentTime) + " / " + format(Math.round(duration));
    if (time.textContent !== text) {
      time.textContent = text;
      seek.setAttribute("aria-valuetext", text);
    }
  }

  pause.addEventListener("click", () => {
    wantsPlay = video.paused;
    syncPlayback();
  });
  replay.addEventListener("click", () => {
    video.currentTime = 0;
    wantsPlay = true;
    updateTime();
    syncPlayback();
  });
  cinema.addEventListener("click", () => setCinema(!launch.classList.contains("cinema")));
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && launch.classList.contains("cinema")) setCinema(false);
  });

  // Use the source frame rate for fine inspection from the keyboard.
  seek.addEventListener("keydown", event => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    if (!Number.isFinite(video.duration)) return;
    event.preventDefault();
    wantsPlay = false;
    syncPlayback();
    const frame = Math.round(video.currentTime * 30);
    const direction = event.key === "ArrowRight" ? 1 : -1;
    video.currentTime = Math.max(0, Math.min(video.duration - 1 / 30, (frame + direction) / 30));
    updateTime();
  });
  seek.addEventListener("input", () => {
    video.currentTime = video.duration * seek.valueAsNumber / 100;
    updateTime();
  });
  seek.addEventListener("pointerdown", event => {
    if (event.button !== 0 || !event.isPrimary) return;
    scrubbing = true;
    seek.setPointerCapture(event.pointerId);
    syncPlayback();
  });
  function endScrub() {
    if (!scrubbing) return;
    scrubbing = false;
    syncPlayback();
  }
  seek.addEventListener("lostpointercapture", endScrub);
  seek.addEventListener("blur", endScrub);

  // Video frame callbacks sleep automatically when playback stops. The native
  // timeupdate event also covers paused seeks and older browsers.
  function onFrame() {
    updateTime();
    video.requestVideoFrameCallback(onFrame);
  }
  video.requestVideoFrameCallback?.(onFrame);
  for (const event of ["loadedmetadata", "durationchange", "seeked", "timeupdate"]) {
    video.addEventListener(event, updateTime);
  }
  video.addEventListener("play", updateButton);
  video.addEventListener("pause", updateButton);
  video.addEventListener("error", () => {
    controls.hidden = true;
    setCinema(false);
    syncPlayback();
  });
  motion.addEventListener("change", () => {
    if (motion.matches) {
      wantsPlay = false;
      syncPlayback();
    }
  });
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      syncPlayback();
    }).observe(launch);
  }
  document.addEventListener("visibilitychange", syncPlayback);
  window.addEventListener("pagehide", () => { away = true; syncPlayback(); });
  window.addEventListener("pageshow", () => { away = false; syncPlayback(); });

  label(replay, "Replay animation");
  time.setAttribute("aria-live", "off");
  setCinema(false);
  updateTime();
  syncPlayback();
  controls.hidden = Boolean(video.error);
}

for (const link of document.querySelectorAll(".featured-project-media")) {
  link.addEventListener("pointermove", event => {
    if (motion.matches || event.pointerType !== "mouse") return;
    const box = link.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width;
    const y = (event.clientY - box.top) / box.height;
    link.style.setProperty("--pitch", (0.5 - y)*7 + "deg");
    link.style.setProperty("--yaw", (x - 0.5)*8 + "deg");
    link.style.setProperty("--light-x", x*100 + "%");
    link.style.setProperty("--light-y", y*100 + "%");
  });
  link.addEventListener("pointerleave", () => {
    link.style.removeProperty("--pitch");
    link.style.removeProperty("--yaw");
  });
}
