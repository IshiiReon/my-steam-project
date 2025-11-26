/* --------------------------------
🚀 変数・初期設定
-------------------------------- */
let allGames = [];
let filteredGames = [];
let displayCount = 50;
let currentFilter = "all";

// ログイン中のユーザーID取得
const userId = localStorage.getItem("userId");
if (!userId) {
  alert("ログインしてください");
  window.location.href = "/login.html";
}

// 現在のユーザーのお気に入り appid を保持
let userFavorites = new Set();

// DOM要素
const loadMoreBtn = document.getElementById("loadMoreBtn");
const resultCount = document.getElementById("resultCount");
const searchInput = document.getElementById("searchInput");
const filters = document.getElementById("filtersContainer");
const genreButtons = document.querySelectorAll(".genre-btn");
const moreGenresCheckboxes = document.querySelectorAll(".genre-checkbox");
const favoritesBtn = document.getElementById("favoritesBtn");
const genreSearch = document.getElementById("genre-search");

/* --------------------------------
🔧 ユーティリティ関数
-------------------------------- */
// 日付文字列を Date に変換
function parseDate(dateStr) {
  return dateStr ? new Date(dateStr) : null;
}

// API Fetch
async function fetchJSON(url, options) {
  try {
    const res = await fetch(url, options);
    return await res.json();
  } catch (e) {
    console.error("Fetch Error:", e);
    return null;
  }
}

/* --------------------------------
🎯 フィルター処理
-------------------------------- */
function setFilter(type, btn) {
  currentFilter = type;
  document.querySelectorAll("#filterButtons button").forEach(b => b.classList.remove("active"));
  btn.classList.add("active");
  applyFilters();
}

function applyFilters() {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const query = searchInput ? searchInput.value.toLowerCase() : "";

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

function updateFilter() {
  const activeMain = Array.from(genreButtons)
    .filter(btn => btn.classList.contains("active"))
    .map(btn => btn.dataset.genre);

  const checkedMore = Array.from(moreGenresCheckboxes)
    .filter(cb => cb.checked)
    .map(cb => cb.value);

  const selectedGenres = [...activeMain, ...checkedMore];
  console.log("選択ジャンル:", selectedGenres);

  const games = document.querySelectorAll(".game-item");
  games.forEach(game => {
    const gameGenres = game.dataset.genres.split(",").map(g => g.trim().toLowerCase());
    const show = selectedGenres.length === 0 || selectedGenres.some(sel =>
      gameGenres.includes(sel.toLowerCase())
    );
    game.style.display = show ? "block" : "none";
  });
}

/* --------------------------------
🖼 ゲーム表示
-------------------------------- */
function displayGames(list) {
  const container = document.getElementById("games");
  if (!container) return;

  container.innerHTML = "";
  list.forEach(g => {
    const div = document.createElement("div");
    div.className = "game-item";
    div.dataset.appid = g.appid;
    div.dataset.genres = g.genres ? g.genres.map(gg => gg.description).join(",") : "";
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

/* --------------------------------
📌 イベントリスナー
-------------------------------- */
// 「もっと見る」ボタン
if (loadMoreBtn) {
  loadMoreBtn.addEventListener("click", () => {
    displayCount += 50;
    displayGames(filteredGames.slice(0, displayCount));
    if (displayCount >= filteredGames.length) loadMoreBtn.style.display = "none";
  });
}

// ジャンルボタン
genreButtons.forEach(btn => btn.addEventListener("click", () => {
  btn.classList.toggle("active");
  updateFilter();
}));

// その他ジャンル表示切替
document.getElementById("more-genres-btn")?.addEventListener("click", () => {
  const moreGenres = document.getElementById("more-genres");
  moreGenres.style.display = moreGenres.style.display === "none" ? "block" : "none";
});

// ドロップダウン内検索
genreSearch?.addEventListener("input", () => {
  const query = genreSearch.value.toLowerCase();
  document.querySelectorAll("#genre-list label").forEach(label => {
    const text = label.textContent.toLowerCase();
    label.style.display = text.includes(query) ? "block" : "none";
  });
});

// チェックボックス変更
moreGenresCheckboxes.forEach(cb => cb.addEventListener("change", updateFilter));

// お気に入り追加・削除
document.addEventListener("click", async (e) => {
  if (!e.target.classList.contains("fav-btn")) return;
  const btn = e.target;
  const appid = btn.dataset.id;
  const isFav = btn.classList.toggle("favorited");

  btn.textContent = isFav ? "💛 登録済み" : "⭐ お気に入り";

  const url = isFav ? "/favorites" : `/favorites/${appid}?userId=${userId}`;
  await fetchJSON(url, {
    method: isFav ? "POST" : "DELETE",
    headers: { "Content-Type": "application/json" },
    body: isFav ? JSON.stringify({ appid, userId }) : undefined
  });

  if (isFav) userFavorites.add(appid);
  else userFavorites.delete(appid);
});

// お気に入りページ移動
favoritesBtn?.addEventListener("click", () => {
  const visibleGame = document.elementFromPoint(0, window.innerHeight / 2)?.closest(".game-item");
  if (visibleGame?.dataset?.appid) {
    sessionStorage.setItem("lastAppId", visibleGame.dataset.appid);
  }
  window.location.href = "/favorites.html";
});

// 検索バー
searchInput?.addEventListener("input", applyFilters);

// スクロール時フィルター隠す
let lastScroll = window.scrollY;
window.addEventListener("scroll", () => {
  const currentScroll = window.scrollY;
  const delta = Math.abs(currentScroll - lastScroll);
  if (delta < 10) return;

  if (filters) filters.classList.toggle("hidden", currentScroll > lastScroll);
  lastScroll = currentScroll;

  // ヘッダー色変更
  const header = document.getElementById("header");
  if (header) {
    if (currentScroll > 50) {
      header.style.background = "white";
      header.style.color = "black";
      header.style.boxShadow = "0 2px 5px rgba(0,0,0,0.1)";
    } else {
      header.style.background = "white";
      header.style.color = "black";
      header.style.boxShadow = "none";
    }
  }
});

/* --------------------------------
📦 ページ読み込み時処理
-------------------------------- */
// ページ読み込み時
window.addEventListener("pageshow", async () => {
  allGames = await fetchJSON("/api/games?limit=200") || [];
  const favorites = await fetchJSON(`/favorites?userId=${userId}`) || [];
  userFavorites = new Set(favorites.map(f => f.appid));
  applyFilters();
});



  // DOM描画後にスクロール位置復元
  requestAnimationFrame(() => {
    const lastAppId = sessionStorage.getItem("lastAppId");
    if (lastAppId) {
      const el = document.querySelector(`[data-appid="${lastAppId}"]`);
      if (el) el.scrollIntoView({ block: "center" });
      sessionStorage.removeItem("lastAppId");
    }
  });

