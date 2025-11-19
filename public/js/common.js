// common.js

// モーダル共通処理
const modal = document.getElementById("gameModal");
const modalBody = document.getElementById("modalBody");
const closeBtn = document.querySelector(".close");

if (closeBtn) {
  closeBtn.onclick = () => (modal.style.display = "none");
  window.onclick = (e) => { if (e.target === modal) modal.style.display = "none"; };
}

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
