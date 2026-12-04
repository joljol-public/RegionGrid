# RegionGrid 1.0.0 詳細リファレンス

初めての組み込みは [導入ガイド](installation.md)、ソースの編集や配布物作成は [開発・配布手順](development.md) を参照してください。以下のコード例は、アプリケーションのHTMLから見た相対パスを使用しています。

表示領域のある任意のHTMLコンテンツを行と列に分割するJavaScriptライブラリです。カード、表、Canvas、画像などの既存要素にグリッドを重ねて、セルや範囲を選択できます。空の親領域にもセルを作成してデータを配置できます。依存パッケージなし。

RegionGridのコード、スタイルシート、画像、デモ、テスト、スクリプト、文書には、すべて [RegionGridライセンス](../LICENSE) が適用されます。RegionGridは自由に改変できます。未改変版は、既存の著作権表示を保持し、ライセンス文書を添付すれば再配布できます。改変版の再配布は禁止です。

## 配布ファイルと開き方

| ファイル | 内容 |
| --- | --- |
| `regiongrid.js` | scriptタグ / CommonJS用の本体 |
| `regiongrid.mjs` | ES Modules用の本体（名前付き・default export） |
| `regiongrid.css` | 基本配置・枠線・選択色用CSS |
| [`index.html`](../index.html) / `demo.js` | カード、表、Canvasグラフ、画像を切り替えて、領域分割やセル選択を試せるメインデモ |
| [`guide.html`](../guide.html) | 関数別の引数・戻り値・イベントを調べる関数ガイド |
| [`guide-demos.html`](../guide-demos.html) / `guide-demos.js` | 在庫更新や予定表の結合などを操作し、コードも編集できるデモページ |
| `assets/coast.svg` | サンプル画像 |
| `LICENSE` | RegionGridの利用条件 |
| `tests/` | 単独実行できるブラウザーテスト |

通常の組み込みでは **regiongrid.js と regiongrid.css の2ファイル**をコピーしてください。JSは用途に応じて通常版かES Modules版のどちらか1つを読み込みます。

## HTMLコンテンツの表面をグリッドにする

```html
<link rel="stylesheet" href="regiongrid.css">
<div id="surface">
  <article>
    <h2>発送状況</h2>
    <p>今月の出荷は125件です。</p>
  </article>
</div>
<script src="regiongrid.js"></script>
<script>
  const grid = new RegionGrid('#surface', {
    rows: 4, cols: 6,
    border: { width: 1, color: '#147968' },
    selectionColor: 'rgba(240,91,64,.35)'
  });
</script>
```

親要素に既存の画像・HTMLなどがあれば、その上に透明なグリッドを自動で重ねます。画像専用APIは不要です。中身は元のDOMのまま保持し、グリッドのセル値は初期状態でnullです。親の大きさの変更に自動で追従し、行列数はresizeで変更できます。結合・範囲選択・枠線・背景色も通常どおり使用できます。

overlay: trueで重ね表示を明示し、overlay: falseで既存コンテンツの後ろに通常のデータグリッドを追加します。重ね表示ではheightより親の高さを優先します。親に高さを与える通常フローのコンテンツ、aspect-ratio、または明示的な高さが必要です。透明グリッドがポインター操作を受けるため、下のリンクや入力欄のクリック操作よりセル選択が優先されます。img自体ではなく、それを含むdivなどを初期化対象にしてください。

save / restoreは重ね表示の設定を保存します。元の画像・HTMLはアプリ側で保持してください。destroyは元の子要素を残し、ライブラリが付与した親のposition指定を戻します。splitImageはセル自体に画像断片のデータが必要な場合に引き続き使用できます。

## 最小の使い方

```html
<link rel="stylesheet" href="regiongrid.css">
<div id="picture" style="width: 100%; max-width: 600px; aspect-ratio: 1 / 1;"></div>
<script src="regiongrid.js"></script>
<script>
  const grid = new RegionGrid('#picture', {
    rows: 4, cols: 6, height: '100%',
    selectionColor: 'rgba(255, 0, 0, 0.35)'
  });
  grid.splitImage('assets/coast.svg', { alt: '海辺の風景' });
  grid.host.addEventListener('regiongrid:select', event => {
    const { row, col, value } = event.detail;
    console.log('クリックしたセル:', row, col, value);
  });
</script>
```

