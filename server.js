/* --------------------------------
🚀 server.js
-------------------------------- */
import express from "express";
import fetch from "node-fetch";
import pool from "./db.js";
import cors from "cors";
import bcrypt from "bcrypt";
import { parseStringPromise } from "xml2js";

const app = express();
const PORT = 3000;

app.use(cors());
app.use(express.json());
app.use(express.static("public"));

/* --------------------------------
 🔧 共通ユーティリティ関数群
-------------------------------- */
function normalizeList(value) {
  if (!value) return [];
  if (Array.isArray(value)) return value;
  if (typeof value === "string") {
    try { return JSON.parse(value); } 
    catch { return value.split(",").map(v => v.trim()).filter(Boolean); }
  }
  return [];
}

function parseJapaneseDate(dateStr) {
  if (!dateStr) return null;
  dateStr = dateStr.trim().toLowerCase();
  if (dateStr.includes("coming")) return null; // Coming Soon なども対応
  const m = dateStr.match(/(\d{4})年(\d{1,2})月(\d{1,2})日/);
  if (!m) return null;
  const year = m[1], month = m[2].padStart(2,"0"), day = m[3].padStart(2,"0");
  return `${year}-${month}-${day}`;
}

function formatDateToJP(d) {
  if (!d) return "不明";
  if (d instanceof Date) return `${d.getFullYear()}年${d.getMonth()+1}月${d.getDate()}日`;
  if (typeof d === "string") {
    const [y,m,day] = d.split("-");
    if (!y) return "不明";
    if (m && day) return `${y}年${parseInt(m)}月${parseInt(day)}日`;
    if (m) return `${y}年${parseInt(m)}月`;
    return `${y}年`;
  }
  return "不明";
}

/* ----------------------------------------
🎮 AppID → 詳細情報取得（バッチ取得）
---------------------------------------- */
async function fetchGamesInBatches(appIDs, batchSize = 10) {
  const results = [];

  for (let i = 0; i < appIDs.length; i += batchSize) {
    const batch = appIDs.slice(i, i + batchSize);

    const promises = batch.map(async (appid) => {
      try {
        const url = `https://store.steampowered.com/api/appdetails?appids=${appid}&cc=JP&l=ja`;
        const res = await fetch(url);

        if (!res.ok) {
          console.log(`⚠️ Fetch失敗 appid=${appid} status=${res.status}`);
          return null;
        }

        const json = await res.json();
        const data = json[appid]?.data;
        if (!data) return null;

        return {
          appid,
          name: data.name || "不明",
          release_date: data.release_date?.date ? parseJapaneseDate(data.release_date.date) : null,
          is_free: data.is_free ?? false,
          price_formatted: data.price_overview?.final_formatted ?? null,
          header_image: data.header_image ?? null,
          short_description: data.short_description ?? "",
          about_the_game: data.about_the_game ?? "",
          genres: data.genres?.map(g => g.description) ?? [],
          categories: data.categories?.map(c => c.description) ?? []
        };

      } catch (err) {
        console.error(`❌ API エラー appid=${appid}`, err);
        return null;
      }
    });

    const resolved = await Promise.all(promises);
    results.push(...resolved.filter(Boolean));

    await new Promise(r => setTimeout(r, 300));
  }

  return results;
}

/* ----------------------------------------
🎮 Steam 新作をページ送りで取得（内部API）
---------------------------------------- */
async function fetchNewReleasesByPages(limit = 150) {
  let start = 0;
  const count = 50;
  let allAppIDs = [];

  while (allAppIDs.length < limit) {
    const url = `https://store.steampowered.com/search/results/?query&start=${start}&count=${count}&sort_by=Released_DESC&filter=popularnew&cc=JP&l=ja&infinite=1`;

    console.log(`📡 Fetching: start=${start}`);

    const res = await fetch(url);
    if (!res.ok) {
      console.error("HTTPエラー:", res.status);
      break;
    }

    const json = await res.json();
    const html = json.results_html;

    if (!html || html.trim() === "") {
      console.log("📌 これ以上データなし（終了）");
      break;
    }

    // AppID 抽出
    const ids = [...html.matchAll(/data-ds-appid="(\d+)"/g)]
      .map(m => Number(m[1]))
      .filter(Boolean);

    if (ids.length === 0) {
      console.log("📌 ID が 0 件（終了）");
      break;
    }

    allAppIDs.push(...ids);

    start += count;

    // total_count を超えるなら終了
    if (json.total_count && start >= json.total_count) break;
  }

  console.log(`🎉 取得件数: ${allAppIDs.length}件`);
  return allAppIDs.slice(0, limit);
}



