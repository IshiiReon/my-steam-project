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
🎮 Steam API 情報取得（安全化）
---------------------------------------- */
async function fetchGameInfo(input) {
  try {
    if (typeof input === "string" && input.startsWith("http")) {
      const res = await fetch(input);
      if (!res.ok) {
        console.error(`HTTPエラー: ${res.status} ${res.statusText} - ${input}`);
        return null;
      }
      const contentType = res.headers.get("content-type");
      if (!contentType || !contentType.includes("application/json")) {
        console.warn(`非JSONレスポンス: ${input}`);
        return null;
      }
      return await res.json();
    }

    const appid = Number(input);
    if (!isNaN(appid)) {
      const url = `https://store.steampowered.com/api/appdetails?appids=${appid}&cc=jp&l=japanese`;
      const res = await fetch(url);
      if (!res.ok) return null;
      const json = await res.json();
      if (!json[appid]?.success) return null;
      const data = json[appid].data;
      return {
        appid,
        name: data.name,
        release_date: parseJapaneseDate(data.release_date?.date),
        is_free: data.is_free ?? false,
        price_formatted: data.price_overview?.final_formatted ?? "不明",
        header_image: data.header_image ?? "",
        short_description: data.short_description ?? "",
        about_the_game: data.about_the_game ?? "",
        genres: data.genres?.map(g => g.description) ?? [],
        categories: data.categories?.map(c => c.description) ?? []
      };
    }

    return null;
  } catch (err) {
    console.error("fetchGameInfo エラー:", err);
    return null;
  }
}

/* ----------------------------------------
📌 Steam 新作100件更新（RSS版）
---------------------------------------- */
app.get("/api/update-new-releases", async (req, res) => {
  try {
    const RSS_URL = "https://store.steampowered.com/feeds/newreleases.xml";

    // RSS XML を取得
    const rssRes = await fetch(RSS_URL);
    const xmlText = await rssRes.text();
    console.log("🔍 XML raw text length:", xmlText.length);
    console.log("🔍 XML raw preview:", xmlText.substring(0, 200));

    // XML → JS オブジェクト
    const rss = await parseStringPromise(xmlText);
    const items = rss.rss.channel[0].item || [];
    console.log("🔍 item count:", items.length);

    // description から AppID を抽出
    const appIDs = items.map(item => {
      const desc = item.description[0]; // HTML文字列
      const match = desc.match(/store\.steampowered\.com\/app\/(\d+)/);
      return match ? Number(match[1]) : null;
    }).filter(Boolean);

    console.log("📌 RSS appIDs count:", appIDs.length);

    if (!appIDs.length) {
      return res.status(500).json({ error: "AppID が抽出できませんでした" });
    }

    // まとめて詳細を取得（fetchGamesInBatches は既存関数）
    const detailed = await fetchGamesInBatches(appIDs, 10);

    // release_date の新しい順に並べる
    detailed.sort((a, b) => new Date(b.release_date) - new Date(a.release_date));

    // 新作100件
    const topGames = detailed.slice(0, 100);

    // DB にバッチ挿入
    const batchSize = 50;
    const results = [];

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
      results.push(...batch);
    }

    res.json({ message: "新作100件を更新しました（RSS版）", results });

  } catch (err) {
    console.error("新作更新エラー:", err);
    res.status(500).json({ error: "新作更新に失敗しました" });
  }
});

// 並列取得（concurrency 制御）
async function fetchGamesInBatches(appIDs, concurrency = 10) {
  const results = [];
  for (let i = 0; i < appIDs.length; i += concurrency) {
    const batch = appIDs.slice(i, i + concurrency);

    console.log("🔹 Fetch batch:", batch);

    const batchResults = await Promise.all(batch.map(id => fetchGameInfo(id)));

    console.log("🔸 Batch result:", batchResults);

    // 正常データだけ残す
    results.push(...batchResults.filter(g => g && g.release_date));
  }

  const now = new Date();
  const recentGames = results.filter(g => {
  if (!g.release_date) return false;
  const releaseDate = new Date(g.release_date);
  const daysDiff = (now - releaseDate) / (1000 * 60 * 60 * 24);
  return daysDiff <= 90; // 過去90日以内
});

recentGames.sort((a, b) => new Date(b.release_date) - new Date(a.release_date));

return recentGames.slice(0, 100);
}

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

/* --------------------------------
🚀 サーバ起動
-------------------------------- */
app.listen(PORT, () => console.log(`🚀 http://localhost:${PORT} 起動中`));
