import mysql from "mysql2/promise";

const pool = mysql.createPool({
  host: "localhost",
  user: "root",
  //password: "",  パスワード設定していなければ空
  database: "steam_games",
});

export default pool;

/* 🧪 ここから下はテスト用コード
async function testConnection() {
  try {
    const connection = await pool.getConnection();
    console.log("✅ MariaDBに接続できました！");
    const [rows] = await connection.query("SELECT NOW() AS now");
    console.log("🕒 現在の時刻:", rows[0].now);
    connection.release();
  } catch (err) {
    console.error("❌ 接続エラー:", err);
  }
}

testConnection();*/