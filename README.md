# Steam新作情報まとめシステム

## ■ 概要
Steamの新作ゲーム情報を自動取得し、
一覧表示・検索・フィルター機能で効率的にチェックできるWebアプリケーションです。

「新作情報を素早く、見やすく整理する」ことを目的として開発しました。
<img src="screenshots/top.png" alt="トップ画面" width="700">

---

## ■ 制作背景
Steamでは日々多くの新作ゲームがリリースされますが、
公式サイトでは情報が分散しており、一覧性に課題を感じました。

そこで、
- 新作情報を自動取得
- データベースへ保存
- 条件検索・絞り込み表示

ができるシステムを開発しました。

---
## 画面イメージ
<img src="screenshots/top.png" alt="トップ画面" width="700">
<img src="screenshots/search.png" alt="検索フィルタ画面" width="700">
<img src="screenshots/favorite.png" alt="お気に入り画面" width="700">
<img src="screenshots/mordal.png" alt="モーダル画面" width="700">

## ■ 主な機能

### ゲーム検索機能
- タイトル検索
- ジャンルフィルター
- 発売日フィルター
- 除外ジャンル機能

### 新作自動取得機能
- Steam RSS / API から情報取得
- XML解析処理
- 重複データ防止処理

### ログイン機能
- ログイン機能（bcryptによるパスワードハッシュ化）
- データ更新管理

---

## ■ 使用技術

### フロントエンド
- HTML
- CSS
- JavaScript（Vanilla JS）

### バックエンド
- Node.js
- Express

### データベース
- MySQL

### その他
- bcrypt（パスワード暗号化）
- xml2js（XML解析）
- node-fetch（API通信）

---

## ■ システム構成図

[Client]
  ↓
[Express Server]
  ↓
[MySQL Database]

外部API（Steam RSS）と連携

---

## ■ 工夫した点

- server.js を機能ごとに分割し可読性を向上
- 共通処理のモジュール化（common.js）
- SQLインジェクション対策
- 非同期処理（async/await）による可読性向上
- UIを近未来的デザインに調整

---

## ■ 今後の改善点

- ページネーション実装
- レスポンシブ対応強化
- Dockerによる環境構築簡略化

---

## ■ 起動方法

```bash
npm install
node server.js