行・列は **0始まり**で、APIの順序は常に「行、列」です。標準では隙間・枠線・角丸・背景色・内余白・選択色を付けません。ルートdivの直下に行×列数のセルdivを生成し、空セルの中身は空です。結合で覆われたセルは非表示にします。既存の子要素は残し、末尾に専用ルートを追加します。

対象はdiv・section・article・tdなど、div子要素を表示できるHTMLコンテナーにしてください。img・input・canvas・table自体などは対象外です。

## 初期化オプション

| オプション | 既定値 | 内容 |
| --- | --- | --- |
| rows / cols | 3 / 4 | 正の整数。data指定時は配列の行列数を推定 |
| data | 未指定 | 空でない長方形の二次元配列。rows / colsを併記するなら一致が必要 |
| height | auto | 数値はpx。指定すると高さを均等分割。親の高さを使うなら100% |
| readonlyCells | [] | 初期状態で選択不可にするセルの座標 `{ row, col }` の配列 |
| readonlyRows / readonlyColumns | [] | 初期状態で選択不可にする行番号 / 列番号の配列 |
| cellHeight | 120px | heightがautoの場合のセル最小高さ |
| gap | 0px | セル間の隙間。数値はpx、文字列はCSS値 |
| border | 未指定 | color・width・style・radiusのオブジェクト |
| overlay | 子要素があればtrue | 既存コンテンツに重ねるか。falseで通常のデータ配置 |
| backgroundColor | null | 全セルの背景色。CSS色またはnull |
| selectionColor | 未指定 | 選択セルに重ねるCSS色。既定は透明 |
| interactionEnabled | true | falseでグリッドの操作を停止。重ね表示では背面のHTMLを操作可能 |
| selectionStyle | 未指定 | outlineColor・outlineWidth・dimColor。既定は外周線・暗転とも透明 |
| label | 2D data grid | 支援技術向けの領域名 |
| render | 未指定 | 独自描画関数render(value, { row, col, cell, grid }) |

表モード、行列見出し、表専用スクロール、setModeは含みません。mode・cellWidth・columnHeadersを初期化時に指定するとエラーになります。狭い画面での横スクロールが必要なら親要素に設定してください。

## 画像の分割とセル選択

```javascript
grid.splitImage('photo.jpg', { rows: 8, cols: 10, alt: '写真' });
grid.select(2, 3);                 // 指定セルを選択
console.log(grid.selected);       // { row: 2, col: 3 }
grid.setSelectionColor('rgba(0, 120, 255, 0.4)');
grid.setSelectionColor(null);     // 選択色の明示設定を解除
grid.deselect();                  // 選択を解除
```

splitImageは各セルに画像の該当部分を表示します。全体は1枚の画像につながって見えます。呼び出すたびに全セルを作り直し、隙間・枠線幅・角丸を0にします。標準の描画処理で使用してください。独自renderとの併用はエラーになります。

画像全体は領域の幅と高さに合わせて伸縮します。縦横比を維持する場合は親のaspect-ratioを元画像と一致させ、height: '100%'を指定してください。サンプルで画像ファイルを選ぶと元の縦横比を自動反映します。セルは固定座標で分割され、コンテナー幅の変更にも追従します。

各セルの値は `{ type: 'image-slice', src, alt, row, col, rows, cols }` です。resizeは既存の値を保持するため、画像全体の分割数を変えるときはsplitImageを呼び直してください。色付けは半透明のレイヤーで重ねるため、画像や保存データは変わりません。通常クリックは1セル選択です。ドラッグやShift操作では範囲を選択できます。

Tabで領域に入り、矢印・Home・Endで移動、Enter・Spaceでも選択できます。キーボード操作時はフォーカス枠を表示します。

## 領域の操作・座標・表示の調整

