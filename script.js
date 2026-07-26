import { pipeline } from 'https://cdn.jsdelivr.net/npm/@xenova/transformers@2.17.2';

// ---------- ELEMENTS ----------
const playBtn = document.getElementById("playBtn");
const userText = document.getElementById("userText");
const animationType = document.getElementById("animationType");
const fontSelect = document.getElementById("fontSelect");
const textColorPicker = document.getElementById("textColorPicker");
const shadowToggle = document.getElementById("shadowToggle");
const shadowColorPicker = document.getElementById("shadowColorPicker");
const boldToggle = document.getElementById("boldToggle");
const textContainer = document.getElementById("textContainer");
const bgImageUpload = document.getElementById("bgImageUpload");
const bgImage = document.getElementById("bgImage");
const bgVideo = document.getElementById("bgVideo");
const frameSize = document.getElementById("frameSize");
const previewBox = document.getElementById("previewBox");

const recordBtn = document.getElementById("recordBtn");
const stopBtn = document.getElementById("stopBtn");
const recordStatus = document.getElementById("recordStatus");

const ruler = document.getElementById("ruler");
const playhead = document.getElementById("playhead");
const previewBtn = document.getElementById("previewBtn");
const lanesWrapper = document.getElementById("lanesWrapper");
const videoLane = document.getElementById("videoLane");
const audioLane = document.getElementById("audioLane");
const textClipEl = document.getElementById("textClip");

const addVideoClipBtn = document.getElementById("addVideoClipBtn");
const addAudioClipBtn = document.getElementById("addAudioClipBtn");
const videoClipInput = document.getElementById("videoClipInput");
const audioClipInput = document.getElementById("audioClipInput");

const captionBtn = document.getElementById("captionBtn");
const clearCaptionBtn = document.getElementById("clearCaptionBtn");
const captionStatus = document.getElementById("captionStatus");
const captionLanguage = document.getElementById("captionLanguage");
const captionQuality = document.getElementById("captionQuality");
const captionEditList = document.getElementById("captionEditList");
const saveCorrectionsBtn = document.getElementById("saveCorrectionsBtn");

const clipSettings = document.getElementById("clipSettings");
const clipSettingsName = document.getElementById("clipSettingsName");
const clipDeleteBtn = document.getElementById("clipDeleteBtn");
const clipCloseBtn = document.getElementById("clipCloseBtn");
const clipVolumeSlider = document.getElementById("clipVolumeSlider");
const clipVolumeValue = document.getElementById("clipVolumeValue");
const clipSpeedSlider = document.getElementById("clipSpeedSlider");
const clipSpeedValue = document.getElementById("clipSpeedValue");
const clipTrimSlider = document.getElementById("clipTrimSlider");
const clipTrimValue = document.getElementById("clipTrimValue");
const clipTrimEndSlider = document.getElementById("clipTrimEndSlider");
const clipTrimEndValue = document.getElementById("clipTrimEndValue");

const exportBtn = document.getElementById("exportBtn");
const exportStatus = document.getElementById("exportStatus");
const downloadLink = document.getElementById("downloadLink");

const PX_PER_SECOND = 50;
const MIN_TIMELINE_SECONDS = 12;

// ================================================
// ===== NAYA: WEB AUDIO GRAPH (Export Ke Liye Sab Audio Ko Mix Karna) =====
// ================================================
// Ye setup taake:
// 1) Normal listening ke liye awaaz speaker se aaye (jaisa pehle hoti thi)
// 2) Export ke waqt sab audio (video ka apna sound + narration clips) ek sath record ho sakein
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
const masterGain = audioCtx.createGain();
masterGain.connect(audioCtx.destination); // normal speaker output

const exportDestination = audioCtx.createMediaStreamDestination();
masterGain.connect(exportDestination); // export recording ke liye (hamesha connected, harmless)

// Background video ka apna audio track bhi is graph mein jod do (sirf ek dafa)
const bgVideoAudioSource = audioCtx.createMediaElementSource(bgVideo);
bgVideoAudioSource.connect(masterGain);

function resumeAudioContext() {
  if (audioCtx.state === "suspended") {
    return audioCtx.resume();
  }
  return Promise.resolve();
}

// ---------- FRAME SIZE ----------
frameSize.addEventListener("change", () => {
  previewBox.style.aspectRatio = frameSize.value.replace("-", " / ");
});

