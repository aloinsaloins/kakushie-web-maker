# Critical Points

- [x] CP1: `onnx-hidden-rabbit.png` を読み込み、ONNX切り抜き後の通常プレビューで猫の色が残る。証跡: `final_runs/run_1/screenshots/final_execution_1_colored_subject_preview.png`、ログ step 1（中央画素 `[214,136,53,255]`）。
- [x] CP2: 同じ状態から保存したPNG8に、透明・白だけでなく被写体の有色パレット画素が残る。証跡: `final_runs/run_1/screenshots/final_execution_2_fixed_png_white_black.png`、ログ step 2（有色178,052画素、56色）。
- [x] CP3: 保存PNG8が indexed PNG（color type 3）で `PLTE` と `tRNS` を持つ。証跡: ログ step 3。
- [x] CP4: 修正後のユニットテストとビルドが成功する。証跡: ログ step 4（18テスト成功、build成功）。
