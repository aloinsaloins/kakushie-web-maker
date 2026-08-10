# Task

公開元サイト `https://kakushie-maker.netlify.app/` の隠しレイヤー、背景除去、タップ前/後プレビューの挙動を、自作テスト画像だけで再調査する。ダウンロード、外部リンク、外部投稿は行わない。

# Critical Points

- [x] CP1: 公開元の画像入力構造を確認し、ベース画像と隠しレイヤーが別入力か、単一画像入力かを証跡化する。
- [x] CP2: 公開元に背景除去専用操作があるか、全入力・ボタン・見出しを確認して証跡化する。
- [x] CP3: 自作パターン画像の読込直後に、隠した画像が編集キャンバス、タップ前、タップ後のどこでどう表示されるか確認する。
- [x] CP4: 「タップ前に見せる」ブラシを適用し、タップ前には塗った領域だけが現れ、タップ後は全体像を維持しつつ塗布領域の不透明度・明るさも変わるか確認する。

# Evidence

- CP1: `final_runs/run_1/screenshots/final_execution_1_single_hidden_image_input.png` とログ step 1。ファイル入力は1つ、見出しは「隠し画像を読み込む」。
- CP2: ログ step 2。全ボタンを列挙し、`背景除去|背景を除去|切り抜き` の公開UI一致件数は0。
- CP3: `final_runs/run_1/screenshots/final_execution_3_initial_before_after_previews.png` とログ step 3。自作画像読込直後、タップ前3点は白 `[255,255,255,255]`、タップ後3点は自作画像色。編集キャンバスには画像が表示される。
- CP4: `final_runs/run_1/screenshots/final_execution_4_show_brush_changes_before_only.png` とログ step 4。タップ前には横帯だけが現れ、タップ後は全体像を維持しつつ同帯が明るくなる。前後両キャンバスのハッシュ変化と中央3点の一致色を記録。

# Runtime note

Webwright既定のFirefoxはページ生成時の `_page` 内部エラーが継続したため、失敗を step 0 に記録し、既存ローカルChromiumへフォールバックした。viewportは1280×1800、`full_page`は未使用。
