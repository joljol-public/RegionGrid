'use strict';

const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const { writeGenerated } = require('./lib/generated.cjs');
const reference = require('./api-reference.cjs');
const examples = require('./guide-examples.cjs');
/** 値をHTML本文・属性で安全に表示できる文字列へ変換します。 */
const escape = value => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** JavaScriptの実行例を、エスケープしたコード表示用HTMLへ変換します。 */
const code = (source, language = 'JavaScript') => `<figure class="code-block"><figcaption>${escape(language)}</figcaption><pre tabindex="0"><code>${escape(source)}</code></pre></figure>`;
/** 見出し配列と行配列から、横スクロール可能な説明表を生成します。 */
const table = (headers, rows) => `<div class="table-scroll" tabindex="0"><table><thead><tr>${headers.map(h => `<th scope="col">${escape(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(row => `<tr>${row.map(cell => `<td>${escape(cell)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const byName = new Map(reference.map(item => [item.name, item]));
const functionName = name => name === 'constructor' ? 'new RegionGrid()' : `${['image', 'dropdown'].includes(name) ? 'RegionGrid.' : ''}${name}()`;
for (const example of examples) for (const name of example.methods) {
  if (!byName.has(name)) throw new Error(`Unknown API in ${example.id}: ${name}`);
}
const functions = reference.map(item => {
  const related = examples.filter(example => example.methods.includes(item.name));
  if (!related.length) throw new Error(`Missing related demo: ${item.name}`);
  return `<section class="api-entry" id="api-${item.name}" data-function="${item.name}">
    <h2>${escape(functionName(item.name))}<a class="anchor" href="#api-${item.name}" aria-label="この関数へのリンク">#</a></h2>
    <p>${escape(item.description)}</p><pre class="signature"><code>${escape(item.signature)}</code></pre>
    <h3>引数</h3>${item.args.length ? table(['名前', '型', '内容・既定値'], item.args) : '<p>引数なし。</p>'}
    <h3>戻り値・レスポンス</h3><p>${escape(item.returns)}</p>
    ${item.note ? `<p class="api-note">${escape(item.note)}</p>` : ''}
    <p class="related-links">操作例 ${related.map(example => `<a href="guide-demos.html#demo-${example.id}">${escape(example.title)}</a>`).join(' / ')}</p>
  </section>`;
}).join('\n');
const demos = examples.map(example => {
  const source = example.run.toString();
  const body = source.slice(source.indexOf('{') + 1, source.lastIndexOf('}')).trimEnd().replace(/^\n/, '').replace(/^ {6}/gm, '');
  return `<section class="demo-entry" id="demo-${example.id}">
    <h2>${escape(example.title)}</h2>
    <p>${escape(example.description)}</p>
    <div class="demo-actions"><button class="run-demo" type="button" data-demo="${example.id}">デモを実行</button>
    <button class="reset-demo" type="button">初期状態に戻す</button><span class="demo-status" role="status"></span></div>
    <div class="demo-host" aria-label="${escape(example.title)}のプレビュー"></div>
    <details class="demo-details"><summary>コードと実行結果</summary>
    <label class="editor-label" for="editor-${example.id}">コードを編集して再実行</label>
    <textarea id="editor-${example.id}" class="demo-editor" spellcheck="false" autocapitalize="off" autocomplete="off">${escape(body)}</textarea>
    <pre class="demo-result" tabindex="0">実行すると戻り値と現在の状態を表示します。</pre></details>
    <p class="related-links">使用する関数 ${example.methods.map(name => `<a href="guide.html#api-${name}"><code>${escape(functionName(name))}</code></a>`).join(' ')}</p>
  </section>`;
}).join('\n');
const properties = [
  ['interactionEnabled', 'boolean', 'ユーザーによるグリッド操作が有効か。'],
  ['selectionStyle', 'object', '外周線・非選択セルの色設定のコピー。'],
  ['rows / cols', 'number', '現在の行数 / 列数。'],
  ['selected', '{row, col} / null', '選択終点にある表示セル。コピー。結合は左上。'],
  ['selectedRange', '{row, col, rows, cols} / null', '選択範囲の正規化した長方形。コピー。'],
  ['merges', 'Array<{row, col, rows, cols}>', '結合一覧。各要素もコピー。'],
  ['border', 'object', '明示設定した枠線のコピー。'],
  ['loading / error', 'boolean / Error・null', '非同期取得中か / 直近の取得エラー。'],
  ['element / host', 'HTMLDivElement / HTMLElement', '生成したグリッドルート / 指定した親要素。']
];
const events = [
  ['regiongrid:input', 'row, col, value, previous', 'セル内プルダウンの選択値変更。changeのactionはinput。'],
  ['regiongrid:select', 'row, col, value, range', '単一セル・範囲・行・列の選択。'],
  ['regiongrid:rangeselect', 'range', '範囲・行・列の選択。'],
  ['regiongrid:deselect', 'grid', '選択解除。'],
  ['regiongrid:pinch', 'phase, scale, clientX, clientY, cell', 'ピンチの開始・移動・終了・中断。phaseはstart / move / end / cancel。'],
  ['regiongrid:doubletap', 'clientX, clientY, cell', '同じセルを短い間隔で2回タップ。'],
  ['regiongrid:longpress', 'clientX, clientY, cell', '指を動かさずに約500ms長押し。'],
  ['regiongrid:swipe', 'direction, deltaX, deltaY, clientX, clientY, cell', 'swipeを有効にしたときの1本指のスワイプ。'],
  ['regiongrid:change', 'actionと操作情報', 'set / input / load / resize / clear / range / batch / merge / unmerge / unmergeAll / swap / readonly / restore。'],
  ['regiongrid:loadstart', 'requestId', '取得開始。'],
  ['regiongrid:load', 'requestId, format', '取得成功。'],
  ['regiongrid:loaderror', 'requestId, error', '取得失敗。'],
  ['regiongrid:loadend', 'requestId, state', 'ready / error / aborted。古い要求の中止も通知するためloadingも確認。']
];
const page = ({ title, description, current, menu, intro, contents }) => `<!doctype html>
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="description" content="${escape(description)}">
<title>${escape(title)} | RegionGrid</title><link rel="stylesheet" href="guide.css">
${current === 'demos' ? '<script src="guide-demos.js" defer></script>' : ''}</head>
<body><a class="skip-link" href="#content">本文へ移動</a>
<header class="header"><a class="brand" href="index.html"><span aria-hidden="true">▦</span> RegionGrid</a>
<div class="page-links"><a href="guide.html"${current === 'guide' ? ' aria-current="page"' : ''}>関数ガイド</a><a href="guide-demos.html"${current === 'demos' ? ' aria-current="page"' : ''}>操作デモ</a></div></header>
<div class="layout"><aside><nav aria-label="目次">${menu}</nav></aside>
<main id="content"><div class="hero"><h1>${escape(title)}</h1><p>${escape(intro)}</p></div>
<article>${contents}</article><footer><a href="index.html">← トップページ</a><a href="#content">先頭へ ↑</a><a href="LICENSE">ライセンス</a></footer></main></div></body></html>`;

const guidePage = page({
  title: '関数ガイド',
  description: 'RegionGridの関数、引数、戻り値、イベントを調べられるガイド。',
  current: 'guide',
  intro: 'RegionGridの関数、引数、戻り値、イベントを確認できます。操作を試すには各関数の「操作例」を開いてください。',
  menu: `<a href="#getting-started">導入</a>
${reference.map(item => `<a href="#api-${item.name}">${escape(functionName(item.name))}</a>`).join('\n')}
<a href="#properties">プロパティ</a><a href="#events">イベント</a><a class="source-link" href="README.md">概要・配布手順</a>`,
  contents: `<section id="getting-started"><h2>導入</h2>
<p>regiongrid.jsとregiongrid.cssを読み込み、コンテナーを指定して初期化します。ES Modulesの場合はregiongrid.mjsをHTTPサーバー経由でimportしてください。行・列は0始まりで、引数は「行、列」の順です。</p>
${code('<link rel="stylesheet" href="regiongrid.css">\n<div id="surface"><article>受付フロア</article></div>\n<script src="regiongrid.js"></script>\n<script>\n  const grid = new RegionGrid("#surface", { rows: 2, cols: 3 });\n</script>', 'HTML')}
<p>画像やHTMLがコンテナーにあれば、その上に透明グリッドを重ねます。overlay: trueで重ね表示を明示し、overlay: falseで通常のデータ配置にできます。重ね表示では親の高さを使用し、グリッドがクリックを受け取ります。</p>
<p>ドラッグ・Shift＋クリック・Shift＋矢印で範囲選択、Shift＋Spaceで行選択、Ctrl＋Spaceで列選択、Ctrl＋Shift＋Spaceで全選択、Escapeで選択解除。結合にかかる選択は結合全体へ広げます。セル上のタッチ操作はドラッグ選択を優先します。</p>
</section>${functions}
<section id="properties"><h2>プロパティ</h2>${table(['名前', '型', '内容'], properties)}<p>rowsなど状態の変更には対応する関数を使用してください。selectedRangeやmergesを直接編集してもグリッドには反映されません。</p></section>
<section id="events"><h2>イベント</h2><p>hostで購読します。すべてバブリングし、detailにgridを含みます。</p>${table(['名前', 'detailの値', 'タイミング'], events)}
${code("grid.host.addEventListener('regiongrid:rangeselect', event => {\n  console.log(event.detail.range);\n});")}
<p>changeのmerge・unmergeはrange、swapはfrom・to、setはrow・col・value・previous、batchはchangesを含みます。readonlyは新しい設定値と、セルならrowとcol、行ならrow、列ならcolを通知します。単一セルのclearはset、全体置換はloadです。選択・色変更・枠線変更・renderだけではchangeは発火しません。destroy後の取得イベントは発火しません。</p></section>`
});
const demoPage = page({
  title: '操作デモ',
  description: '在庫数の更新、予定表の結合、入荷予定の読み込みなど、用途別にRegionGridを試せるデモ。',
  current: 'demos',
  intro: '「デモを実行」でプレビューを開き、表やボタンを操作して結果を確認できます。「コードと実行結果」では処理を書き換えて再実行できます。',
  menu: examples.map(example => `<a href="#demo-${example.id}">${escape(example.title)}</a>`).join('\n'),
  contents: `<details class="demo-details"><summary>コード欄の使い方</summary><p>grid、RegionGrid、hostと、プレビュー用のdemo.button()・demo.show()を使用できます。return、console.log()、awaitに対応しています。編集中はCtrl＋EnterまたはCommand＋Enterで再実行できます。各実行は独立しています。</p></details>${demos}`
});
writeGenerated('guide.html', guidePage.replace(/[ \t]+$/gm, ''));
writeGenerated('guide-demos.html', demoPage.replace(/[ \t]+$/gm, ''));
// プレビューに本体とCSSを埋め込み、ローカルファイルでも編集デモを動かす。
const sampleImage = 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(root, 'assets/coast.svg')).toString('base64');
const library = fs.readFileSync(path.join(root, 'regiongrid.js'), 'utf8').replaceAll('img.src = value.src;', `img.src = value.src === 'assets/coast.svg' ? ${JSON.stringify(sampleImage)} : value.src;`);
const resources = { library, css: fs.readFileSync(path.join(root, 'regiongrid.css'), 'utf8') };
const runtime = fs.readFileSync(path.join(__dirname, 'guide-runtime.js'), 'utf8');
writeGenerated('guide-demos.js', `/* Generated by scripts/build-guide.cjs. Run npm run build. */\n'use strict';\n(() => {\nconst resources = ${JSON.stringify(resources)};\n${runtime}\n})();\n`);
console.log(`guide.html and guide-demos.html generated: ${reference.length} functions, ${examples.length} demos`);
