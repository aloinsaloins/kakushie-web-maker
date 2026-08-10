# Critical Points

- [x] CP1: 自作ベース画像と緑背景付き自作隠しレイヤーのファイル名が選択済み表示になる。
- [x] CP2: 1回のAI操作でベース→隠しレイヤーの2段階処理が完了し、素材が消失しない。
- [x] CP3: 通常時は隠しレイヤーが隠れ、長押し中だけ処理済み隠しレイヤーが見える。
- [x] CP4: 白／黒のX向け比較プレビューに表示差と透明画素がある。
- [x] CP5: PNG8を保存でき、実バイトがcolor type 3かつPLTE/tRNSを持つ。
- [x] CP6: 外部アップロード・X投稿を行わず、証跡を保存する。

# Evidence

- CP1: `final_execution_1_both_files_selected.png`、ログstep 1。
- CP2: ログstep 2。成功メッセージで2枚の背景除去・合成完了を確認。
- CP3: `final_execution_3_hold_reveals_hidden_layer.png`、紫画素 `0 → 533`。
- CP4: `final_execution_4_white_black_x_previews.png`、透明305/262,144画素。
- CP5: ログstep 5。color type 3、`IHDR/PLTE/tRNS/IDAT/IEND`。
- CP6: FINAL_RESPONSEログ。外部送信なし。

## Front-inspection regression

`final_runs/run_2/` で猫と完全に重なる透過の紫星を使用。長押し前後の紫画素は `0 → 160,117 → 0` となり、確認中だけ隠しレイヤーが猫の前面へ表示されることを証跡化した。保存時の背面レイヤー順はUnitテストで維持を確認。
