/* --------------------------------
🚀 server.js 
-------------------------------- */
import express from "express";
import fetch from "node-fetch";
import pool from "./db.js";
import cors from "cors";
import bcrypt from "bcrypt";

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
  dateStr = dateStr.trim();
  if (dateStr.toLowerCase() === "coming soon") return null;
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

/* --------------------------------
🎯 Steam API からゲーム情報取得・保存（統合版）
-------------------------------- */
async function saveGame(appid) {
  try {
    // Steam API から詳細情報を取得
    const url = `https://store.steampowered.com/api/appdetails?appids=${appid}&cc=jp&l=japanese`;
    const response = await fetch(url);
    const data = await response.json();
    const info = data[appid]?.data;
    if (!info) return null;

    const name = info.name;
    const release_date_raw = info.release_date?.date || null;
    const release_date = parseJapaneseDate(release_date_raw);
    if (!release_date) return null; // リリース日が不明なら登録しない

    const is_free = info.is_free || false;
    const price_formatted = info.price_overview?.final_formatted || null;
    const header_image = info.header_image || null;
    const short_description = info.short_description || null;
    const about_the_game = info.about_the_game || null;
    const genres = info.genres?.map(g => g.description) || [];
    const categories = info.categories?.map(c => c.description) || [];

    // DB に登録
    const sql = `
      INSERT INTO games
      (appid, name, release_date, is_free, price_formatted, header_image,
       short_description, about_the_game, genres, categories)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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
    await pool.query(sql, [
      appid, name, release_date, is_free, price_formatted,
      header_image, short_description, about_the_game,
      JSON.stringify(genres), JSON.stringify(categories)
    ]);

    return { appid, name, release_date }; // 登録した情報を返す
  } catch (err) {
    console.error(`❌ AppID ${appid} 登録失敗:`, err);
    return null;
  }
}

/* --------------------------------
📌 新作更新API（バッチ対応）
-------------------------------- */
app.get("/api/update-new-releases", async (req, res) => {
  try {
    const results = [];
    const sortedAppIDs = [2799860, 2947440]; // テスト用

    const batchSize = 50;
    const maxBatches = 2;

    for (let i = 0; i < sortedAppIDs.length && (i / batchSize) < maxBatches; i += batchSize) {
      const batch = sortedAppIDs.slice(i, i + batchSize);
      const gamesData = await Promise.all(batch.map(appid => fetchGameInfo(appid)));

      const insertValues = [];
      for (const g of gamesData) {
        if (!g || !g.release_date) continue;

        insertValues.push([
          g.appid, g.name, g.release_date, g.is_free, g.price_formatted,
          g.header_image, g.short_description, g.about_the_game,
          JSON.stringify(g.genres), JSON.stringify(g.categories)
        ]);

        results.push({ appid: g.appid, name: g.name, release_date: g.release_date });
      }

      if (insertValues.length > 0) {
        const placeholders = insertValues.map(() => "(?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").join(",");
        const flatValues = insertValues.flat();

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
        await pool.query(sql, flatValues);
      }
    }

    res.json({ message: "テスト完了", results });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "テスト更新失敗" });
  }
});

  


/* --------------------------------
🎮 ゲーム一覧 API
-------------------------------- */
app.get("/api/games", async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 50;
    const offset = (page - 1) * limit;
    const filter = req.query.filter || "all"; // all / past / today / upcoming
    const order = req.query.order === "asc" ? "ASC" : "DESC";

    const today = new Date().toISOString().split("T")[0];
    let whereClause = "";
    if (filter === "past") whereClause = `WHERE release_date < '${today}'`;
    else if (filter === "today") whereClause = `WHERE release_date = '${today}'`;
    else if (filter === "upcoming") whereClause = `WHERE release_date > '${today}'`;

    const [rows] = await pool.query(`
      SELECT * FROM games
      ${whereClause}
      ORDER BY release_date ${order}
      LIMIT ? OFFSET ?;
    `, [limit, offset]);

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

/* --------------------------------
💛 お気に入り関連API
-------------------------------- */
app.post("/favorites", async (req, res) => {
  const { appid, userId } = req.body;
  if (!appid || !userId) return res.status(400).json({ error: "appid と userId が必要です" });

  try {
    await pool.query(
      "INSERT INTO favorites (user_id, appid) VALUES (?, ?) ON DUPLICATE KEY UPDATE added_at = added_at",
      [userId, appid]
    );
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
app.delete("/favorites/:appid", async (req, res) => {
  const { appid } = req.params;
  const userId = req.query.userId;
  if (!userId) return res.status(400).json({ error: "userId が必要です" });

  try {
    await pool.query("DELETE FROM favorites WHERE user_id = ? AND appid = ?", [userId, appid]);
    res.json({ message: "お気に入りを解除しました" });
  } catch (err) {
    console.error("お気に入り削除エラー:", err);
    res.status(500).json({ error: "削除に失敗しました" });
  }
});


// 🔹 新規登録
app.post("/api/signup", async (req, res) => {
  const { username, password } = req.body;

  if (!username || !password)
    return res.status(400).json({ message: "ユーザー名とパスワードは必須です" });

  try {
    const [existing] = await pool.query(
      "SELECT * FROM users WHERE username = ?",
      [username]
    );

    if (existing.length > 0)
      return res.status(409).json({ message: "そのユーザー名は既に使われています" });

    const hashedPassword = await bcrypt.hash(password, 10);
    await pool.query("INSERT INTO users (username, password_hash) VALUES (?, ?)", [
      username,
      hashedPassword,
    ]);

    res.json({ message: "登録成功！ログインしてください" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "サーバーエラーが発生しました" });
  }
});

// 🔹 ログイン
app.post("/api/login", async (req, res) => {
  const { username, password } = req.body;

  if (!username || !password)
    return res.status(400).json({ message: "ユーザー名とパスワードは必須です" });

  try {
    const [rows] = await pool.query("SELECT * FROM users WHERE username = ?", [username]);
    if (rows.length === 0) return res.status(401).json({ message: "ユーザー名またはパスワードが違います" });

    const storedPassword = rows[0].password_hash;
    if (!storedPassword) return res.status(401).json({ message: "ユーザー名またはパスワードが違います" });

    const isMatch = await bcrypt.compare(password, storedPassword);
    if (!isMatch) return res.status(401).json({ message: "ユーザー名またはパスワードが違います" });

    // ✅ ログイン成功時にユーザーIDも返す
    res.json({ message: "ログイン成功", username, userId: rows[0].id });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "サーバーエラーが発生しました" });
  }
});



/* --------------------------------
🚀 テスト登録用API
-------------------------------- */
app.get("/api/init", async (req, res) => {
  const appids = [2799860, 2947440];
  const results = [];
  for (const id of appids) {
    const r = await saveGame(appid);  // saveGame を使う
    if (r) results.push(r);
  }
  res.json({ message: "登録完了", results });
});


/* --------------------------------
🚀 サーバ起動
-------------------------------- */
app.listen(PORT, () => console.log(`🚀 http://localhost:${PORT} 起動中`));