// ---------- STATIC BACKGROUND IMAGE (neeche ki layer) ----------
bgImageUpload.addEventListener("change", (event) => {
  const file = event.target.files[0];
  if (!file) return;
  bgImage.src = URL.createObjectURL(file);
  bgImage.style.display = "block";
});

// ---------- MANUAL TEXT ANIMATION ----------
playBtn.addEventListener("click", () => { playAnimation(); });

// ===== NAYA: Har word span par chuna hua font/color/shadow lagane wala helper =====
function styleWordSpan(span) {
  span.style.fontFamily = fontSelect.value;
  span.style.color = textColorPicker.value;
  span.style.fontWeight = boldToggle.checked ? "bold" : "normal";
  span.style.textShadow = shadowToggle.checked
    ? `2px 2px 6px ${shadowColorPicker.value}`
    : "none";
}

function playAnimation() {
  textContainer.innerHTML = "";
  const words = userText.value.trim().split(" ");
  words.forEach((word, index) => {
    const span = document.createElement("span");
    span.classList.add("word", animationType.value);
    span.textContent = word;
    span.style.animationDelay = (index * 0.25) + "s";
    styleWordSpan(span);
    textContainer.appendChild(span);
  });
}
playAnimation();

// ================================================
// ===== NAYA: CAPTION KO SEEDHA SCREEN PAR DRAG KARNA =====
// ================================================
interact(textContainer).draggable({
  // Sirf preview-box ke andar hi ऊपर-neeche drag ho sake
  modifiers: [
    interact.modifiers.restrictRect({ restriction: previewBox, endOnly: false })
  ],
  listeners: {
    move(event) {
      // Purana top(%) hata ke ab pixel-based top use karenge
      const currentTop = textContainer.offsetTop;
      const newTop = currentTop + event.dy;
      textContainer.style.transform = "none"; // "translateY(-50%)" wala default hata do
      textContainer.style.top = newTop + "px";
    }
  }
});

// ================================================
// ===== TIMELINE SCALE (dynamic length) =====
// ================================================
function pxToSeconds(px) { return px / PX_PER_SECOND; }

function updateTimelineScale() {
  let maxEnd = MIN_TIMELINE_SECONDS;

  [...videoClips, ...audioClips].forEach(clip => {
    const end = pxToSeconds(clip.x) + pxToSeconds(clip.width);
    if (end > maxEnd) maxEnd = end;
  });

  const textEnd = pxToSeconds(textData.x) + pxToSeconds(textData.width);
  if (textEnd > maxEnd) maxEnd = textEnd;

  const neededSeconds = Math.ceil(maxEnd) + 2;
  lanesWrapper.style.width = (neededSeconds * PX_PER_SECOND) + "px";

  ruler.innerHTML = "";
  for (let sec = 0; sec <= neededSeconds; sec++) {
    const tick = document.createElement("div");
    tick.classList.add("ruler-tick");
    tick.style.left = (sec * PX_PER_SECOND) + "px";
    tick.textContent = sec + "s";
    ruler.appendChild(tick);
  }
}

// (Ruler yahan nahi banayenge - neeche jab textData/videoClips/audioClips ban jayenge tab banega)

// ================================================
// ===== MULTI-CLIP SYSTEM (Video aur Audio Dono Ke Liye) =====
// ================================================

let videoClips = [];  // { id, file, url, x, width, volume, speed, element }
let audioClips = [];  // same shape
let selectedClip = null; // { kind: 'video'|'audio', id }
let clipIdCounter = 0;

const textData = { x: 0, width: 150 }; // sirf text-clip ka timing (caption kis waqt "textarea wala mode" chalay)

// Ab sab variables ban chuki hain, ab hi ruler bana sakte hain
updateTimelineScale();

