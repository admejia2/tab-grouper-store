const GROUP_COLORS = [
  "blue",
  "cyan",
  "green",
  "yellow",
  "orange",
  "pink",
  "purple",
  "red",
  "grey"
];

const COLOR_HEX = {
  blue: "#1a73e8",
  cyan: "#12b5cb",
  green: "#188038",
  yellow: "#f9ab00",
  orange: "#e8710a",
  pink: "#e52592",
  purple: "#9334e6",
  red: "#d93025",
  grey: "#5f6368"
};

const TAG_STORAGE_KEY = "urlTags";
let urlTagsMap = {};
let firstMatchedTab = null;

function t(key, substitutions) {
  return chrome.i18n.getMessage(key, substitutions) || key;
}

function applyStaticI18n() {
  const dir = chrome.i18n.getMessage("@@bidi_dir") || "ltr";
  const uiLang = (chrome.i18n.getUILanguage && chrome.i18n.getUILanguage()) || "en";
  document.documentElement.dir = dir;
  document.documentElement.lang = uiLang;
  document.title = t("pageTitle");

  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.getAttribute("data-i18n");
    const msg = t(key);
    if (msg) el.textContent = msg;
  });

  const searchInput = document.getElementById("searchInput");
  searchInput.placeholder = t("searchPlaceholder");
  document.getElementById("clearSearchBtn").title = t("clearSearchTitle");

  document.getElementById("modeDomainLabel").innerHTML = t("modeDomain", ["<code>github.com</code>"]);
  document.getElementById("modeDomainPathLabel").innerHTML = t("modeDomainPath", ["<code>github.com/org</code>"]);
  document.getElementById("scopeAllWindowsLabel").innerHTML = t("scopeAllWindows");
  const guideBtn = document.getElementById("guideToggleBtn");
  if (guideBtn) guideBtn.title = t("guideBtnTitle");
}

function getSelectedMode() {
  return document.querySelector('input[name="mode"]:checked').value;
}

function isAllWindows() {
  return document.getElementById("allWindows").checked;
}

