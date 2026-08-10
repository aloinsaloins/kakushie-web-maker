# Critical Points

- [x] CP1: 緑背景付き隠しレイヤーがONNXを使わず自動透過される。
- [x] CP2: AIボタンはベース画像選択時だけ有効で、`isnet_fp16`を使用する。
- [x] CP3: ONNX切り抜き後、長押しで隠し素材全体が被写体の前面確認表示に現れる。
- [x] CP4: 外部アップロードや投稿を行わず証跡を保存する。

# Evidence

- CP1: ログstep 1。緑背景の自動透過完了、ベース未選択時のAIボタン無効を検証。
- CP2: ログstep 2、Unitテストのモデル設定 `isnet_fp16`、成功ステータス。
- CP3: `final_execution_3_fp16_subject_with_chroma_hidden_layer.png`、紫画素28,950。
- CP4: FINAL_RESPONSEログ。外部送信なし。