function addMediaClip(kind, file) {
  const url = URL.createObjectURL(file);
  const id = "clip-" + (clipIdCounter++);

  const el = document.createElement("div");
  el.classList.add("clip", kind === "video" ? "clip-video" : "clip-audio");
  el.textContent = file.name;
  el.style.left = "0px";
  el.style.width = "150px";

  const lane = kind === "video" ? videoLane : audioLane;
  lane.appendChild(el);

  const clipObj = { id, file, url, x: 0, width: 150, volume: 1, speed: 1, trimStart: 0, trimEnd: 3, sourceDuration: 0, element: el, kind };

  if (kind === "video") {
    videoClips.push(clipObj);
  } else {
    audioClips.push(clipObj);
    // Audio clip ke liye ek permanent <audio> element banate hain aur usay
    // Web Audio graph se jod dete hain - taake export ke waqt ye record ho sake
    clipObj.audioElement = new Audio(url);
    const source = audioCtx.createMediaElementSource(clipObj.audioElement);
    source.connect(masterGain);
  }

  // Asal duration pata karne ke liye ek chupa hua media element banao
  const probe = document.createElement(kind === "video" ? "video" : "audio");
  probe.src = url;
  probe.addEventListener("loadedmetadata", () => {
    if (isFinite(probe.duration) && probe.duration > 0) {
      clipObj.width = probe.duration * PX_PER_SECOND;
      clipObj.sourceDuration = probe.duration; // NAYA: trim slider ke liye asal length yaad rakho
      clipObj.trimEnd = probe.duration; // NAYA: default trim end = poori video ka aakhir
      el.style.width = clipObj.width + "px";
      updateTimelineScale();

      // Agar yehi clip is waqt select hai, to trim sliders ki max range bhi update kar do
      if (selectedClip === clipObj) {
        clipTrimSlider.max = clipObj.sourceDuration.toFixed(1);
        clipTrimEndSlider.max = clipObj.sourceDuration.toFixed(1);
        clipTrimEndSlider.value = clipObj.trimEnd;
        clipTrimEndValue.textContent = clipObj.trimEnd.toFixed(1) + "s";
      }
    }
  });

  makeClipInteractive(el, clipObj);
  selectClip(clipObj);
  updateTimelineScale();

  // Video add hote hi turant preview mein dikha do (pehla frame render karke)
  if (kind === "video") {
    bgVideo.src = url;
    bgVideo.style.display = "block";
    bgVideo.load(); // src badalne ke baad browser ko dobara load karne ka pakka signal do

    // Jab tak video ka data actually load na ho jaye, frame render karne ki koshish na karo
    bgVideo.addEventListener("loadeddata", function onLoaded() {
      forceRenderFirstFrame(bgVideo);
      bgVideo.removeEventListener("loadeddata", onLoaded);
    });

    // Agar browser is format ko decode hi nahi kar sakta (jaise .asf, .wmv), to saaf alert do
    bgVideo.addEventListener("error", function onError() {
      alert(
        "Ye video format (" + file.name.split(".").pop().toUpperCase() + ") browser mein nahi chal sakta.\n\n" +
        "Browsers sirf MP4, WebM, ya MOV chalate hain.\n" +
        "Is file ko VLC ya kisi online converter se .mp4 mein convert kar ke dobara try karein."
      );
      el.style.opacity = "0.4";
      el.textContent = "⚠️ " + file.name + " (unsupported)";
      bgVideo.removeEventListener("error", onError);
    });
  }
}

// Video ka pehla frame theek se render karne ki trick
// (kuch codecs/screen-recordings play kiye baghair frame nahi dikhate)
function forceRenderFirstFrame(videoEl) {
  videoEl.play().then(() => {
    videoEl.pause();
    videoEl.currentTime = 0;
  }).catch(() => { /* silent - koi masla nahi, playback ke waqt phir se koshish hogi */ });
}

function makeClipInteractive(el, clipObj) {
  interact(el)
    .draggable({
      modifiers: [interact.modifiers.restrictRect({ restriction: "parent", endOnly: true })],
      listeners: {
        move(event) {
          clipObj.x += event.dx;
          el.style.transform = `translateX(${clipObj.x}px)`;
        },
        end() { updateTimelineScale(); }
      }
    })
    .resizable({
      edges: { left: false, right: true, bottom: false, top: false },
      modifiers: [interact.modifiers.restrictSize({ min: { width: 50 } })],
      listeners: {
        move(event) {
          clipObj.width = event.rect.width;
          el.style.width = clipObj.width + "px";

          // NAYA: Block ka size drag se badla to trimEnd bhi usi hisaab se update kar do,
          // taake trim sliders (agar dobara kholein) sahi dikhein
          const timelineDuration = pxToSeconds(clipObj.width) * clipObj.speed;
          clipObj.trimEnd = clipObj.trimStart + timelineDuration;
          if (clipObj.sourceDuration > 0 && clipObj.trimEnd > clipObj.sourceDuration) {
            clipObj.trimEnd = clipObj.sourceDuration;
          }

          // Agar yehi clip abhi settings panel mein khula hai, to sliders bhi turant update karo
          if (selectedClip === clipObj) {
            clipTrimEndSlider.value = clipObj.trimEnd;
            clipTrimEndValue.textContent = clipObj.trimEnd.toFixed(1) + "s";
          }
        },
        end() { updateTimelineScale(); }
      }
    });

  // "click" ke bajaye interact.js ka "tap" event use kar rahe hain -
  // ye drag/resize ke sath conflict nahi karta, isliye selection hamesha reliable chalta hai
  interact(el).on("tap", () => selectClip(clipObj));
}