/* ----------------------------------------
📌 Steam 新作取得 → DB保存（ページ送り版）
---------------------------------------- */
app.get("/api/update-new-releases-pages", async (req, res) => {
  try {
    console.log("🚀 新作（ページ送り）取得開始");

    // 新作 AppID を最大150件取得
    const appIDs = await fetchNewReleasesByPages(150);

    if (!appIDs.length) {
      return res.status(500).json({ error: "AppID が取得できませんでした" });
    }

    console.log("📦 AppID 取得完了。詳細取得開始:", appIDs.length);

    // AppID → 詳細情報
    const detailed = await fetchGamesInBatches(appIDs, 10);

    console.log("📝 詳細取得完了:", detailed.length);

    // release_date の新しい順
    detailed.sort((a, b) => new Date(b.release_date) - new Date(a.release_date));

    // 最新100件に絞る
    const topGames = detailed.slice(0, 100);

    console.log("💾 DB保存開始:", topGames.length);

    const batchSize = 50;
    for (let i = 0; i < topGames.length; i += batchSize) {
      const batch = topGames.slice(i, i + batchSize);

      const values = batch.map(g => [
        g.appid, g.name, g.release_date, g.is_free, g.price_formatted,
        g.header_image, g.short_description, g.about_the_game,
        JSON.stringify(g.genres).slice(0, 65535),
        JSON.stringify(g.categories).slice(0, 65535)
      ]);

      const placeholders = values.map(() => "(?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").join(",");

      const sql = `
        INSERT INTO games
        (appid, name, release_date, is_free, price_formatted, header_image,
         short_description, about_the_game, genres, categories)
        VALUES ${placeholders}
        ON DUPLICATE KEY UPDATE
          name = VALUES(name),
          release_date = VALUES(release_date),
          is_free = VALUES(is_free),
          price_formatted = VALUES(price_formatted),
          header_image = VALUES(header_image),
          short_description = VALUES(short_description),
          about_the_game = VALUES(about_the_game),
          genres = VALUES(genres),
          categories = VALUES(categories)
      `;

      await pool.query(sql, values.flat());
    }

    res.json({ message: "新作100件を更新しました（ページ版）", results: topGames });

  } catch (err) {
    console.error("新作更新エラー:", err);
    res.status(500).json({ error: "新作更新に失敗しました" });
  }
});


/* ----------------------------------------
🎮 ゲーム一覧 API
---------------------------------------- */
app.get("/api/games", async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 50;
    const offset = (page - 1) * limit;
    const filter = req.query.filter || "all"; // all / past / today / upcoming
    const order = req.query.order === "asc" ? "ASC" : "DESC";

    const today = new Date().toISOString().split("T")[0];
    let whereClause = "";
    const params = [];

    if (filter === "past") {
      whereClause = "WHERE release_date < ?";
      params.push(today);
    } else if (filter === "today") {
      whereClause = "WHERE release_date = ?";
      params.push(today);
    } else if (filter === "upcoming") {
      whereClause = "WHERE release_date > ?";
      params.push(today);
    }

    // LIMIT と OFFSET は必ず最後に追加
    params.push(limit, offset);

    const [rows] = await pool.query(`
      SELECT * FROM games
      ${whereClause}
      ORDER BY release_date ${order}
      LIMIT ? OFFSET ?;
    `, params);

    const parsed = rows.map(g => ({
      ...g,
      release_date: formatDateToJP(g.release_date),
      genres: normalizeList(g.genres),
      categories: normalizeList(g.categories)
    }));

    res.json(parsed);
  } catch (err) {
    console.error("❌ ゲーム一覧取得失敗:", err);
    res.status(500).json({ error: "ゲーム一覧取得失敗" });
  }
});

/* --------------------------------
🎮 個別ゲーム情報 API
-------------------------------- */
app.get("/api/game/:appid", async (req, res) => {
  const { appid } = req.params;
  try {
    const [rows] = await pool.query("SELECT * FROM games WHERE appid = ?", [appid]);
    if (rows.length === 0) return res.status(404).json({ error: "ゲームが見つかりません" });

    const game = rows[0];
    game.genres = normalizeList(game.genres);
    game.categories = normalizeList(game.categories);
    res.json(game);
  } catch (err) {
    console.error("ゲーム詳細取得エラー:", err);
    res.status(500).json({ error: "取得に失敗しました" });
  }
});

/* ----------------------------------------
💛 お気に入り API（重複時 timestamp 更新）
---------------------------------------- */
app.post("/favorites", async (req,res) => {
  const { appid, userId } = req.body;
  if (!appid || !userId) return res.status(400).json({ error: "appid と userId が必要です" });

  try {
    await pool.query(`
      INSERT INTO favorites (user_id, appid, added_at) 
      VALUES (?, ?, NOW()) 
      ON DUPLICATE KEY UPDATE added_at = NOW();
    `, [userId, appid]);
    res.json({ message: "お気に入りに追加しました" });
  } catch (err) {
    console.error("お気に入り登録エラー:", err);
    res.status(500).json({ error: "登録に失敗しました" });
  }
});