function getSearchQuery() {
  return (document.getElementById("searchInput").value || "").trim().toLowerCase();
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

async function loadTagsFromStorage() {
  try {
    const result = await chrome.storage.local.get(TAG_STORAGE_KEY);
    urlTagsMap = result && typeof result[TAG_STORAGE_KEY] === "object" && result[TAG_STORAGE_KEY]
      ? result[TAG_STORAGE_KEY]
      : {};
  } catch {
    urlTagsMap = {};
  }
}

async function saveTagsForUrl(urlString, rawInput) {
  const normUrl = normalizeUrlForTag(urlString);
  if (!normUrl) return;

  const parsed = rawInput
    .split(",")
    .map((s) => s.trim().toLowerCase().replace(/^#+/, "").trim())
    .filter(Boolean);

  const uniqueTags = Array.from(new Set(parsed));

  if (uniqueTags.length === 0) {
    delete urlTagsMap[normUrl];
  } else {
    urlTagsMap[normUrl] = uniqueTags;
  }

  await chrome.storage.local.set({ [TAG_STORAGE_KEY]: urlTagsMap });
  return uniqueTags;
}

function getTagsForTab(tab) {
  const normUrl = normalizeUrlForTag(tab.url || tab.pendingUrl || "");
  if (!normUrl) return [];
  const tags = urlTagsMap[normUrl];
  return Array.isArray(tags) ? tags : [];
}

function getDomainKey(urlString) {
  try {
    const url = new URL(urlString);
    if (!["http:", "https:"].includes(url.protocol)) {
      return null;
    }
    return url.hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

function getDomainPathKey(urlString) {
  try {
    const url = new URL(urlString);
    if (!["http:", "https:"].includes(url.protocol)) {
      return null;
    }
    const hostname = url.hostname.replace(/^www\./, "");
    const segments = url.pathname.split("/").filter(Boolean);
    if (segments.length === 0) {
      return hostname;
    }
    return `${hostname}/${segments[0]}`;
  } catch {
    return null;
  }
}

function getGroupKey(urlString, mode) {
  return mode === "domain" ? getDomainKey(urlString) : getDomainPathKey(urlString);
}

function isValidFaviconUrl(urlString) {
  if (!urlString) return false;
  return urlString.startsWith("https://") || urlString.startsWith("http://") || urlString.startsWith("data:image/");
}

function createIconOrFallback({ favIconUrl, fallbackElement, imgClassName, alt }) {
  if (!isValidFaviconUrl(favIconUrl)) {
    return fallbackElement;
  }

  const img = document.createElement("img");
  img.src = favIconUrl;
  img.alt = alt || "";
  img.className = imgClassName;
  img.loading = "lazy";
  img.referrerPolicy = "no-referrer";
  img.addEventListener("error", () => {
    if (img.parentNode) {
      img.parentNode.replaceChild(fallbackElement, img);
    }
  });

  return img;
}

function matchesSearch(tab, groupKey, query, tags) {
  if (!query) return true;
  const title = (tab.title || "").toLowerCase();
  const url = (tab.url || tab.pendingUrl || "").toLowerCase();
  const key = (groupKey || "").toLowerCase();
  const tagMatch = (tags || []).some((tg) => tg.toLowerCase().includes(query));
  return title.includes(query) || url.includes(query) || key.includes(query) || tagMatch;
}

async function getAllWebTabs(allWindows) {
  const query = allWindows ? {} : { currentWindow: true };
  const tabs = await chrome.tabs.query(query);
  return tabs.filter((tab) => !tab.pinned && getDomainKey(tab.url || tab.pendingUrl || "") !== null);
}

async function getGroupedBuckets(mode, allWindows, searchQuery = "") {
  const tabs = await getAllWebTabs(allWindows);
  const buckets = new Map();
  const windowIds = new Set();
  const matchedTabs = [];

  for (const tab of tabs) {
    const url = tab.url || tab.pendingUrl || "";
    const tags = getTagsForTab(tab);

    if (mode === "tag") {
      const groupKeys = tags.length > 0 ? tags : [t("untaggedGroup")];
      const matchingKeys = groupKeys.filter((gk) => matchesSearch(tab, gk, searchQuery, tags));
      if (matchingKeys.length === 0) continue;

      matchedTabs.push(tab);
      windowIds.add(tab.windowId);
      for (const gk of matchingKeys) {
        if (!buckets.has(gk)) {
          buckets.set(gk, []);
        }
        buckets.get(gk).push(tab);
      }
    } else {
      const key = getGroupKey(url, mode);
      if (!key) continue;
      if (!matchesSearch(tab, key, searchQuery, tags)) continue;

      matchedTabs.push(tab);
      windowIds.add(tab.windowId);
      if (!buckets.has(key)) {
        buckets.set(key, []);
      }
      buckets.get(key).push(tab);
    }
  }

  return { buckets, allTabs: matchedTabs, totalUnfiltered: tabs.length, windowCount: windowIds.size };
}

async function focusAndActivateTab(tab) {
  if (!tab || typeof tab.id !== "number") return;
  try {
    await chrome.windows.update(tab.windowId, { focused: true });
    await chrome.tabs.update(tab.id, { active: true });
    window.close();
  } catch (err) {
    const statusEl = document.getElementById("status");
    if (statusEl) {
      statusEl.textContent = t("statusError", [err.message]);
    }
  }
}

async function closeTabsAndRefresh(tabIds, message) {
  const statusEl = document.getElementById("status");
  if (!tabIds.length) return;
  try {
    await chrome.tabs.remove(tabIds);
    statusEl.textContent = message;
    await renderSummary();
  } catch (err) {
    statusEl.textContent = t("statusError", [err.message]);
  }
}

function getTabIdsExceptOne(tabs) {
  if (tabs.length <= 1) return [];
  const keepTab = tabs.find((t) => t.active) || tabs[0];
  return tabs.filter((t) => t.id !== keepTab.id).map((t) => t.id);
}

async function groupSingleBucket(label, tabs, colorIndex) {
  const statusEl = document.getElementById("status");
  try {
    const currentWin = await chrome.windows.getCurrent();
    const tabIds = Array.from(new Set(tabs.map((t) => t.id)));

    const foreignTabIds = tabs
      .filter((t) => t.windowId !== currentWin.id)
      .map((t) => t.id);

    if (foreignTabIds.length > 0) {
      await chrome.tabs.move(Array.from(new Set(foreignTabIds)), { windowId: currentWin.id, index: -1 });
    }

    const groupId = await chrome.tabs.group({
      tabIds,
      createProperties: { windowId: currentWin.id }
    });
    const title = label.length > 28 ? `${label.slice(0, 27)}…` : label;

    await chrome.tabGroups.update(groupId, {
      title,
      color: GROUP_COLORS[colorIndex % GROUP_COLORS.length],
      collapsed: false
    });

    statusEl.textContent = t("statusGroupCreated", [title, String(tabIds.length)]);
    await renderSummary();
  } catch (err) {
    statusEl.textContent = t("statusError", [err.message]);
  }
}

async function moveTabsToNewWindow(label, tabs, colorIndex, focusWindow = true) {
  const tabIds = Array.from(new Set(tabs.map((t) => t.id)));
  if (!tabIds.length) return null;

  const newWin = await chrome.windows.create({
    tabId: tabIds[0],
    focused: focusWindow
  });

  if (tabIds.length > 1) {
    await chrome.tabs.move(tabIds.slice(1), {
      windowId: newWin.id,
      index: -1
    });

    const groupId = await chrome.tabs.group({
      tabIds,
      createProperties: { windowId: newWin.id }
    });
    const title = label.length > 28 ? `${label.slice(0, 27)}…` : label;
    await chrome.tabGroups.update(groupId, {
      title,
      color: GROUP_COLORS[colorIndex % GROUP_COLORS.length],
      collapsed: false
    });
  }

  return newWin;
}

async function editTabTags(tab) {
  const statusEl = document.getElementById("status");
  const current = getTagsForTab(tab).join(", ");
  const input = window.prompt(t("tagPrompt"), current);
  if (input === null) return;

  try {
    const saved = await saveTagsForUrl(tab.url || tab.pendingUrl || "", input);
    statusEl.textContent = saved && saved.length > 0
      ? t("statusTagsSaved")
      : t("statusTagsCleared");
    await renderSummary();
  } catch (err) {
    statusEl.textContent = t("statusError", [err.message]);
  }
}

async function renderSummary() {
  const mode = getSelectedMode();
  const allWindows = isAllWindows();
  const searchQuery = getSearchQuery();
  const listEl = document.getElementById("summaryList");
  const totalBadge = document.getElementById("totalBadge");
  const statusEl = document.getElementById("status");
  const clearBtn = document.getElementById("clearSearchBtn");

  clearBtn.hidden = searchQuery.length === 0;

  try {
    const { buckets, allTabs, totalUnfiltered, windowCount } = await getGroupedBuckets(mode, allWindows, searchQuery);
    const untaggedLabel = t("untaggedGroup");
    const entries = Array.from(buckets.entries()).sort((a, b) => {
      if (mode === "tag") {
        if (a[0] === untaggedLabel && b[0] !== untaggedLabel) return 1;
        if (b[0] === untaggedLabel && a[0] !== untaggedLabel) return -1;
      }
      return b[1].length - a[1].length;
    });

    firstMatchedTab = entries.length > 0 && entries[0][1].length > 0 ? entries[0][1][0] : null;

    const winLabelMap = new Map();
    let winNum = 1;
    allTabs.forEach((tab) => {
      if (!winLabelMap.has(tab.windowId)) {
        winLabelMap.set(tab.windowId, `V${winNum++}`);
      }
    });

    if (searchQuery) {
      totalBadge.textContent = `${allTabs.length} / ${totalUnfiltered}`;
    } else {
      totalBadge.textContent = allWindows
        ? t("badgeTabsWindows", [String(allTabs.length), String(windowCount)])
        : t("badgeTabs", [String(allTabs.length)]);
    }

    listEl.innerHTML = "";

    if (entries.length === 0) {
      const empty = document.createElement("div");
      empty.className = "empty-state";
      empty.textContent = searchQuery
        ? t("emptyNoResults", [searchQuery])
        : t("emptyNoTabs");
      listEl.appendChild(empty);
      return;
    }

    entries.forEach(([label, tabs], index) => {
      const colorName = GROUP_COLORS[index % GROUP_COLORS.length];
      const item = document.createElement("div");
      item.className = searchQuery ? "group-item open" : "group-item";

      const row = document.createElement("div");
      row.className = "group-row";
      row.title = t("rowTooltip", [label, String(tabs.length)]);

      const labelWrap = document.createElement("div");
      labelWrap.className = "group-label";

      const chevron = document.createElement("span");
      chevron.className = "group-chevron";
      chevron.textContent = "▸";

      const dot = document.createElement("span");
      dot.className = "group-dot";
      dot.style.backgroundColor = COLOR_HEX[colorName];

      let groupIcon = dot;
      if (mode !== "tag") {
        const groupFavicon = tabs.find((t) => isValidFaviconUrl(t.favIconUrl))?.favIconUrl || "";
        groupIcon = createIconOrFallback({
          favIconUrl: groupFavicon,
          fallbackElement: dot,
          imgClassName: "favicon-img",
          alt: label
        });
      }

      const text = document.createElement("span");
      text.className = "group-text";
      text.textContent = label;

      labelWrap.appendChild(chevron);
      labelWrap.appendChild(groupIcon);
      labelWrap.appendChild(text);

      const controls = document.createElement("div");
      controls.className = "row-controls";

      const count = document.createElement("span");
      count.className = "count-badge";
      count.textContent = String(tabs.length);

      const groupOneBtn = document.createElement("button");
      groupOneBtn.className = "mini-btn mini-btn-group";
      groupOneBtn.textContent = t("btnGroup");
      groupOneBtn.title = allWindows
        ? t("btnGroupTitleAll", [label])
        : t("btnGroupTitleCurrent", [label]);
      groupOneBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        groupSingleBucket(label, tabs, index);
      });

      const moveWinBtn = document.createElement("button");
      moveWinBtn.className = "mini-btn mini-btn-move";
      moveWinBtn.textContent = t("btnWindow");
      moveWinBtn.title = t("btnWindowTitle", [String(tabs.length), label]);
      moveWinBtn.addEventListener("click", async (e) => {
        e.stopPropagation();
        try {
          await moveTabsToNewWindow(label, tabs, index, true);
          statusEl.textContent = t("statusMovedWindow", [label, String(tabs.length)]);
          await renderSummary();
        } catch (err) {
          statusEl.textContent = t("statusError", [err.message]);
        }
      });

      controls.appendChild(count);
      controls.appendChild(groupOneBtn);
      controls.appendChild(moveWinBtn);

      if (tabs.length > 1) {
        const keepOneBtn = document.createElement("button");
        keepOneBtn.className = "mini-btn mini-btn-keep";
        keepOneBtn.textContent = t("btnKeepOne");
        keepOneBtn.title = t("btnKeepOneTitle", [label, String(tabs.length - 1)]);
        keepOneBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          const ids = getTabIdsExceptOne(tabs);
          closeTabsAndRefresh(ids, t("statusClosedKeepOne", [String(ids.length), label]));
        });
        controls.appendChild(keepOneBtn);
      }

      const closeGroupBtn = document.createElement("button");
      closeGroupBtn.className = "mini-btn mini-btn-close";
      closeGroupBtn.textContent = t("btnCloseAll");
      closeGroupBtn.title = t("btnCloseAllTitle", [String(tabs.length), label]);
      closeGroupBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        const tabIds = Array.from(new Set(tabs.map((t) => t.id)));
        closeTabsAndRefresh(tabIds, t("statusClosedAll", [String(tabIds.length), label]));
      });

      controls.appendChild(closeGroupBtn);

      row.appendChild(labelWrap);
      row.appendChild(controls);

      const sublist = document.createElement("div");
      sublist.className = "tab-sublist";

      const quickBar = document.createElement("div");
      quickBar.className = "quick-bar";

      if (mode === "domain") {
        const pathMap = new Map();
        tabs.forEach((tab) => {
          const pk = getDomainPathKey(tab.url || tab.pendingUrl || "") || label;
          if (!pathMap.has(pk)) pathMap.set(pk, []);
          pathMap.get(pk).push(tab);
        });

        const pathEntries = Array.from(pathMap.entries()).sort((a, b) => b[1].length - a[1].length);
        if (pathEntries.length > 1 || (pathEntries.length === 1 && pathEntries[0][0] !== label)) {
          pathEntries.forEach(([pathKey, pTabs]) => {
            const shortPath = pathKey.startsWith(label) ? pathKey.slice(label.length) || "/" : pathKey;
            const pBtn = document.createElement("button");
            pBtn.className = "mini-btn mini-btn-close-domain";
            pBtn.textContent = t("quickClosePath", [shortPath, String(pTabs.length)]);
            pBtn.title = t("quickClosePathTitle", [pathKey]);
            pBtn.addEventListener("click", () => {
              const ids = pTabs.map((t) => t.id);
              closeTabsAndRefresh(ids, t("statusClosedAll", [String(ids.length), pathKey]));
            });
            quickBar.appendChild(pBtn);

            if (pTabs.length > 1) {
              const pKeepBtn = document.createElement("button");
              pKeepBtn.className = "mini-btn mini-btn-keep";
              pKeepBtn.textContent = t("quickKeepOnePath", [shortPath]);
              pKeepBtn.title = t("quickKeepOnePathTitle", [pathKey]);
              pKeepBtn.addEventListener("click", () => {
                const ids = getTabIdsExceptOne(pTabs);
                closeTabsAndRefresh(ids, t("statusClosedKeepOne", [String(ids.length), pathKey]));
              });
              quickBar.appendChild(pKeepBtn);
            }
          });
        }
      } else if (mode === "domain_path") {
        const domainKey = getDomainKey(tabs[0].url || tabs[0].pendingUrl || "");
        const domainTabs = allTabs.filter(
          (t) => getDomainKey(t.url || t.pendingUrl || "") === domainKey
        );

        if (domainTabs.length > tabs.length) {
          const dBtn = document.createElement("button");
          dBtn.className = "mini-btn mini-btn-close-domain";
          dBtn.textContent = t("quickCloseDomain", [domainKey, String(domainTabs.length)]);
          dBtn.title = t("quickCloseDomainTitle", [domainKey]);
          dBtn.addEventListener("click", () => {
            const ids = domainTabs.map((t) => t.id);
            closeTabsAndRefresh(ids, t("statusClosedAll", [String(ids.length), domainKey]));
          });
          quickBar.appendChild(dBtn);

          const dKeepBtn = document.createElement("button");
          dKeepBtn.className = "mini-btn mini-btn-keep";
          dKeepBtn.textContent = t("quickKeepOneDomain", [domainKey]);
          dKeepBtn.title = t("quickKeepOneDomainTitle", [domainKey]);
          dKeepBtn.addEventListener("click", () => {
            const ids = getTabIdsExceptOne(domainTabs);
            closeTabsAndRefresh(ids, t("statusClosedKeepOne", [String(ids.length), domainKey]));
          });
          quickBar.appendChild(dKeepBtn);

          const mBtn = document.createElement("button");
          mBtn.className = "mini-btn mini-btn-move";
          mBtn.textContent = t("quickMoveDomain", [domainKey, String(domainTabs.length)]);
          mBtn.title = t("quickMoveDomainTitle", [domainKey]);
          mBtn.addEventListener("click", async () => {
            try {
              await moveTabsToNewWindow(domainKey, domainTabs, index, true);
              statusEl.textContent = t("statusMovedAllDomain", [domainKey]);
              await renderSummary();
            } catch (err) {
              statusEl.textContent = t("statusError", [err.message]);
            }
          });
          quickBar.appendChild(mBtn);
        }
      }

      if (quickBar.children.length > 0) {
        sublist.appendChild(quickBar);
      }

      tabs.forEach((tab) => {
        const entryRow = document.createElement("div");
        entryRow.className = "tab-entry-row";

        if (allWindows && windowCount > 1) {
          const wPill = document.createElement("span");
          wPill.className = "win-pill";
          const winCode = winLabelMap.get(tab.windowId);
          wPill.textContent = winCode;
          wPill.title = t("winPillTitle", [winCode]);
          entryRow.appendChild(wPill);
        }

        const tabDot = document.createElement("span");
        tabDot.className = "tab-dot-fallback";

        const tabIcon = createIconOrFallback({
          favIconUrl: tab.favIconUrl || "",
          fallbackElement: tabDot,
          imgClassName: "favicon-img-small",
          alt: ""
        });
        entryRow.appendChild(tabIcon);

        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "tab-entry";
        btn.textContent = tab.title || tab.url || t("untitledTab");
        btn.title = tab.url || "";
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          focusAndActivateTab(tab);
        });

        entryRow.appendChild(btn);

        const tabTags = getTagsForTab(tab);
        if (tabTags.length > 0) {
          const tagsWrap = document.createElement("span");
          tagsWrap.className = "tab-tags";
          tabTags.slice(0, 2).forEach((tg) => {
            const chip = document.createElement("span");
            chip.className = "tag-chip";
            chip.textContent = tg;
            chip.title = tabTags.join(", ");
            tagsWrap.appendChild(chip);
          });
          if (tabTags.length > 2) {
            const more = document.createElement("span");
            more.className = "tag-chip";
            more.textContent = `+${tabTags.length - 2}`;
            more.title = tabTags.join(", ");
            tagsWrap.appendChild(more);
          }
          entryRow.appendChild(tagsWrap);
        }

        const tagBtn = document.createElement("button");
        tagBtn.type = "button";
        tagBtn.className = "tab-tag-btn";
        tagBtn.textContent = "tag";
        tagBtn.title = t("btnTagTitle");
        tagBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          editTabTags(tab);
        });
        entryRow.appendChild(tagBtn);

        const closeOne = document.createElement("button");
        closeOne.type = "button";
        closeOne.className = "tab-close-btn";
        closeOne.textContent = "×";
        closeOne.title = t("closeTabTitle");
        closeOne.addEventListener("click", (e) => {
          e.stopPropagation();
          closeTabsAndRefresh([tab.id], t("statusTabClosed"));
        });
        entryRow.appendChild(closeOne);

        entryRow.addEventListener("click", (e) => {
          if (e.target.closest(".tab-close-btn") || e.target.closest(".tab-tag-btn")) return;
          focusAndActivateTab(tab);
        });

        sublist.appendChild(entryRow);
      });

      row.addEventListener("click", () => {
        item.classList.toggle("open");
      });

      item.appendChild(row);
      item.appendChild(sublist);
      listEl.appendChild(item);
    });
  } catch (err) {
    statusEl.textContent = t("statusError", [err.message]);
  }
}

