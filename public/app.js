const state = {
  meta: null,
  taskId: null,
  snapshot: null,
  ws: null,
  mode: "simulator",
  demoToken: "",
  audioEnabled: false,
  lastSpokenId: null,
};

const $ = (id) => document.getElementById(id);

function showToast(msg) {
  const el = $("toast");
  el.textContent = msg;
  el.classList.remove("hidden");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.add("hidden"), 3200);
}

async function api(url, opts = {}) {
  const headers = { "Content-Type": "application/json", ...(opts.headers || {}) };
  if (state.demoToken) headers["X-Demo-Token"] = state.demoToken;
  const resp = await fetch(url, { ...opts, headers });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) throw new Error(data.error || `HTTP ${resp.status}`);
  return data;
}

async function loadMeta() {
  const meta = await api("/api/meta");
  state.meta = meta;

  const presetSel = $("presetSelect");
  presetSel.innerHTML = meta.presets
    .map((p) => `<option value="${p.id}">${escapeHtml(p.title)} (${escapeHtml(p.businessName)})</option>`)
    .join("");
  applyPresetFields(meta.presets[0].id);

  const langOpts = meta.languages
    .map((l) => `<option value="${l.code}">${escapeHtml(l.label)}</option>`)
    .join("");
  $("nativeLangSelect").innerHTML = langOpts;
  $("targetLangSelect").innerHTML = langOpts;
  $("nativeLangSelect").value = "zh-CN";
  $("targetLangSelect").value = "en-US";

  const tb = $("twilioBadge");
  if (meta.twilioConfigured) {
    tb.textContent = "Twilio Credentials Detected";
    tb.className = "pill pill-emerald";
  } else {
    tb.textContent = "Twilio Offline (Simulator Mode)";
    tb.className = "pill pill-amber";
  }

  const lb = $("llmBadge");
  if (meta.llmConfigured) {
    lb.textContent = "LLM Live (Streaming)";
    lb.className = "pill pill-emerald";
  } else {
    lb.textContent = "LLM Offline (Deterministic)";
    lb.className = "pill pill-muted";
  }
}

function applyPresetFields(presetId) {
  const p = state.meta.presets.find((x) => x.id === presetId);
  if (!p) return;
  $("titleInput").value = p.title;
  $("businessInput").value = p.businessName;
}

