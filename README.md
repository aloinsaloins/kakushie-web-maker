# かくし絵工房

画像を端末外へ送信せず、ベース画像と隠しレイヤーをブラウザ上で合成・プレビュー・書き出しする実験的なWebアプリです。

## 起動

```sh
npm install
npm run dev
```

## 検証

```sh
npm run build
npm test
npm run test:e2e
```

## MVPの範囲

- 2枚のローカル画像または権利上安全な組み込みサンプルをCanvasで合成
- 隠しレイヤーの位置、サイズ、回転、透明度、表示強度を調整
- 押している間だけ隠しレイヤーを表示するブラウザ内プレビュー
- ライト、ダーク、市松背景で確認
- 隠しレイヤーを含む完成PNGをダウンロード
- `@imgly/background-removal` + ONNX Runtime Webで被写体をブラウザ内切り抜き
- 元写真 → 翼 → 切り抜いた被写体の順に合成し、翼を被写体の背後へ配置

AI切り抜きは量子化ONNXモデルをCPU/WASMで実行します。画像データは外部へ送信しませんが、初回のみ実行用モデルとWASMをIMG.LYの配信元から取得し、ブラウザへキャッシュします。

このMVPの長押し表示はアプリ内プレビューです。Xはクライアント、テーマ、圧縮処理が変更されるため、投稿後に同じ効果が起きることは保証しません。

## ライセンス上の注意

`@imgly/background-removal` はAGPLで提供されています。公開・配布前に、プロジェクト全体への適用条件または商用ライセンスの要否を確認してください。詳細は [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md) を参照してください。

詳しい実装方針と検証範囲は [`docs/implementation-plan.md`](docs/implementation-plan.md) を参照してください。