// ---------- ADD CLIP BUTTONS ----------
addVideoClipBtn.addEventListener("click", () => videoClipInput.click());
addAudioClipBtn.addEventListener("click", () => audioClipInput.click());

videoClipInput.addEventListener("change", (event) => {
  const file = event.target.files[0];
  if (file) addMediaClip("video", file);
  videoClipInput.value = ""; // taake same file dobara select ho sake
});

audioClipInput.addEventListener("change", (event) => {
  const file = event.target.files[0];
  if (file) addMediaClip("audio", file);
  audioClipInput.value = "";
});

// ---------- TEXT CLIP (manual text ka timing block) ----------
makeTextClipInteractive();
function makeTextClipInteractive() {
  interact(textClipEl)
    .draggable({
      modifiers: [interact.modifiers.restrictRect({ restriction: "parent", endOnly: true })],
      listeners: {
        move(event) {
          textData.x += event.dx;
          textClipEl.style.transform = `translateX(${textData.x}px)`;
        },
        end() { updateTimelineScale(); }
      }
    })
    .resizable({
      edges: { left: false, right: true, bottom: false, top: false },
      modifiers: [interact.modifiers.restrictSize({ min: { width: 50 } })],
      listeners: {
        move(event) {
          textData.width = event.rect.width;
          textClipEl.style.width = textData.width + "px";
        },
        end() { updateTimelineScale(); }
      }
    });
}

// ================================================
// ===== CLIP SELECT + SETTINGS PANEL (Volume/Speed/Delete) =====
// ================================================
function selectClip(clipObj) {
  // Purane selected clip se highlight hatao
  document.querySelectorAll(".clip.selected").forEach(el => el.classList.remove("selected"));

  selectedClip = clipObj;
  clipObj.element.classList.add("selected");

  clipSettings.style.display = "block";
  clipSettingsName.textContent = clipObj.file.name;
  clipVolumeSlider.value = Math.round(clipObj.volume * 100);
  clipVolumeValue.textContent = Math.round(clipObj.volume * 100) + "%";
  clipSpeedSlider.value = Math.round(clipObj.speed * 100);
  clipSpeedValue.textContent = clipObj.speed.toFixed(2) + "x";

  // NAYA: Trim sliders ko is clip ki asal duration ke hisaab se set karo
  const maxTrim = clipObj.sourceDuration > 0 ? clipObj.sourceDuration : 10;
  clipTrimSlider.max = maxTrim.toFixed(1);
  clipTrimSlider.value = clipObj.trimStart;
  clipTrimValue.textContent = clipObj.trimStart.toFixed(1) + "s";

  clipTrimEndSlider.max = maxTrim.toFixed(1);
  clipTrimEndSlider.value = clipObj.trimEnd;
  clipTrimEndValue.textContent = clipObj.trimEnd.toFixed(1) + "s";
}

clipVolumeSlider.addEventListener("input", () => {
  if (!selectedClip) return;
  selectedClip.volume = clipVolumeSlider.value / 100;
  clipVolumeValue.textContent = clipVolumeSlider.value + "%";
});

// NAYA: Trim Start/End se clip ki timeline-width nikalne wala helper
// (Trim End - Trim Start) = kitna hissa chalega, speed se divide karke asal timeline duration milti hai
function applyTrimToClip(clipObj) {
  const trimmedDuration = Math.max(0.1, clipObj.trimEnd - clipObj.trimStart);
  clipObj.width = (trimmedDuration / clipObj.speed) * PX_PER_SECOND;
  clipObj.element.style.width = clipObj.width + "px";
  updateTimelineScale();
}

