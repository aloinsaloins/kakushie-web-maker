# Critical Points

- [x] CP1: サンプル読み込み後、保存操作が「X向けPNG8」と明示され、有効になる。証拠: `final_runs/run_1/screenshots/final_execution_1_x_png8_save_ready.png`、ログ step 1。
- [x] CP2: 保存ファイル名が `kakushie-x-png8-YYYY-MM-DD.png` になる。証拠: ログ step 2、保存ファイル。
- [x] CP3: 保存PNGが indexed palette（color type 3）で `PLTE` と `tRNS` を含む。証拠: ログ step 3（透明59,044画素、不透明1,380,956画素）。
- [x] CP4: 保存PNGを白背景と黒背景へ重ねると、隠し領域の見え方が変わる。証拠: `final_runs/run_1/screenshots/final_execution_2_white_black_difference.png`、ログ step 4。
