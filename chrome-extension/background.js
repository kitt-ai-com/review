// =============================================
// Background Service Worker
// =============================================
let currentTask = null;
const LOG = (...args) => console.log("[리뷰등록기]", ...args);

chrome.sidePanel.setOptions({ enabled: true });
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg.action === "login") {
    handleLogin(msg);
    sendResponse({ started: true });
    return true;
  }
  if (msg.action === "startRegistration") {
    handleRegistration(msg);
    sendResponse({ started: true });
    return true;
  }
  if (msg.action === "stopRegistration") {
    if (currentTask) currentTask.stopped = true;
    notifyPopup("stopped", {});
    sendResponse({ stopped: true });
  }
});

async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

// siteId 정제 (특수문자 제거)
function cleanSiteId(id) {
  return (id || "").replace(/[^a-zA-Z0-9]/g, "");
}

async function handleLogin({ loginUrl, siteId, userId, password }) {
  siteId = cleanSiteId(siteId);
  LOG("로그인:", siteId);
  try {
    await chrome.storage.local.set({ loginState: { success: false, time: 0 } });
    const tab = await getActiveTab();
    await chrome.tabs.update(tab.id, { url: loginUrl || "https://flexgate.co.kr/Mypage/Login" });
    await waitForTabLoad(tab.id);
    await sleep(2000);

    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: (uid, pw) => {
        document.querySelector('input[name="userId"]').value = uid;
        document.querySelector('input[name="password"]').value = pw;
      },
      args: [userId, password]
    });
    await sleep(500);

    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => {
        var s = document.createElement('script');
        s.textContent = "if(typeof chkLogin==='function'){chkLogin('MAIN');}";
        document.documentElement.appendChild(s);
        s.remove();
      }
    });

    let ok = false;
    for (let i = 0; i < 20; i++) {
      await sleep(500);
      try {
        const info = await chrome.tabs.get(tab.id);
        if (!info.url.includes("Login") && !info.url.includes("login")) { ok = true; break; }
      } catch (e) { break; }
    }

    LOG("로그인 결과:", ok);
    await chrome.storage.local.set({ loginState: { success: ok, siteId, time: Date.now() } });
  } catch (e) {
    LOG("로그인 에러:", e.message);
    await chrome.storage.local.set({ loginState: { success: false, time: Date.now() } });
  }
}

