'use strict';
/** idからサンプル画面の要素を取得します。戻り値はHTMLElementまたはnullです。 */
const $ = id => document.getElementById(id);
const surface = $('picture');
const content = $('content');
const panels = surface.querySelectorAll('.panel');
const surfaceImage = $('surface-image');
const grid = new RegionGrid(surface, {
  rows: 4,
  cols: 6,
  overlay: true,
  gap: 0,
  selectionColor: 'rgba(240,91,64,.35)',
  label: 'コンテンツ上の分割領域'
});
window.demoGrid = grid;
let image = { src: surfaceImage.getAttribute('src'), alt: surfaceImage.alt, ratio: '1' };
let savedState = null;
let imageRequest = 0;
const ownedURLs = new Set();

function showContent() {
  for (const panel of panels) panel.hidden = panel.id !== content.value;
  surface.dataset.content = content.value;
  $('image-picker').hidden = content.value !== 'image';
}

function showImage() {
  if (surfaceImage.getAttribute('src') !== image.src) surfaceImage.src = image.src;
  surfaceImage.alt = image.alt;
  surface.style.setProperty('--image-ratio', image.ratio);
  releaseUnusedImages();
}

function releaseUnusedImages() {
  for (const url of ownedURLs) {
    if (url === image.src || url === savedState?.image.src) continue;
    URL.revokeObjectURL(url);
    ownedURLs.delete(url);
  }
}

const canvas = $('shipments');
new ResizeObserver(([{ contentRect }]) => {
  const { width, height } = contentRect;
  if (!width || !height) return;

  const pixelRatio = window.devicePixelRatio;
  canvas.width = Math.round(width * pixelRatio);
  canvas.height = Math.round(height * pixelRatio);
  const ctx = canvas.getContext('2d');
  ctx.scale(pixelRatio, pixelRatio);
  const values = [70, 90, 110, 125];
  const baseline = height - 28;
  const slotWidth = width / values.length;
  const barWidth = Math.min(82, slotWidth * .55);

  ctx.fillStyle = '#203731';
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.fillText('月別出荷数の合計', 8, 18);
  ctx.strokeStyle = '#8ba295';
  ctx.beginPath();
  ctx.moveTo(0, baseline);
  ctx.lineTo(width, baseline);
  ctx.stroke();

  ctx.font = '14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  values.forEach((value, index) => {
    const middle = slotWidth * (index + .5);
    const barHeight = (baseline - 46) * value / 125;
    ctx.fillStyle = '#338773';
    ctx.fillRect(middle - barWidth / 2, baseline - barHeight, barWidth, barHeight);
    ctx.fillStyle = '#203731';
    ctx.fillText(`${value}件`, middle, baseline - barHeight - 6);
    ctx.fillText(`${index + 4}月`, middle, baseline + 20);
  });
}).observe(canvas);

