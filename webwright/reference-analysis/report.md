# 公開 UI 観察レポート

対象: `https://kakushie-maker.netlify.app/`

観察日: 2026-08-08（公開画面のみ）

## 確認できた導線

画面は次の4段階で構成されている。

1. **画像を選ぶ** — ドラッグ＆ドロップ、またはクリックして画像を選択する。画面上の対応表記は JPEG / PNG / WebP、40MBまで。
2. **隠し方を調整** — 出力サイズを選び、キャンバス上で「タップ前に見せる」「タップ前に隠す」をブラシ編集する。全面リセットと1つ前に戻す操作がある。自動線画、明度ブースト、マスク濃度も調整できる。出力サイズは自動（推奨）のほか、1:1、2:3、4:5、9:16、16:9、3:2が公開UIに表示される。
3. **プレビュー確認** — タップ前（TL近似）とタップ後（拡大・黒背景）を並べて確認し、タップ前側は白TL / 黒TLを切り替えられる。
4. **書き出し** — PNG8（推奨）またはRGBA（実験用）を選び、「PNGでダウンロード」する。

自作の1×1 PNGをメモリ内で生成して読み込ませると、ファイル名 `webwright-self-authored-test.png` が表示され、編集キャンバスとプレビューが有効になった。ダウンロード操作は実行していない。

## 公開画面上の注意事項

- プレビューは近似で、最終的な見え方はX実機で確認するよう案内される。
- 投稿はPCのWebブラウザ（x.com）から行うよう明記される。
- スマホアプリから投稿すると画像がJPEGへ変換され、仕掛けが消えると説明される。
- 投稿後、スマホ表示への反映に1〜2分かかる場合がある。
- PNG出力は透明を含むPNGとして書き出す旨が表示される。

## 操作上の安全範囲

この観察では、公開トップの表示と自作PNGのローカル入力だけを行った。PNGダウンロード、x.comリンク、作者リンク、教材リンクはクリックせず、外部投稿は行っていない。

## 証跡

- CP1: `final_runs/run_1/screenshots/final_execution_1_public_home_and_primary_flow.png`
- CP2（画像入力・編集導線）: `final_runs/run_1/screenshots/final_execution_2_self_authored_image_loaded.png`
- CP2（プレビュー・書き出し注意）: `final_runs/run_1/screenshots/final_execution_3_preview_export_warning.png`
- 操作ログ: `final_runs/run_1/final_script_log.txt`

## 実行環境の注記

Webwright既定のFirefoxは、Python Playwright 1.60 + Firefox 1522、およびNode Playwright 1.62 + Firefox 1538の双方で、ページ生成時に `_page` 内部エラーとなった。最終スクリプトはFirefoxを先に試し、その失敗をログへ残してから、インストール済みローカルChromiumで証跡を取得する。サイト自体はChromiumで正常に表示された。
