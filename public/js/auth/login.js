const loginForm = document.getElementById("loginForm");

if (loginForm) {
  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();

    const username = loginForm.username.value.trim();
    const password = loginForm.password.value.trim();

    const res = await fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });

    const data = await res.json();
    alert(data.message);

    if (res.ok) {
      const userId = data.userId;
      localStorage.setItem("username", data.username);
      localStorage.setItem("userId", userId);

      console.log("取得 userId:", userId);
      // 🔥 ① 管理者判定
      try {
        const adminRes = await fetch(`/auth/check-admin/${userId}`);
        const adminData = await adminRes.json();

        if (adminData.isAdmin) {
          // 🔥 管理者だった → 管理者ページに飛ばす
          window.location.href = "/admin.html";
          return;
        }
      } catch (e) {
        console.error("管理者判定エラー", e);
      }
      // 🔥 ② 一般ユーザー → ジャンル選択チェックへ
      // 🔹 ジャンル選択チェック
      try {
        const genreRes = await fetch(`/api/user/genres?userId=${userId}`);
        const genreData = await genreRes.json();

        if (!genreData.genres || genreData.genres.length === 0) {
          // 未選択 → ジャンル選択画面へ
          window.location.href = "/genres.html";
        } else {
          // 選択済み → ホーム画面へ
          window.location.href = "/index.html";
        }
      } catch (err) {
        console.error("ジャンル取得エラー", err);
        window.location.href = "/index.html";
      }
    }
  });
}

