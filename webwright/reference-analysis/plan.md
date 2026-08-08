# Task

`https://kakushie-maker.netlify.app/` の公開 UI だけを観察し、権利上問題のない自作テスト画像のみを使って、公開画面で確認できる導線・注意事項を記録する。外部投稿は行わず、アプリ本体は編集しない。

# Critical Points

- [x] CP1: 公開トップ画面を開き、ユーザーが最初に選べる主要導線と画面上の説明を、スクリーンショットとログで確認する。
- [x] CP2: 自作テスト画像を入力して次画面へ進み、表示される編集導線・注意事項・出力関連操作を、外部投稿せずスクリーンショットとログで確認する。

# Evidence

- CP1: `final_runs/run_1/screenshots/final_execution_1_public_home_and_primary_flow.png`。トップ、STEP 01、STEP 02、STEP 03 の入口が同一画面に可視。`final_runs/run_1/final_script_log.txt` の step 1 にタイトルと全見出しを記録。
- CP2: `final_runs/run_1/screenshots/final_execution_2_self_authored_image_loaded.png` で自作テスト画像名、出力サイズ、ブラシ編集、明度、プレビュー入口を確認。`final_runs/run_1/screenshots/final_execution_3_preview_export_warning.png` でプレビュー、STEP 04、PNG8、PC版 x.com / JPEG化 / 1〜2分の注意を確認。ログの step 2 と step 3 に対応する状態を記録。ダウンロードボタン、外部リンク、投稿操作はクリックしていない。

# Runtime note

Webwright既定のローカルFirefoxは、対応ブラウザ更新後もページ生成時に `Cannot read properties of undefined (reading '_page')` で停止した。失敗は run 1 の step 0 に記録し、証跡取得のみインストール済みローカルChromiumへフォールバックした。viewport は 1280×1800、`full_page` は未使用。
