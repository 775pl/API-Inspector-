chrome.action.onClicked.addListener(async tab => {
  const url = chrome.runtime.getURL('index.html?tab=' + tab.id)
  const [existing] = await chrome.tabs.query({url})
  if (existing) return chrome.windows.update(existing.windowId, {focused:true})
  await chrome.windows.create({url, type:'popup', width:1080, height:760})
})