```javascript
grid.setInteractionEnabled(false); // グリッドの操作を停止。背面のHTMLを操作できる
grid.setInteractionEnabled(true);  // 再開。選択状態は保持
console.log(grid.interactionEnabled);

grid.selectRange(0, 0, 1, 1);
const px = grid.getSelectedRect();
const ratio = grid.getSelectedRect({ unit: 'ratio' });
// { left, top, width, height }。未選択ならnull

grid.setOptions({ height: 300, gap: 4, label: 'フロア' });
grid.setSelectionStyle({
  outlineColor: '#e35d35', outlineWidth: 3,
  dimColor: 'rgba(0, 0, 0, .25)'
});
grid.setCellLabel(0, 0, '受付');
console.log(grid.getCellLabel(0, 0)); // '受付'
grid.setCellLabel(0, 0, null);       // 既定の座標ラベルへ戻す
```

操作を無効にするとマウス・タッチ・キーボード操作とセル内の入力を停止します。重ね表示では元のコンテンツをクリックできます。APIからの選択や値の更新は可能です。再開すると設定済みのタッチ操作も再開します。

座標の原点は親要素のborder-boxの左上です。pxは表示上のCSSピクセル、ratioは親の表示幅・高さに対する割合です。画像の自然ピクセル数ではありません。画像が親の表示領域を満たしている場合、割合を画像の自然幅・高さに掛けることで対応領域を求められます。はみ出しやスクロールにより割合が0〜1の外になる場合があります。結合を反映し、選択された表示セル全体を囲む長方形を返します。親のサイズが0の場合、ratioはnullです。

`setOptions` はheight・cellHeight・gap・labelだけを部分更新します。行列数の変更は `resize`、色や枠線は専用メソッドを使用してください。重ね表示の高さを変える場合は、親の高さを変更します。`setSelectionStyle` のoutlineWidthは数値ならpx、0で外周線を非表示にします。outlineColor・dimColorはnullで透明へ戻します。外周線と暗転はCSSで表示し、データや元コンテンツを変更しません。

セルの説明はtitleとaria-labelにテキストとして設定します。結合中は左上のラベルが表示され、隠れた座標のラベルは結合解除後に戻ります。セルラベル、操作の有効状態、選択表示設定は `save` / `restore` で保存・復元できます。新しい設定のない旧スナップショットも復元できます。

## 配列データの配置

```javascript
const grid = new RegionGrid('#data', { rows: 10, cols: 8, height: 400 });
grid.set(0, 0, 'こんにちは');
grid.set(0, 1, { name: 'Alice', score: 90 });
grid.set(0, 2, RegionGrid.image('photo.jpg', { alt: '写真', fit: 'cover' }));

const values = [['名前', '点数'], ['Alice', 90]];
for (let row = 0; row < values.length; row++) {
  for (let col = 0; col < values[row].length; col++) {
    grid.set(row + 1, col + 1, values[row][col]);
  }
}
grid.setRange(values, { row: 1, col: 1 }); // 同じ配置を1回で行う
grid.setRange(values, { row: 9, col: 7, resize: true }); // 足りない範囲だけ拡張
grid.setMany([{ row: 0, col: 0, value: 'タイトル' }]);
grid.fromArray([[1, 2], [3, 4]]); // 行列数も更新
grid.fromItems(['A', 'B', 'C'], { cols: 2 }); // 一次元配列を折り返す
```

null / undefinedは空です。文字列はHTMLとして解釈せず、オブジェクトはJSONテキストとして表示します。DOM要素はクローンして表示します。オブジェクトなどの値自体は参照を保持し、toArrayは行ごとの浅いコピーを返します。取得したオブジェクトを直接変更したらrenderで再描画してください。

## API・バックエンドからの取得

```javascript
// バックエンドは { items: [...] } というJSONを返す例
try {
  await grid.load('/api/products', {
    format: 'items', select: 'items', cols: 4,
    map: item => RegionGrid.image(item.image, { alt: item.name })
  });
} catch (error) {
  if (error.name !== 'AbortError') console.error(error);
}

// DB検索結果のようなレコードをフィールド順に配置
grid.fromRecords([{ id: 1, profile: { name: 'Alice' } }], {
  columns: ['id', 'profile.name']
});

// 既存SDKなど非同期関数にも接続可能。返す値は解析済みのデータにする
await grid.load(async ({ signal }) => {
  const response = await fetch('/api/matrix', { signal });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}, { format: 'matrix', select: 'rows' });
```