clipSpeedSlider.addEventListener("input", () => {
  if (!selectedClip) return;
  selectedClip.speed = clipSpeedSlider.value / 100;
  clipSpeedValue.textContent = selectedClip.speed.toFixed(2) + "x";
  applyTrimToClip(selectedClip); // speed badalne se timeline duration bhi badalti hai
});

// NAYA: Trim Start - video/audio (source ke andar) kahan se shuru ho
clipTrimSlider.addEventListener("input", () => {
  if (!selectedClip) return;
  let newStart = parseFloat(clipTrimSlider.value);
  // Trim Start hamesha Trim End se chota rahna chahiye
  if (newStart >= selectedClip.trimEnd) newStart = selectedClip.trimEnd - 0.1;
  selectedClip.trimStart = newStart;
  clipTrimValue.textContent = selectedClip.trimStart.toFixed(1) + "s";
  applyTrimToClip(selectedClip);
});

// NAYA: Trim End - video/audio (source ke andar) kahan tak chale
clipTrimEndSlider.addEventListener("input", () => {
  if (!selectedClip) return;
  let newEnd = parseFloat(clipTrimEndSlider.value);
  // Trim End hamesha Trim Start se bara rahna chahiye
  if (newEnd <= selectedClip.trimStart) newEnd = selectedClip.trimStart + 0.1;
  selectedClip.trimEnd = newEnd;
  clipTrimEndValue.textContent = selectedClip.trimEnd.toFixed(1) + "s";
  applyTrimToClip(selectedClip);
});

clipDeleteBtn.addEventListener("click", () => {
  if (!selectedClip) return;
  const list = selectedClip.kind === "video" ? videoClips : audioClips;
  const index = list.findIndex(c => c.id === selectedClip.id);
  if (index !== -1) list.splice(index, 1);

  selectedClip.element.remove();
  selectedClip = null;
  clipSettings.style.display = "none";
  updateTimelineScale();
});

// Close button - panel band kar do lekin clip ki settings (volume/speed) waisi hi rahengi
clipCloseBtn.addEventListener("click", () => {
  document.querySelectorAll(".clip.selected").forEach(el => el.classList.remove("selected"));
  selectedClip = null;
  clipSettings.style.display = "none";
});

// ================================================
// ===== VOICE RECORDING (naya audio clip banata hai) =====
// ================================================
let mediaRecorder;
let audioChunks = [];

recordBtn.addEventListener("click", async () => {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    mediaRecorder = new MediaRecorder(stream);
    audioChunks = [];

    mediaRecorder.addEventListener("dataavailable", (event) => {
      audioChunks.push(event.data);
    });

    mediaRecorder.addEventListener("stop", () => {
      const audioBlob = new Blob(audioChunks, { type: "audio/webm" });
      const fakeFile = new File([audioBlob], "Recording-" + Date.now() + ".webm", { type: "audio/webm" });
      addMediaClip("audio", fakeFile);
      recordStatus.textContent = "Record ho gaya ✅ (naya audio clip timeline mein add ho gaya)";
    });

    mediaRecorder.start();
    recordStatus.textContent = "🔴 Recording ho rahi hai...";
    recordBtn.disabled = true;
    stopBtn.disabled = false;

  } catch (error) {
    recordStatus.textContent = "Microphone permission nahi mili!";
    console.error("Microphone error:", error);
  }
});

stopBtn.addEventListener("click", () => {
  if (mediaRecorder && mediaRecorder.state !== "inactive") {
    mediaRecorder.stop();
    mediaRecorder.stream.getTracks().forEach(track => track.stop());
  }
  recordBtn.disabled = false;
  stopBtn.disabled = true;
});

// ================================================
// ===== AUTO-CAPTION (WHISPER AI) - Pehli audio clip se banega =====
// ================================================
let transcriberPipeline = null;
let loadedModelName = null;
let autoCaptions = null; // [{ text, start, end }]

captionBtn.addEventListener("click", async () => {
  await generateAutoCaptions();
});

clearCaptionBtn.addEventListener("click", () => {
  autoCaptions = null;
  captionEditList.innerHTML = "";
  saveCorrectionsBtn.style.display = "none";
  captionStatus.textContent = "Auto-caption clear kar diya. Ab manual text use hoga.";
});