// お気に入り一覧取得
app.get("/favorites", async (req, res) => {
  const userId = req.query.userId;
  if (!userId) return res.status(400).json({ error: "userId が必要です" });

  try {
    const [rows] = await pool.query(`
      SELECT g.* 
      FROM games g
      JOIN favorites f ON g.appid = f.appid
      WHERE f.user_id = ?
      ORDER BY f.added_at DESC;
    `, [userId]);

    const parsed = rows.map(g => ({
      ...g,
      release_date: formatDateToJP(g.release_date),
      genres: normalizeList(g.genres),
      categories: normalizeList(g.categories)
    }));

    res.json(parsed);
  } catch (err) {
    console.error("お気に入り取得エラー:", err);
    res.status(500).json({ error: "取得に失敗しました" });
  }
});

// お気に入り削除
app.delete("/favorites/:appid", async (req,res) => {
  const { appid } = req.params;
  const userId = req.query.userId;
  if (!userId) return res.status(400).json({ error: "userId が必要です" });

  try {
    await pool.query("DELETE FROM favorites WHERE user_id=? AND appid=?", [userId, appid]);
    res.json({ message: "お気に入りを解除しました" });
  } catch (err) {
    console.error("お気に入り削除エラー:", err);
    res.status(500).json({ error: "削除に失敗しました" });
  }
});

// 🔹 ユーザー登録
app.post("/api/signup", async (req,res) => {
  const { username, password } = req.body;
  if (!username || !password) return res.status(400).json({ message: "ユーザー名とパスワードは必須です" });

  try {
    const [existing] = await pool.query("SELECT * FROM users WHERE username=?", [username]);
    if (existing.length>0) return res.status(409).json({ message: "そのユーザー名は既に使われています" });

    const hashedPassword = await bcrypt.hash(password,10);
    await pool.query("INSERT INTO users (username,password_hash) VALUES (?,?)", [username, hashedPassword]);
    res.json({ message: "登録成功！ログインしてください" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "サーバーエラーが発生しました" });
  }
});

// 🔹 ログイン
app.post("/api/login", async (req,res) => {
  const { username, password } = req.body;
  if (!username || !password) return res.status(400).json({ message: "ユーザー名とパスワードは必須です" });

  try {
    const [rows] = await pool.query("SELECT * FROM users WHERE username=?", [username]);
    if (!rows.length) return res.status(401).json({ message: "ユーザー名またはパスワードが違います" });

    const isMatch = await bcrypt.compare(password, rows[0].password_hash);
    if (!isMatch) return res.status(401).json({ message: "ユーザー名またはパスワードが違います" });

    res.json({ message: "ログイン成功", username, userId: rows[0].id });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "サーバーエラーが発生しました" });
  }
});

// GET
app.get("/api/user/genres", async (req, res) => {
  const userId = Number(req.query.userId);
  console.log("GET userId:", userId);
  if (!userId) return res.status(400).json({ error: "userId が必要です" });

  try {
    const [rows] = await pool.query(
      "SELECT genre FROM user_genres WHERE user_id = ?",
      [userId]
    );
    const genres = rows.map(r => r.genre);
    res.json({ userId, genres });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "サーバーエラーが発生しました" });
  }
});



// POST
app.post("/api/user/genres", async (req, res) => {
  console.log("req.body:", req.body);
  const userId = Number(req.body.userId);
  const genres = req.body.genres;
  console.log("POST userId:", userId, "genres:", genres);

  if (!userId || !Array.isArray(genres)) {
    return res.status(400).json({ error: "userId と genres[] が必要です" });
  }

  try {
    await pool.query("DELETE FROM user_genres WHERE user_id = ?", [userId]);

    if (genres.length > 0) {
      const values = genres.map(g => [userId, g]);
      await pool.query("INSERT INTO user_genres (user_id, genre) VALUES ?", [values]);
    }

    res.json({ message: "ジャンルを保存しました", userId, genres });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "サーバーエラーが発生しました" });
  }
});

// ユーザー削除 API（テスト用）
app.delete("/api/delete-user/:id", async (req, res) => {
  const userId = req.params.id;

  try {
    // 1. favorites 削除
    await pool.query("DELETE FROM favorites WHERE user_id = ?", [userId]);

    // 2. user_genres 削除
    await pool.query("DELETE FROM user_genres WHERE user_id = ?", [userId]);

    // 3. users 削除
    await pool.query("DELETE FROM users WHERE id = ?", [userId]);

    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});
//管理者ページについて
import adminGamesRouter from "./routes/adminGames.js";

// これで /admin/games が有効になる
app.use("/admin/games", adminGamesRouter);


/* --------------------------------
🚀 サーバ起動
-------------------------------- */
app.listen(PORT, () => console.log(`🚀 http://localhost:${PORT} 起動中`));