loadのsourceはURL・Promise・取得関数・解析済みデータです。formatはmatrix（既定）/ items / records、selectはドット区切りパスまたは変換関数です。items用にcols・map、records用にcolumnsを渡せます。列定義はキー文字列、または `{ key, map }` / `{ value: record => ... }` です。空レコードにはcolumnsを指定してください。空itemsは1行の空セルになります。

URL指定時はHTTPステータスを検証してJSONを読みます。requestにfetchのヘッダー・認証設定などを指定でき、signalにAbortSignalを渡せます。別オリジンのAPIにはバックエンド側のCORS設定が必要です。DBにはバックエンドのAPIを通じてアクセスします。配布サンプルはサーバーなしで動き、実DBやAPIサーバーは含みません。

新しいloadは以前の取得を中止し、古い結果による上書きを防ぎます。cancelLoadで中止した処理はAbortErrorでrejectします。中止後のloadingは非同期で更新されます。SDKがシグナルを無視しても、その古い結果は配置しません。同期のset・clearなどは取得を自動中止しないので、必要なら先にcancelLoadしてください。

## 枠線と独自描画

```javascript
grid.setBorder({ color: '#3366cc', width: 2, style: 'dashed', radius: 4 });
grid.setBorder({ color: null, width: null, style: null, radius: null });

const cards = new RegionGrid('#cards', {
  data: [[{ title: '商品A' }]],
  render(value) {
    const node = document.createElement('strong');
    node.textContent = value?.title ?? '';
    return node;
  }
});
```

枠線は部分更新でき、widthとradiusの数値はpxです。0で非表示、nullで明示設定を解除します。選択色はsetSelectionColorで別に設定します。CSSでは --regiongrid-border / --regiongrid-border-width / --regiongrid-border-style / --regiongrid-border-radius / --regiongrid-selection-color を指定できます。

renderはDOM・文字列などを返すか、cellに直接追加してundefinedを返せます。空セルにも呼ばれ、初期化中にも実行されるため、nullを扱い、同じグリッドを変更するAPIを中から呼ばないでください。DOMには信頼できる内容を渡してください。標準描画でクローンするDOMにはaddEventListenerのリスナーは引き継がれません。

## セル結合・範囲選択・入れ替え

```javascript
// 開始行・開始列・行数・列数で結合（この例は2行×3列）
grid.merge(0, 0, 2, 3);
console.log(grid.merges); // [{ row: 0, col: 0, rows: 2, cols: 3 }]
grid.unmerge(1, 2);      // 結合内のどの座標からでも解除可能
grid.unmergeAll();

// 始点と終点を含む長方形を選択。逆順でも指定可能
grid.selectRange(0, 0, 2, 3, { focus: true });
grid.selectRow(1);                     // 1行全体を選択
grid.selectRow(0, { endRow: 2 });       // 0〜2行を選択
grid.selectColumn(1);                  // 1列全体を選択
grid.selectColumn(1, { endCol: 3 });    // 1〜3列を選択
grid.selectRange(0, 0, 2, 3);
console.log(grid.selectedRange); // { row: 0, col: 0, rows: 3, cols: 4 }
console.log(grid.getSelectedData()); // 範囲内の二次元配列
const range = grid.selectedRange;
grid.merge(range.row, range.col, range.rows, range.cols);
grid.deselect();

grid.swap(0, 0, 2, 3); // 2座標のデータを入れ替える

// ブラウザーのclientX / clientYと同じ、ビューポート基準のCSSピクセル
const position = grid.getCellFromPoint(event.clientX, event.clientY);
grid.getCellFromPixel({ left: event.clientX, top: event.clientY });
```

結合はCSS Gridの行・列スパンで表示します。左上セルの値を表示し、覆われたセルのデータも保持します。get・set・swap・toArrayは元の座標のデータを扱い、cellは結合の左上の表示要素を返します。元の位置で連続した同一画像のスライスを結合すると、その画像範囲をつなげて表示します。それ以外は左上の値を表示します。解除後は各セルの値が再表示されます。

