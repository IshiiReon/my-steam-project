const genreForm = document.getElementById("genreForm");

genreForm?.addEventListener("submit", async (e) => {
  e.preventDefault();

  const userId = localStorage.getItem("userId");
  if (!userId) {
    alert("ログイン情報がありません");
    window.location.href = "/login.html";
    return;
  }

  // 選択したジャンルを配列にする
  const selectedGenres = Array.from(genreForm.genre)
    .filter(checkbox => checkbox.checked)
    .map(checkbox => checkbox.value);

  try {
    // サーバーに保存
    const res = await fetch("/api/user/genres", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ user_id: userId, genres: selectedGenres }),
    });

    const data = await res.json();
    if (res.ok) {
      alert("ジャンルを保存しました！ホーム画面に移動します");
      window.location.href = "/index.html"; // 保存後に自動遷移
    } else {
      alert(data.error || "ジャンル保存に失敗しました");
    }
  } catch (err) {
    console.error(err);
    alert("通信エラーが発生しました");
  }
});
