const PHONE_CALL_LANGUAGES = new Set([
  "en-US",
  "es-US",
  "fr-FR",
  "de-DE",
  "it-IT",
  "pt-BR",
  "hi-IN",
]);

function detectBrowserUiLang() {
  const nav = (navigator.language || "en-US").toLowerCase();
  return nav.startsWith("zh") ? "zh" : "en";
}

function detectBrowserNativeLocale() {
  const nav = (navigator.language || "en-US").toLowerCase();
  if (nav.startsWith("zh-tw") || nav.startsWith("zh-hk") || nav.startsWith("zh-hant")) return "zh-TW";
  if (nav.startsWith("zh")) return "zh-CN";
  if (nav.startsWith("ja")) return "ja-JP";
  if (nav.startsWith("ko")) return "ko-KR";
  if (nav.startsWith("es")) return "es-US";
  if (nav.startsWith("fr")) return "fr-FR";
  if (nav.startsWith("de")) return "de-DE";
  if (nav.startsWith("it")) return "it-IT";
  if (nav.startsWith("pt")) return "pt-BR";
  if (nav.startsWith("hi")) return "hi-IN";
  if (nav.startsWith("vi")) return "vi-VN";
  return "en-US";
}

const SCENARIO_META = {
  "pet-grooming": {
    icon: "🐶",
    zh: {
      title: "狗狗洗澡美容预约",
      biz: "Paws & Suds Grooming",
      tags: ["周四下午时间", "接不接大型犬", "全包总价<=80刀", "取消规则"],
    },
    en: {
      title: "Dog Grooming Booking",
      biz: "Paws & Suds Grooming",
      tags: ["Thu PM slot", "Large dog OK?", "Total <= $80", "Cancel rule"],
    },
  },
  "auto-service": {
    icon: "🚗",
    zh: {
      title: "汽车刹车与机油检查",
      biz: "Bayview Auto Care",
      tags: ["周五上午送车", "含工时总价", "当天取车时间", "改期规则"],
    },
    en: {
      title: "Brake & Oil Checkup",
      biz: "Bayview Auto Care",
      tags: ["Fri AM drop-off", "All-in quote", "Same-day ready", "Reschedule"],
    },
  },
  "restaurant-booking": {
    icon: "🍽️",
    zh: {
      title: "安静的室内晚餐订位",
      biz: "Cedar Table Bistro",
      tags: ["周六晚7点4人", "室内安静座位", "坚果过敏处理", "保留与违约金"],
    },
    en: {
      title: "Quiet Dinner Reservation",
      biz: "Cedar Table Bistro",
      tags: ["Sat 7 PM for 4", "Quiet indoor", "Nut allergy", "No-show fee"],
    },
  },
};

