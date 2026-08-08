# Critical Points

- [x] CP1: 生成した猫画像と透過翼レイヤーを実ファイル入力し、両方が編集状態になる。証跡: `final_runs/run_1/screenshots/final_execution_1_generated_files_loaded.png`、ログ step 1。
- [x] CP2: 猫画像に対する実ONNX背景除去が進捗100%で完了する。証跡: `final_runs/run_1/screenshots/final_execution_2_onnx_cutout_complete.png`、ログ step 2 (`progress=100`, `canvas=1254x1254`)。
- [x] CP3: 長押し表示で、翼と光輪が切り抜いた猫の背後へ自然に合成される。証跡: `final_runs/run_1/screenshots/final_execution_3_cat_with_hidden_wings.png`、ログ step 3。
- [x] CP4: 合成結果をPNGとしてダウンロードでき、画像サイズとファイル容量が妥当である。証跡: `final_runs/run_1/screenshots/final_execution_4_png_saved.png`、`final_runs/run_1/downloads/generated-cat-with-wings.png`、ログ step 4（1254×1254、2,912,344 bytes）。
