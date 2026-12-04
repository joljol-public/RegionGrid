'use strict';

const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const api = new Map(require('./api-reference.cjs').map(item => [item.name, item]));
const internal = {
  _applyCellLabel: ['セルの説明をtitleとaria-labelへ反映します。', 'cell: セル要素、row / col: 元の座標。', 'undefined。未設定の場合は座標ラベルを使用。'],
  _syncSelectionDecoration: ['選択セルの表示領域から外周線の位置を更新します。', 'なし。', 'undefined。装飾はセルDOMを増やさずCSSで描画。'],
  _prepareValue: ['標準セル記述子を状態変更前に検証し、プルダウンを正規化します。', 'value: セルに配置する値。', '検証済みの値。不正なプルダウン・画像スライスは反映前に例外。'],
  bindTouchGestures: ['タッチの開始・移動・終了からジェスチャーを判定します。', 'grid: RegionGrid、swipe: 1本指ドラッグをスワイプとして扱うか。', '設定値、開始処理、停止処理。停止時はリスナーとタイマーを解除し、進行中のピンチ情報を返す。'],
  _setOverlay: ['既存コンテンツの上に透明グリッドを配置し、必要な親要素の位置指定を管理します。', 'enabled: 重ね表示するか。', 'undefined。無効化・破棄時はライブラリが設定した親の位置指定を元に戻す。'],
  _setBackground: ['背景色を検証して指定スコープへ保存し、全セルの表示を更新します。', 'scope: color / rows / columns / cells、key: 対象キー、color: CSS色またはnull。', '同じRegionGridインスタンス。不正な色は変更前にTypeError。'],
  readPath: ['ドット区切りのパスで所有プロパティをたどります。', 'record: 対象データ、path: フィールドパス。', 'フィールドの値。存在しない場合はundefined。'],
  cssLength: ['長さ設定をCSS仕様で検証し、数値をpx・autoを小文字に正規化します。', 'value: 数値・CSS文字列、name: エラー項目名、allowAuto: autoを許可するか、css: 所属ウィンドウのCSSオブジェクト。', 'CSS長さ文字列。不正値はTypeError。'],
  abortError: ['取得の中止・置換を表す例外を作成します。', 'なし。', '名前がAbortErrorのDOMException。'],
  abortable: ['非同期処理をAbortSignalによる中止に対応させます。', 'value: 値またはPromise、signal: 中止シグナル。', '完了値を返すPromise。中止時はAbortErrorでreject。'],
  dimension: ['行数・列数が正の整数か検証します。', 'value: 検証値、name: エラー項目名。', '検証済みの整数。不正値はRangeError。'],
  matrixShape: ['空でない長方形の二次元配列か検証します。', 'data: 二次元配列。', '{rows, cols}。不正な配列はTypeError。'],
  printable: ['標準セル表示のため値を文字列化します。', 'value: 任意の値。', '文字列。nullは空文字、オブジェクトは可能ならJSON。'],
  jsonCopy: ['JSONで保持できる値だけを受け付け、独立したコピーを作成します。', 'value: スナップショットまたは保存対象データ。', 'JSON互換コピー。非対応の値・循環参照はTypeError。'],
  _assertAlive: ['破棄済みインスタンスへの操作を拒否します。', 'なし。', 'undefined。破棄済みならError。'],
  _check: ['座標が現在のグリッド範囲内か検証します。', 'row / col: 0始まりの行・列。', 'undefined。範囲外・非整数はRangeError。'],
  _readonlyIndices: ['readonlyの行・列のインデックス一覧を検証します。', 'indices: インデックス配列、limit: 行数または列数、name: 設定名。', '検証済みのSet。'],
  _empty: ['nullで埋めた独立した行を持つ配列を作成します。', 'rows / cols: 行数・列数。', '二次元配列。'],
  _emit: ['hostからRegionGridのカスタムイベントを通知します。', 'type: 接頭辞なしのイベント名、detail: 通知データ。', 'undefined。detail.gridにこのインスタンスを付与。'],
  _eventCell: ['イベント発生元に対応する、このグリッドのセルを探します。', 'event: DOMイベント。', 'セル要素またはnull。入れ子の別グリッドは対象外。'],
  _mergeAt: ['指定座標を覆う結合範囲を探します。', 'row / col: 元の座標。', '内部の結合オブジェクトまたはundefined。'],
  _syncReadonlyMerges: ['readonlyの座標を含む結合一覧を更新します。', 'なし。', 'undefined。'],
  _isReadonly: ['セルまたは結合セルが選択不可か調べます。', 'row / col: グリッド内の座標。', 'boolean。'],
  _setReadonlyFlag: ['readonly設定を更新し、選択状態と表示を同期します。', 'flags / key: 設定先、readonly: 設定値、coordinates: 通知する座標。', '同じRegionGridインスタンス。'],
  _position: ['結合内の座標を左上の表示座標へ正規化します。', 'row / col: 元の座標。', '新しい{row, col}。'],
  _rectangle: ['両端を検証し、方向に依存しない長方形へ変換します。', 'row / col: 始点、endRow / endCol: 終点。', '{row, col, rows, cols}。'],
  _intersects: ['2つの長方形がセル単位で重なるか判定します。', 'a / b: {row, col, rows, cols}。', 'boolean。辺が接するだけならfalse。'],
  _expandRange: ['交差する結合全体が含まれるまで選択範囲を拡張します。', 'range: 選択長方形。', '拡張後の長方形。結合の連鎖的な交差も解決。'],
  _choose: ['通常選択とShiftによる範囲拡張を切り替えます。', 'row / col: 終点、extend: 範囲拡張、focus: フォーカスするか。', '同じRegionGridインスタンス。'],
  _pointerDown: ['主ポインターのドラッグ選択を開始し、一時リスナーを登録します。', 'event: pointerdownイベント。', 'undefined。入力要素からの開始は無視。'],
  _build: ['結合・データ・レイアウトからセルDOMを再構築します。', 'なし。', 'undefined。選択状態と範囲内のフォーカスを復元。'],
  _paint: ['1座標の値を既存のセルDOMに描画します。', 'cell: セル要素、row / col: データ座標。', 'undefined。カスタム描画・画像・DOM・テキストを処理。'],
  _append: ['カスタム描画の戻り値をセルへ追加します。', 'cell: 対象セル、content: DOMまたは任意の値。', 'undefined。DOM以外は文字列として表示。'],
  _contiguousSlices: ['結合範囲が同一画像の連続スライスか判定します。', 'merge: 結合範囲、value: 左上の画像スライス。', 'boolean。元の画像位置が連続している場合のみtrue。'],
  _syncSelection: ['選択範囲とARIA・Tab移動の状態を同期します。', 'なし。', 'undefined。表示セルのTab停止位置を1つに保つ。'],
  _syncReadonlyCell: ['セルの選択可否をDOM属性に反映します。', 'cell: 対象セル、readonly: 選択不可か。', 'undefined。セル内の操作要素の利用可否は維持。'],
  _keyboard: ['矢印・Shift・行列選択・Escapeなどのキー操作を処理します。', 'event: keydownイベント。', 'undefined。入力要素内の操作は奪わない。'],
  _assignRange: ['選択可能なセルを含む範囲を選択状態に反映します。', 'row / col: 始点、endRow / endCol: 終点。', 'boolean。選択対象がなければ状態を変えずfalse。'],
  _rangeFallback: ['終点がreadonlyの場合の表示上の終点を探します。', 'range: 選択長方形、fromTop / fromLeft: 探索する行・列の向き。', '{row, col}またはnull。'],
  _emitSelection: ['選択した表示セルと範囲を通知します。', 'なし。', 'undefined。'],
  _clearSelection: ['内部の選択座標と範囲を解除します。', 'なし。', 'undefined。'],
  _repaintAt: ['変更したセルと、それを覆う結合の表示を更新します。', 'row / col: 変更した元の座標。', 'undefined。結合画像の連続性も再判定。'],
  _keepSelection: ['サイズ変更・結合変更後の結合と選択を有効範囲へ整えます。', 'なし。', 'undefined。範囲外の結合・選択は除去。']
};
const getters = {
  interactionEnabled: 'ユーザーによるグリッド操作が有効かを返します。', selectionStyle: '選択表示設定のコピーを返します。',
  rows: '現在の行数を返します。', cols: '現在の列数を返します。', selected: '選択終点の表示座標のコピー、またはnullを返します。',
  selectedRange: '選択長方形のコピー、またはnullを返します。', merges: '結合一覧と各長方形のコピーを返します。',
  loading: 'loadが実行中かをbooleanで返します。', error: '直近の取得エラー、またはnullを返します。', border: '明示設定した枠線オプションのコピーを返します。'
};

