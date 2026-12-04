const previews = new Map();
let executionId = 0;

/** JSONをscript要素に埋め込める形に変換します。コード内のHTML終端も文字列として保持します。 */
function scriptJSON(value) {
  return JSON.stringify(value).replace(/</g, '\\u003c');
}

/** 独立プレビュー内で編集コードを実行し、戻り値・状態・ログを親の結果欄へ通知します。 */
async function runPreview(source, id) {
  const host = document.getElementById('preview');
  const toolbar = document.getElementById('toolbar');
  const summary = document.getElementById('summary');
  let layoutReady;
  const firstLayout = new Promise(resolve => { layoutReady = resolve; });
  new ResizeObserver(([entry]) => {
    parent.postMessage({ type: 'regiongrid-demo', id, height: Math.ceil(entry.borderBoxSize[0].blockSize) }, '*');
    if (entry.contentRect.width > 0) layoutReady();
    if (completed) showResult();
  }).observe(document.getElementById('example'));
  let grid = new RegionGrid(host, {
    data: [[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12]], height: 180,
    border: { width: 1, color: '#b9ccbf' }, selectionColor: 'rgba(20,121,104,.25)'
  });
  const logs = [];
  let completed = false, response;
  /** 操作後もセルデータとログの最新状態を結果欄へ反映します。 */
  function showResult() {
    let state;
    try {
      state = { data: grid.toArray(), selected: grid.selected, selectedRange: grid.selectedRange, merges: grid.merges,
        interactionEnabled: grid.interactionEnabled, selectionStyle: grid.selectionStyle,
        selectedRect: grid.getSelectedRect(),
        selectedLabel: grid.selected ? grid.getCellLabel(grid.selected.row, grid.selected.col) : null };
    }
    catch (_) { state = 'グリッドは破棄されました。'; }
    report('passed', stringify({ response, state, summary: summary.textContent, console: logs }));
  }
  for (const type of ['select', 'deselect', 'change']) {
    host.addEventListener(`regiongrid:${type}`, () => { if (completed) showResult(); });
  }
  /** 循環参照・DOM・インスタンスを、結果欄に表示できる文字列へ変換します。 */
  function stringify(value) {
    const seen = new WeakSet();
    return JSON.stringify(value, (key, item) => {
      if (item instanceof RegionGrid) return 'RegionGridインスタンス';
      if (item instanceof Node) return item.outerHTML ?? item.textContent;
      if (item === undefined) return 'undefined';
      if (typeof item === 'bigint' || typeof item === 'function' || typeof item === 'symbol') return String(item);
      if (item && typeof item === 'object') {
        if (seen.has(item)) return '[循環参照または共有参照]';
        seen.add(item);
      }
      return item;
    }, 2);
  }
  /** 実行結果を、現在のプレビューを管理しているガイドへ送ります。 */
  function report(status, text) {
    parent.postMessage({ type: 'regiongrid-demo', id, status, text }, '*');
  }
  const demo = {
    button(label, action) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label;
      button.addEventListener('click', async () => {
        try {
          await action();
          if (completed) showResult();
        } catch (error) {
          summary.textContent = error.message;
          report('failed', `${error.name}: ${error.message}`);
        }
      });
      toolbar.append(button);
      return button;
    },
    show(text) {
      summary.textContent = text;
      if (completed) showResult();
    }
  };
  const previewConsole = {};
  for (const method of ['log', 'info', 'warn', 'error', 'debug', 'table']) {
    // ログ出力をプレビュー内で捕捉し、結果と一緒に表示する。
    previewConsole[method] = (...values) => {
      logs.push({ level: method, values: values.map(value => stringify(value)) });
      if (completed) showResult();
    };
  }
  try {
    await firstLayout;
    const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
    const run = new AsyncFunction('grid', 'RegionGrid', 'host', 'console', 'demo', '"use strict";\n' + source);
    response = await run(grid, RegionGrid, host, previewConsole, demo);
    if (response instanceof RegionGrid) grid = response;
    completed = true;
    showResult();
  } catch (error) {
    report('failed', `${error.name}: ${error.message}\n${logs.length ? stringify({ console: logs }) : ''}`);
  }
}