const UI_COPY = {
  zh: {
    subtitle: "AI 替你打电话 · 自动识别语言 · 保留对方原话证据",
    langToggle: "EN",
    newTask: "换个任务",
    heroTitle: "选一个场景，直接开始打电话",
    heroSub: "你在网页看中文、发中文指令；AI 用地道英语替你打给美国商家，并把对方原话实时翻成中文核对。",
    requesterLabel: "你的名字",
    autoLangPill: "🌐 网页支持中文翻译与悄悄话 · 电话使用流畅英语",
    roleplayGuide: "角色说明：手机上你扮演「宠物店/商家前台」（直接说英文即可）；网页上你是「顾客本人」，看实时中文翻译并悄悄发中文指令。",
    createBtn: "生成配对码并开始",
    advancedSummary: "更多设置（自定义场景、号码、手动指定语言）",
    lblTitle: "任务标题",
    lblBusiness: "商家名称",
    lblNativeLang: "我的控制台语言",
    lblTargetLang: "电话语音语言（默认英语 / 自动）",
    lblPhone: "对方号码（仅外呼模式需要）",
    lblMaxShift: "临近改期自动同意上限（分钟）",
    lblRealTwilio: "使用真实 Twilio 外呼（需白名单与鉴权）",
    autoOption: "自动识别（推荐）",
    dialEyebrow: "用手机拨打下面号码，按提示输入 4 位配对码即可测试",
    copyBtn: "复制号码+PIN",
    copiedToast: "已复制拨号信息",
    recBadge: "实时双语转写",
    endCall: "挂断",
    transcriptHeading: "实时对话字幕",
    repeatBtn: "请对方重说",
    whisperHeading: "悄悄给 AI 传话（仅自己可见）",
    isolatedBadge: "不会原样念给对方",
    whisperHint: "直接打字就行，AI 会自然换个说法替你问。",
    whisperPlaceholder: "例如：问清楚有没有隐藏加价...",
    whisperBtn: "发给 AI",
    stopBtn: "立即停说",
    simDrawerSummary: "没有手机？打开网页模拟器试玩",
    startSimBtn: "启动模拟通话",
    simTip: "点击下方预设一句话，或直接输入测试。",
    simPlaceholder: "模拟商家回复一句话...",
    simSendBtn: "发送回复",
    auditHeading: "核对清单（对方原话为准）",
    thItem: "项目",
    thStatus: "状态",
    thEvidence: "确认结果 / 原话",
    followupHeading: "漏问补问",
    followupBtn: "一键补问未确认项",
    followupAllDone: "全部项目已按对方原话确认完毕。",
    followupPending: (n) => `还有 ${n} 项未落实，挂断后可一键只补问缺项。`,
    followupReadyPill: "可补问",
    followupDonePill: "已齐",
    moreToolsSummary: "更多：短通知定时回拨 & 通话录音记录",
    shortNoticeHeading: "临近出发自动再确认",
    scheduleAlarmBtn: "定时 5 秒演练回拨",
    runCheckBtn: "立即确认一次",
    legsHeading: "通话与录音记录",
    emptyTranscript: "拨打上方号码输入 PIN 后，实时对话会出现在这里。",
    emptyWhispers: "还没有发送私密指令。",
    emptyLegs: "暂无通话记录。",
    agentLabel: "AI 助手",
    calleeLabel: "对方",
    systemLabel: "系统",
    statusMap: {
      unasked: "待确认",
      confirmed: "已确认",
      ambiguous: "待明确",
      conflict: "有冲突",
      queued: "排队中",
      waiting_turn: "等待开口",
      applied: "已执行",
      superseded: "已替换",
      rejected: "已拒绝",
      not_scheduled: "未定时",
      scheduled: "已定时",
      reconfirmed: "已复核",
      change_proposed: "需审批",
      unverified: "未接通",
      in_progress: "通话中",
      completed: "已完成",
      simulated: "模拟中",
      failed: "失败",
    },
  },
  en: {
    subtitle: "AI phone proxy with auto language detection and callee evidence",
    langToggle: "中文",
    newTask: "New Task",
    heroTitle: "Pick a scenario and start calling",
    heroSub: "Read live transcripts and send private whispers in your language (Chinese, Spanish, Japanese, and more) while LinguaRelay calls businesses in fluent English.",
    requesterLabel: "Your name",
    autoLangPill: "🌐 12-Language Console · Fluent English Voice",
    roleplayGuide: "Roleplay: On your phone, act as the business receptionist; in this browser, you are the customer watching live translations & sending private whispers.",
    createBtn: "Get Pairing PIN & Start",
    advancedSummary: "More options (custom task, phone, manual language override)",
    lblTitle: "Task title",
    lblBusiness: "Business name",
    lblNativeLang: "My console language",
    lblTargetLang: "Call voice language (default: English / Auto)",
    lblPhone: "Target phone (outbound mode only)",
    lblMaxShift: "Max auto-approved time shift (min)",
    lblRealTwilio: "Use real Twilio outbound call (allowlist required)",
    autoOption: "Auto-detect (Recommended)",
    dialEyebrow: "Dial the number below and enter the 4-digit PIN when prompted",
    copyBtn: "Copy Number + PIN",
    copiedToast: "Copied dial info",
    recBadge: "Live transcript",
    endCall: "End Call",
    transcriptHeading: "Live Transcript",
    repeatBtn: "Ask Repeat",
    whisperHeading: "Private Whisper (hidden from callee)",
    isolatedBadge: "Isolated from TTS",
    whisperHint: "Type in your own language; the AI rephrases it naturally.",
    whisperPlaceholder: "e.g. Confirm there are no hidden fees...",
    whisperBtn: "Send",
    stopBtn: "Stop Speaking",
    simDrawerSummary: "No phone handy? Open Web Simulator",
    startSimBtn: "Start Simulator Call",
    simTip: "Click a quick reply below or type your own.",
    simPlaceholder: "Simulate what the business says...",
    simSendBtn: "Send",
    auditHeading: "Evidence Checklist",
    thItem: "Item",
    thStatus: "Status",
    thEvidence: "Confirmed Value & Quote",
    followupHeading: "Gap Follow-Up",
    followupBtn: "1-Click Follow-Up",
    followupAllDone: "All checklist items confirmed with callee evidence.",
    followupPending: (n) => `${n} item(s) still unresolved. Follow up without altering confirmed items.`,
    followupReadyPill: "Gaps open",
    followupDonePill: "Complete",
    moreToolsSummary: "More: Short-Notice Alarm & Call Recordings",
    shortNoticeHeading: "Short-Notice Re-Confirmation",
    scheduleAlarmBtn: "Schedule 5s Demo Alarm",
    runCheckBtn: "Check Now",
    legsHeading: "Call Legs & Recordings",
    emptyTranscript: "Dial the number above and enter your PIN to see live speech here.",
    emptyWhispers: "No private whispers yet.",
    emptyLegs: "No calls yet.",
    agentLabel: "AI Assistant",
    calleeLabel: "Callee",
    systemLabel: "System",
    statusMap: {
      unasked: "Pending",
      confirmed: "Confirmed",
      ambiguous: "Unclear",
      conflict: "Conflict",
      queued: "Queued",
      waiting_turn: "Waiting",
      applied: "Applied",
      superseded: "Replaced",
      rejected: "Rejected",
      not_scheduled: "Not set",
      scheduled: "Scheduled",
      reconfirmed: "Confirmed",
      change_proposed: "Needs review",
      unverified: "Unverified",
      in_progress: "Active",
      completed: "Done",
      simulated: "Simulated",
      failed: "Failed",
    },
  },
};