document.getElementById("searchInput").addEventListener("input", () => {
  document.getElementById("status").textContent = "";
  renderSummary();
});

document.getElementById("searchInput").addEventListener("keydown", (e) => {
  if (e.key === "Enter" && firstMatchedTab) {
    e.preventDefault();
    focusAndActivateTab(firstMatchedTab);
  }
});

document.getElementById("clearSearchBtn").addEventListener("click", () => {
  const input = document.getElementById("searchInput");
  input.value = "";
  input.focus();
  document.getElementById("status").textContent = "";
  renderSummary();
});

document.querySelectorAll('input[name="mode"]').forEach((radio) => {
  radio.addEventListener("change", () => {
    document.getElementById("status").textContent = "";
    renderSummary();
  });
});

document.getElementById("allWindows").addEventListener("change", () => {
  document.getElementById("status").textContent = "";
  renderSummary();
});

document.getElementById("groupBtn").addEventListener("click", async () => {
  const statusEl = document.getElementById("status");
  const mode = getSelectedMode();
  const allWindows = isAllWindows();
  const minTwo = document.getElementById("minTwo").checked;
  const searchQuery = getSearchQuery();

  try {
    const currentWin = await chrome.windows.getCurrent();
    const { buckets } = await getGroupedBuckets(mode, allWindows, searchQuery);
    const entries = Array.from(buckets.entries()).sort((a, b) => b[1].length - a[1].length);

    let groupsCreated = 0;
    let colorIndex = 0;

    for (const [label, tabs] of entries) {
      if (minTwo && tabs.length < 2) continue;

      const foreignTabIds = tabs
        .filter((t) => t.windowId !== currentWin.id)
        .map((t) => t.id);

      if (foreignTabIds.length > 0) {
        await chrome.tabs.move(Array.from(new Set(foreignTabIds)), { windowId: currentWin.id, index: -1 });
      }

      const tabIds = Array.from(new Set(tabs.map((t) => t.id)));
      const groupId = await chrome.tabs.group({
        tabIds,
        createProperties: { windowId: currentWin.id }
      });
      const title = label.length > 28 ? `${label.slice(0, 27)}…` : label;

      await chrome.tabGroups.update(groupId, {
        title,
        color: GROUP_COLORS[colorIndex % GROUP_COLORS.length],
        collapsed: false
      });

      colorIndex++;
      groupsCreated++;
    }

    statusEl.textContent = groupsCreated > 0
      ? t("statusGroupsSorted", [String(groupsCreated)])
      : t("statusNoTabsToGroup");
    await renderSummary();
  } catch (err) {
    statusEl.textContent = t("statusError", [err.message]);
  }
});

