# RegionGrid 導入ガイド

このガイドは、RegionGridを自分のWebページやアプリケーションで使う方向けです。ブラウザーで使うだけなら、Node.js・Python・ビルド作業は不要です。

## 1. 導入用ZIPをダウンロードする

GitHubで [導入用ZIP（regiongrid-1.0.0.zip）](../downloads/regiongrid-1.0.0.zip) を開き、**Download raw file**（ダウンロードボタン）で保存してください。リポジトリ全体のダウンロードは不要です。

ZIPを展開すると、次の4ファイルを含む `regiongrid/` フォルダーができます。

| ファイル | 用途 |
| --- | --- |
| `regiongrid.js` | 通常のscriptタグ用。CommonJSにも対応 |
| `regiongrid.mjs` | ES Modules用。通常版の代わりに使用 |
| `regiongrid.css` | グリッドの配置・選択表示などの基本スタイル |
| `LICENSE` | 利用・再配布条件。フォルダーに残してください |

展開した `regiongrid/` フォルダーを、ご自身のプロジェクトの `vendor/` にコピーします。通常版は `regiongrid.js`、ES Modules版は `regiongrid.mjs` のどちらか1つだけを読み込みます。画像を使う場合は、ご自身の画像も用意してください。

導入用ZIPにはデモ、ガイド、開発用ソース、ビルドスクリプト、テストは含まれていません。デモも試す場合は、別途リポジトリの **Code → Download ZIP** で全体を取得し、ルートの `index.html` を開いてください。

> 利用・再配布の条件は [LICENSE](../LICENSE) に記載されています。未改変版を再配布する場合は、既存の著作権表示とライセンス全文を保持してください。改変版の第三者への再配布は禁止されています。

## 2. scriptタグで組み込む

次の構成でファイルを配置します。

```text
my-page/
├── index.html
└── vendor/
    └── regiongrid/
        ├── regiongrid.js
        ├── regiongrid.mjs
        ├── regiongrid.css
        └── LICENSE
```

`index.html` に次の内容を保存して、ブラウザーで開きます。

```html
<!doctype html>
<html lang="ja">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>RegionGrid 動作確認</title>
  <link rel="stylesheet" href="./vendor/regiongrid/regiongrid.css">
</head>
<body>
  <div id="surface" style="height: 240px">
    <h1>選択したいコンテンツ</h1>
    <p>この領域の上に4行×6列のグリッドを重ねます。</p>
  </div>
  <p id="selected" role="status">セルを選択してください。</p>
  <script src="./vendor/regiongrid/regiongrid.js"></script>
  <script>
    const grid = new RegionGrid('#surface', {
      rows: 4,
      cols: 6,
      border: { width: 1, color: '#147968' },
      selectionColor: 'rgba(240, 91, 64, .35)'
    });
    grid.host.addEventListener('regiongrid:select', event => {
      const { row, col } = event.detail;
      document.querySelector('#selected').textContent = `行: ${row}、列: ${col}`;
    });
  </script>
</body>
</html>
```

枠線が4行×6列で表示され、クリックしたセルに色が付き、選択した行・列が表示されれば導入完了です。行・列は **0始まり** です。ドラッグで範囲を選択でき、Tabでグリッドに入り、矢印キーで移動できます。

既存のページでは、CSSをhead内で読み込み、初期化コードを対象要素とJavaScript本体の読み込み後に置いてください。JavaScriptを外部ファイルにする場合は、本体と初期化ファイルの両方に `defer` を付け、本体を先に指定する方法も使えます。

## 3. 画像の上にグリッドを重ねる

画像そのものではなく、画像を含むコンテナーを指定します。

```html
<div id="picture" style="max-width: 600px">
  <img src="photo.jpg" alt="選択対象の画像" style="display: block; width: 100%; height: auto">
</div>
<script>
  const pictureGrid = new RegionGrid('#picture', {
    rows: 8,
    cols: 10,
    border: { width: 1, color: '#147968' },
    selectionColor: 'rgba(255, 0, 0, .3)'
  });
</script>
```

この例も、先に `regiongrid.css` と `regiongrid.js` を読み込みます。既存のHTMLや画像がある場合は自動で重ね表示になります。画像の表示サイズが変わるとグリッドも追従します。画像の読み込み前には高さがない場合があるため、読み込み完了後に表示を確認してください。

重ねたグリッドがポインター操作を受け取ります。コンテナー内のリンク・ボタンなどへのクリックもセル選択として扱われます。

## 4. 空のコンテナーにデータを表示する

```html
<div id="data"></div>
<script>
  const dataGrid = new RegionGrid('#data', {
    data: [['商品', '個数'], ['りんご', 12]],
    cellHeight: 48,
    border: { width: 1, color: '#ccc' },
    selectionColor: 'rgba(0, 120, 255, .2)'
  });
  dataGrid.set(1, 1, 15);
  console.log(dataGrid.get(1, 1)); // 15
</script>
```

