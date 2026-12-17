const TAG_STORAGE_KEY = "urlTags";

function t(key) {
  return chrome.i18n.getMessage(key) || key;
}

function normalizeUrlForTag(urlString) {
  try {
    const url = new URL(urlString);
    if (!["http:", "https:"].includes(url.protocol)) {
      return null;
    }
    url.hash = "";
    return url.toString();
  } catch {
    return null;
  }
}

function parseTags(rawInput) {
  const parsed = (rawInput || "")
    .split(",")
    .map((s) => s.trim().toLowerCase().replace(/^#+/, "").trim())
    .filter(Boolean);
  return Array.from(new Set(parsed));
}

document.addEventListener("DOMContentLoaded", async () => {
  const dir = chrome.i18n.getMessage("@@bidi_dir") || "ltr";
  const uiLang = (chrome.i18n.getUILanguage && chrome.i18n.getUILanguage()) || "en";
  document.documentElement.dir = dir;
  document.documentElement.lang = uiLang;

  document.title = t("tagDialogTitle");
  document.getElementById("dialogHeading").textContent = t("tagDialogHeading");
  document.getElementById("dialogHint").textContent = t("tagDialogHint");
  document.getElementById("tagsInput").placeholder = t("tagDialogPlaceholder");
  document.getElementById("existingLabel").textContent = t("tagDialogExisting");
  document.getElementById("saveBtn").textContent = t("tagDialogSave");
  document.getElementById("clearBtn").textContent = t("tagDialogClear");
  document.getElementById("cancelBtn").textContent = t("tagDialogCancel");

  const params = new URLSearchParams(window.location.search);
  const rawUrl = params.get("url") || "";
  const rawTitle = params.get("title") || "";

  document.getElementById("tabTitle").textContent = rawTitle || rawUrl || "-";
  document.getElementById("tabUrl").textContent = rawUrl;

  const normUrl = normalizeUrlForTag(rawUrl);
  const input = document.getElementById("tagsInput");
  const form = document.getElementById("tagForm");

  if (!normUrl) {
    const msg = document.getElementById("unsupportedMsg");
    msg.textContent = t("tagDialogUnsupported");
    msg.hidden = false;
    input.disabled = true;
    document.getElementById("saveBtn").disabled = true;
    document.getElementById("clearBtn").disabled = true;
    document.getElementById("cancelBtn").addEventListener("click", () => window.close());
    return;
  }

  const stored = await chrome.storage.local.get(TAG_STORAGE_KEY);
  const urlTagsMap = stored && typeof stored[TAG_STORAGE_KEY] === "object" && stored[TAG_STORAGE_KEY]
    ? stored[TAG_STORAGE_KEY]
    : {};

  const currentTags = Array.isArray(urlTagsMap[normUrl]) ? urlTagsMap[normUrl] : [];
  input.value = currentTags.join(", ");

  // Collect all unique existing tags to offer quick-toggle chips
  const allTagsSet = new Set();
  Object.values(urlTagsMap).forEach((arr) => {
    if (Array.isArray(arr)) {
      arr.forEach((tg) => allTagsSet.add(tg));
    }
  });
  const allTags = Array.from(allTagsSet).sort();

  const existingWrap = document.getElementById("existingWrap");
  const existingChips = document.getElementById("existingChips");

  function syncChipStates() {
    const active = new Set(parseTags(input.value));
    existingChips.querySelectorAll(".chip").forEach((chip) => {
      chip.classList.toggle("active", active.has(chip.dataset.tag));
    });
  }

  if (allTags.length > 0) {
    existingWrap.hidden = false;
    allTags.forEach((tg) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "chip";
      btn.dataset.tag = tg;
      btn.textContent = tg;
      btn.addEventListener("click", () => {
        const set = new Set(parseTags(input.value));
        if (set.has(tg)) {
          set.delete(tg);
        } else {
          set.add(tg);
        }
        input.value = Array.from(set).join(", ");
        syncChipStates();
        input.focus();
      });
      existingChips.appendChild(btn);
    });
    syncChipStates();
  }

  input.addEventListener("input", syncChipStates);
  input.focus();
  input.select();

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const tags = parseTags(input.value);
    if (tags.length === 0) {
      delete urlTagsMap[normUrl];
    } else {
      urlTagsMap[normUrl] = tags;
    }
    await chrome.storage.local.set({ [TAG_STORAGE_KEY]: urlTagsMap });
    window.close();
  });

  document.getElementById("clearBtn").addEventListener("click", async () => {
    delete urlTagsMap[normUrl];
    await chrome.storage.local.set({ [TAG_STORAGE_KEY]: urlTagsMap });
    window.close();
  });

  document.getElementById("cancelBtn").addEventListener("click", () => {
    window.close();
  });

  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      window.close();
    }
  });
});