document.getElementById("moveAllBtn").addEventListener("click", async () => {
  const statusEl = document.getElementById("status");
  const mode = getSelectedMode();
  const allWindows = isAllWindows();
  const minTwo = document.getElementById("minTwo").checked;
  const searchQuery = getSearchQuery();

  try {
    const { buckets } = await getGroupedBuckets(mode, allWindows, searchQuery);
    const entries = Array.from(buckets.entries()).sort((a, b) => b[1].length - a[1].length);

    let windowsCreated = 0;
    let colorIndex = 0;

    for (const [label, tabs] of entries) {
      if (minTwo && tabs.length < 2) continue;

      await moveTabsToNewWindow(label, tabs, colorIndex, false);
      colorIndex++;
      windowsCreated++;
    }

    statusEl.textContent = windowsCreated > 0
      ? t("statusWindowsCreated", [String(windowsCreated)])
      : t("statusNoGroupsToSplit");
    await renderSummary();
  } catch (err) {
    statusEl.textContent = t("statusError", [err.message]);
  }
});

document.getElementById("mergeAllBtn").addEventListener("click", async () => {
  const statusEl = document.getElementById("status");

  try {
    const currentWin = await chrome.windows.getCurrent();
    const allTabs = await chrome.tabs.query({});
    const foreignTabIds = allTabs
      .filter((t) => t.windowId !== currentWin.id)
      .map((t) => t.id);

    if (foreignTabIds.length === 0) {
      statusEl.textContent = t("statusAlreadyOneWindow");
      return;
    }

    await chrome.tabs.move(foreignTabIds, { windowId: currentWin.id, index: -1 });
    statusEl.textContent = t("statusMergedAll", [String(foreignTabIds.length)]);
    await renderSummary();
  } catch (err) {
    statusEl.textContent = t("statusError", [err.message]);
  }
});

