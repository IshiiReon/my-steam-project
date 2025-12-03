/* --------------------------------
🚀 変数・初期設定
-------------------------------- */
let allGames = [];
let filteredGames = [];
let displayCount = 50;
let currentFilter = "all";
let userSelectedGenres = [];

// ログイン中のユーザーID取得
const userId = Number(localStorage.getItem("userId"));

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
const favoritesBtn = document.getElementById("favoritesBtn");
const genreSearch = document.getElementById("genre-search");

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
  // 検索バーの値
const query = searchInput ? searchInput.value.toLowerCase() : "";

// かな入力をローマ字に変換
const queryRomaji = wanakana.toRomaji(query);

filteredGames = allGames.filter(g => {
  const rd = parseDate(g.release_date);
  if (!rd) return false;

  if (currentFilter === "past" && rd >= today) return false;
  if (currentFilter === "today" && rd.getTime() !== today.getTime()) return false;
  if (currentFilter === "future" && rd <= today) return false;

  if (query) {
    const nameLower = (g.name || "").toLowerCase();
    return nameLower.startsWith(queryRomaji); // 頭文字マッチ
  }

  return true;
});

// ユーザー選択ジャンルを適用
  if (userSelectedGenres.length > 0) {
    filteredGames = filteredGames.filter(g => {
      if (!g.genres || g.genres.length === 0) return false;
      const gameGenres = g.genres.map(gg => gg.toLowerCase());
      return userSelectedGenres.some(ug => gameGenres.includes(ug.toLowerCase()));
    });
  }

  displayCount = 50;
  displayGames(filteredGames.slice(0, displayCount));
  if (loadMoreBtn) loadMoreBtn.style.display = filteredGames.length > displayCount ? "block" : "none";
  if (resultCount) resultCount.textContent = `該当件数: ${filteredGames.length} 件`;
}

function updateFilter(clickedButton) {
  const genreButtons = document.querySelectorAll(".genre-btn");
  const excludeButtons = document.querySelectorAll(".exclude-btn");
  const priceButtons = document.querySelectorAll(".price-btn");

  // active 切り替え
  if (clickedButton) {
    clickedButton.classList.toggle("active");
  }

  // include ジャンル
  const selectedInclude = Array.from(genreButtons)
    .filter(btn => btn.classList.contains("active"))
    .map(btn => btn.dataset.genre);

  // exclude ジャンル
  const selectedExclude = Array.from(excludeButtons)
    .filter(btn => btn.classList.contains("active"))
    .map(btn => btn.dataset.genre);

  // 価格フィルター（複数 active の場合は最小値採用）-複数activeの状態の場合は範囲表示にしたい
  const selectedPrices = Array.from(priceButtons)
    .filter(btn => btn.classList.contains("active"))
    .map(btn => Number(btn.dataset.max));
    const currentPriceFilter = selectedPrices.length > 0 ? Math.min(...selectedPrices) : 0;

  console.log("含むジャンル:", selectedInclude);
  console.log("除外ジャンル:", selectedExclude);
  console.log("価格上限:", selectedPrices);

  // ---------- フィルター処理 ----------
  const filtered = allGames.filter(g => {
    if (!g.genres || g.genres.length === 0) return false;

    const gameGenres = g.genres.map(gg => gg.toLowerCase());

    // include 条件
    const includeOk =
      selectedInclude.length === 0 ||
      selectedInclude.some(sel => gameGenres.includes(sel.toLowerCase()));
    if (!includeOk) return false;

    // exclude 条件
    const excludeHit =
      selectedExclude.some(sel => gameGenres.includes(sel.toLowerCase()));
    if (excludeHit) return false;

    // 価格条件
  if (currentPriceFilter > 0) {
  const price = g.is_free ? 0 : Number((g.price_formatted || "0").replace(/[^0-9]/g, ""));
  if (price > currentPriceFilter) return false;
}

    return true;
  });

  // 結果表示
  displayCount = 50;
  displayGames(filtered.slice(0, displayCount));

  if (loadMoreBtn) loadMoreBtn.style.display =
    filtered.length > displayCount ? "block" : "none";

  if (resultCount) resultCount.textContent =
    `該当件数: ${filtered.length} 件`;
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
//リセットボタン
const resetBtn = document.getElementById("resetBtn");

if (resetBtn) {  // ページによってボタンが無い場合もあるのでチェック
  resetBtn.addEventListener("click", async () => {
    const userId = localStorage.getItem("userId");
    if (!userId) {
      alert("ログイン情報がありません");
      return;
    }

    if (!confirm("本当にこのアカウントを削除してリセットしますか？")) return;

    try {
      // DB削除
      const res = await fetch(`/api/delete-user/${userId}`, { method: "DELETE" });
      const data = await res.json();
      if (!data.success) throw new Error(data.error);

      // localStorage / sessionStorage / cookie を削除
      localStorage.clear();
      sessionStorage.clear();
      document.cookie.split(";").forEach(c => {
        document.cookie = c.replace(/^ +/, "").replace(/=.*/, "=;expires=" + new Date().toUTCString() + ";path=/");
      });

      // ログイン画面に戻す
      window.location.href = "/login";
    } catch (err) {
      console.error(err);
      alert("リセットに失敗しました: " + err.message);
    }
  });
}

/* --------------------------------
📦 ページ読み込み時処理
-------------------------------- */
window.addEventListener("pageshow", async () => {
  allGames = await fetchJSON("/api/games?limit=200") || [];
  const favorites = await fetchJSON(`/favorites?userId=${userId}`) || [];
  userFavorites = new Set(favorites.map(f => f.appid));

  // ✅ ユーザー選択ジャンルを取得
  userSelectedGenres = (await fetchJSON(`/api/user/genres?userId=${userId}`))?.genres || [];

  // ボタンに active 付与
  userSelectedGenres.forEach(genre => {
    const btn = document.querySelector(`.genre-btn[data-genre="${genre}"]`);
    if (btn) btn.classList.add("active");
  });

  // 初期フィルター適用
  applyFilters();

  // DOM描画後にスクロール位置復元
  requestAnimationFrame(() => {
    const lastAppId = sessionStorage.getItem("lastAppId");
    if (lastAppId) {
      const el = document.querySelector(`[data-appid="${lastAppId}"]`);
      if (el) el.scrollIntoView({ block: "center" });
      sessionStorage.removeItem("lastAppId");
    }
  });
});