/** 既存の生成コメントを置換できるよう、識別子付きのJSDocを整形します。 */
function comment(indent, lines) {
  return `${indent}/** @regiongrid-doc\n${lines.map(line => `${indent} * ${line}`).join('\n')}\n${indent} */\n`;
}
let source = fs.readFileSync(path.join(root, 'src/regiongrid.js'), 'utf8').replace(/\r\n/g, '\n');
source = source.replace(/^ *\/\*\* @regiongrid-doc\n[\s\S]*?^ *\*\/\n/gm, '');
source = source.replace(/^    ((?:static |async )?(\w+)\([^\n]*\) \{)/gm, (line, signature, name) => {
  const item = api.get(name);
  const lines = item ? [item.description, ...item.args.map(([key, type, description]) => `引数 ${key} (${type}): ${description}`), `戻り値: ${item.returns}`, ...(item.note ? [item.note] : [])]
    : internal[name]?.map((text, index) => index === 1 ? `引数: ${text}` : index === 2 ? `戻り値: ${text}` : text);
  if (!lines) throw new Error(`Missing method documentation: ${name}`);
  return comment('    ', lines) + line;
});
source = source.replace(/^    get (\w+)\(/gm, (line, name) => comment('    ', [getters[name] || name, '引数なし。']) + line);
source = source.replace(/^  function (\w+)\(/gm, (line, name) => {
  const lines = internal[name];
  if (!lines) throw new Error(`Missing helper documentation: ${name}`);
  return comment('  ', [lines[0], `引数: ${lines[1]}`, `戻り値: ${lines[2]}`]) + line;
});
require('./lib/generated.cjs').writeGenerated('src/regiongrid.js', source);
console.log('Public API, internal helper, and accessor comments synchronized.');