document.getElementById("ungroupBtn").addEventListener("click", async () => {
  const statusEl = document.getElementById("status");
  const allWindows = isAllWindows();

  try {
    const tabs = await chrome.tabs.query(allWindows ? {} : { currentWindow: true });
    const groupedTabIds = tabs
      .filter((t) => t.groupId !== chrome.tabGroups.TAB_GROUP_ID_NONE)
      .map((t) => t.id);

    if (groupedTabIds.length > 0) {
      await chrome.tabs.ungroup(groupedTabIds);
      statusEl.textContent = t("statusUngrouped", [String(groupedTabIds.length)]);
    } else {
      statusEl.textContent = t("statusNoGrouped");
    }
  } catch (err) {
    statusEl.textContent = t("statusError", [err.message]);
  }
});

const guideToggleBtn = document.getElementById("guideToggleBtn");
const guidePanel = document.getElementById("guidePanel");
const guideCloseBtn = document.getElementById("guideCloseBtn");

function setGuideOpen(open) {
  if (!guidePanel || !guideToggleBtn) return;
  guidePanel.hidden = !open;
  guideToggleBtn.setAttribute("aria-expanded", String(open));
}

if (guideToggleBtn && guidePanel) {
  guideToggleBtn.addEventListener("click", () => {
    setGuideOpen(guidePanel.hidden);
  });
}

if (guideCloseBtn) {
  guideCloseBtn.addEventListener("click", () => {
    setGuideOpen(false);
  });
}

document.addEventListener("DOMContentLoaded", async () => {
  applyStaticI18n();
  await loadTagsFromStorage();
  await renderSummary();
  document.getElementById("searchInput").focus();
});