const state = {
  meta: null,
  selectedPresetId: "pet-grooming",
  taskId: null,
  snapshot: null,
  ws: null,
  mode: "simulator",
  demoToken: "",
  uiLang: detectBrowserUiLang(),
  nativeLocale: detectBrowserNativeLocale(),
};

const $ = (id) => document.getElementById(id);

function escapeHtml(str) {
  return String(str ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function showToast(msg) {
  const el = $("toast");
  el.textContent = msg;
  el.classList.remove("hidden");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.add("hidden"), 2800);
}

async function api(url, opts = {}) {
  const headers = { "Content-Type": "application/json", ...(opts.headers || {}) };
  if (state.demoToken) headers["X-Demo-Token"] = state.demoToken;
  const resp = await fetch(url, { ...opts, headers });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) throw new Error(data.error || `HTTP ${resp.status}`);
  return data;
}

function labelStatus(status) {
  return UI_COPY[state.uiLang].statusMap[status] || status;
}

function statusPillClass(status) {
  if (status === "confirmed" || status === "applied" || status === "reconfirmed" || status === "completed") {
    return "pill-emerald";
  }
  if (
    status === "ambiguous" ||
    status === "waiting_turn" ||
    status === "queued" ||
    status === "change_proposed" ||
    status === "scheduled" ||
    status === "in_progress"
  ) {
    return "pill-amber";
  }
  if (status === "conflict" || status === "unverified" || status === "failed") {
    return "pill-red";
  }
  return "pill-muted";
}

function renderScenarioCards() {
  const grid = $("scenarioGrid");
  if (!grid || !state.meta) return;
  const lang = state.uiLang;
  grid.innerHTML = state.meta.presets
    .map((p) => {
      const m = SCENARIO_META[p.id];
      const localized = m ? m[lang] : { title: p.title, biz: p.businessName, tags: p.slots.map((s) => s.label) };
      const icon = m ? m.icon : "📞";
      const isSelected = state.selectedPresetId === p.id;
      return `<button type="button" class="scenario-card ${isSelected ? "selected" : ""}" data-preset="${escapeHtml(p.id)}">
        <div class="scenario-top">
          <span class="scenario-icon">${icon}</span>
          <span class="scenario-check">${isSelected ? "✓" : ""}</span>
        </div>
        <div class="scenario-title">${escapeHtml(localized.title)}</div>
        <div class="scenario-biz">${escapeHtml(localized.biz)}</div>
        <div class="scenario-tags">
          ${localized.tags.map((t) => `<span class="tag">${escapeHtml(t)}</span>`).join("")}
        </div>
      </button>`;
    })
    .join("");

  grid.querySelectorAll("[data-preset]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.getAttribute("data-preset");
      state.selectedPresetId = id;
      applyPresetFields(id);
      renderScenarioCards();
    });
  });
}

function applyPresetFields(presetId) {
  if (!state.meta) return;
  const p = state.meta.presets.find((x) => x.id === presetId);
  if (!p) return;
  $("titleInput").value = p.title;
  $("businessInput").value = p.businessName;
}