結合範囲の重複・範囲外・1セルだけの結合は例外になります。選択範囲を再結合する場合は、先に既存の結合を解除してください。fromArray・fromItems・fromRecords・splitImage・loadによる全体置換で結合を解除します。resizeでは新しい領域に完全に収まる結合だけを保持し、setRange・setMany・clearでは結合を保持します。

クリックで単一セル、ドラッグ・Shift＋クリック・Shift＋矢印キーで範囲を選択できます。Shift操作の始点は最初の選択位置です。結合セルにかかる範囲は結合全体へ広げます。矢印キーは結合セルを飛び越え、Escapeで選択を解除します。フォーカス可能なセルは常に1つです。セルのドラッグを優先するため、セル上のタッチ操作はページスクロールに使用しません。入力欄など独自の操作要素からはドラッグ選択を開始しません。

selectedは操作の終点にある表示セル、selectedRangeは正規化した長方形です。範囲・結合情報はコピーで返し、getSelectedDataは行ごとの浅いコピーを返します。未選択時はselectedRangeがnull、getSelectedDataは空配列です。座標取得は結合の左上座標を返し、隙間やグリッド外ではnullです。

### セル・行・列を選択不可にする

```javascript
const columns = ['id', 'name', 'status'];
grid.fromRecords(records, { columns }); // DBから取得したレコードを配置
grid.setColumnReadonly(0);             // ID列を選択不可にする
grid.setRowReadonly(1);                // 確定済みの2行目を選択不可にする
grid.setCellReadonly(0, 2);            // 1行目の状態セルを選択不可にする
grid.isCellReadonly(0, 2);             // true
grid.set(0, 2, '発送済み');            // 選択不可のまま値を更新
grid.setCellReadonly(0, 2, false);      // セル単位の選択制限を解除
```

`readonly` セルはクリック・タップ・キーボード操作・選択APIで選択されません。範囲選択では長方形を保持したままそのセルを除外し、`getSelectedData()` は該当位置を `null` で返します。範囲の終点が選択不可の場合は、範囲内の選択可能なセルが終点になります。結合内に選択不可のセルがある場合は、結合全体を選択対象から外します。

`readonly` のセルも、`get()` で読み取り、`set()`、`setMany()`、`setRange()`、`swap()`、`clear()`、`setDropdownValue()` などで値を更新できます。セル内のプルダウンも操作できます。プルダウン自体を無効化する場合は、そのプルダウンの `disabled` を設定します。

`load()` や `fromRecords()` などで一覧全体を更新すると、新しい一覧の範囲内にある座標の設定を引き継ぎます。設定は0始まりの座標に適用されるので、レコードの並び順に応じた選択制限は取得後に設定してください。セル・行・列の設定は独立しており、いずれかが有効ならセルは選択不可になります。各設定は `save()` と `restore()` に引き継がれ、表示セルには `data-readonly="true"` が付きます。

## セル内のプルダウン

```javascript
grid.setDropdown(0, 0, ['未着手', '作業中', '完了'], { value: '作業中' });
grid.setDropdown(0, 1, { low: '低', high: '高' }, { value: 'high' });
grid.setDropdown(1, 0, [
  { value: 1, label: '小' },
  { value: 2, label: '大', disabled: false }
], { label: 'サイズ', value: 2 });

// JSONデータをそのまま渡す場合
grid.set(1, 1, { type: 'select', options: ['A', 'B'], value: 'B' });
grid.setDropdownValue(1, 1, 'A');
console.log(grid.get(1, 1).value); // 'A'
grid.host.addEventListener('regiongrid:input', event => {
  console.log(event.detail.row, event.detail.col, event.detail.value);
});
```

RegionGrid.dropdown(items, options)はプルダウン用のJSONデータを返し、通常のset・fromArray・loadにも渡せます。値は文字列・有限数・booleanを指定でき、型を保持します。配列の各要素は値、または{value, label, disabled}です。JSONオブジェクトは「キーが値・内容が表示名」の形式に対応します。通常の配列・JSONは従来どおりデータ表示し、type: 'select'を指定したセルをプルダウンとして表示します。

value省略時は最初の有効な選択肢、nullは未選択です。選択肢の値は重複不可です。disabled: trueで操作を無効化できます。変更時はregiongrid:inputとregiongrid:change（action: input）を通知します。選択値はsave / restoreでも保持します。独自renderを指定した場合は描画をその関数へ委ねます。