/** カラーピッカーの値を半透明色に変換し、選択レイヤーへ適用します。 */
function color() {
  const hex = $('color').value;
  grid.setSelectionColor(`rgba(${parseInt(hex.slice(1,3),16)},${parseInt(hex.slice(3,5),16)},${parseInt(hex.slice(5,7),16)},.35)`);
}
$('color').addEventListener('input', color);
/** 選択状態を読み取り、座標・範囲データを表示します。グリッドの選択は変更しません。 */
function showSelection() {
  const { row, col } = grid.selected;
  const range = grid.selectedRange;
  $('coordinates').textContent = range.rows * range.cols > 1
    ? `行 ${range.row}〜${range.row + range.rows - 1} / 列 ${range.col}〜${range.col + range.cols - 1}` : `行 ${row} / 列 ${col}`;
  $('value').textContent = JSON.stringify(grid.getSelectedData(), null, 2);
  $('status').textContent = `セル [${row}, ${col}] を選択しました。`;
}
// 選択イベントでは画面の情報表示だけを同期する。
surface.addEventListener('regiongrid:select', showSelection);
// EscapeなどAPI経由の選択解除も、画面の表示へ反映する。
surface.addEventListener('regiongrid:deselect', () => {
  $('coordinates').textContent = '未選択'; $('value').textContent = '—';
  $('status').textContent = '選択を解除しました。';
});
/** グリッドの選択と、座標・データ表示をまとめて解除します。 */
function clearSelection() {
  grid.deselect();
  $('coordinates').textContent = '未選択'; $('value').textContent = '—';
}
$('clear-selection').addEventListener('click', () => { clearSelection(); $('status').textContent = '選択を解除しました。'; });
content.addEventListener('change', () => {
  showContent();
  clearSelection();
  $('status').textContent = 'セルをタップするか、ドラッグして範囲を選択してください。';
});
showContent();
/** idのボタンに処理を登録し、例外が発生したらステータス欄へ表示します。 */
function operation(id, action) {
  $(id).addEventListener('click', () => {
    try { action(); } catch (error) { $('status').textContent = error.message; }
  });
}
/** 選択長方形のコピーを返します。未選択なら案内用の例外を投げます。 */
function selection() {
  const range = grid.selectedRange;
  if (!range) throw new Error('先にセルまたは範囲を選択してください。');
  return range;
}
operation('select-row', () => grid.selectRow(grid.selected?.row ?? 0));
operation('select-column', () => grid.selectColumn(grid.selected?.col ?? 0));
operation('merge-selection', () => {
  const { row, col, rows, cols } = selection();
  grid.merge(row, col, rows, cols);
  $('status').textContent = '選択範囲を結合しました。';
});
operation('unmerge-selection', () => {
  const range = selection();
  for (const merge of grid.merges) {
    if (merge.row < range.row + range.rows && merge.row + merge.rows > range.row && merge.col < range.col + range.cols && merge.col + merge.cols > range.col) grid.unmerge(merge.row, merge.col);
  }
  $('status').textContent = '選択範囲の結合を解除しました。';
});
operation('swap-corners', () => {
  const { row, col, rows, cols } = selection();
  grid.swap(row, col, row + rows - 1, col + cols - 1);
  $('value').textContent = JSON.stringify(grid.getSelectedData(), null, 2);
  $('status').textContent = '範囲の両端のデータを入れ替えました。';
});
operation('save-state', () => {
  savedState = { grid: grid.save(), content: content.value, image };
  releaseUnusedImages();
  $('restore-state').disabled = false;
  $('status').textContent = '現在の状態を保存しました。';
});
operation('restore-state', () => {
  grid.restore(savedState.grid);
  imageRequest++;
  $('rows').value = grid.rows; $('cols').value = grid.cols;
  content.value = savedState.content;
  image = savedState.image;
  showImage();
  showContent();
  if (grid.selectedRange) showSelection();
  else clearSelection();
  $('status').textContent = '保存した状態に戻しました。';
});
$('settings').addEventListener('submit', event => {
  event.preventDefault();
  try {
    grid.resize(Number($('rows').value), Number($('cols').value));
    clearSelection();
    $('status').textContent = `${grid.rows} 行 × ${grid.cols} 列に分割しました。`;
  } catch (error) { $('status').textContent = error.message; }
});
$('image-file').addEventListener('change', async () => {
  const picker = $('image-file');
  const file = picker.files[0];
  if (!file) return;
  picker.value = '';
  const request = ++imageRequest;
  const url = URL.createObjectURL(file);
  const preview = new Image();
  preview.src = url;
  try {
    await preview.decode();
  } catch {
    URL.revokeObjectURL(url);
    if (request === imageRequest && content.value === 'image') $('status').textContent = '画像を読み込めませんでした。';
    return;
  }
  if (request !== imageRequest) {
    URL.revokeObjectURL(url);
    return;
  }

  ownedURLs.add(url);
  image = { src: url, alt: file.name, ratio: `${preview.naturalWidth} / ${preview.naturalHeight}` };
  showImage();
  if (content.value === 'image') {
    clearSelection();
    $('status').textContent = '選択した画像を分割しました。';
  }
});
window.addEventListener('pagehide', event => { if (!event.persisted) for (const url of ownedURLs) URL.revokeObjectURL(url); });