function populateLanguageDropdowns() {
  if (!state.meta) return;
  const c = UI_COPY[state.uiLang];
  const langOpts = state.meta.languages
    .map((l) => `<option value="${l.code}">${escapeHtml(l.label)}</option>`)
    .join("");
  const nativeSel = $("nativeLangSelect");
  const prevNative = nativeSel.value || state.nativeLocale;
  nativeSel.innerHTML = langOpts;
  nativeSel.value = state.meta.languages.some((l) => l.code === prevNative) ? prevNative : "en-US";

  const targetOpts = state.meta.languages
    .filter((l) => PHONE_CALL_LANGUAGES.has(l.code))
    .map((l) => `<option value="${l.code}">${escapeHtml(l.label)}</option>`)
    .join("");
  const targetSel = $("targetLangSelect");
  const prevTarget = targetSel.value || "auto";
  targetSel.innerHTML = `<option value="auto">${escapeHtml(c.autoOption)}</option>${targetOpts}`;
  targetSel.value = prevTarget === "auto" || PHONE_CALL_LANGUAGES.has(prevTarget) ? prevTarget : "auto";

  const swSel = $("switchLangSelect");
  if (swSel) {
    const prevSw = swSel.value || "auto";
    swSel.innerHTML = `<option value="auto">${escapeHtml(c.autoOption)}</option>${targetOpts}`;
    swSel.value = prevSw === "auto" || PHONE_CALL_LANGUAGES.has(prevSw) ? prevSw : "auto";
  }
}

function applyUiLanguage() {
  const c = UI_COPY[state.uiLang];
  document.documentElement.lang = state.uiLang === "zh" ? "zh-CN" : "en";
  $("uiSubtitle").textContent = c.subtitle;
  $("uiLangToggleBtn").textContent = c.langToggle;
  $("newTaskBtn").textContent = c.newTask;
  $("heroTitle").textContent = c.heroTitle;
  $("heroSub").textContent = c.heroSub;
  $("requesterLabel").textContent = c.requesterLabel;
  $("autoLangPill").textContent = c.autoLangPill;
  $("createTaskBtn").textContent = c.createBtn;
  $("advancedSummary").textContent = c.advancedSummary;
  $("lblTitle").textContent = c.lblTitle;
  $("lblBusiness").textContent = c.lblBusiness;
  $("lblNativeLang").textContent = c.lblNativeLang;
  $("lblTargetLang").textContent = c.lblTargetLang;
  $("lblPhone").textContent = c.lblPhone;
  $("lblMaxShift").textContent = c.lblMaxShift;
  $("lblRealTwilio").textContent = c.lblRealTwilio;
  $("dialEyebrow").textContent = c.dialEyebrow;
  $("roleplayGuide").textContent = c.roleplayGuide;
  $("copyDialBtn").textContent = c.copyBtn;
  $("recBadge").textContent = c.recBadge;
  $("endCallBtn").textContent = c.endCall;
  $("transcriptHeading").textContent = c.transcriptHeading;
  $("askRepeatBtn").textContent = c.repeatBtn;
  $("whisperHeading").textContent = c.whisperHeading;
  $("isolatedBadge").textContent = c.isolatedBadge;
  $("whisperHint").textContent = c.whisperHint;
  $("whisperInput").placeholder = c.whisperPlaceholder;
  $("whisperSubmitBtn").textContent = c.whisperBtn;
  $("urgentStopBtn").textContent = c.stopBtn;
  $("simDrawerSummary").textContent = c.simDrawerSummary;
  $("startInitialCallBtn").textContent = c.startSimBtn;
  $("simTipText").textContent = c.simTip;
  $("simInput").placeholder = c.simPlaceholder;
  $("simSendBtn").textContent = c.simSendBtn;
  $("auditHeading").textContent = c.auditHeading;
  $("thItem").textContent = c.thItem;
  $("thStatus").textContent = c.thStatus;
  $("thEvidence").textContent = c.thEvidence;
  $("followupHeading").textContent = c.followupHeading;
  $("followupBtn").textContent = c.followupBtn;
  $("moreToolsSummary").textContent = c.moreToolsSummary;
  $("shortNoticeHeading").textContent = c.shortNoticeHeading;
  $("scheduleShortNoticeBtn").textContent = c.scheduleAlarmBtn;
  $("triggerShortNoticeNowBtn").textContent = c.runCheckBtn;
  $("legsHeading").textContent = c.legsHeading;

  populateLanguageDropdowns();
  renderScenarioCards();
  if (state.snapshot) {
    renderSnapshot(state.snapshot);
  }
}

