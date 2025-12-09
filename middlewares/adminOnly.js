// adminOnly.js

// ① ログインしているか？
const userId = localStorage.getItem("userId");
if (!userId) {
  alert("ログインが必要です");
  window.location.href = "/login.html";
}

// ② 管理者か確認する API を叩く
async function checkAdmin() {
  try {
    const res = await fetch(`/auth/check-admin/${userId}`);
    const data = await res.json();

    if (!data.isAdmin) {
      alert("管理者権限がありません");
      window.location.href = "/index.html"; // 一般ページに戻す
    }

    // OK → 管理者画面の処理継続
  } catch (e) {
    alert("認証エラーが発生しました");
    window.location.href = "/login.html";
  }
}

checkAdmin();