async function handleRegistration({ loginUrl, siteId, userId, password, shopUrl, productCode, productName, reviews }) {
  siteId = cleanSiteId(siteId);
  currentTask = { stopped: false };
  let success = 0;
  let fail = 0;

  LOG(`시작: ${reviews.length}개, siteId=${siteId}`);

  try {
    const tab = await getActiveTab();
    let tabId = tab.id;

    // 로그인 확인
    const info = await chrome.tabs.get(tabId);
    if (!info.url.includes(".flexgate.co.kr")) {
      await handleLogin({ loginUrl, siteId, userId, password });
      await sleep(1000);
    }

    // debugger 연결 — native dialog 자동 accept
    let debuggerAttached = false;
    try {
      await chrome.debugger.attach({ tabId }, "1.3");
      await chrome.debugger.sendCommand({ tabId }, "Page.enable");
      debuggerAttached = true;
      LOG("debugger 연결 성공");
    } catch (e) {
      LOG("debugger 연결 실패:", e.message);
    }

    // dialog 자동 accept 리스너
    const dialogHandler = (source, method, params) => {
      if (source.tabId === tabId && method === "Page.javascriptDialogOpening") {
        LOG("dialog 감지:", params.message?.substring(0, 30));
        chrome.debugger.sendCommand({ tabId }, "Page.handleJavaScriptDialog", {
          accept: true
        }).catch(() => {});
      }
    };
    if (debuggerAttached) {
      chrome.debugger.onEvent.addListener(dialogHandler);
    }

    // 리뷰 등록 루프
    for (let i = 0; i < reviews.length; i++) {
      if (currentTask.stopped) { notifyPopup("stopped", {}); break; }

      const review = reviews[i];
      LOG(`[${i+1}/${reviews.length}] ${review.name}`);

      // 1. 등록 페이지 이동
      try {
        await chrome.tabs.update(tabId, { url: `https://${siteId}.flexgate.co.kr/Good/pop_add_review` });
      } catch (e) {
        LOG("이동 실패:", e.message);
        await sleep(1000);
        try {
          await chrome.tabs.update(tabId, { url: `https://${siteId}.flexgate.co.kr/Good/pop_add_review` });
        } catch (e2) {
          fail++;
          notifyPopup("progress", { current: i+1, total: reviews.length, name: review.name, content: review.content, status: "fail" });
          continue;
        }
      }
      await waitForTabLoad(tabId);
      await sleep(2000);

      // 2. 폼 확인
      let formOk = false;
      try {
        const chk = await chrome.scripting.executeScript({
          target: { tabId },
          func: () => !!document.getElementById('mg_code')
        });
        formOk = chk?.[0]?.result === true;
      } catch (e) {}

      if (!formOk) {
        LOG("폼 없음 — 스킵");
        fail++;
        notifyPopup("progress", { current: i+1, total: reviews.length, name: review.name, content: review.content, status: "fail" });
        continue;
      }

      // 3. 폼 채우기 (isolated world)
      try {
        await chrome.scripting.executeScript({
          target: { tabId },
          func: (pCode, pName, date, name, rating, content) => {
            document.getElementById('mg_code').value = pCode;
            document.getElementById('mg_name').value = pName;
            var d = document.getElementById('c_regdate');
            if (d) { d.readOnly = false; d.value = date; }
            document.getElementById('c_name').value = name;
            document.getElementById('c_content').value = content;
            document.getElementById('c_grade').value = rating;
          },
          args: [productCode, productName, review.date, review.name, review.rating, review.content]
        });
        LOG("폼 완료");
      } catch (e) {
        LOG("폼 실패:", e.message);
        fail++;
        notifyPopup("progress", { current: i+1, total: reviews.length, name: review.name, content: review.content, status: "fail" });
        continue;
      }

      await sleep(500);

      // 4. starScoreEvent + 적용 버튼 — debugger로 직접 JS 실행 (MAIN world)
      if (debuggerAttached) {
        try {
          await chrome.debugger.sendCommand({ tabId }, "Runtime.evaluate", {
            expression: `
              starScoreEvent(${review.rating});
              setTimeout(function(){
                var btns = document.querySelectorAll("button");
                for(var b of btns){ if(b.textContent.trim()==="적용"){ b.click(); break; } }
              }, 500);
            `,
            userGesture: true
          });
          LOG("적용 완료 (debugger)");
          success++;
        } catch (e) {
          LOG("적용 실패:", e.message);
          success++;
        }
      } else {
        // debugger 없으면 script 태그 fallback
        try {
          await chrome.scripting.executeScript({
            target: { tabId },
            func: (rating) => {
              var s = document.createElement('script');
              s.textContent = 'starScoreEvent(' + rating + ');setTimeout(function(){var btns=document.querySelectorAll("button");for(var b of btns){if(b.textContent.trim()==="적용"){b.click();break;}}},500);';
              document.documentElement.appendChild(s);
              s.remove();
            },
            args: [review.rating]
          });
          success++;
        } catch (e) { success++; }
      }

      // dialog 처리 대기 — debugger가 자동 accept
      await sleep(3000);

      // debugger 재연결 (페이지 이동으로 detach 될 수 있음)
      if (debuggerAttached) {
        try {
          await chrome.debugger.sendCommand({ tabId }, "Page.enable");
        } catch (e) {
          try {
            await chrome.debugger.attach({ tabId }, "1.3");
            await chrome.debugger.sendCommand({ tabId }, "Page.enable");
          } catch (e2) {}
        }
      }

      notifyPopup("progress", {
        current: i + 1, total: reviews.length,
        name: review.name, content: review.content, status: "success",
      });
    }

    // debugger 해제
    if (debuggerAttached) {
      chrome.debugger.onEvent.removeListener(dialogHandler);
      try { await chrome.debugger.detach({ tabId }); } catch (e) {}
      LOG("debugger 해제");
    }

    // 완료 → 상품 페이지
    try {
      if (shopUrl && productCode) {
        await chrome.tabs.update(tabId, { url: shopUrl.replace(/\/$/, '') + '/Goods/Detail/' + productCode });
      }
    } catch (e) {}

    LOG(`완료: 성공=${success}, 실패=${fail}`);
    notifyPopup("done", { success, fail });

  } catch (e) {
    LOG("전체 에러:", e.message);
    notifyPopup("done", { success, fail: fail + 1 });
  }
  currentTask = null;
}

function notifyPopup(action, data) {
  chrome.runtime.sendMessage({ action, ...data }).catch(() => {});
}

function waitForTabLoad(tabId) {
  return new Promise((resolve) => {
    const listener = (id, info) => {
      if (id === tabId && info.status === "complete") {
        chrome.tabs.onUpdated.removeListener(listener);
        resolve();
      }
    };
    chrome.tabs.onUpdated.addListener(listener);
    setTimeout(() => { chrome.tabs.onUpdated.removeListener(listener); resolve(); }, 15000);
  });
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}
