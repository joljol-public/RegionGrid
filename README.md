# RegionGrid

任意のHTMLコンテンツにグリッドを重ね、セルや範囲を選択できるJavaScriptライブラリです。画像、カード、表、Canvasの上で使えるほか、空のコンテナーにデータを配置できます。実行時の依存パッケージはありません。

**初めて使う方は [導入ガイド](docs/installation.md) を参照してください。** ファイルの取得から組み込み、動作確認、トラブル対処まで説明しています。

[導入用ZIPをダウンロード](downloads/regiongrid-1.0.0.zip) → 展開した `regiongrid/` をプロジェクトの `vendor/` にコピーしてください。ZIPには `regiongrid.js`・`regiongrid.mjs`・`regiongrid.css`・`LICENSE` だけを含めています。

## できること

- 既存の画像・HTMLへのグリッドの重ね表示
- クリック、ドラッグ、キーボードでのセル・範囲・行・列の選択
- セルの結合、背景色・枠線・選択色の設定
- 二次元配列・レコード・非同期データの配置
- 画像の分割、セル内の画像・プルダウンの表示
- 選択・結合・表示設定の保存と復元
- 操作のON/OFF、選択範囲のpx・割合での座標取得
- 高さ・隙間の変更、選択範囲の外周線・非選択セルの暗転
- セルごとのツールチップ・読み上げ用ラベル

## 最小の組み込み例

導入用ZIPを展開し、`regiongrid/` を `vendor/` にコピーします。

```html
<!doctype html>
<html lang="ja">
<meta charset="utf-8">
<link rel="stylesheet" href="./vendor/regiongrid/regiongrid.css">
<div id="surface" style="height: 240px">ここに既存のHTMLや画像を配置できます。</div>
<script src="./vendor/regiongrid/regiongrid.js"></script>
<script>
  const grid = new RegionGrid('#surface', {
    rows: 4,
    cols: 6,
    border: { width: 1, color: '#147968' },
    selectionColor: 'rgba(240, 91, 64, .35)'
  });
  grid.host.addEventListener('regiongrid:select', event => {
    console.log(event.detail.row, event.detail.col);
  });
</script>
</html>
```

行・列は **0始まり**、APIの引数は「行、列」の順です。ブラウザーでの利用にビルドやNode.jsのインストールは不要です。ES Modules、CommonJS、既存プロジェクトへの導入は [導入ガイド](docs/installation.md) を参照してください。

## デモとドキュメント

取得したフォルダーの [`index.html`](index.html) をブラウザーで開くと、カード、表、Canvas、画像を切り替えて試せます。

| ファイル | 内容 |
| --- | --- |
| [導入ガイド](docs/installation.md) | 取得・組み込み・動作確認・よくある問題 |
| [詳細リファレンス](docs/api.md) | オプション、API、イベント、保存・移行の説明 |
| [関数ガイド](guide.html) | 関数別の引数・戻り値を確認できるHTML |
| [操作デモ](guide-demos.html) | コードを編集しながら試せる操作例 |
| [開発・配布手順](docs/development.md) | ソース構成、ビルド、テスト、ZIP作成 |

HTMLガイドは取得後にブラウザーで開いてください。GitHub上ではMarkdownの導入ガイド・詳細リファレンスを読めます。

## 開発する場合

Node.js 22以上とChromeまたはEdgeを使用します。依存パッケージのインストールは不要です。

```sh
npm run build
npm run check
npm test
```

`src/regiongrid.js` を本体の編集元とし、ルートの `regiongrid.js` / `regiongrid.mjs`、関数ガイド、操作デモを生成します。生成済みファイルも管理するため、ダウンロード直後からデモと組み込みに使えます。`npm run package` で、導入専用ZIPとSHA-256を `downloads/`、開発用ソースも含むZIPとSHA-256を `dist/` に作成します（Python 3.9以上が必要）。

GitHub ActionsではWindows・LinuxとNode.js 22・24で、生成物の同期、実ブラウザーテスト、配布物の再検証を行います。

## ライセンス

すべてのコード・スタイル・画像・デモ・テスト・スクリプト・文書に [RegionGridライセンス](LICENSE) が適用されます。無償での使用・複製・改変が可能ですが、**改変版の第三者への再配布は禁止**されています。未改変版の再配布には既存の著作権表示の保持とライセンス全文の添付が必要です。詳細はLICENSEを確認してください。