ドロップダウンはセル内側の幅・高さ全体に広がります。独自renderでセル直下に返したselectも同じ配置になります。ラッパーの中に配置する場合はselectへregiongrid__selectクラスを指定できます。展開後の選択肢一覧の大きさはブラウザーの標準表示に従います。

## 枠線と背景色

```javascript
grid.setBorder({ width: 2, color: '#334455', style: 'solid' }); // 表示・太さ・色
grid.setBorder({ width: 0 });                                // 枠線を非表示
grid.setBorder({ width: 3, color: 'red' });                   // 再表示

grid.setBackgroundColor('#ffffff');           // 全セルの既定色
grid.setColumnBackground(2, '#d6eaff');        // 2列目（0始まり）
grid.setRowBackground(1, '#d3eddf');           // 1行目
grid.setCellBackground(1, 2, '#ffc4b5');       // 指定セル
console.log(grid.getCellBackground(1, 2));    // '#ffc4b5'
grid.setCellBackground(1, 2, null);           // セル指定を解除し、行指定に戻す
```

背景色の優先順位は「セル指定 → 行指定 → 列指定 → 全体設定 → CSS」です。設定した順番には依存しません。nullはその指定だけを解除し、transparentは明示的な透明色です。getCellBackgroundは指定したCSS色を返し、専用APIでの設定がない場合はnullを返します。画像や不透明な内容がある場合、背景色はその背面に表示されます。

結合セルには左上座標の背景色を表示し、隠れた座標の色は解除後に戻ります。背景色は座標単位の設定なのでswapでは移動しません。render・clear・全体置換でも範囲内の設定を保持し、縮小時に範囲外の指定を削除します。save / restoreにも含め、背景色情報を持たない以前の保存データも復元できます。枠線・背景色の変更ではchangeイベントを発火しません。

## 設定を含む保存と復元

```javascript
const snapshot = grid.save();
localStorage.setItem('regiongrid-state', JSON.stringify(snapshot));
const stored = localStorage.getItem('regiongrid-state');
if (stored) grid.restore(JSON.parse(stored));
```

saveはデータ、行列数、結合、選択の始点・終点、高さ、セル最小高さ、隙間、枠線、選択色、領域名を独立したJSON互換オブジェクトで返します。restoreは検証後に状態を反映し、実行中のloadを中止します。不正なデータ・重複結合・範囲外選択は反映前に例外になります。保存形式のversionは1です。

関数・DOM・undefined・非有限数・循環参照などJSONで保持できない値はsaveで例外にします。カスタムrender関数やイベントリスナーは保存せず、復元先のものを使用します。親要素のCSSや画像ファイル本体は含めません。blob URLの画像はページを閉じると再利用できないため、永続保存には別途画像の保存が必要です。

## スマートフォンのジェスチャー

```javascript
grid.setTouchGestures();
grid.host.addEventListener('regiongrid:pinch', ({ detail }) => {
  if (detail.phase === 'move') {
    console.log(detail.scale, detail.clientX, detail.clientY);
  }
});
grid.host.addEventListener('regiongrid:longpress', ({ detail }) => {
  console.log(detail.cell);
});
```

`setTouchGestures()`でピンチ、ダブルタップ、長押しを有効にします。倍率や座標はイベントで取得し、コンテンツの拡大・縮小やメニュー表示などに利用できます。通常のタップはセルを選択し、1本指のドラッグは範囲を選択します。`setTouchGestures(true, { swipe: true })`を指定すると、1本指のドラッグを範囲選択に使わず、指を離したときにスワイプの方向と移動量を通知します。解除するには`setTouchGestures(false)`を呼びます。

座標と移動量はCSSピクセルです。`clientX`と`clientY`はビューポート基準で、ピンチでは2本の指の中点です。`cell`はその座標にあるセルの`{ row, col }`で、領域外や隙間では`null`です。ピンチの`scale`は開始時の指の間隔を1とする倍率です。ジェスチャーを有効にした領域では、ブラウザーのタッチスクロールとピンチズームを抑止します。ジェスチャー設定は`save()`の保存対象外です。