既存の子要素があるコンテナーにデータ用グリッドを追加する場合は、`overlay: false` を指定します。グリッドは既存の子要素の後ろに追加されます。

## 5. ES Modulesで組み込む

コピーした `vendor/regiongrid/` 内の `regiongrid.mjs` と `regiongrid.css` を読み込み、HTTPサーバー経由でページを開きます。

```html
<link rel="stylesheet" href="./vendor/regiongrid/regiongrid.css">
<div id="surface" style="height: 240px"></div>
<script type="module">
  import RegionGrid from './vendor/regiongrid/regiongrid.mjs';
  // 名前付きimport: import { RegionGrid } from './vendor/regiongrid/regiongrid.mjs';
  const grid = new RegionGrid('#surface', {
    rows: 4,
    cols: 6,
    height: '100%',
    border: { width: 1, color: '#147968' },
    selectionColor: 'rgba(240, 91, 64, .35)'
  });
</script>
```

ローカルでHTTPサーバーを用意する例として、Pythonがある場合はHTMLのあるフォルダーで次を実行します。

```sh
python -m http.server 8000 --bind 127.0.0.1
```

`http://127.0.0.1:8000/` を開きます。終了するにはターミナルでCtrl＋Cを押します。通常のscriptタグ版はローカルファイルを直接開いても利用できます。

## 6. バンドラー・CommonJSのプロジェクトから使う

既存プロジェクト内にファイルをコピーし、バンドラーから相対パスで読み込めます。

```javascript
import RegionGrid from './vendor/regiongrid/regiongrid.mjs';
import './vendor/regiongrid/regiongrid.css'; // CSSのimportに対応したバンドラーの場合
```

CSSのimportに対応しない環境では、HTMLのlinkタグでCSSを読み込みます。導入用ZIPにはpackage.jsonを含めていないため、展開フォルダーへの `npm install` は行わず、上記の相対パスで読み込みます。

CommonJS形式では次のようにクラスを取得します。

```javascript
const RegionGrid = require('./vendor/regiongrid/regiongrid.js');
```

インスタンスの作成にはブラウザーのDOMが必要です。SSRを利用するフレームワークでは、対象要素をDOMに追加した後のクライアント処理で `new RegionGrid(...)` を実行し、画面の破棄時に `grid.destroy()` を呼んでください。この手順はnpmレジストリでの公開を前提にしていません。

## 導入後の便利な操作

導入後は、次のように操作や表示を調整できます。

```javascript
grid.setCellLabel(0, 0, '受付');
grid.setSelectionStyle({ outlineColor: '#e35d35', outlineWidth: 2, dimColor: 'rgba(0,0,0,.2)' });
grid.selectRange(0, 0, 1, 1);
console.log(grid.getSelectedRect({ unit: 'ratio' }));
grid.setInteractionEnabled(false); // 元のHTMLのリンク・ボタンを操作できる状態へ
grid.setInteractionEnabled(true);  // グリッド操作を再開
```

高さ・隙間・領域名は `grid.setOptions({ height: 300, gap: 4, label: 'フロア' })` で変更できます。重ね表示では親の高さを使用するため、親要素の高さを変更してください。各APIの詳しい条件は [詳細リファレンス](api.md) を参照してください。

## よくある問題

| 症状 | 確認すること |
| --- | --- |
| `RegionGrid is not defined` | `regiongrid.js` のパスと読み込み順を確認します。ES Modulesではimportした変数を使います |
| 対象要素が見つからない | セレクターとDOMの読み込みタイミングを確認します。対象はdiv・sectionなどのコンテナーにします |
| グリッドや選択色が見えない | CSSのパスを確認します。枠線・選択色は標準では付かないため、`border`・`selectionColor` を指定します |
| 重ねたグリッドの高さがない | 親に表示上の高さが必要です。画像・通常フローの子要素・明示的なheightなどを用意します |
| 空のコンテナーで親の高さに合わない | 親に高さを設定し、グリッドに `height: '100%'` を指定します |
| ES Modulesの読み込みがCORSエラーになる | `file://` で開かずHTTPサーバーを使用します |
| 本番サーバーで `.mjs` の読み込みに失敗する | パスと、JavaScript用のContent-Typeで配信されていることを確認します |
| 行・列が1つずれる | 行・列は0始まり、APIの引数は「行、列」の順です |

ブラウザーは現行のChrome・Edge・Firefox・Safariを対象としています。自動テストはChrome / Edgeで実行します。

次に [詳細リファレンス](api.md)、[関数ガイド](../guide.html)、[操作デモ](../guide-demos.html) を参照してください。ライブラリ本体の開発・テスト・配布ZIP作成は [開発・配布手順](development.md) に記載しています。
