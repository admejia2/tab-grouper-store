const MENU_ID_TAG_TAB = "tag-current-tab";

function setupContextMenus() {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: MENU_ID_TAG_TAB,
      title: chrome.i18n.getMessage("ctxTagCurrentTab") || "Apply tag to this tab",
      contexts: ["action", "page"]
    });
  });
}

chrome.runtime.onInstalled.addListener(setupContextMenus);
chrome.runtime.onStartup.addListener(setupContextMenus);

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== MENU_ID_TAG_TAB) return;

  let targetTab = tab;
  if (!targetTab || !targetTab.url) {
    const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
    targetTab = activeTab;
  }

  const url = (targetTab && (targetTab.url || targetTab.pendingUrl)) || "";
  const title = (targetTab && targetTab.title) || "";

  const dialogUrl = new URL(chrome.runtime.getURL("tag-dialog.html"));
  dialogUrl.searchParams.set("url", url);
  dialogUrl.searchParams.set("title", title);

  await chrome.windows.create({
    url: dialogUrl.toString(),
    type: "popup",
    width: 420,
    height: 270,
    focused: true
  });
});