## API一覧とイベント

| API | 内容 |
| --- | --- |
| setInteractionEnabled(enabled) / interactionEnabled | 操作のON/OFFと現在値。選択状態は保持 |
| getSelectedRect({ unit: 'px' / 'ratio' }) | 親要素のborder-boxを基準とする選択範囲の位置・大きさ。未選択はnull |
| setOptions({ height, cellHeight, gap, label }) | 高さ・隙間・領域名の部分更新 |
| setSelectionStyle({ outlineColor, outlineWidth, dimColor }) / selectionStyle | 外周線・非選択セルの暗転設定と設定値のコピー |
| setCellLabel(row, col, label) / getCellLabel(row, col) | ツールチップ・読み上げ用ラベルの設定・取得。nullで解除 |
| get / set / cell(row, col) | 値の取得・設定・セルdivの取得。setには第3引数で値を渡す |
| setCellReadonly(row, col, readonly) / isCellReadonly(row, col) | セルの選択可否を設定・取得。readonlyの既定値はtrue |
| setRowReadonly(row, readonly) / setColumnReadonly(col, readonly) | 行・列単位でセルを選択不可にする。falseでその設定を解除 |
| select(row, col, { focus: true }) | セル選択。focus既定値はfalse |
| deselect() / selected | 選択解除 / 選択座標のコピーまたはnull |
| selectRange(row, col, endRow, endCol, options) | 両端を含む範囲を選択。options.focusで終点へフォーカス |
| selectRow(row, { endRow, focus }) | 指定行を全列にわたって選択。endRow指定で複数行 |
| selectColumn(col, { endCol, focus }) | 指定列を全行にわたって選択。endCol指定で複数列 |
| selectedRange / getSelectedData() | 選択長方形 / 選択範囲の二次元データ |
| merge(row, col, rows, cols) / merges | セル結合 / 結合一覧のコピー |
| unmerge(row, col) / unmergeAll() | 指定セルを含む結合 / すべての結合を解除 |
| swap(row, col, otherRow, otherCol) | 2座標の値を入れ替え。結合の形は変更しない |
| getCellFromPoint(clientX, clientY) | ビューポート座標からセルを取得。結合は左上座標、領域外はnull |
| getCellFromPixel({ left, top }) | getCellFromPointのオブジェクト引数版 |
| save() / restore(snapshot) | データ・表示設定・結合・選択の保存と復元 |
| rows / cols / element / host | 行数・列数・生成ルート・対象要素 |
| toArray() / fromArray(data) | 二次元配列を出力・入力 |
| fromItems / fromRecords | 一次元一覧・レコードの配置 |
| splitImage(src, options) | 画像をセルへ分割。rows・cols・altを指定可能 |
| setRange / setMany | 範囲・変更一覧の一括配置 |
| resize(rows, cols) | 重なる範囲の値を保持してサイズ変更 |
| clear(row, col) / clear() | 1セル / 全セルをnullにする |
| render() | 全セル再描画 |
| setBorder / border | 枠線の部分更新 / 明示設定のコピー |
| setSelectionColor(color) | 選択セルの重ね色を設定。nullで標準の透明に戻す |
| setTouchGestures(enabled, { swipe }) | ピンチ、ダブルタップ、長押し、スワイプの設定 |
| setBackgroundColor(color) | 全セルの背景色の既定値。nullで解除 |
| setCellBackground(row, col, color) | 指定セルの背景色。nullで解除 |
| setRowBackground(row, color) | 指定行の背景色。nullで解除 |
| setColumnBackground(col, color) | 指定列の背景色。nullで解除 |
| getCellBackground(row, col) | 優先順位に従った背景色設定、またはnull |
| load / cancelLoad / loading / error | 非同期取得・中止・取得中状態・直近エラー |
| destroy() | 生成DOM・リスナーを除去し、取得を中止。再初期化可能 |
| RegionGrid.image(src, { alt, fit }) | 単一セル用の画像記述子を作成。fitはcover・contain・fill・none・scale-down |

変更系メソッドはthis、loadはPromiseでthisを返します。destroyは戻り値なしです。再描画・一括入力・サイズ変更後はcellで要素を再取得してください。範囲外座標や不正な行列数は例外になります。全セルをDOMにするため、大量データにはAPIのページ分割などを併用してください。

