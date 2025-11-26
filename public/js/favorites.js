document.addEventListener("DOMContentLoaded", () => {

  const userId = localStorage.getItem("userId");
  if (!userId) {
    alert("ログインしてください");
    window.location.href = "/login.html";
    return;
  }

  async function loadFavorites() {
    const container = document.getElementById("games");
    if (!container) return;

    const games = await fetchJSON(`/favorites?userId=${userId}`) || [];
    container.innerHTML = "";

    if (!games.length) {
      container.innerHTML = "<p>お気に入り登録はまだありません。</p>";
      return;
    }

    games.forEach(g => {
      const div = document.createElement("div");
      div.className = "game-item";
      div.dataset.appid = g.appid;
      div.innerHTML = `
        <img src="${g.header_image || 'https://via.placeholder.com/300x150?text=No+Image'}" alt="${g.name}">
        <h3>${g.name}</h3>
        <p>発売日: ${g.release_date || "不明"}</p>
        <p>価格: ${g.is_free ? "無料" : (g.price_formatted || "不明")}</p>
        <button class="remove-btn" data-id="${g.appid}">💔 お気に入り解除</button>
      `;
      container.appendChild(div);

      const img = div.querySelector("img");
      div.querySelector("img").addEventListener("click", async () => {
      const gameData = await fetchJSON(`/api/game/${g.appid}`);
      if (!gameData) return;

      window.modalBody.innerHTML = `
        <h2>${gameData.name}</h2>
        <img src="${gameData.header_image}" alt="${gameData.name}">
        <p><strong>ジャンル：</strong> ${gameData.genres?.join(", ") || "不明"}</p>
        <p><strong>タグ：</strong> ${gameData.categories?.join(", ") || "不明"}</p>
        <hr>
        <div>${gameData.about_the_game || ""}</div>
      `;
      window.modal.style.display = "block";
      });
    });
  }

  // 戻るボタン
  const backBtn = document.getElementById("backBtn");
  if (backBtn) {
    backBtn.addEventListener("click", (e) => {
      e.preventDefault();
      history.back();
    });
  }

  // お気に入り解除
  document.addEventListener("click", async (e) => {
    if (!e.target.classList.contains("remove-btn")) return;
    const appId = e.target.dataset.id;
    await fetchJSON(`/favorites/${appId}?userId=${userId}`, { method: "DELETE" });
    loadFavorites();
  });

  // 初回ロード
  loadFavorites();
});
