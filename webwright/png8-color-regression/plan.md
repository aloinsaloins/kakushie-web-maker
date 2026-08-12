# Critical Points

- [x] CP1: 狐とフクロウの実画像を読み込み、ONNX切り抜きまで完了する。証跡: ログ step 1、`final_execution_1_onnx_cutout_ready.png`。
- [x] CP2: 保存画像が indexed PNG8（color type 3）かつ2値透過である。証跡: ログ step 2。
- [x] CP3: 前景以外の上部背景に、白以外の有彩色画素が十分に残る。証跡: ログ step 3（450,692画素）。
- [x] CP4: 上部背景の透明／不透明比率が参考画像と同じ50%の規則配置になる。証跡: ログ step 4（0.5000）。
- [x] CP5: 同一PNG8を白／黒背景へ重ねても、どちらも背景の色相が確認できる。証跡: Codexブラウザ比較ページ、`final_execution_5_colored_white_black.png`。