async function generateAutoCaptions() {
  if (audioClips.length === 0) {
    captionStatus.textContent = "⚠️ Pehle koi audio clip record ya add karein!";
    return;
  }

  // Sabse pehli (timeline mein sabse pehle wali) audio clip se caption banate hain
  const firstAudioClip = [...audioClips].sort((a, b) => a.x - b.x)[0];

  captionBtn.disabled = true;
  previewBtn.disabled = true;

  try {
    const chosenModel = captionQuality.value;

    if (!transcriberPipeline || loadedModelName !== chosenModel) {
      captionStatus.textContent = "⏳ AI Model download ho raha hai...";
      transcriberPipeline = await pipeline("automatic-speech-recognition", chosenModel, { quantized: true });
      loadedModelName = chosenModel;
    }

    captionStatus.textContent = "🎧 Awaaz sun ke text bana rahe hain...";

    const selectedLang = captionLanguage.value;
    const options = { chunk_length_s: 30, stride_length_s: 5, return_timestamps: "word" };
    if (selectedLang !== "auto") options.language = selectedLang;

    const output = await transcriberPipeline(firstAudioClip.url, options);

    autoCaptions = output.chunks.map(chunk => ({
      text: chunk.text.trim(),
      start: chunk.timestamp[0],
      end: chunk.timestamp[1] ?? (chunk.timestamp[0] + 0.5)
    }));

    captionStatus.textContent = `✅ Caption ban gaya! (${autoCaptions.length} words). Neeche corrections kar sakte hain, phir Preview chalayein.`;
    renderCaptionEditList();

  } catch (error) {
    console.error("Auto-caption error:", error);
    captionStatus.textContent = "❌ Error aaya - console (F12) check karein.";
  }

  captionBtn.disabled = false;
  previewBtn.disabled = false;
}

// ===== NAYA: CAPTION CORRECTION (editable list) =====
function renderCaptionEditList() {
  captionEditList.innerHTML = "";

  autoCaptions.forEach((word, index) => {
    const row = document.createElement("div");
    row.classList.add("caption-edit-row");

    const timeLabel = document.createElement("span");
    timeLabel.classList.add("time-label");
    timeLabel.textContent = `${word.start.toFixed(1)}s-${word.end.toFixed(1)}s`;

    const input = document.createElement("input");
    input.type = "text";
    input.value = word.text;
    input.dataset.index = index;

    row.appendChild(timeLabel);
    row.appendChild(input);
    captionEditList.appendChild(row);
  });

  saveCorrectionsBtn.style.display = "block";
}

saveCorrectionsBtn.addEventListener("click", () => {
  const inputs = captionEditList.querySelectorAll("input");
  inputs.forEach(input => {
    const index = parseInt(input.dataset.index, 10);
    autoCaptions[index].text = input.value;
  });
  captionStatus.textContent = "✅ Corrections save ho gaye! Ab Preview chalayein.";
});

// ================================================
// ===== POORI VIDEO PREVIEW (SYNCED PLAYBACK, MULTI-CLIP) =====
// ================================================
let activeTimers = [];
let playheadFrame = null;

previewBtn.addEventListener("click", () => { playFullPreview(); });

function clearAllTimers() {
  activeTimers.forEach(id => clearTimeout(id));
  activeTimers = [];
  if (playheadFrame) cancelAnimationFrame(playheadFrame);
}

