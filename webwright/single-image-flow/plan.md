# Critical Points

- [x] CP1: 画像入力が完成画像1つだけで、隠しレイヤー入力が存在しない。
  - 証跡: `final_execution_2_subject_only_before_hold.png`、ログ step 1
- [x] CP2: サンプル読込直後はONNX前景（猫）だけが表示される。
  - 証跡: `final_execution_2_subject_only_before_hold.png`、ログ step 2
- [x] CP3: 長押し中は背景を含む元画像全体が表示され、離すと前景へ戻る。
  - 証跡: `final_execution_3_complete_image_while_held.png`、ログ step 3（緑画素 0→304599→0）
- [x] CP4: X向け白／黒プレビューが背景領域の透明化で変化する。
  - 証跡: `final_execution_4_single_image_x_previews.png`、ログ step 4（透明画素 555036）
- [x] CP5: 外部送信せず証跡を保存する。
  - 証跡: ログ最終行。ダウンロード、投稿、外部送信は未実行。
