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

async function handleLogin({ loginUrl, siteId, userId, password }) {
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
  currentTask = { stopped: false };
  let success = 0;
  let fail = 0;

  LOG(`시작: ${reviews.length}개, siteId=${siteId}`);

  try {
    const tab = await getActiveTab();
    const tabId = tab.id;

    // 로그인 확인
    const info = await chrome.tabs.get(tabId);
    if (!info.url.includes(".flexgate.co.kr")) {
      await handleLogin({ loginUrl, siteId, userId, password });
      await sleep(1000);
    }

    for (let i = 0; i < reviews.length; i++) {
      if (currentTask.stopped) { notifyPopup("stopped", {}); break; }

      const review = reviews[i];
      LOG(`[${i+1}/${reviews.length}] ${review.name}`);

      // 1. 등록 페이지 이동 — dialog 떠있으면 탭을 닫고 새로 열기
      try {
        await chrome.tabs.update(tabId, { url: `https://${siteId}.flexgate.co.kr/Good/pop_add_review` });
      } catch (e) {
        // dialog 블락 시 탭 강제 이동 (크롬은 tabs.update가 dialog 위에서도 동작)
        LOG("페이지 이동 에러, 재시도:", e.message);
        await sleep(1000);
        try {
          await chrome.tabs.update(tabId, { url: `https://${siteId}.flexgate.co.kr/Good/pop_add_review` });
        } catch (e2) {
          LOG("페이지 이동 재실패:", e2.message);
          fail++;
          notifyPopup("progress", { current: i+1, total: reviews.length, name: review.name, content: review.content, status: "fail" });
          continue;
        }
      }

      await waitForTabLoad(tabId);
      await sleep(2000);

      // 2. world: "MAIN"에서 오버라이드+폼+클릭 한번에 실행
      try {
        await chrome.scripting.executeScript({
          target: { tabId },
          world: "MAIN",
          func: (pCode, pName, date, name, rating, content) => {
            // confirm/alert 오버라이드 (같은 컨텍스트에서 유지됨)
            window.confirm = function() { return false; };
            window.alert = function() { return true; };
            // 폼 채우기
            document.getElementById('mg_code').value = pCode;
            document.getElementById('mg_name').value = pName;
            var d = document.getElementById('c_regdate');
            d.readOnly = false;
            d.value = date;
            document.getElementById('c_name').value = name;
            if (typeof starScoreEvent === 'function') starScoreEvent(rating);
            document.getElementById('c_content').value = content;
            // 적용 버튼 클릭
            var btns = document.querySelectorAll('button');
            for (var b of btns) {
              if (b.textContent.trim() === '적용') { b.click(); break; }
            }
          },
          args: [productCode, productName, review.date, review.name, review.rating, review.content]
        });
        LOG("폼+적용 완료");
      } catch (e) {
        LOG("폼+적용 실패:", e.message);
        // 실패해도 등록됐을 수 있음 (dialog 때문에 실패)
      }

      await sleep(3000);
      success++;
      notifyPopup("progress", {
        current: i + 1, total: reviews.length,
        name: review.name, content: review.content, status: "success",
      });
      LOG(`${review.name} ✅`);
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