function playFullPreview() {
  clearAllTimers();
  resumeAudioContext();
  bgVideo.style.display = "none";

  let maxEnd = MIN_TIMELINE_SECONDS;

  // ----- VIDEO CLIPS SCHEDULE (ek waqt mein sirf ek video, apni apni window mein) -----
  videoClips.forEach(clip => {
    const start = pxToSeconds(clip.x);
    const duration = pxToSeconds(clip.width) / clip.speed; // speed tez ho to window bhi jaldi khatam
    const end = start + duration;
    maxEnd = Math.max(maxEnd, end);

    activeTimers.push(setTimeout(() => {
      bgVideo.src = clip.url;
      bgVideo.style.display = "block";
      bgVideo.volume = clip.volume;
      bgVideo.playbackRate = clip.speed;
      bgVideo.currentTime = clip.trimStart || 0;
      bgVideo.play();
    }, start * 1000));

    activeTimers.push(setTimeout(() => {
      bgVideo.pause();
      bgVideo.style.display = "none";
    }, end * 1000));
  });

  // ----- AUDIO CLIPS SCHEDULE (multiple audio, apni apni window mein) -----
  // Har clip apna PERMANENT audio element use karta hai (jo addMediaClip mein bana tha),
  // taake export ke waqt Web Audio graph se ye record ho sake
  audioClips.forEach(clip => {
    const start = pxToSeconds(clip.x);
    const duration = pxToSeconds(clip.width) / clip.speed;
    const end = start + duration;
    maxEnd = Math.max(maxEnd, end);

    const audioEl = clip.audioElement;
    audioEl.volume = clip.volume;
    audioEl.playbackRate = clip.speed;

    activeTimers.push(setTimeout(() => {
      audioEl.currentTime = clip.trimStart || 0;
      audioEl.play();
    }, start * 1000));

    activeTimers.push(setTimeout(() => {
      audioEl.pause();
    }, end * 1000));
  });

  // ----- TEXT / CAPTION SCHEDULE -----
  let captionEndTime = pxToSeconds(textData.x) + pxToSeconds(textData.width);

  if (autoCaptions && autoCaptions.length > 0) {
    const firstAudio = [...audioClips].sort((a, b) => a.x - b.x)[0];
    const audioStart = firstAudio ? pxToSeconds(firstAudio.x) : 0;

    autoCaptions.forEach(word => {
      const showAt = (audioStart + word.start) * 1000;
      activeTimers.push(setTimeout(() => {
        textContainer.innerHTML = "";
        const span = document.createElement("span");
        span.classList.add("word", animationType.value);
        span.textContent = word.text;
        styleWordSpan(span);
        textContainer.appendChild(span);
      }, showAt));
    });

    const lastWord = autoCaptions[autoCaptions.length - 1];
    captionEndTime = audioStart + lastWord.end;
    activeTimers.push(setTimeout(() => { textContainer.innerHTML = ""; }, captionEndTime * 1000));

  } else {
    const textStart = pxToSeconds(textData.x);
    activeTimers.push(setTimeout(() => { playAnimation(); }, textStart * 1000));
    activeTimers.push(setTimeout(() => { textContainer.innerHTML = ""; }, captionEndTime * 1000));
  }

  maxEnd = Math.max(maxEnd, captionEndTime);

  // ----- PLAYHEAD -----
  const startTime = performance.now();
  function movePlayhead(now) {
    const elapsedSeconds = (now - startTime) / 1000;
    playhead.style.transform = `translateX(${elapsedSeconds * PX_PER_SECOND}px)`;
    if (elapsedSeconds < maxEnd) {
      playheadFrame = requestAnimationFrame(movePlayhead);
    } else {
      playhead.style.transform = `translateX(0px)`;
    }
  }
  playheadFrame = requestAnimationFrame(movePlayhead);

  return maxEnd; // export feature ke liye - taake pata chale poori video kitni lambi hai
}

// ================================================
// ===== NAYA: FINAL VIDEO EXPORT/DOWNLOAD =====
// ================================================

// Frame size ke hisaab se canvas ki resolution decide karte hain
function getCanvasSize() {
  const ratio = frameSize.value;
  if (ratio === "9-16") return { w: 720, h: 1280 };
  if (ratio === "16-9") return { w: 1280, h: 720 };
  if (ratio === "1-1") return { w: 720, h: 720 };
  if (ratio === "4-5") return { w: 720, h: 900 };
  return { w: 720, h: 1280 };
}

// Video/Image ko canvas ke andar "cover" tareeqe se fit karta hai (CSS object-fit:cover jaisa)
function drawCover(ctx, mediaEl, targetW, targetH) {
  const mediaW = mediaEl.videoWidth || mediaEl.naturalWidth || targetW;
  const mediaH = mediaEl.videoHeight || mediaEl.naturalHeight || targetH;
  if (!mediaW || !mediaH) return;

  const scale = Math.max(targetW / mediaW, targetH / mediaH);
  const drawW = mediaW * scale;
  const drawH = mediaH * scale;
  const dx = (targetW - drawW) / 2;
  const dy = (targetH - drawH) / 2;
  ctx.drawImage(mediaEl, dx, dy, drawW, drawH);
}

