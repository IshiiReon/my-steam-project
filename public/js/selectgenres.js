const genreForm = document.getElementById("genreForm");

genreForm?.addEventListener("submit", async (e) => {
  e.preventDefault();

  // localStorage から userId を取得
  const userId = Number(localStorage.getItem("userId"));

  console.log("userId:", userId); // 確認用
  if (!userId) {
    alert("ログイン情報がありません");
    window.location.href = "/login.html";
    return;
  }

  // 選択したジャンルを配列にする
  const checkboxes = genreForm.querySelectorAll('input[name="genre"]:checked');
  const selectedGenres = Array.from(checkboxes).map(cb => cb.value);

  console.log("送信 userId:", userId);
  console.log("送信 genres:", selectedGenres);

  try {
    // サーバーに保存
    const res = await fetch("/api/user/genres", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: userId, genres: selectedGenres }),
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
