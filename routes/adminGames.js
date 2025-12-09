// routes/adminGames.js
import express from "express";
import pool from "../db.js";
import { adminOnly } from "../middlewares/adminOnly.js";

const router = express.Router();

/* --------------------------------------------------
   🔐 管理者用：全ゲーム一覧（非公開含む）
   GET /admin/games
-------------------------------------------------- */
router.get("/", adminOnly, async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT id, name, price, genre, is_hidden
      FROM games
      ORDER BY id ASC
    `);

    res.json(rows);
  } catch (err) {
    console.error("DB取得エラー:", err);
    res.status(500).json({ error: "Database error" });
  }
});


/* --------------------------------------------------
   🔧 公開/非公開の切替
   PUT /admin/games/:id/visibility
   
   Body:
   {
     "is_hidden": 1   ← 非公開
     "is_hidden": 0   ← 公開
   }
-------------------------------------------------- */
router.put("/:id/visibility", adminOnly, async (req, res) => {
  const { id } = req.params;
  const { is_hidden } = req.body;

  // 値チェック
  if (is_hidden !== 0 && is_hidden !== 1) {
    return res.status(400).json({ error: "is_hidden must be 0 or 1" });
  }

  try {
    const [result] = await pool.query(
      "UPDATE games SET is_hidden = ? WHERE id = ?",
      [is_hidden, id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: "Game not found" });
    }

    res.json({
      message: "Visibility updated",
      gameId: id,
      hidden: is_hidden,
    });
  } catch (err) {
    console.error("更新エラー:", err);
    res.status(500).json({ error: "Database error" });
  }
});


export default router;