// Har frame par canvas ko preview jaisa hi banata hai (background + caption)
function drawExportFrame(ctx, canvasW, canvasH) {
  ctx.clearRect(0, 0, canvasW, canvasH);

  // Pehle static image (agar hai aur video active nahi)
  if (bgImage.style.display === "block" && bgVideo.style.display !== "block") {
    drawCover(ctx, bgImage, canvasW, canvasH);
  }

  // Agar koi video is waqt chal rahi hai to wo image ke upar
  if (bgVideo.style.display === "block") {
    drawCover(ctx, bgVideo, canvasW, canvasH);
  }

  // Caption/Text - preview mein jo bhi is waqt dikh raha hai wahi canvas par bhi banta hai
  const text = textContainer.innerText.trim();
  if (text) {
    const previewRect = previewBox.getBoundingClientRect();
    const textRect = textContainer.getBoundingClientRect();
    // Text ki position (%) nikalo taake canvas par bhi sahi jagah bane
    const relativeY = previewRect.height > 0
      ? (textRect.top + textRect.height / 2 - previewRect.top) / previewRect.height
      : 0.5;

    // Chuna hua font use karo (agar Google Font ho to naam seedha kaam karega)
    const fontFamily = fontSelect.value.split(",")[0].replace(/'/g, "").trim();
    const boldPrefix = boldToggle.checked ? "bold " : "";
    ctx.font = boldPrefix + Math.round(canvasW * 0.07) + "px '" + fontFamily + "'";
    ctx.fillStyle = textColorPicker.value;
    ctx.textAlign = "center";
    ctx.direction = "rtl";
    if (shadowToggle.checked) {
      ctx.shadowColor = shadowColorPicker.value;
      ctx.shadowBlur = 8;
    } else {
      ctx.shadowColor = "transparent";
      ctx.shadowBlur = 0;
    }
    ctx.fillText(text, canvasW / 2, relativeY * canvasH);
  }
}

// Browser ke hisaab se sahi recording format chunta hai
function pickSupportedMimeType() {
  const options = [
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm"
  ];
  for (const type of options) {
    if (MediaRecorder.isTypeSupported(type)) return type;
  }
  return ""; // browser default
}

let exportDrawFrameId = null;

exportBtn.addEventListener("click", async () => {
  if (videoClips.length === 0 && audioClips.length === 0) {
    exportStatus.textContent = "⚠️ Pehle kam se kam ek video ya audio clip add karein.";
    return;
  }

  exportBtn.disabled = true;
  downloadLink.style.display = "none";
  exportStatus.textContent = "⏳ Video render ho rahi hai... (jitni lambi video, utna hi time lagega)";

  await resumeAudioContext();

  const { w, h } = getCanvasSize();
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");

  const canvasStream = canvas.captureStream(30); // 30 fps
  const combinedStream = new MediaStream([
    ...canvasStream.getVideoTracks(),
    ...exportDestination.stream.getAudioTracks()
  ]);

  const mimeType = pickSupportedMimeType();
  const recorder = mimeType
    ? new MediaRecorder(combinedStream, { mimeType })
    : new MediaRecorder(combinedStream);

  const chunks = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  recorder.onstop = () => {
    const blob = new Blob(chunks, { type: "video/webm" });
    const url = URL.createObjectURL(blob);
    downloadLink.href = url;
    downloadLink.style.display = "block";
    exportStatus.textContent = "✅ Video ban gayi! Neeche download button dabayein.";
    exportBtn.disabled = false;
    if (exportDrawFrameId) cancelAnimationFrame(exportDrawFrameId);
  };

  recorder.start();

  // Timeline ko asal mein chalao (jaisa "Poori Preview" karta hai) - isi se video/audio/caption sab schedule hote hain
  const totalDuration = playFullPreview();

  // Canvas ko har frame par update karte raho, jab tak video khatam na ho
  const startTime = performance.now();
  function drawLoop(now) {
    const elapsed = (now - startTime) / 1000;
    drawExportFrame(ctx, w, h);

    if (elapsed < totalDuration + 0.4) {
      exportDrawFrameId = requestAnimationFrame(drawLoop);
    } else {
      recorder.stop();
    }
  }
  exportDrawFrameId = requestAnimationFrame(drawLoop);
});