function escapeHtml(str) {
  return String(str ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function connectWs(taskId) {
  if (state.ws) {
    try {
      state.ws.close();
    } catch {
      // ignore
    }
  }
  const proto = location.protocol === "https:" ? "wss:" : "ws:";
  const ws = new WebSocket(`${proto}//${location.host}/ws/ui/${encodeURIComponent(taskId)}`);
  ws.addEventListener("message", (ev) => {
    try {
      const msg = JSON.parse(ev.data);
      if (msg.type === "snapshot" && msg.snapshot) {
        renderSnapshot(msg.snapshot);
      }
    } catch {
      // ignore
    }
  });
  state.ws = ws;
}

function statusPillClass(status) {
  if (status === "confirmed" || status === "applied" || status === "reconfirmed" || status === "completed") {
    return "pill-emerald";
  }
  if (status === "ambiguous" || status === "waiting_turn" || status === "queued" || status === "change_proposed" || status === "scheduled") {
    return "pill-amber";
  }
  if (status === "conflict" || status === "unverified" || status === "failed") {
    return "pill-red";
  }
  return "pill-muted";
}

function maybeSpeakLatestAgent(transcripts) {
  if (!state.audioEnabled || !("speechSynthesis" in window)) return;
  const lastAgent = [...transcripts].reverse().find((t) => t.speaker === "agent");
  if (!lastAgent || lastAgent.id === state.lastSpokenId) return;
  state.lastSpokenId = lastAgent.id;
  try {
    window.speechSynthesis.cancel();
    const utt = new SpeechSynthesisUtterance(lastAgent.originalText);
    utt.lang = lastAgent.originalLanguage || "en-US";
    utt.rate = 1.04;
    window.speechSynthesis.speak(utt);
  } catch {
    // ignore speech synthesis errors
  }
}

function renderSnapshot(snap) {
  state.snapshot = snap;
  const { task, slots, whispers, transcripts, callLegs, gapSummary, followupBrief, quickWhispers } = snap;

  $("taskTitleHeading").textContent = task.title;
  $("taskMetaLine").textContent = `${task.businessName} | ${task.nativeLanguage} -> ${task.targetLanguage} | Mode: ${task.activeMode} | Turn v${task.turnVersion}`;
  $("pinBadge").textContent = `PIN: ${task.pairingPin}`;
  $("pinBadge").classList.remove("hidden");
  const swSel = $("switchLangSelect");
  if (swSel && swSel.value !== task.targetLanguage) {
    swSel.value = task.targetLanguage;
  }
  $("modeBadge").textContent = task.activeMode === "idle" ? "Idle" : `${task.activeMode.toUpperCase()} Active`;
  $("modeBadge").className = `pill ${task.activeMode === "idle" ? "pill-muted" : "pill-emerald"}`;

  // Dynamic context-aware whisper chips
  const chipBox = $("dynamicWhisperChips");
  if (chipBox && Array.isArray(quickWhispers)) {
    chipBox.innerHTML = quickWhispers
      .map(
        (q) =>
          `<button class="chip" type="button" data-dyn-whisper="${escapeHtml(q.text)}">${escapeHtml(q.label)}</button>`
      )
      .join("");
    chipBox.querySelectorAll("[data-dyn-whisper]").forEach((btn) => {
      btn.addEventListener("click", () => {
        $("whisperInput").value = btn.getAttribute("data-dyn-whisper");
      });
    });
  }

  maybeSpeakLatestAgent(transcripts);

  $("endCallBtn").disabled = task.activeMode === "idle";
  $("startInitialCallBtn").disabled = task.activeMode !== "idle";

  // Transcript feed
  const feed = $("transcriptFeed");
  feed.innerHTML = transcripts.length
    ? transcripts
        .map((t) => {
          const roleLabel = t.speaker === "agent" ? "LinguaRelay Agent" : t.speaker === "callee" ? "Callee" : "System";
          const time = new Date(t.timestamp).toLocaleTimeString();
          return `<div class="msg msg-${t.speaker}">
            <div class="msg-meta"><span>${roleLabel} (${t.originalLanguage})</span><span>${time}</span></div>
            <div>${escapeHtml(t.originalText)}</div>
            ${t.translatedText ? `<div class="msg-trans">${escapeHtml(t.translatedText)}</div>` : ""}
          </div>`;
        })
        .join("")
    : `<div class="msg msg-system">Click "Start Call" to begin. Every confirmation requires callee evidence.</div>`;
  feed.scrollTop = feed.scrollHeight;

  // Whisper queue
  $("whisperList").innerHTML = whispers.length
    ? whispers
        .slice()
        .reverse()
        .map(
          (w) => `<div class="whisper-item">
            <div>
              <strong>${escapeHtml(w.text)}</strong>
              <div class="hint">${escapeHtml(w.note || "")}</div>
            </div>
            <span class="pill ${statusPillClass(w.status)}">${w.status}</span>
          </div>`
        )
        .join("")
    : `<div class="hint">No whispers queued yet.</div>`;

  // Accountability Audit Table
  $("gapBadge").textContent = `${gapSummary.confirmed} / ${gapSummary.total} Confirmed`;
  $("gapBadge").className = `pill ${gapSummary.readyForCompletion ? "pill-emerald" : "pill-amber"}`;

  $("slotTableBody").innerHTML = slots
    .map((s) => {
      const valueText = s.confirmedValue
        ? `<strong>${escapeHtml(s.confirmedValue)}</strong>`
        : s.proposedChange
          ? `<span class="hint">Unclear: ${escapeHtml(s.proposedChange)}</span>`
          : `<span class="hint">${escapeHtml(s.requirement)}</span>`;
      const quoteText = s.evidenceQuote
        ? `<div class="evidence-quote">"${escapeHtml(s.evidenceQuote)}"</div>`
        : "";
      return `<tr>
        <td><strong>${escapeHtml(s.label)}</strong></td>
        <td><span class="pill ${statusPillClass(s.status)}">${s.status}</span></td>
        <td>${valueText}${quoteText}</td>
      </tr>`;
    })
    .join("");

  // Follow-up card
  $("followupSummary").textContent = followupBrief.canFollowup
    ? `${followupBrief.slotKeys.length} unresolved item(s) detected: ${followupBrief.slotKeys.join(", ")}.`
    : "All required checklist items are confirmed with callee evidence.";
  $("followupBtn").disabled = !followupBrief.canFollowup || task.activeMode !== "idle";
  const qBox = $("followupQuoteBox");
  if (followupBrief.canFollowup && followupBrief.openingLine) {
    qBox.textContent = followupBrief.openingLine;
    qBox.classList.remove("hidden");
  } else {
    qBox.classList.add("hidden");
  }

  // Short-notice card
  const sn = task.shortNotice;
  $("shortNoticeBadge").textContent = sn.outcome;
  $("shortNoticeBadge").className = `pill ${statusPillClass(sn.outcome)}`;
  if (sn.summary) {
    $("shortNoticeSummary").textContent = sn.summary;
  }

  // Call legs
  $("callLegsList").innerHTML = callLegs.length
    ? callLegs
        .slice()
        .reverse()
        .map(
          (l) => `<div class="leg-item">
            <div>
              <strong>${l.purpose}</strong> (${escapeHtml(l.toNumber)})
              <div class="hint">claim: ${escapeHtml(l.claimId)}</div>
            </div>
            <span class="pill ${statusPillClass(l.status)}">${l.status}</span>
          </div>`
        )
        .join("")
    : `<div class="hint">No call legs placed yet.</div>`;
}

// Event bindings
$("presetSelect").addEventListener("change", (e) => applyPresetFields(e.target.value));

$("realTwilioToggle").addEventListener("change", (e) => {
  state.mode = e.target.checked ? "twilio" : "simulator";
  $("demoTokenInput").classList.toggle("hidden", !e.target.checked);
});

$("createTaskBtn").addEventListener("click", async () => {
  try {
    state.demoToken = $("demoTokenInput").value.trim();
    const snap = await api("/api/tasks", {
      method: "POST",
      body: JSON.stringify({
        presetId: $("presetSelect").value,
        title: $("titleInput").value,
        businessName: $("businessInput").value,
        requesterName: $("requesterInput").value,
        nativeLanguage: $("nativeLangSelect").value,
        targetLanguage: $("targetLangSelect").value,
        targetPhone: $("phoneInput").value,
        maxShiftMinutes: Number($("maxShiftInput").value) || 30,
      }),
    });
    state.taskId = snap.task.id;
    $("setupPanel").classList.add("hidden");
    $("consolePanel").classList.remove("hidden");
    renderSnapshot(snap);
    connectWs(state.taskId);
    showToast("Task card created. Ready to place call.");
  } catch (err) {
    showToast(err.message);
  }
});

$("newTaskBtn").addEventListener("click", () => {
  $("consolePanel").classList.add("hidden");
  $("setupPanel").classList.remove("hidden");
});

$("switchLangSelect")?.addEventListener("change", async (e) => {
  if (!state.taskId) return;
  try {
    const snap = await api(`/api/tasks/${state.taskId}/language`, {
      method: "POST",
      body: JSON.stringify({ targetLanguage: e.target.value }),
    });
    renderSnapshot(snap);
    showToast(`Switched call language to ${e.target.value}.`);
  } catch (err) {
    showToast(err.message);
  }
});

$("startInitialCallBtn").addEventListener("click", async () => {
  try {
    const snap = await api(`/api/tasks/${state.taskId}/call`, {
      method: "POST",
      body: JSON.stringify({ mode: state.mode, toNumber: $("phoneInput").value }),
    });
    renderSnapshot(snap);
    showToast(`Started ${state.mode} call.`);
  } catch (err) {
    showToast(err.message);
  }
});

$("endCallBtn").addEventListener("click", async () => {
  try {
    const snap = await api(`/api/tasks/${state.taskId}/whisper`, {
      method: "POST",
      body: JSON.stringify({ text: "End call", priority: "end_call" }),
    });
    renderSnapshot(snap);
  } catch (err) {
    showToast(err.message);
  }
});

$("urgentStopBtn").addEventListener("click", async () => {
  if (!state.taskId) return;
  try {
    const snap = await api(`/api/tasks/${state.taskId}/whisper`, {
      method: "POST",
      body: JSON.stringify({ text: "Stop speaking", priority: "urgent_stop" }),
    });
    renderSnapshot(snap);
    showToast("Agent turn stopped immediately.");
  } catch (err) {
    showToast(err.message);
  }
});

$("whisperForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const text = $("whisperInput").value.trim();
  if (!text || !state.taskId) return;
  try {
    const snap = await api(`/api/tasks/${state.taskId}/whisper`, {
      method: "POST",
      body: JSON.stringify({ text, priority: "normal" }),
    });
    $("whisperInput").value = "";
    renderSnapshot(snap);
    showToast("Whisper queued privately.");
  } catch (err) {
    showToast(err.message);
  }
});

$("simForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const text = $("simInput").value.trim();
  if (!text || !state.taskId) return;
  try {
    const snap = await api(`/api/tasks/${state.taskId}/simulate-utterance`, {
      method: "POST",
      body: JSON.stringify({ text }),
    });
    $("simInput").value = "";
    renderSnapshot(snap);
  } catch (err) {
    showToast(err.message);
  }
});

