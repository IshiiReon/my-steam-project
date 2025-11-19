// common.js

// モーダル共通処理
window.modal = document.getElementById("modal");
window.modalBody = document.getElementById("modalBody");
const closeBtn = window.modal.querySelector("button"); // モーダル内の閉じるボタン

function closeModal() {
  window.modalBody.scrollTop = 0; // スクロール位置をリセット
  window.modal.style.display = "none";
}

// 閉じるボタン
if (closeBtn) {
  closeBtn.onclick = closeModal;
}

// 背景クリックで閉じる
window.onclick = (e) => {
  if (e.target === window.modal) closeModal();
};

// fetch 共通エラーハンドリング
async function fetchJSON(url, options = {}) {
  try {
    const res = await fetch(url, options);
    if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
    return await res.json();
  } catch (err) {
    console.error("Fetchエラー:", err);
    return null;
  }
}

// 日付文字列をDate型に変換
function parseDate(d) {
  if (!d || d === "不明") return null;
  return new Date(d.replace(/年|月/g, "-").replace(/日/g, ""));
}
