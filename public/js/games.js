let allGames = [];
let filteredGames = [];
let displayCount = 50;
let currentFilter = "all";

const loadMoreBtn = document.getElementById("loadMoreBtn");
const resultCount = document.getElementById("resultCount");

// ログイン中のユーザーID取得
const userId = localStorage.getItem("userId");
if (!userId) {
  alert("ログインしてください");
  window.location.href = "/login.html";
}

// 現在のユーザーのお気に入り appid を保持
let userFavorites = new Set();

// フィルター切替
function setFilter(type, btn) {
  currentFilter = type;
  document.querySelectorAll("#filterButtons button").forEach(b => b.classList.remove("active"));
  btn.classList.add("active");
  applyFilters();
}

// フィルター適用
function applyFilters() {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const queryInput = document.getElementById("searchInput");
  const query = queryInput ? queryInput.value.toLowerCase() : "";

  filteredGames = allGames.filter(g => {
    const rd = parseDate(g.release_date);
    if (!rd) return false;

    if (currentFilter === "past" && rd >= today) return false;
    if (currentFilter === "today" && rd.getTime() !== today.getTime()) return false;
    if (currentFilter === "future" && rd <= today) return false;

    if (query) return (g.name?.toLowerCase() || "").includes(query);
    return true;
  });

  displayCount = 50;
  displayGames(filteredGames.slice(0, displayCount));
  if (loadMoreBtn) loadMoreBtn.style.display = filteredGames.length > displayCount ? "block" : "none";
  if (resultCount) resultCount.textContent = `該当件数: ${filteredGames.length} 件`;
}

// ゲーム表示
function displayGames(list) {
  const container = document.getElementById("games");
  if (!container) return;

  container.innerHTML = "";
  list.forEach(g => {
    const div = document.createElement("div");
    div.className = "game";
    div.dataset.appid = g.appid;
    div.innerHTML = `
      <img src="${g.header_image || 'https://via.placeholder.com/300x150?text=No+Image'}" alt="${g.name}">
      <h3>${g.name}</h3>
      <p>発売日: ${g.release_date || "不明"}</p>
      <p>価格: ${g.is_free ? "無料" : (g.price_formatted || "不明")}</p>
      <button class="fav-btn" data-id="${g.appid}">⭐ お気に入り</button>
    `;
    container.appendChild(div);

    const btn = div.querySelector(".fav-btn");
    if (userFavorites.has(g.appid)) {
      btn.textContent = "💛 登録済み";
      btn.classList.add("favorited");
    }

    // ゲーム詳細モーダル
    const img = div.querySelector("img");
    img.addEventListener("click", async () => {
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

// 「もっと見る」ボタン
if (loadMoreBtn) {
  loadMoreBtn.addEventListener("click", () => {
    displayCount += 50;
    displayGames(filteredGames.slice(0, displayCount));
    if (displayCount >= filteredGames.length) loadMoreBtn.style.display = "none";
  });
}


// メインジャンルボタン選択
const genreButtons = document.querySelectorAll(".genre-btn");
genreButtons.forEach(btn => {
  btn.addEventListener("click", () => {
    btn.classList.toggle("active");
    updateFilter();
  });
});

// その他ジャンル表示切替
document.getElementById("more-genres-btn").addEventListener("click", () => {
  const moreGenres = document.getElementById("more-genres");
  moreGenres.style.display = moreGenres.style.display === "none" ? "block" : "none";
});

// ドロップダウン内検索
const genreSearch = document.getElementById("genre-search");
genreSearch.addEventListener("input", () => {
  const query = genreSearch.value.toLowerCase();
  document.querySelectorAll("#genre-list label").forEach(label => {
    const text = label.textContent.toLowerCase();
    label.style.display = text.includes(query) ? "block" : "none";
  });
});

// ドロップダウン内チェックボックス選択
document.querySelectorAll(".genre-checkbox").forEach(cb => {
  cb.addEventListener("change", updateFilter);
});

// フィルター適用（例: コンソールに選択ジャンルを表示）
function updateFilter() {
  const activeMain = Array.from(genreButtons)
    .filter(btn => btn.classList.contains("active"))
    .map(btn => btn.dataset.genre);

  const checkedMore = Array.from(document.querySelectorAll(".genre-checkbox:checked"))
    .map(cb => cb.value);

  const selectedGenres = [...activeMain, ...checkedMore];
  console.log("選択ジャンル:", selectedGenres);

  // ここでゲームリストをフィルタリングする処理に接続可能
}

// お気に入り追加・削除
document.addEventListener("click", async (e) => {
  if (!e.target.classList.contains("fav-btn")) return;
  const btn = e.target;
  const appid = btn.dataset.id;
  const isFav = btn.classList.toggle("favorited");

  btn.textContent = isFav ? "💛 登録済み" : "⭐ お気に入り";

  const url = isFav
    ? "/favorites"
    : `/favorites/${appid}?userId=${userId}`;

  await fetchJSON(url, {
    method: isFav ? "POST" : "DELETE",
    headers: { "Content-Type": "application/json" },
    body: isFav ? JSON.stringify({ appid, userId }) : undefined
  });

  if (isFav) userFavorites.add(appid);
  else userFavorites.delete(appid);
});

// お気に入りページに移動するボタン（スクロール位置保存）
const favoritesBtn = document.getElementById("favoritesBtn");
if (favoritesBtn) {
  favoritesBtn.addEventListener("click", () => {
    // 最後に見ていた要素の appid を保存
    const visibleGame = document.elementFromPoint(0, window.innerHeight / 2)?.closest(".game");
    if (visibleGame?.dataset?.appid) {
      sessionStorage.setItem("lastAppId", visibleGame.dataset.appid);
    }
    window.location.href = "/favorites.html";
  });
}

// ページ読み込み時にスクロール位置復元
window.addEventListener("pageshow", async () => {
  allGames = await fetchJSON("/api/games") || [];
  const favorites = await fetchJSON(`/favorites?userId=${userId}`) || [];
  userFavorites = new Set(favorites.map(f => f.appid));
  applyFilters();

  // DOM 描画後に復元
  requestAnimationFrame(() => {
    const lastAppId = sessionStorage.getItem("lastAppId");
    if (lastAppId) {
      const el = document.querySelector(`[data-appid="${lastAppId}"]`);
      if (el) el.scrollIntoView({ block: "center" });
      sessionStorage.removeItem("lastAppId");
    }
  });
});

// 検索バー
const searchInput = document.getElementById("searchInput");
if (searchInput) searchInput.addEventListener("input", applyFilters);

const filters = document.getElementById("filtersContainer");
let lastScroll = window.scrollY;
window.addEventListener("scroll", () => {
  const currentScroll = window.scrollY;
  const delta = Math.abs(currentScroll - lastScroll);
  if (delta < 10) return;

  if (currentScroll > lastScroll) {
    filters.classList.add("hidden"); // 下スクロール
  } else {
    filters.classList.remove("hidden"); // 上スクロール
  }

  lastScroll = currentScroll;
});

const header = document.getElementById("header");
window.addEventListener("scroll", () => {
  if (window.scrollY > 50) {
    header.style.background = "white"; // スクロールで背景色
    header.style.color = "black";       // 文字色も変更
    header.style.boxShadow = "0 2px 5px rgba(0,0,0,0.1)";
  } else {
    header.style.background = "white"; // 最初は透明
    header.style.color = "black";
    header.style.boxShadow = "none";
  }
});