document.querySelectorAll("[data-sim]").forEach((btn) => {
  btn.addEventListener("click", async () => {
    if (!state.taskId) return;
    try {
      const snap = await api(`/api/tasks/${state.taskId}/simulate-utterance`, {
        method: "POST",
        body: JSON.stringify({ text: btn.getAttribute("data-sim") }),
      });
      renderSnapshot(snap);
    } catch (err) {
      showToast(err.message);
    }
  });
});

document.querySelectorAll("[data-hangup]").forEach((btn) => {
  btn.addEventListener("click", async () => {
    if (!state.taskId) return;
    try {
      const status = btn.getAttribute("data-hangup");
      const snap = await api(`/api/tasks/${state.taskId}/simulate-hangup`, {
        method: "POST",
        body: JSON.stringify({ status, reason: `Simulated ${status}` }),
      });
      renderSnapshot(snap);
    } catch (err) {
      showToast(err.message);
    }
  });
});

document.querySelectorAll("[data-whisper]").forEach((btn) => {
  btn.addEventListener("click", () => {
    $("whisperInput").value = btn.getAttribute("data-whisper");
  });
});

function downloadFile(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

$("audioToggleBtn").addEventListener("click", () => {
  state.audioEnabled = !state.audioEnabled;
  $("audioToggleBtn").textContent = `Audio: ${state.audioEnabled ? "On" : "Off"}`;
  if (!state.audioEnabled && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
});

$("exportReceiptBtn").addEventListener("click", () => {
  if (!state.snapshot) return;
  const { task, slots, gapSummary } = state.snapshot;
  const lines = [
    `LinguaRelay Commitment Receipt`,
    `Task: ${task.title}`,
    `Business: ${task.businessName}`,
    `Languages: ${task.nativeLanguage} -> ${task.targetLanguage}`,
    `Pairing PIN: ${task.pairingPin}`,
    `Status: ${gapSummary.confirmed}/${gapSummary.total} confirmed`,
    ``,
    ...slots.map(
      (s) =>
        `[${s.status.toUpperCase()}] ${s.label}: ${s.confirmedValue || s.proposedChange || "unresolved"}${s.evidenceQuote ? ` | Quote: "${s.evidenceQuote}"` : ""}`
    ),
  ];
  downloadFile(`linguarelay-${task.pairingPin}.txt`, lines.join("\n"), "text/plain;charset=utf-8");
});

$("exportIcsBtn").addEventListener("click", () => {
  if (!state.snapshot) return;
  const { task, slots } = state.snapshot;
  const timeSlot = slots.find((s) => s.kind === "time");
  const start = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const end = new Date(start.getTime() + 60 * 60 * 1000);
  const fmt = (d) => d.toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
  const desc = slots
    .map((s) => `${s.label}: ${s.confirmedValue || s.status}`)
    .join("\\n");
  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//LinguaRelay//EN",
    "BEGIN:VEVENT",
    `UID:${task.id}@linguarelay`,
    `DTSTAMP:${fmt(new Date())}`,
    `DTSTART:${fmt(start)}`,
    `DTEND:${fmt(end)}`,
    `SUMMARY:${task.title} (${task.businessName})`,
    `DESCRIPTION:${timeSlot?.confirmedValue ? `Slot: ${timeSlot.confirmedValue}\\n` : ""}${desc}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
  downloadFile(`linguarelay-${task.pairingPin}.ics`, ics, "text/calendar;charset=utf-8");
});

$("followupBtn").addEventListener("click", async () => {
  try {
    const snap = await api(`/api/tasks/${state.taskId}/followup`, {
      method: "POST",
      body: JSON.stringify({ mode: state.mode, toNumber: $("phoneInput").value }),
    });
    renderSnapshot(snap);
    showToast("Scoped follow-up call launched for unresolved items only.");
  } catch (err) {
    showToast(err.message);
  }
});

$("scheduleShortNoticeBtn").addEventListener("click", async () => {
  try {
    const snap = await api(`/api/tasks/${state.taskId}/short-notice`, {
      method: "POST",
      body: JSON.stringify({
        mode: state.mode,
        delaySeconds: 5,
        maxShiftMinutes: Number($("maxShiftInput").value) || 30,
      }),
    });
    renderSnapshot(snap);
    showToast("DO Alarm scheduled for 5 seconds from now.");
  } catch (err) {
    showToast(err.message);
  }
});

$("triggerShortNoticeNowBtn").addEventListener("click", async () => {
  try {
    const snap = await api(`/api/tasks/${state.taskId}/short-notice`, {
      method: "POST",
      body: JSON.stringify({
        mode: state.mode,
        immediate: true,
        maxShiftMinutes: Number($("maxShiftInput").value) || 30,
      }),
    });
    renderSnapshot(snap);
    showToast("Short-notice confirmation call started.");
  } catch (err) {
    showToast(err.message);
  }
});

loadMeta().catch((err) => showToast(err.message));