対象要素で以下のイベントを購読できます。すべてバブリングし、detailにgridを含みます。

| イベント | detailの主な値 |
| --- | --- |
| regiongrid:input | row, col, value, previous。プルダウンの選択値を変更したとき |
| regiongrid:select | row, col, value, range。単一選択と範囲選択で発火 |
| regiongrid:rangeselect | range。selectRangeと範囲操作で発火 |
| regiongrid:deselect | grid |
| regiongrid:pinch | phase（start / move / end / cancel）, scale, clientX, clientY, cell |
| regiongrid:doubletap | clientX, clientY, cell。同じセルを続けて2回タップしたとき |
| regiongrid:longpress | clientX, clientY, cell。指を動かさず約500ms押したとき |
| regiongrid:swipe | direction（left / right / up / down）, deltaX, deltaY, clientX, clientY, cell |
| regiongrid:change | action。setはrow, col, value, previous、batchはchanges、rangeは開始位置と範囲 |
| regiongrid:loadstart | requestId |
| regiongrid:load | requestId, format |
| regiongrid:loaderror | requestId, error |
| regiongrid:loadend | requestId, state（ready / error / aborted） |

changeのactionはset・input・load・resize・clear・range・batch・merge・unmerge・unmergeAll・swap・readonly・restoreです。inputはプルダウンの値変更で、row・col・value・previousを含みます。merge・unmergeはrange、swapはfrom・to、readonlyはセルならrow・col・readonly、行ならrow・readonly、列ならcol・readonlyを含みます。clear(row, col)はset、fromArray・fromItems・fromRecords・splitImageはloadです。render・選択色変更・枠線変更だけではchangeは出しません。loadendは中止された古い要求にも出るため、インジケーターではloadingも確認してください。destroy後は取得イベントは発火しません。

## ES Modules・保存・移行・テスト

```javascript
// ブラウザーの <script type="module"> 内やバンドラーで利用
import RegionGrid from './regiongrid.mjs';
// または import { RegionGrid } from './regiongrid.mjs';
const grid = new RegionGrid('#picture', { rows: 4, cols: 6 });
```

ブラウザーのES ModulesはHTTPサーバー経由で使用してください。ローカルファイルを直接開く場合はscriptタグ版を使います。CommonJSでは `require('./regiongrid.js')` で取得できますが、生成にはブラウザーのDOMが必要です。現行Chrome・Edge・Firefox・Safari向けです。

JSON互換データはJSON.stringify(grid.toArray())で保存できます。関数・DOM・循環参照・BigIntなどはJSONで往復できません。画像ファイルのblob URLは一時的で、次のセッションでは再利用できません。見た目の設定・結合・選択座標も含める場合はsave / restoreを使用してください。

Grid2Dからの移行では、読み込みファイルをregiongrid.js / regiongrid.css、クラスをRegionGrid、イベント接頭辞とCSSクラスをregiongridに変更し、mode: 'grid'を削除します。表専用機能は移植しません。

関数の引数・戻り値は `guide.html` を参照してください。`guide-demos.html` では「デモを実行」で独立したプレビューを開き、表やボタンを操作できます。「コードと実行結果」では処理を書き換えられ、Ctrl＋Enter / Command＋Enterで再実行できます。grid・RegionGrid・hostに加え、プレビュー用のdemo.button()とdemo.show()を利用できます。return・console.log・awaitに対応しています。「初期状態に戻す」でコードと結果をリセットできます。

tests/browser.test.htmlを直接開いて動作確認できます。Node.js 22以上とChrome / Edgeがある場合は `node --test tests/regiongrid.test.cjs` で実行できます。標準パス以外のブラウザーにはREGIONGRID_BROWSER環境変数を指定してください。追加パッケージは不要です。編集デモの独立プレビューは実ブラウザーの読み込み完了を待って検証します。

## プロジェクトの保守と配布

[開発・配布手順](development.md) を参照してください。本体の編集元は `src/regiongrid.js` です。`npm run build` で配布版とHTMLガイドを更新し、`npm run check` で生成物の同期を確認できます。
