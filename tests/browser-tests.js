'use strict';
(async () => {
  const results = [];
  /** 条件がfalseなら、検証内容を示す例外を投げます。 */
  const assert = (value, message = 'Assertion failed') => { if (!value) throw Error(message); };
  /** 引数の関数が例外を投げることを確認します。 */
  const throws = fn => { try { fn(); } catch (_) { return; } throw Error('Expected error'); };
  /** 同期・非同期の検証を実行し、ブラウザーの集計結果へ記録します。 */
  const test = async (name, fn) => { try { await fn(); results.push(`PASS ${name}`); } catch (error) { results.push(`FAIL ${name}: ${error.stack}`); } };
  /** 独立した親要素にテスト用のRegionGridを作成して返します。 */
  const create = options => { const host = document.createElement('section'); document.getElementById('fixtures').append(host); return new RegionGrid(host, options); };
  /** PromiseがAbortErrorでrejectすることを確認します。 */
  const aborted = async promise => { try { await promise; } catch (error) { assert(error.name === 'AbortError'); return; } throw Error('Expected AbortError'); };
  await test('independent global and region-only API', () => {
    assert(typeof RegionGrid === 'function' && typeof window.Grid2D === 'undefined');
    const grid = create({ rows: 2, cols: 3, height: 200 });
    assert(grid.element.children.length === 6 && grid.cell(1, 2).parentElement === grid.element);
    assert(grid.setMode === undefined && grid.mode === undefined);
    throws(() => create({ mode: 'table' }));
    const style = getComputedStyle(grid.cell(0, 0));
    assert(style.borderTopWidth === '0px' && style.paddingTop === '0px' && style.backgroundColor === 'rgba(0, 0, 0, 0)');
    assert(getComputedStyle(grid.element).gap === '0px');
  });
  await test('existing image and HTML get a responsive overlay without cloning their content', async () => {
    const host = document.createElement('section'); host.style.width = '400px';
    const image = document.createElement('img'); image.style.cssText = 'display:block;width:100%;height:auto';
    image.src = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="200"><rect width="400" height="200" fill="blue"/></svg>');
    host.append(image); document.getElementById('fixtures').append(host); await image.decode();
    const grid = new RegionGrid(host, { rows: 2, cols: 4, selectionColor: 'red' });
    const checkSize = () => {
      const content = image.getBoundingClientRect(), overlay = grid.element.getBoundingClientRect();
      assert(Math.abs(content.width - overlay.width) < .1 && Math.abs(content.height - overlay.height) < .1);
      assert(Math.abs(content.top - overlay.top) < .1 && Math.abs(content.left - overlay.left) < .1);
    };
    checkSize(); assert(host.firstChild === image && host.querySelectorAll('img').length === 1);
    host.style.width = '600px'; checkSize();
    grid.selectRange(0, 0, 1, 1).merge(0, 0, 2, 2); checkSize();
    const state = grid.save(); assert(state.options.overlay === true); grid.restore(state); checkSize();
    grid.destroy(); assert(host.firstChild === image && host.children.length === 1 && host.style.position === '');
    host.style.position = 'relative';
    const next = new RegionGrid(host, { overlay: false, rows: 1, cols: 1 });
    assert(next.element.style.position !== 'absolute'); next.destroy(); assert(host.style.position === 'relative');
    host.replaceChildren(document.createElement('article')); host.firstChild.style.height = '180px';
    const htmlGrid = new RegionGrid(host); assert(htmlGrid.element.getBoundingClientRect().height === 180); htmlGrid.destroy();
    throws(() => new RegionGrid(host, { overlay: 'auto' }));
  });
  await test('interaction can be suspended without losing selection or touch configuration', () => {
    const host = document.createElement('section'); host.style.cssText = 'width:300px;height:120px';
    const button = document.createElement('button'); button.textContent = 'Underlying action'; host.append(button);
    document.getElementById('fixtures').append(host);
    const grid = new RegionGrid(host, { rows: 2, cols: 3 });
    grid.setTouchGestures(true, { swipe: true }).select(0, 0, { focus: true });
    const before = button.getBoundingClientRect();
    const x = before.left + before.width / 2, y = before.top + before.height / 2;
    assert(document.elementFromPoint(x, y) !== button);
    grid.setInteractionEnabled(false);
    assert(!grid.interactionEnabled && grid.element.inert && document.elementFromPoint(x, y) === button);
    grid.cell(1, 2).click();
    grid.cell(0, 0).dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    assert(grid.selected.row === 0 && grid.selected.col === 0 && !grid.element.querySelector('[tabindex="0"]'));
    let clicked = false; button.addEventListener('click', () => { clicked = true; }); button.click(); assert(clicked);
    grid.select(1, 1); assert(grid.selected.row === 1);
    grid.setInteractionEnabled(true);
    assert(grid.interactionEnabled && !grid.element.inert && grid.element.classList.contains('regiongrid--touch-gestures'));
    grid.cell(0, 2).click(); assert(grid.selected.col === 2);
    throws(() => grid.setInteractionEnabled('false'));
    grid.destroy(); throws(() => grid.setInteractionEnabled());
  });
  await test('selected rectangles use host coordinates and ratios across merges, resize and scrolling', async () => {
    const host = document.createElement('section'); host.style.cssText = 'width:400px;height:200px';
    host.append(document.createElement('p')); document.getElementById('fixtures').append(host);
    const grid = new RegionGrid(host, { rows: 2, cols: 4 });
    assert(grid.getSelectedRect() === null);
    grid.selectRange(0, 1, 1, 2);
    const near = (a, b) => Math.abs(a - b) < .1;
    let rect = grid.getSelectedRect(), ratio = grid.getSelectedRect({ unit: 'ratio' });
    assert(near(rect.left, 100) && near(rect.top, 0) && near(rect.width, 200) && near(rect.height, 200));
    assert(near(ratio.left, .25) && near(ratio.width, .5) && near(ratio.height, 1));
    grid.merge(0, 0, 1, 2).select(0, 1);
    rect = grid.getSelectedRect(); assert(near(rect.left, 0) && near(rect.width, 200) && near(rect.height, 100));
    host.style.width = '800px'; rect = grid.getSelectedRect(); assert(near(rect.width, 400));
    const scroll = window.scrollY; window.scrollBy(0, 40);
    assert(near(grid.getSelectedRect().left, rect.left) && near(grid.getSelectedRect().top, rect.top)); window.scrollTo(0, scroll);
    grid.setSelectionStyle({ outlineColor: 'red', outlineWidth: 3, dimColor: 'rgba(0,0,0,.3)' });
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const style = getComputedStyle(grid.element, '::before');
    assert(near(parseFloat(style.width), 400) && style.borderTopWidth === '3px' && style.pointerEvents === 'none');
    assert(getComputedStyle(grid.cell(1, 3), '::after').backgroundColor === 'rgba(0, 0, 0, 0.3)');
    grid.setOptions({ gap: 10 }); host.style.width = '400px';
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    assert(near(parseFloat(getComputedStyle(grid.element, '::before').width), 195));
    host.style.width = '800px';
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    assert(near(parseFloat(getComputedStyle(grid.element, '::before').width), 395));
    const saved = JSON.stringify(grid.selectionStyle); throws(() => grid.setSelectionStyle({ outlineColor: 'blue', outlineWidth: -1 }));
    assert(JSON.stringify(grid.selectionStyle) === saved);
    throws(() => grid.getSelectedRect({ unit: 'unknown' }));
    host.style.display = 'none'; assert(grid.getSelectedRect({ unit: 'ratio' }) === null); host.style.display = '';
    grid.deselect(); assert(grid.element.dataset.hasSelection === 'false'); grid.destroy();
  });
  await test('layout updates and cell labels preserve data, merges and snapshots with legacy defaults', () => {
    const grid = create({ data: [[1, 2], [3, 4]], height: 160 });
    grid.setCellLabel(0, 0, '受付 <script>').setCellLabel(0, 1, '待合室').merge(0, 0, 1, 2).select(0, 0);
    grid.setOptions({ height: 'auto', cellHeight: 40, gap: 6, label: 'フロア' });
    assert(grid.get(1, 1) === 4 && grid.merges.length === 1 && grid.selected.col === 0 && grid.element.style.gap === '6px');
    assert(grid.cell(0, 0).title === '受付 <script>' && grid.cell(0, 0).getAttribute('aria-label') === '受付 <script>');
    assert(grid.element.getAttribute('aria-label') === 'フロア' && grid.getCellLabel(1, 1) === null);
    const state = JSON.stringify(grid.save());
    throws(() => grid.setOptions({ height: 300, gap: -2 }));
    throws(() => grid.setOptions({ height: 300, unknown: true }));
    assert(JSON.stringify(grid.save()) === state);
    grid.setSelectionStyle({ outlineColor: 'orange', outlineWidth: 2, dimColor: 'rgba(0,0,0,.2)' }).setInteractionEnabled(false);
    const saved = grid.save();
    const restored = create({ rows: 1, cols: 1 }); restored.restore(saved);
    assert(!restored.interactionEnabled && restored.element.inert && restored.selectionStyle.outlineWidth === '2px');
    assert(restored.getCellLabel(0, 1) === '待合室' && restored.selectedRange.cols === 2);
    restored.unmergeAll(); assert(restored.cell(0, 1).title === '待合室');
    restored.setCellLabel(0, 1, null); assert(!restored.cell(0, 1).hasAttribute('title'));
    restored.resize(1, 1).resize(2, 2); assert(restored.getCellLabel(0, 1) === null);
    const legacy = JSON.parse(state); delete legacy.cellLabels; delete legacy.options.selectionStyle; delete legacy.options.interactionEnabled;
    restored.restore(legacy); assert(restored.interactionEnabled && restored.selectionStyle.outlineWidth === '0px' && restored.getCellLabel(0, 0) === null);
    const unchanged = JSON.stringify(restored.save()); const invalid = JSON.parse(state); invalid.cellLabels = { '99,0': 'bad' };
    throws(() => restored.restore(invalid)); assert(JSON.stringify(restored.save()) === unchanged);
    throws(() => grid.setCellLabel(0, 0, {}));
    grid.destroy(); restored.destroy();
  });
  await test('new APIs and saved settings work in both browser and ES Modules builds', async () => {
    const { default: ModuleGrid } = await import('../regiongrid.mjs');
    for (const [Grid, OtherGrid] of [[RegionGrid, ModuleGrid], [ModuleGrid, RegionGrid]]) {
      const host = document.createElement('section'); document.getElementById('fixtures').append(host);
      const grid = new Grid(host, { data: [[1, 2], [3, 4]], height: 120, interactionEnabled: false,
        selectionStyle: { outlineColor: 'blue', outlineWidth: 2, dimColor: 'rgba(0,0,0,.2)' } });
      grid.setOptions({ height: 180, gap: 2, label: '共通API' }).setCellLabel(0, 0, '受付').setCellLabel(1, 1, '倉庫').select(0, 0);
      grid.cell(1, 1).click(); assert(grid.selected.row === 0 && grid.element.inert);
      const rect = grid.getSelectedRect(), ratio = grid.getSelectedRect({ unit: 'ratio' });
      assert(rect.width > 0 && rect.height > 0 && ratio.width > 0 && ratio.width < 1);
      const state = grid.save();
      const target = document.createElement('section'); document.getElementById('fixtures').append(target);
      const restored = new OtherGrid(target); restored.restore(state);
      assert(!restored.interactionEnabled && restored.selectionStyle.outlineColor === 'blue' && restored.cell(0, 0).title === '受付');
      restored.setInteractionEnabled(true).setDropdown(0, 0, ['A', 'B']);
      assert(restored.cell(0, 0).title === '受付');
      restored.setMany([{ row: 1, col: 1, value: 'updated' }]).render();
      assert(restored.cell(1, 1).getAttribute('aria-label') === '倉庫');
      restored.fromArray([[1]]).resize(2, 2); assert(restored.getCellLabel(1, 1) === null);
      grid.destroy(); restored.destroy();
    }
  });
  await test('values, validation, rectangular arrays, shallow row copies', () => {
    const grid = create({ data: [[1, 2], [3, 4]] });
    const object = { ok: true }; grid.set(0, 0, object); assert(grid.get(0, 0) === object);
    const copy = grid.toArray(); copy[0][0] = 9; assert(grid.get(0, 0) === object);
    throws(() => grid.set(-1, 0, 1)); throws(() => grid.resize(0, 2)); throws(() => grid.fromArray([[1], [2, 3]]));
    assert(grid.get(1, 1) === 4);
    grid.set(0, 0, '<img onerror="bad()">'); assert(grid.cell(0, 0).querySelector('img') === null);
  });
  await test('invalid built-in cell descriptors leave data, selection and DOM unchanged', async () => {
    const grid = create({ data: [[1, 2]], height: 100 });
    grid.select(0, 1);
    const invalidDropdown = { type: 'select', options: [{ value: NaN }] };
    const invalidSlice = { type: 'image-slice', src: 'invalid.svg', row: 5, col: 0, rows: 1, cols: 1 };
    let changes = 0;
    grid.host.addEventListener('regiongrid:change', () => changes++);
    for (const value of [invalidDropdown, invalidSlice]) {
      const before = JSON.stringify(grid.save());
      const cell = grid.cell(0, 0);
      for (const update of [
        () => grid.set(0, 0, value),
        () => grid.fromArray([[3, value], [4, 5]]),
        () => grid.setMany([{ row: 0, col: 0, value: 3 }, { row: 0, col: 1, value }]),
        () => grid.setRange([[3, value]], { row: 1, resize: true })
      ]) {
        throws(update);
        assert(JSON.stringify(grid.save()) === before && grid.cell(0, 0) === cell && cell.textContent === '1');
      }
    }
    const beforeLoad = JSON.stringify(grid.save());
    let loadError;
    try { await grid.load([[3, invalidDropdown]]); } catch (error) { loadError = error; }
    assert(loadError instanceof TypeError && JSON.stringify(grid.save()) === beforeLoad && !grid.loading);
    throws(() => grid.setMany([{ row: 0, col: 0, value: 3 }, , { row: 0, col: 1, value: 4 }]));
    throws(() => grid.setRange([[3]], { resize: 'false' }));
    assert(changes === 0 && grid.rows === 1 && grid.cols === 2);
    grid.setMany([{ row: 0, col: 0, value: RegionGrid.dropdown(['A', 'B']) }]);
    assert(grid.cell(0, 0).querySelector('select').value === '0');
  });
  await test('failed initialization restores the original host and permits retry', () => {
    const host = document.createElement('section');
    const content = document.createElement('p'); content.textContent = 'Existing content';
    host.append(content); document.getElementById('fixtures').append(host);
    throws(() => new RegionGrid(host, { render() { throw new Error('Renderer failure'); } }));
    assert(host.style.position === '' && host.children.length === 1 && host.firstChild === content);
    const retry = new RegionGrid(host); retry.destroy();
    assert(host.style.position === '' && host.firstChild === content);
    throws(() => new RegionGrid(host, { data: [[{ type: 'select', options: [{ value: NaN }] }]] }));
    assert(host.style.position === '' && host.children.length === 1);
  });
  await test('dropdowns accept arrays and JSON, preserve typed values and native input interaction', () => {
    const grid = create({ rows: 2, cols: 2 });
    grid.setDropdown(0, 0, [{ value: 1, label: '小' }, { value: 2, label: '<b>大</b>' }], { value: 1 });
    let detail; grid.host.addEventListener('regiongrid:input', event => { detail = event.detail; });
    const select = grid.cell(0, 0).querySelector('select');
    assert(Math.abs(select.getBoundingClientRect().width - grid.cell(0, 0).getBoundingClientRect().width) < .1, `Select width: ${select.getBoundingClientRect().width}, cell: ${grid.cell(0, 0).getBoundingClientRect().width}`);
    assert(Math.abs(select.getBoundingClientRect().height - grid.cell(0, 0).getBoundingClientRect().height) < .1, `Select height: ${select.getBoundingClientRect().height}, cell: ${grid.cell(0, 0).getBoundingClientRect().height}`);
    assert(select.options[1].textContent === '<b>大</b>' && !select.querySelector('b'));
    select.click(); assert(grid.selected === null);
    select.selectedIndex = 1; select.dispatchEvent(new Event('change', { bubbles: true }));
    assert(grid.get(0, 0).value === 2 && detail.value === 2 && detail.previous === 1);
    select.focus(); grid.setDropdownValue(0, 0, 1); assert(document.activeElement === select && select.selectedIndex === 0);
    select.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })); assert(grid.selected === null);
    grid.setDropdown(1, 0, { a: 'A', b: 'B' }, { value: 'b' });
    assert(grid.get(1, 0).value === 'b');
    grid.set(1, 1, { type: 'select', options: [false, true], value: false });
    grid.setDropdownValue(1, 1, true); assert(grid.get(1, 1).value === true);
    throws(() => grid.setDropdownValue(0, 0, 99)); assert(grid.get(0, 0).value === 1);
    throws(() => grid.setDropdown(0, 0, [1, 1])); assert(grid.get(0, 0).value === 1);
    const state = grid.save(); grid.clear().restore(state); assert(grid.get(1, 1).value === true);
    grid.merge(0, 0, 1, 2);
    assert(Math.abs(grid.cell(0, 0).querySelector('select').getBoundingClientRect().width - grid.cell(0, 0).getBoundingClientRect().width) < .1);
    grid.unmergeAll(); assert(grid.cell(0, 0).querySelector('select').selectedIndex === 0);
    grid.setDropdown(0, 1, [], { disabled: true }); assert(grid.cell(0, 1).querySelector('select').disabled);
  });
  await test('image division positions and responsive layout', () => {
    const grid = create({ rows: 2, cols: 3, height: 200 }); grid.host.style.width = '600px';
    grid.splitImage('../assets/coast.svg'); const rect = grid.element.getBoundingClientRect();
    for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) {
      const image = grid.cell(r, c).firstChild.getBoundingClientRect();
      assert(Math.abs(image.left - rect.left) < .1 && Math.abs(image.top - rect.top) < .1);
      assert(Math.abs(image.width - 600) < .1 && Math.abs(image.height - 200) < .1);
    }
    grid.host.style.width = '720px'; assert(Math.abs(grid.cell(1, 2).firstChild.getBoundingClientRect().width - 720) < .1);
    grid.splitImage('../assets/coast.svg', { rows: 3, cols: 5 }); assert(grid.element.children.length === 15);
    grid.fromArray(JSON.parse(JSON.stringify(grid.toArray()))); assert(grid.get(2, 4).type === 'image-slice');
  });
  await test('click events, selection color, deselect, keyboard navigation', () => {
    const grid = create({ rows: 2, cols: 3, selectionColor: 'rgba(255, 0, 0, 0.35)' });
    let detail; grid.host.addEventListener('regiongrid:select', event => { detail = event.detail; });
    grid.cell(1, 1).click(); assert(detail.row === 1 && detail.col === 1 && detail.grid === grid);
    assert(getComputedStyle(grid.cell(1, 1), '::after').backgroundColor === 'rgba(255, 0, 0, 0.35)');
    grid.cell(1, 1).dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    assert(grid.selected.col === 2 && grid.cell(1, 1).getAttribute('aria-pressed') === 'false');
    grid.deselect(); assert(grid.selected === null && grid.cell(0, 0).tabIndex === 0);
    grid.setSelectionColor(null); throws(() => grid.setSelectionColor('bad-color'));
  });
  await test('border validation, partial changes, reset', () => {
    const grid = create({ border: { width: 3, color: 'red', style: 'dashed' } });
    assert(getComputedStyle(grid.cell(0, 0)).borderTopWidth === '3px');
    throws(() => grid.setBorder({ width: -1 })); assert(grid.border.width === '3px');
    grid.setBorder({ width: null }); assert(getComputedStyle(grid.cell(0, 0)).borderTopWidth === '0px');
  });
  await test('CSS lengths are validated and auto is normalized before creating or restoring layout', () => {
    throws(() => create({ height: 'not-a-length' })); throws(() => create({ cellHeight: '-5px' }));
    throws(() => create({ cellHeight: ' AUTO ' }));
    const grid = create({ height: ' AUTO ', cellHeight: ' 40px ' });
    assert(!grid.element.classList.contains('regiongrid--fit'));
    assert(grid.cell(0, 0).getBoundingClientRect().height >= 40);
    const before = JSON.stringify(grid.save()), bad = grid.save(); bad.options.height = 'not-a-length';
    throws(() => grid.restore(bad)); assert(JSON.stringify(grid.save()) === before);
  });
  await test('range, batch, resize, and clear', () => {
    const grid = create({ rows: 2, cols: 2 });
    grid.setRange([[1, 2]], { row: 1, col: 1, resize: true }); assert(grid.cols === 3 && grid.get(1, 2) === 2);
    throws(() => grid.setMany([{ row: 0, col: 0, value: 9 }, { row: 9, col: 9, value: 9 }])); assert(grid.get(0, 0) === null);
    grid.setMany([{ row: 0, col: 0, value: 7 }]); grid.resize(1, 1); assert(grid.get(0, 0) === 7);
    grid.clear(); assert(grid.get(0, 0) === null);
  });
  await test('border visibility, thickness, and color can be changed independently', () => {
    const grid = create();
    grid.setBorder({ width: 3, color: '#ff0000', style: 'solid' });
    assert(getComputedStyle(grid.cell(0, 0)).borderTopColor === 'rgb(255, 0, 0)');
    grid.setBorder({ width: 0 }); assert(getComputedStyle(grid.cell(0, 0)).borderTopWidth === '0px');
    grid.setBorder({ width: 3, style: 'none' }); assert(getComputedStyle(grid.cell(0, 0)).borderTopWidth === '0px');
    grid.setBorder({ style: 'solid' }); assert(getComputedStyle(grid.cell(0, 0)).borderTopWidth === '3px');
  });
  await test('background precedence and null resets are independent of setting order', () => {
    const grid = create({ rows: 3, cols: 4, backgroundColor: 'white' });
    grid.setCellBackground(1, 2, 'red').setRowBackground(1, 'green').setColumnBackground(2, 'blue');
    assert(grid.getCellBackground(1, 2) === 'red' && grid.getCellBackground(1, 1) === 'green' && grid.getCellBackground(0, 2) === 'blue');
    assert(getComputedStyle(grid.cell(1, 2)).backgroundColor === 'rgb(255, 0, 0)');
    grid.setCellBackground(1, 2, null); assert(grid.getCellBackground(1, 2) === 'green');
    grid.setRowBackground(1, null); assert(grid.getCellBackground(1, 2) === 'blue');
    grid.setColumnBackground(2, null); assert(grid.getCellBackground(1, 2) === 'white');
    grid.setCellBackground(1, 2, 'transparent'); assert(grid.getCellBackground(1, 2) === 'transparent');
    grid.setCellBackground(1, 2, null).setBackgroundColor(null); assert(grid.getCellBackground(1, 2) === null);
    throws(() => grid.setRowBackground(99, 'red')); throws(() => grid.setColumnBackground(-1, 'red'));
    throws(() => grid.setCellBackground(0, 0, 'bad-color')); assert(grid.getCellBackground(0, 0) === null);
    assert(grid.element.querySelectorAll('[aria-pressed="true"]').length === 0);
  });
  await test('backgrounds survive content changes, merges, and snapshots, with legacy compatibility', () => {
    const grid = create({ rows: 3, cols: 4 });
    grid.setBackgroundColor('white').setRowBackground(1, 'green').setColumnBackground(2, 'blue').setCellBackground(1, 2, 'red');
    grid.merge(0, 1, 2, 2); assert(getComputedStyle(grid.cell(1, 2)).backgroundColor === 'rgb(255, 255, 255)');
    grid.unmergeAll(); assert(getComputedStyle(grid.cell(1, 2)).backgroundColor === 'rgb(255, 0, 0)');
    grid.render().clear().fromArray([[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12]]);
    assert(grid.getCellBackground(1, 2) === 'red');
    const state = grid.save(); state.backgrounds.cells['1,2'] = 'yellow'; assert(grid.getCellBackground(1, 2) === 'red');
    grid.restore(state); assert(grid.getCellBackground(1, 2) === 'yellow');
    const before = JSON.stringify(grid.save()), bad = grid.save(); bad.backgrounds.rows['99'] = 'pink';
    throws(() => grid.restore(bad)); assert(JSON.stringify(grid.save()) === before);
    bad.backgrounds.rows = {}; bad.backgrounds.cells['1,2'] = 'bad-color';
    throws(() => grid.restore(bad)); assert(JSON.stringify(grid.save()) === before);
    grid.resize(1, 1).resize(3, 4); assert(grid.getCellBackground(1, 2) === 'white');
    delete state.backgrounds; grid.restore(state); assert(grid.getCellBackground(1, 2) === null);
  });
  await test('records and items adapters', () => {
    const grid = create(); grid.fromRecords([{ person: { name: 'Alice' }, n: 2 }], { columns: ['person.name', { key: 'n', map: n => n * 3 }] });
    assert(grid.get(0, 0) === 'Alice' && grid.get(0, 1) === 6);
    grid.fromRecords([], { columns: ['id'] }); assert(grid.rows === 1 && grid.cols === 1);
    grid.fromItems([1, 2, 3], { cols: 2 }); assert(grid.get(1, 0) === 3 && grid.get(1, 1) === null);
  });
  await test('load URL options, nested response, and errors', async () => {
    const grid = create(); let request;
    await grid.load('/api/test', { format: 'items', select: 'data.items', cols: 2, fetch: async (url, init) => { request = init; return { ok: true, json: async () => ({ data: { items: [1, 2] } }) }; } });
    assert(grid.get(0, 1) === 2 && request.signal instanceof AbortSignal && !grid.loading);
    try { await grid.load('/broken', { fetch: async () => ({ ok: false, status: 500 }) }); throw Error('Expected error'); }
    catch (error) { assert(error.message.includes('HTTP 500') && grid.get(0, 1) === 2 && grid.error === error); }
  });
  await test('stale loads, explicit abort, and destroy', async () => {
    const grid = create(); let resolveOld;
    const first = grid.load(() => new Promise(resolve => { resolveOld = resolve; })); const canceled = aborted(first);
    await grid.load(Promise.resolve([[5]])); await canceled; resolveOld([[2]]); await Promise.resolve(); assert(grid.get(0, 0) === 5);
    const pending = grid.load(() => new Promise(() => {})); grid.cancelLoad(); await aborted(pending);
    const last = grid.load(() => new Promise(() => {})); grid.destroy(); await aborted(last); assert(!grid.loading);
  });
  await test('custom renderer, DOM clones, destroy, and reinitialization', () => {
    const grid = create({ data: [[{ text: 'Hi' }]], render(value) { const node = document.createElement('strong'); node.textContent = value.text; return node; } });
    assert(grid.cell(0, 0).textContent === 'Hi'); throws(() => grid.splitImage('../assets/coast.svg'));
    const host = grid.host; grid.destroy(); grid.destroy(); throws(() => grid.get(0, 0));
    const next = new RegionGrid(host, { rows: 1, cols: 1 }); const node = document.createElement('em'); node.textContent = 'DOM'; next.set(0, 0, node); assert(next.cell(0, 0).firstChild !== node);
  });
  await test('merged cells retain data, reject overlaps, and restore layout on unmerge', () => {
    const grid = create({ data: [[1, 2, 3], [4, 5, 6]], height: 200 });
    grid.host.style.width = '600px';
    grid.merge(0, 0, 2, 2);
    assert(grid.cell(1, 1) === grid.cell(0, 0));
    assert(grid.cell(0, 0).getBoundingClientRect().width === 400);
    assert(grid.cell(0, 0).getBoundingClientRect().height === 200);
    assert(grid.element.querySelectorAll('[hidden]').length === 3);
    assert(grid.get(1, 1) === 5 && grid.cell(1, 1).textContent === '1');
    throws(() => grid.merge(0, 1, 1, 2)); throws(() => grid.merge(0, 2, 2, 2));
    assert(grid.merges.length === 1);
    const copy = grid.merges; copy[0].rows = 99; assert(grid.merges[0].rows === 2);
    grid.set(1, 1, 50); grid.unmerge(1, 1);
    assert(grid.cell(1, 1).textContent === '50' && grid.cell(1, 1) !== grid.cell(0, 0));
    grid.merge(0, 0, 2, 2).resize(1, 3); assert(grid.merges.length === 0);
    grid.merge(0, 0, 1, 2).fromArray([[7, 8, 9]]); assert(grid.merges.length === 0);
    grid.merge(0, 0, 1, 2).unmergeAll(); assert(grid.merges.length === 0);
    grid.merge(0, 0, 1, 2).select(0, 0).unmerge(0, 0);
    const state = grid.save(); grid.restore(state); assert(grid.selectedRange.cols === 1);
  });
  await test('contiguous merged image slices keep the original image coordinates', () => {
    const grid = create({ rows: 3, cols: 4, height: 300 }); grid.host.style.width = '400px';
    grid.splitImage('../assets/coast.svg').merge(1, 1, 2, 2);
    const outer = grid.element.getBoundingClientRect(), image = grid.cell(1, 1).firstChild.getBoundingClientRect();
    assert(Math.abs(image.left - outer.left) < .1 && Math.abs(image.top - outer.top) < .1);
    assert(Math.abs(image.width - 400) < .1 && Math.abs(image.height - 300) < .1);
    grid.unmerge(2, 2); assert(grid.cell(2, 2).firstChild.style.width === '400%');
  });
  await test('range selection expands across merged regions, copies data, and has one tab stop', () => {
    const grid = create({ data: [[1, 2, 3], [4, 5, 6], [7, 8, 9]] });
    grid.merge(0, 1, 2, 2);
    let rangeEvent; grid.host.addEventListener('regiongrid:rangeselect', event => { rangeEvent = event.detail; });
    grid.selectRange(2, 0, 1, 1, { focus: true });
    assert(JSON.stringify(grid.selectedRange) === JSON.stringify({ row: 0, col: 0, rows: 3, cols: 3 }));
    assert(rangeEvent.range.rows === 3 && rangeEvent.grid === grid);
    assert(grid.element.querySelectorAll('[tabindex="0"]').length === 1);
    assert(grid.cell(0, 1).getAttribute('aria-pressed') === 'true');
    const values = grid.getSelectedData(); values[0][0] = 99; assert(grid.get(0, 0) === 1);
    const range = grid.selectedRange; range.rows = 99; assert(grid.selectedRange.rows === 3);
    throws(() => grid.selectRange(0, 0, 9, 9)); assert(grid.selectedRange.rows === 3);
    grid.deselect(); assert(grid.selectedRange === null && grid.getSelectedData().length === 0);
    grid.select(1, 2); assert(grid.selected.row === 0 && grid.selected.col === 1 && grid.selectedRange.rows === 2);
    grid.resize(1, 1); assert(grid.selectedRange === null);
  });
  await test('Shift click and keyboard extend, contract, and navigate merged cells', () => {
    const grid = create({ rows: 3, cols: 4 });
    grid.cell(0, 0).click();
    grid.cell(1, 2).dispatchEvent(new MouseEvent('click', { shiftKey: true, bubbles: true }));
    assert(grid.selectedRange.rows === 2 && grid.selectedRange.cols === 3);
    const key = (name, shiftKey = false) => grid.cell(grid.selected.row, grid.selected.col).dispatchEvent(new KeyboardEvent('keydown', { key: name, shiftKey, bubbles: true, cancelable: true }));
    key('ArrowLeft', true); assert(grid.selectedRange.cols === 2);
    key('ArrowRight'); assert(grid.selectedRange.cols === 1);
    grid.merge(0, 0, 2, 2).select(0, 0); key('ArrowRight'); assert(grid.selected.col === 2);
    grid.select(0, 0); key('ArrowDown'); assert(grid.selected.row === 2);
    key('Escape'); assert(grid.selectedRange === null);
  });
  await test('row and column selection supports multiple indices, validation, and shortcuts', () => {
    const grid = create({ rows: 4, cols: 5 });
    grid.selectRow(2); assert(grid.selectedRange.row === 2 && grid.selectedRange.rows === 1 && grid.selectedRange.cols === 5);
    grid.selectRow(3, { endRow: 1 }); assert(grid.selectedRange.row === 1 && grid.selectedRange.rows === 3);
    grid.selectColumn(2); assert(grid.selectedRange.col === 2 && grid.selectedRange.rows === 4 && grid.selectedRange.cols === 1);
    grid.selectColumn(3, { endCol: 1 }); assert(grid.selectedRange.col === 1 && grid.selectedRange.cols === 3);
    throws(() => grid.selectRow(-1)); throws(() => grid.selectColumn(1, { endCol: 99 })); assert(grid.selectedRange.cols === 3);
    grid.select(1, 2);
    const space = options => grid.cell(grid.selected.row, grid.selected.col).dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true, ...options }));
    space({ shiftKey: true }); assert(grid.selectedRange.rows === 1 && grid.selectedRange.cols === 5);
    space({ ctrlKey: true }); assert(grid.selectedRange.rows === 4 && grid.selectedRange.cols === 1);
    space({ ctrlKey: true, shiftKey: true }); assert(grid.selectedRange.rows === 4 && grid.selectedRange.cols === 5);
    grid.merge(0, 0, 2, 2).selectRow(1); assert(grid.selectedRange.row === 0 && grid.selectedRange.rows === 2);
    grid.selectColumn(1); assert(grid.selectedRange.col === 0 && grid.selectedRange.cols === 2);
  });
  await test('readonly cells are skipped by selection APIs, keyboard, pointer input and snapshots', () => {
    const grid = create({ data: [[1, 2, 3, 4], [5, 6, 7, 8]], height: 120,
      readonlyCells: [{ row: 0, col: 0 }, { row: 0, col: 2 }, { row: 1, col: 3 }] });
    grid.host.style.width = '300px';
    const locked = grid.cell(0, 0);
    assert(locked.dataset.readonly === 'true' && locked.getAttribute('aria-disabled') === 'true');
    assert(locked.tabIndex === -1 && grid.cell(0, 1).tabIndex === 0);
    let selections = 0;
    grid.host.addEventListener('regiongrid:select', () => selections++);
    locked.click(); grid.select(0, 0, { focus: true });
    assert(!grid.selected && !selections);

    const key = name => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }));
    grid.select(0, 1, { focus: true }); key('ArrowRight');
    assert(grid.selected.col === 3 && document.activeElement === grid.cell(0, 3));
    key('Home'); assert(grid.selected.col === 1);
    grid.selectRange(0, 0, 1, 3, { focus: true });
    assert(grid.selected.row === 1 && grid.selected.col === 2 && document.activeElement === grid.cell(1, 2));
    assert(JSON.stringify(grid.getSelectedData()) === '[[null,2,null,4],[5,6,7,null]]');
    assert(grid.cell(1, 3).getAttribute('aria-pressed') === 'false');
    const snapshot = grid.save();
    grid.setCellReadonly(1, 3, false).deselect().restore(snapshot);
    assert(grid.selectedRange.cols === 4 && grid.selected.col === 2 && grid.isCellReadonly(1, 3));
    grid.set(0, 0, 'changed'); assert(grid.get(0, 0) === 'changed' && grid.isCellReadonly(0, 0));

    grid.deselect().setTouchGestures();
    const currentLocked = grid.cell(0, 0);
    const currentRect = currentLocked.getBoundingClientRect();
    const touch = type => currentLocked.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType: 'touch', pointerId: 5,
      clientX: currentRect.left + 3, clientY: currentRect.top + 3, button: 0, isPrimary: true }));
    touch('pointerdown'); touch('pointerup');
    assert(grid.selected === null);

    grid.setTouchGestures(false);
    function mouse(type, cell, target) {
      const bounds = cell.getBoundingClientRect();
      target.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerType: 'mouse', pointerId: 6,
        clientX: bounds.left + 3, clientY: bounds.top + 3, button: 0, isPrimary: true }));
    }
    const start = grid.cell(0, 1), blocked = grid.cell(0, 2), end = grid.cell(0, 3);
    mouse('pointerdown', currentLocked, currentLocked); mouse('pointermove', start, document); mouse('pointerup', start, document);
    assert(grid.selected === null, 'A readonly cell cannot start a range drag');
    mouse('pointerdown', start, start); mouse('pointermove', blocked, document); mouse('pointermove', end, document); mouse('pointerup', end, document);
    assert(JSON.stringify(grid.getSelectedData()) === '[[2,null,4]]');
    grid.select(0, 1, { focus: true });
    let change;
    grid.host.addEventListener('regiongrid:change', event => { change = event.detail; });
    grid.setCellReadonly(0, 1);
    assert(grid.selected === null && change.action === 'readonly' && change.readonly);
    assert(document.activeElement === grid.cell(0, 3));
    grid.merge(1, 2, 1, 2);
    assert(grid.isCellReadonly(1, 2) && grid.cell(1, 2).getAttribute('aria-disabled') === 'true');
    grid.selectRow(1); assert(JSON.stringify(grid.getSelectedData()) === '[[5,6,null,null]]');
    grid.unmerge(1, 2); assert(!grid.isCellReadonly(1, 2) && grid.isCellReadonly(1, 3));
    grid.resize(1, 3).resize(2, 4); assert(!grid.isCellReadonly(1, 3) && grid.isCellReadonly(0, 0));
    const { readonlyCells, ...legacySnapshot } = snapshot;
    grid.restore(legacySnapshot);
    assert(!grid.isCellReadonly(0, 0));
    throws(() => grid.setCellReadonly(0, 0, 'true'));
    throws(() => create({ readonlyCells: [{ row: 9, col: 9 }] }));
  });
  await test('readonly rows and columns stay unselectable while updates, refreshes and snapshots work', async () => {
    const grid = create();
    const fetchRecords = values => grid.load(Promise.resolve(values.map(([id, status, note]) => ({ id, status, note }))), {
      format: 'records', columns: ['id', { key: 'status', map: value => RegionGrid.dropdown(['new', 'done'], { value }) }, 'note']
    });
    await fetchRecords([[10, 'new', 'A'], [20, 'done', 'B'], [30, 'new', 'C']]);
    grid.setColumnReadonly(0).setRowReadonly(1).setCellReadonly(0, 2);
    assert(grid.isCellReadonly(1, 0) && grid.isCellReadonly(0, 2) && !grid.isCellReadonly(0, 1));
    const select = grid.cell(1, 1).querySelector('select');
    assert(!select.disabled && !grid.cell(1, 1).hasAttribute('aria-disabled'));
    grid.select(1, 1); assert(grid.selected === null);
    select.selectedIndex = 0;
    select.dispatchEvent(new Event('change', { bubbles: true }));
    assert(grid.get(1, 1).value === 'new' && grid.selected === null);
    grid.set(0, 0, 999).setDropdownValue(1, 1, 'done').clear(1, 2);
    assert(grid.get(0, 0) === 999 && grid.get(1, 1).value === 'done' && grid.get(1, 2) === null);
    grid.swap(0, 0, 2, 2).setMany([{ row: 2, col: 2, value: 'D' }, { row: 1, col: 2, value: 'X' }]);
    assert(grid.get(0, 0) === 'C' && grid.get(2, 2) === 'D' && grid.get(1, 2) === 'X');
    grid.setRange([['E', 'F']], { row: 1, col: 2, resize: true }).setRange([[100]], { row: 3, col: 0, resize: true });
    assert(grid.get(1, 2) === 'E' && grid.get(1, 3) === 'F' && grid.get(3, 0) === 100);
    grid.set(1, 1, 'confirmed');
    assert(grid.cell(1, 1).getAttribute('aria-disabled') === 'true');
    grid.setDropdown(1, 1, ['new', 'done'], { value: 'done' });
    assert(!grid.cell(1, 1).querySelector('select').disabled && !grid.cell(1, 1).hasAttribute('aria-disabled'));
    grid.merge(0, 0, 1, 2);
    grid.setDropdownValue(0, 1, 'done');
    assert(grid.isCellReadonly(0, 1) && grid.get(0, 1).value === 'done');
    grid.unmergeAll();
    grid.selectColumn(0); assert(grid.selected === null);
    grid.selectRange(0, 0, 2, 2); assert(grid.getSelectedData()[1].every(value => value === null));
    const snapshot = JSON.parse(JSON.stringify(grid.save()));
    assert(grid.isCellReadonly(3, 0) && grid.isCellReadonly(1, 3));
    grid.clear();
    assert(grid.toArray().flat().every(value => value === null) && grid.isCellReadonly(1, 2));

    await fetchRecords([[11, 'new', 'AA'], [21, 'new', 'BB']]);
    assert(grid.get(0, 0) === 11 && grid.get(1, 2) === 'BB' && grid.isCellReadonly(1, 1));
    assert(!grid.cell(1, 1).querySelector('select').disabled);
    grid.setColumnReadonly(0, false);
    assert(!grid.isCellReadonly(0, 0) && grid.isCellReadonly(1, 0));
    grid.setRowReadonly(1, false).setDropdownValue(1, 1, 'done');
    assert(!grid.cell(1, 1).querySelector('select').disabled && grid.get(1, 1).value === 'done');
    grid.restore(snapshot);
    assert(grid.isCellReadonly(1, 1) && grid.isCellReadonly(2, 0) && grid.isCellReadonly(0, 2));
    assert(!grid.cell(1, 1).querySelector('select').disabled && grid.get(1, 2) === 'E');
    throws(() => grid.setRowReadonly(9)); throws(() => grid.setColumnReadonly(0, 'yes'));
  });
  await test('pointer drag selects a range and suppresses its following click', () => {
    const grid = create({ rows: 2, cols: 3, height: 120 }); grid.host.style.width = '300px';
    const first = grid.cell(0, 0).getBoundingClientRect(), last = grid.cell(1, 2).getBoundingClientRect();
    const pointer = (target, type, rect) => target.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 7, isPrimary: true, button: 0, clientX: rect.left + 10, clientY: rect.top + 10 }));
    pointer(grid.cell(0, 0), 'pointerdown', first);
    pointer(document, 'pointermove', last); pointer(document, 'pointerup', last);
    grid.cell(1, 2).click();
    assert(grid.selectedRange.rows === 2 && grid.selectedRange.cols === 3);
    pointer(grid.cell(0, 0), 'pointerdown', first); pointer(document, 'pointerup', first); grid.cell(0, 0).click();
    assert(grid.selectedRange.rows === 1 && grid.selectedRange.cols === 1);
    pointer(grid.cell(0, 0), 'pointerdown', first); grid.destroy();
    pointer(document, 'pointermove', last); assert(grid._stopDrag === null);
  });
  await test('opt-in touch gestures report pinch, double tap, hold and swipe without extra selection', async () => {
    const grid = create({ rows: 2, cols: 3, height: 120 });
    grid.host.style.width = '300px';
    const events = { select: [], pinch: [], doubletap: [], longpress: [], swipe: [] };
    for (const [name, details] of Object.entries(events)) {
      grid.host.addEventListener(`regiongrid:${name}`, event => details.push(event.detail));
    }
    const point = (row, col) => {
      const rect = grid.cell(row, col).getBoundingClientRect();
      return { clientX: rect.left + 20, clientY: rect.top + 20 };
    };
    const touch = (type, position, pointerId = 1, target = document) => {
      target.dispatchEvent(new PointerEvent(type, { ...position, pointerType: 'touch', pointerId, isPrimary: pointerId === 1, bubbles: true, cancelable: true, button: 0 }));
    };
    const down = (row, col, id = 1) => touch('pointerdown', point(row, col), id, grid.cell(row, col));
    const tap = (row, col) => { down(row, col); touch('pointerup', point(row, col)); };
    const waitForHold = () => new Promise(resolve => setTimeout(resolve, 520));

    throws(() => grid.setTouchGestures(true, { swipe: 'yes' }));
    assert(grid.setTouchGestures() === grid && getComputedStyle(grid.element).touchAction === 'none');
    tap(0, 0); tap(0, 0);
    assert(events.doubletap.length === 1 && events.doubletap[0].cell.col === 0 && events.select.length === 1);
    touch('click', point(0, 0), 1, grid.cell(0, 0));
    assert(events.select.length === 1, 'Touch-generated click should not select again');

    down(0, 0); down(0, 1, 2);
    touch('pointermove', point(0, 2), 2);
    touch('pointerup', point(0, 2), 2);
    touch('pointerup', point(0, 0));
    assert(events.pinch.map(event => event.phase).join(',') === 'start,move,end');
    assert(events.pinch[0].scale === 1 && events.pinch[1].scale === 2 && events.pinch[2].scale === 2);
    assert(events.select.length === 1, 'Pinch should not select cells');

    down(0, 0); down(0, 1, 2);
    touch('pointercancel', point(0, 0)); touch('pointerup', point(0, 1), 2);
    assert(events.pinch.at(-1).phase === 'cancel');
    down(0, 0); down(0, 1, 2);
    grid.setTouchGestures(false).setTouchGestures();
    assert(events.pinch.at(-1).phase === 'cancel');

    down(0, 1);
    await waitForHold();
    touch('pointerup', point(0, 1));
    assert(events.longpress.length === 1 && events.longpress[0].cell.col === 1 && events.select.length === 1);

    down(0, 0); touch('pointermove', point(1, 2)); touch('pointerup', point(1, 2));
    assert(grid.selectedRange.rows === 2 && grid.selectedRange.cols === 3 && events.swipe.length === 0);
    const selectionCount = events.select.length;
    grid.setTouchGestures(true, { swipe: true });
    down(0, 0); touch('pointermove', point(0, 2)); touch('pointerup', point(0, 2));
    assert(events.swipe.length === 1 && events.swipe[0].direction === 'right' && events.swipe[0].deltaX === 200);
    assert(events.select.length === selectionCount, 'Swipe should not select a range');

    down(0, 0); grid.destroy();
    await waitForHold();
    assert(events.longpress.length === 1, 'Destroy should cancel a pending hold');
  });
  await test('viewport hit testing handles merged cells, gaps, outside points, and scrolling', () => {
    const grid = create({ rows: 2, cols: 3, height: 120, gap: 10 }); grid.host.style.width = '320px';
    grid.merge(0, 0, 2, 2);
    const a = grid.cell(0, 0).getBoundingClientRect(), b = grid.cell(0, 2).getBoundingClientRect();
    assert(grid.getCellFromPoint(a.right - 1, a.bottom - 1).col === 0);
    assert(grid.getCellFromPixel({ left: b.left + 1, top: b.top + 1 }).col === 2);
    assert(grid.getCellFromPoint(a.right + 5, a.top + 1) === null);
    assert(grid.getCellFromPoint(-1, -1) === null); throws(() => grid.getCellFromPoint(NaN, 0));
    window.scrollTo(0, 100);
    const after = grid.cell(0, 2).getBoundingClientRect();
    assert(grid.getCellFromPoint(after.left + 1, after.top + 1).col === 2);
    window.scrollTo(0, 0);
  });
  await test('swap validates both coordinates and preserves merge geometry', () => {
    const grid = create({ data: [[1, 2], [3, 4]] });
    throws(() => grid.swap(0, 0, 9, 9)); assert(grid.get(0, 0) === 1);
    grid.merge(0, 0, 1, 2).swap(0, 0, 1, 1);
    assert(grid.get(0, 0) === 4 && grid.get(1, 1) === 1 && grid.cell(0, 0).textContent === '4' && grid.merges.length === 1);
  });
  await test('snapshot round trips data, styles, merges, and selection with independent copies', () => {
    const grid = create({ data: [[{ n: 1 }, 2], [3, 4]], height: 240, gap: 4, label: 'Saved grid', border: { width: 2, color: 'blue' }, selectionColor: 'red' });
    grid.merge(0, 0, 1, 2).selectRange(1, 1, 0, 0);
    const snapshot = grid.save(), stored = JSON.parse(JSON.stringify(snapshot));
    snapshot.data[0][0].n = 99; assert(grid.get(0, 0).n === 1);
    grid.fromArray([[0]]).setBorder({ radius: 8 }).setSelectionColor(null).restore(stored);
    assert(grid.rows === 2 && grid.cols === 2 && grid.merges.length === 1 && grid.get(0, 0).n === 1);
    assert(grid.selectedRange.rows === 2 && grid._anchor.row === 1 && grid.selected.row === 0);
    assert(grid.border.radius === undefined && grid.border.width === '2px' && grid.element.style.height === '240px');
    assert(grid.element.style.getPropertyValue('--regiongrid-selection-color') === 'red' && grid.element.getAttribute('aria-label') === 'Saved grid');
    stored.data[0][0].n = 88; assert(grid.get(0, 0).n === 1);
    const bad = grid.save(); bad.merges.push({ row: 0, col: 1, rows: 2, cols: 1 });
    const before = JSON.stringify(grid.save()); throws(() => grid.restore(bad)); assert(JSON.stringify(grid.save()) === before);
    bad.merges = []; bad.selection.focus.row = 99; throws(() => grid.restore(bad)); assert(JSON.stringify(grid.save()) === before);
    grid.set(0, 0, document.createElement('div')); throws(() => grid.save());
    grid.set(0, 0, undefined); throws(() => grid.save());
    const cyclic = {}; cyclic.self = cyclic; grid.set(0, 0, cyclic); throws(() => grid.save());
  });
  await test('restore cancels pending loads and preserves custom renderers', async () => {
    const grid = create({ data: [[1]], render: value => `custom ${value}` });
    const saved = grid.save();
    const pending = grid.load(() => new Promise(() => {})); const canceled = aborted(pending);
    grid.restore(saved); await canceled;
    assert(grid.cell(0, 0).textContent === 'custom 1' && !grid.loading);
  });
  await test('ES Modules build supports merging and snapshot restoration independently', async () => {
    const { default: ModuleGrid, RegionGrid: NamedGrid } = await import('../regiongrid.mjs');
    assert(ModuleGrid === NamedGrid && ModuleGrid !== window.RegionGrid);
    const host = document.createElement('div'); document.getElementById('fixtures').append(host);
    const grid = new ModuleGrid(host, { data: [[1, 2], [3, 4]] });
    grid.merge(0, 0, 1, 2).selectRange(0, 0, 1, 1);
    const state = grid.save(); grid.clear().unmergeAll().restore(state);
    assert(grid.merges.length === 1 && grid.selectedRange.rows === 2 && grid.get(1, 1) === 4);
    grid.destroy();
  });
  await test('main demo switches between HTML, Canvas and images and keeps its grid controls', async () => {
    const frame = document.getElementById('demo');
    if (!frame.contentWindow.demoGrid) await new Promise(resolve => frame.addEventListener('load', resolve, { once: true }));
    const win = frame.contentWindow, doc = frame.contentDocument;
    assert(win.Grid2D === undefined && win.demoGrid.rows === 4);
    const content = doc.getElementById('content');
    const imagePicker = doc.getElementById('image-picker');
    const choose = value => {
      content.value = value;
      content.dispatchEvent(new win.Event('change', { bubbles: true }));
      assert(!doc.getElementById(value).hidden);
      assert(Array.from(doc.querySelectorAll('#picture > .panel:not([hidden])')).length === 1);
    };
    assert(content.value === 'cards' && imagePicker.hidden);
    assert(!Array.from(doc.links).some(link => new URL(link.href).pathname.includes('/samples/')));
    win.demoGrid.cell(1, 2).click(); assert(doc.getElementById('coordinates').textContent.includes('列 2'));
    doc.getElementById('rows').value = 3; doc.getElementById('cols').value = 5;
    doc.getElementById('settings').dispatchEvent(new win.Event('submit', { bubbles: true, cancelable: true }));
    assert(win.demoGrid.rows === 3 && win.demoGrid.cols === 5);
    win.demoGrid.cell(0, 0).click(); doc.getElementById('clear-selection').click(); assert(win.demoGrid.selected === null);
    win.demoGrid.select(1, 2); doc.getElementById('select-row').click(); assert(win.demoGrid.selectedRange.cols === 5);
    doc.getElementById('select-column').click(); assert(win.demoGrid.selectedRange.rows === 3);
    win.demoGrid.selectRange(0, 0, 1, 1); doc.getElementById('merge-selection').click(); assert(win.demoGrid.merges.length === 1);
    doc.getElementById('save-state').click(); doc.getElementById('unmerge-selection').click(); assert(win.demoGrid.merges.length === 0);
    choose('table');
    doc.getElementById('restore-state').click(); assert(win.demoGrid.merges.length === 1 && win.demoGrid.selectedRange.rows === 2);
    assert(content.value === 'cards' && !doc.getElementById('cards').hidden);

    frame.style.width = '390px';
    choose('table');
    assert(doc.querySelector('table').rows.length === 5);
    choose('chart');
    await new Promise(resolve => win.requestAnimationFrame(() => win.requestAnimationFrame(resolve)));
    const canvas = doc.getElementById('shipments');
    const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    assert(pixels.some((channel, index) => index % 4 === 3 && channel > 0), 'Canvas chart should be drawn');

    choose('image');
    assert(!imagePicker.hidden);
    const image = doc.getElementById('surface-image');
    await image.decode();
    const files = new win.DataTransfer();
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="160"><rect width="320" height="160" fill="teal"/></svg>';
    files.items.add(new win.File([svg], 'test-image.svg', { type: 'image/svg+xml' }));
    const upload = doc.getElementById('image-file');
    upload.files = files.files;
    const loaded = new Promise(resolve => image.addEventListener('load', resolve, { once: true }));
    upload.dispatchEvent(new win.Event('change', { bubbles: true }));
    await loaded;
    const bounds = image.getBoundingClientRect();
    assert(image.alt === 'test-image.svg' && Math.abs(bounds.width / bounds.height - 2) < .01);
    assert(Math.abs(win.demoGrid.element.getBoundingClientRect().width - bounds.width) < .1);
    assert(doc.documentElement.scrollWidth <= 390);
  });
  await test('function guide and scenario demos are separate, linked and usable', async () => {
    const frame = document.createElement('iframe'); frame.style.cssText = 'width:1100px;height:760px';
    const loaded = new Promise(resolve => frame.addEventListener('load', resolve, { once: true }));
    frame.src = '../guide.html'; document.body.append(frame); await loaded;
    const guide = frame.contentDocument;
    const documented = Array.from(guide.querySelectorAll('[data-function]'), section => section.dataset.function).sort();
    const expected = Object.entries(Object.getOwnPropertyDescriptors(RegionGrid.prototype)).filter(([name, descriptor]) => !name.startsWith('_') && typeof descriptor.value === 'function').map(([name]) => name).concat('image', 'dropdown').sort();
    assert(JSON.stringify(documented) === JSON.stringify(expected), 'Guide must cover all public functions');
    assert(!guide.querySelector('[data-demo], .demo-editor'), 'The function guide should contain reference content');
    const referenceLinks = Array.from(guide.querySelectorAll('.api-entry .related-links a'), link => new URL(link.href));
    const demosLink = guide.querySelector('.page-links a[href="guide-demos.html"]');
    await new Promise(resolve => {
      frame.addEventListener('load', resolve, { once: true });
      frame.src = demosLink.href;
    });
    const doc = frame.contentDocument;
    frame.scrollIntoView();
    assert(!doc.querySelector('[data-function]'));
    assert(referenceLinks.length >= expected.length && referenceLinks.every(link => link.pathname.endsWith('/guide-demos.html') && doc.getElementById(link.hash.slice(1))));
    assert(Array.from(doc.querySelectorAll('.related-links a')).every(link => documented.includes(new URL(link.href).hash.slice(5))));
    for (let pass = 0; pass < 2; pass++) for (const button of doc.querySelectorAll('[data-demo]')) {
      button.scrollIntoView({ block: 'center' });
      button.click();
      const section = button.closest('.demo-entry');
      await new Promise(resolve => section.querySelector('.demo-preview').addEventListener('load', resolve, { once: true }));
      for (let i = 0; i < 500 && section.dataset.status === 'running'; i++) await new Promise(resolve => setTimeout(resolve, 5));
      assert(section.dataset.status === 'passed', `${button.dataset.demo}: ${section.querySelector('.demo-result').textContent}`);
    }
    const executeCode = async (section, source) => {
      const editor = section.querySelector('.demo-editor'), button = section.querySelector('[data-demo]');
      button.scrollIntoView({ block: 'center' });
      editor.value = source; button.click();
      const preview = section.querySelector('.demo-preview');
      preview.scrollIntoView({ block: 'center' });
      await new Promise(resolve => preview.addEventListener('load', resolve, { once: true }));
      for (let i = 0; i < 500 && section.dataset.status === 'running'; i++) await new Promise(resolve => setTimeout(resolve, 5));
      return section.querySelector('.demo-result').textContent;
    };
    const scenarios = [
      ['inventory', 'press(0);', ({ state }) => state.data[0][1] === 13],
      ['schedule', 'press(2); press(3);', ({ state }) => state.merges[0].rows === 2 && state.merges[0].cols === 2],
      ['order-status', 'press(1); press(0); grid.select(0, 1);', ({ state }) => state.data[0][1].value === 'shipped' && state.selected === null],
      ['import-orders', 'press(2);', ({ state }) => state.data[0][1] === 10 && state.data[3][2] === '至急'],
      ['floor-plan', `
        for (let i = 0; i < 120; i++) {
          const bounds = board.cell(1, 1).getBoundingClientRect();
          if (bounds.width && bounds.height) break;
          await new Promise(resolve => setTimeout(resolve, 10));
        }
        press(0);`, ({ state }) => state.selected?.row === 1 && state.selected.col === 1],
      ['photo-layout', 'press(1); await document.querySelector("#preview img").decode();', ({ state }) => state.data[0][0].type === 'image'],
      ['receiving', `
        const end = () => new Promise(resolve => host.addEventListener('regiongrid:loadend', resolve, { once: true }));
        const canceled = end(); press(0); press(1); await canceled;
        const oldCount = grid.rows;
        await new Promise(resolve => setTimeout(resolve, 0));
        const completed = end(); press(0); await completed;
        return [oldCount, grid.rows];`, ({ response }) => response[0] === 2 && response[1] === 3],
      ['colors', 'press(0);', ({ summary }) => summary.includes('#fff2c9')],
      ['save-board', 'press(1); press(0); press(2);', ({ state }) => state.data[0][1].count === 2],
      ['touch-map', 'press(0);', ({ summary }) => summary.includes('125%')],
      ['region-controls', 'press(0); press(1);', ({ state }) => !state.interactionEnabled && state.selectionStyle.outlineWidth === '3px' && state.selectedRect.height > 0]
    ];
    for (const [id, actions, verified] of scenarios) {
      const section = doc.getElementById(`demo-${id}`);
      const source = section.querySelector('.demo-editor').defaultValue;
      const result = await executeCode(section, `const board = await (async () => {\n${source}\n})();\nconst press = index => document.querySelectorAll('#toolbar button')[index].click();\n${actions}\nreturn board;`);
      assert(section.dataset.status === 'passed' && verified(JSON.parse(result)), `${id}: ${result}`);
    }

    const section = doc.getElementById('demo-inventory');
    const editor = section.querySelector('.demo-editor'), button = section.querySelector('[data-demo]');
    const initialCode = editor.defaultValue;
    // 編集したコードの戻り値・ログと、エラー後の再実行を確認する。
    let result = await executeCode(section, 'grid.set(0, 0, "edited"); console.log("途中", grid.get(0, 0)); return grid.get(0, 0);');
    let parsed = JSON.parse(result);
    assert(parsed.response === 'edited' && parsed.state.data[0][0] === 'edited' && parsed.console.length === 1);
    assert(section.querySelector('.demo-preview').contentDocument === null, 'Preview must use a separate origin');
    result = await executeCode(section, 'return grid.get(0, 0);'); assert(JSON.parse(result).response === 1, 'Each run starts from initial data');
    result = await executeCode(section, 'grid.set('); assert(section.dataset.status === 'failed' && result.includes('SyntaxError'));
    result = await executeCode(section, 'grid.set(99, 0, 1);'); assert(section.dataset.status === 'failed' && result.includes('RangeError'));
    result = await executeCode(section, 'await Promise.resolve(); grid.set(0, 0, "</script><textarea>"); return grid.get(0, 0);');
    assert(JSON.parse(result).response === '</script><textarea>' && section.dataset.status === 'passed');
    result = await executeCode(section, 'return parent.document.title;'); assert(result.includes('SecurityError'), 'Edited code cannot change the guide');
    editor.value = 'return await new Promise(() => {});'; button.click();
    section.querySelector('.reset-demo').click();
    assert(editor.value === initialCode && section.dataset.status === 'idle' && !section.querySelector('.demo-preview'));
    editor.value = 'return grid.cols;';
    editor.dispatchEvent(new frame.contentWindow.KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true, cancelable: true }));
    await new Promise(resolve => section.querySelector('.demo-preview').addEventListener('load', resolve, { once: true }));
    for (let i = 0; i < 200 && section.dataset.status === 'running'; i++) await new Promise(resolve => setTimeout(resolve, 5));
    assert(JSON.parse(section.querySelector('.demo-result').textContent).response === 4);
    frame.style.width = '390px'; assert(doc.documentElement.scrollWidth <= 390, 'Guide should fit mobile width');
  });
  const output = document.getElementById('results'); output.textContent = results.join('\n'); output.dataset.status = results.some(line => line.startsWith('FAIL')) ? 'failed' : 'passed';
})();