/** プレビューの実行IDと送信元を検証し、現在の実行結果だけを表示します。 */
window.addEventListener('message', event => {
  if (event.data?.type !== 'regiongrid-demo') return;
  for (const [section, preview] of previews) {
    if (event.source !== preview.frame.contentWindow || event.data.id !== preview.id) continue;
    if (Number.isFinite(event.data.height)) {
      preview.frame.style.height = `${Math.max(1, Math.min(960, event.data.height + 2))}px`;
      break;
    }
    if (!['passed', 'failed'].includes(event.data.status)) break;
    section.dataset.status = event.data.status;
    section.querySelector('.demo-status').textContent = event.data.status === 'passed' ? '' : 'エラー';
    section.querySelector('.demo-result').textContent = String(event.data.text);
    if (event.data.status === 'failed') section.querySelector('.demo-details').open = true;
    break;
  }
});

// 各デモの編集欄と操作ボタンを、独立したプレビューへ接続する。
document.querySelectorAll('[data-demo]').forEach(button => {
  const section = button.closest('.demo-entry');
  const editor = section.querySelector('.demo-editor');
  const initialCode = editor.value;
  const output = section.querySelector('.demo-result');
  const status = section.querySelector('.demo-status');
  /** 編集内容を新しいsandbox iframeで実行し、前回の非同期処理と表示を破棄します。 */
  function execute() {
    previews.get(section)?.frame.remove();
    const frame = document.createElement('iframe');
    frame.className = 'demo-preview';
    frame.title = `${section.querySelector('h2').textContent}のプレビュー`;
    frame.setAttribute('sandbox', 'allow-scripts');
    const id = ++executionId;
    previews.set(section, { frame, id });
    section.dataset.status = 'running'; status.textContent = '実行中';
    output.textContent = '実行中…（再実行または初期コードに戻すことで中断できます）';
    const library = resources.library.replace(/<\/script/gi, '<\\/script');
    const css = resources.css.replace(/<\/style/gi, '<\\/style');
    const runner = `(${runPreview.toString()})(${scriptJSON(editor.value)}, ${id});`;
    frame.srcdoc = `<!doctype html><html lang="ja"><head><meta charset="utf-8"><style>
      body { margin: 0; font: 14px/1.6 system-ui,sans-serif; color: #203731; }
      #example { display: grid; grid-template-columns: minmax(0,1fr); gap: 10px; padding: 12px; }
      #toolbar { display: flex; flex-wrap: wrap; gap: 7px; }
      #summary { margin: 0; overflow-wrap: anywhere; }
      #toolbar:empty, #summary:empty { display: none; }
      button { padding: 5px 9px; border: 1px solid #a9c1b4; border-radius: 5px; background: #f4f8f4; color: inherit; font: inherit; cursor: pointer; }
      button:disabled { cursor: default; opacity: .55; }
      button:focus-visible { outline: 2px solid #147968; outline-offset: 2px; }
      .regiongrid__value { padding: 4px 6px; }
      ${css}</style></head><body><div id="example"><div id="toolbar"></div><div id="preview"></div><p id="summary" role="status"></p></div><script>${library}<\/script><script>${runner}<\/script></body></html>`;
    section.querySelector('.demo-host').replaceChildren(frame);
  }
  button.addEventListener('click', execute);
  // 編集欄からCtrl+EnterまたはCommand+Enterでも実行できる。
  editor.addEventListener('keydown', event => {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) { event.preventDefault(); execute(); }
  });
  // コード・プレビュー・状態表示を、この関数の初期状態へ戻す。
  section.querySelector('.reset-demo').addEventListener('click', () => {
    previews.get(section)?.frame.remove(); previews.delete(section);
    editor.value = initialCode;
    section.dataset.status = 'idle'; status.textContent = '初期コードに戻しました';
    output.textContent = '実行すると戻り値と現在の状態を表示します。';
  });
});