async function loadMeta() {
  const meta = await api("/api/meta");
  state.meta = meta;
  if (meta.twilioNumber) {
    $("heroPhoneNumber").textContent = formatUsPhone(meta.twilioNumber);
  }
  applyPresetFields(state.selectedPresetId);
  applyUiLanguage();
}

function formatUsPhone(e164) {
  const m = String(e164 || "").match(/^\+1(\d{3})(\d{3})(\d{4})$/);
  return m ? `+1 (${m[1]}) ${m[2]}-${m[3]}` : e164;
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

function renderSnapshot(snap) {
  state.snapshot = snap;
  const c = UI_COPY[state.uiLang];
  const { task, slots, whispers, transcripts, callLegs, gapSummary, followupBrief, quickWhispers } = snap;

  $("heroPinValue").textContent = task.pairingPin;
  const metaScenario = SCENARIO_META[task.presetId]?.[state.uiLang]?.title || task.title;
  $("taskMetaLine").textContent = `${metaScenario} · ${task.businessName}`;

  const detBadge = $("detectedLangBadge");
  detBadge.textContent = task.autoDetectLanguage
    ? `🌐 Auto: ${task.targetLanguage}`
    : `🌐 ${task.targetLanguage}`;

  const swSel = $("switchLangSelect");
  if (swSel) {
    const desired = task.autoDetectLanguage ? "auto" : task.targetLanguage;
    if (swSel.value !== desired) swSel.value = desired;
  }

  $("endCallBtn").disabled = task.activeMode === "idle";
  $("startInitialCallBtn").disabled = task.activeMode !== "idle";

  // Transcript feed
  const feed = $("transcriptFeed");
  feed.innerHTML = transcripts.length
    ? transcripts
        .map((t) => {
          const roleLabel =
            t.speaker === "agent"
              ? c.agentLabel
              : t.speaker === "callee"
                ? c.calleeLabel
                : c.systemLabel;
          const time = new Date(t.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
          return `<div class="msg msg-${t.speaker}">
            <div class="msg-meta"><span>${roleLabel}</span><span>${time}</span></div>
            <div>${escapeHtml(t.originalText)}</div>
            ${t.translatedText ? `<div class="msg-trans">${escapeHtml(t.translatedText)}</div>` : ""}
          </div>`;
        })
        .join("")
    : `<div class="msg msg-system">${escapeHtml(c.emptyTranscript)}</div>`;
  feed.scrollTop = feed.scrollHeight;

  // Dynamic whisper chips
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

  // Whisper list
  $("whisperList").innerHTML = whispers.length
    ? whispers
        .slice()
        .reverse()
        .map(
          (w) => `<div class="whisper-item">
            <div>
              <strong>${escapeHtml(w.text)}</strong>
              ${w.note ? `<div class="hint">${escapeHtml(w.note)}</div>` : ""}
            </div>
            <span class="pill ${statusPillClass(w.status)}">${escapeHtml(labelStatus(w.status))}</span>
          </div>`
        )
        .join("")
    : `<div class="hint">${escapeHtml(c.emptyWhispers)}</div>`;

  // Audit table
  $("gapBadge").textContent = `${gapSummary.confirmed} / ${gapSummary.total}`;
  $("gapBadge").className = `pill ${gapSummary.readyForCompletion ? "pill-emerald" : "pill-amber"}`;

  $("slotTableBody").innerHTML = slots
    .map((s) => {
      const valueText = s.confirmedValue
        ? `<strong>${escapeHtml(s.confirmedValue)}</strong>`
        : s.proposedChange
          ? `<span class="hint">${escapeHtml(s.proposedChange)}</span>`
          : `<span class="hint">${escapeHtml(s.requirement)}</span>`;
      const quoteText = s.evidenceQuote
        ? `<div class="evidence-quote">"${escapeHtml(s.evidenceQuote)}"</div>`
        : "";
      return `<tr>
        <td><strong>${escapeHtml(s.label)}</strong></td>
        <td><span class="pill ${statusPillClass(s.status)}">${escapeHtml(labelStatus(s.status))}</span></td>
        <td>${valueText}${quoteText}</td>
      </tr>`;
    })
    .join("");

  // Follow-up card
  const fCard = $("followupCard");
  fCard.classList.toggle("ready", Boolean(followupBrief.canFollowup));
  $("followupPill").textContent = followupBrief.canFollowup ? c.followupReadyPill : c.followupDonePill;
  $("followupPill").className = `pill ${followupBrief.canFollowup ? "pill-amber" : "pill-emerald"}`;
  $("followupSummary").textContent = followupBrief.canFollowup
    ? c.followupPending(followupBrief.slotKeys.length)
    : c.followupAllDone;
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
  $("shortNoticeBadge").textContent = labelStatus(sn.outcome);
  $("shortNoticeBadge").className = `pill ${statusPillClass(sn.outcome)}`;
  if (sn.summary) {
    $("shortNoticeSummary").textContent = sn.summary;
  }

  // Call legs & recordings
  $("callLegsList").innerHTML = callLegs.length
    ? callLegs
        .slice()
        .reverse()
        .map(
          (l) => `<div class="leg-item">
            <div>
              <strong>${escapeHtml(l.purpose)}</strong> · ${escapeHtml(l.toNumber)}
              ${l.recordingSid ? `<div class="hint">Recording: ${escapeHtml(l.recordingSid)}${l.recordingDurationSec ? ` (${l.recordingDurationSec}s)` : ""}</div>` : ""}
              ${l.error ? `<div class="hint">${escapeHtml(l.error)}</div>` : ""}
            </div>
            <span class="pill ${statusPillClass(l.status)}">${escapeHtml(labelStatus(l.status))}</span>
          </div>`
        )
        .join("")
    : `<div class="hint">${escapeHtml(c.emptyLegs)}</div>`;
}

// Event bindings
$("realTwilioToggle").addEventListener("change", (e) => {
  state.mode = e.target.checked ? "twilio" : "simulator";
  $("demoTokenInput").classList.toggle("hidden", !e.target.checked);
});

$("createTaskBtn").addEventListener("click", async () => {
  try {
    state.demoToken = $("demoTokenInput").value.trim();
    const targetLang = $("targetLangSelect").value || "auto";
    const snap = await api("/api/tasks", {
      method: "POST",
      body: JSON.stringify({
        presetId: state.selectedPresetId,
        title: $("titleInput").value,
        businessName: $("businessInput").value,
        requesterName: $("requesterInput").value.trim() || "Alex",
        nativeLanguage: $("nativeLangSelect").value || state.nativeLocale,
        targetLanguage: targetLang,
        targetPhone: $("phoneInput").value,
        maxShiftMinutes: Number($("maxShiftInput").value) || 30,
      }),
    });
    state.taskId = snap.task.id;
    $("setupPanel").classList.add("hidden");
    $("consolePanel").classList.remove("hidden");
    $("newTaskBtn").classList.remove("hidden");
    renderSnapshot(snap);
    connectWs(state.taskId);
  } catch (err) {
    showToast(err.message);
  }
});

$("newTaskBtn").addEventListener("click", () => {
  $("consolePanel").classList.add("hidden");
  $("setupPanel").classList.remove("hidden");
  $("newTaskBtn").classList.add("hidden");
});

$("copyDialBtn").addEventListener("click", async () => {
  const num = state.meta?.twilioNumber || "+18304457314";
  const pin = state.snapshot?.task.pairingPin || "";
  const text = `${num} PIN: ${pin}`;
  try {
    await navigator.clipboard.writeText(text);
    showToast(UI_COPY[state.uiLang].copiedToast);
  } catch {
    showToast(text);
  }
});

$("switchLangSelect")?.addEventListener("change", async (e) => {
  if (!state.taskId) return;
  try {
    const snap = await api(`/api/tasks/${state.taskId}/language`, {
      method: "POST",
      body: JSON.stringify({ targetLanguage: e.target.value }),
    });
    renderSnapshot(snap);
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

$("askRepeatBtn").addEventListener("click", async () => {
  if (!state.taskId) return;
  try {
    const snap = await api(`/api/tasks/${state.taskId}/repeat`, { method: "POST" });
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

function downloadFile(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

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
  const desc = slots.map((s) => `${s.label}: ${s.confirmedValue || s.status}`).join("\\n");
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
  } catch (err) {
    showToast(err.message);
  }
});

$("uiLangToggleBtn").addEventListener("click", () => {
  state.uiLang = state.uiLang === "en" ? "zh" : "en";
  applyUiLanguage();
});

applyUiLanguage();
loadMeta().catch((err) => showToast(err.message));
