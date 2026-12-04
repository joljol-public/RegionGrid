'use strict';

const example = (id, title, description, methods, run) => ({ id, title, description, methods, run });

module.exports = [
  example('region-controls', '領域の操作・座標・表示を調整する', 'セルを選んで座標を確認し、操作の切り替えや外周線・ラベルを試してください。',
    ['setInteractionEnabled', 'getSelectedRect', 'setOptions', 'setSelectionStyle', 'setCellLabel', 'getCellLabel'], function (grid, RegionGrid, host, demo) {
      grid.setOptions({ height: 200, gap: 4, label: '領域選択のサンプル' });
      grid.setCellLabel(0, 0, '受付').setCellLabel(0, 1, '待合室');
      grid.setSelectionStyle({ outlineColor: '#e35d35', outlineWidth: 3, dimColor: 'rgba(0,0,0,.2)' });
      const show = () => demo.show(JSON.stringify({ px: grid.getSelectedRect(), ratio: grid.getSelectedRect({ unit: 'ratio' }), label: grid.getCellLabel(0, 0) }));
      host.addEventListener('regiongrid:select', show);
      demo.button('操作を切り替え', () => { grid.setInteractionEnabled(!grid.interactionEnabled); demo.show(`操作 ${grid.interactionEnabled ? '有効' : '無効'}`); });
      demo.button('高さを変更', () => { grid.setOptions({ height: 260 }); show(); });
      demo.button('座標を確認', show);
      grid.selectRange(0, 0, 1, 1);
    }),
  example('inventory', '在庫数を確認して更新する', '数量セルを選び、入庫を記録してください。更新前の値から新しい数量を計算し、表示と照合できます。',
    ['fromArray', 'get', 'set', 'cell', 'clear', 'toArray'], function (grid, RegionGrid, host, demo) {
      grid.fromArray([['コーヒー豆', 12], ['紅茶', 8], ['ココア', 5]]);
      for (let row = 0; row < grid.rows; row++) {
        grid.cell(row, 1).style.fontVariantNumeric = 'tabular-nums';
      }
      const countCell = () => grid.selected?.col === 1 ? grid.selected : null;
      function showStock() {
        const cell = countCell();
        if (!cell) { demo.show('右列の数量セルを選んでください。'); return; }
        const stock = grid.get(cell.row, 1);
        demo.show(`${grid.get(cell.row, 0)}の在庫 ${stock == null ? '未計測' : `${stock}点`}`);
      }
      demo.button('入庫を1点記録', () => {
        const cell = countCell();
        if (cell) grid.set(cell.row, 1, (grid.get(cell.row, 1) ?? 0) + 1);
        showStock();
      });
      demo.button('数量を未計測に戻す', () => {
        const cell = countCell();
        if (cell) grid.clear(cell.row, 1);
        showStock();
      });
      demo.button('在庫をJSONで確認', () => demo.show(JSON.stringify(grid.toArray())));
      host.addEventListener('regiongrid:select', showStock);
      host.addEventListener('regiongrid:deselect', showStock);
      grid.select(0, 1);
    }),

  example('schedule', '作業予定を選択・結合する', '予定表で複数の時間枠を選んで結合し、解除すると元の予定が戻ることを確認できます。',
    ['select', 'selectRange', 'selectRow', 'selectColumn', 'deselect', 'getSelectedData', 'merge', 'unmerge', 'unmergeAll', 'swap', 'setCellReadonly', 'isCellReadonly'], function (grid, RegionGrid, host, demo) {
      grid.fromArray([['月 9時 指示', '月 10時 検品', '月 11時 梱包'], ['火 9時 受付', '火 10時 棚卸', '火 11時 発送'], ['水 9時 補充', '水 10時 検品', '水 11時 発送']]);
      function showSelection() {
        const selected = grid.getSelectedData().flat().filter(Boolean);
        demo.show(selected.length ? `選択した予定 ${selected.join(' / ')}` : '予定をタップするか、ドラッグして範囲を選んでください。');
      }
      host.addEventListener('regiongrid:select', showSelection);
      host.addEventListener('regiongrid:deselect', showSelection);
      demo.button('月曜の予定', () => grid.selectRow(0));
      demo.button('10時の予定', () => grid.selectColumn(1));
      demo.button('月・火の午前枠', () => grid.selectRange(0, 0, 1, 1));
      demo.button('選択範囲を結合', () => {
        const range = grid.selectedRange;
        if (!range || range.rows * range.cols < 2) { demo.show('結合する2つ以上の枠を選んでください。'); return; }
        grid.merge(range.row, range.col, range.rows, range.cols);
        demo.show('選択した時間枠を結合しました。');
      });
      demo.button('選択した結合を解除', () => {
        const cell = grid.selected;
        if (!cell) { showSelection(); return; }
        grid.unmerge(cell.row, cell.col);
        showSelection();
      });
      demo.button('すべての結合を解除', () => { grid.unmergeAll(); showSelection(); });
      demo.button('月曜と火曜の最初の予定を交換', () => { grid.swap(0, 0, 1, 0); showSelection(); });
      demo.button('選択解除', () => grid.deselect());
      demo.button('水曜11時の枠を確定・解除', () => {
        const readonly = !grid.isCellReadonly(2, 2);
        grid.setCellReadonly(2, 2, readonly).setCellBackground(2, 2, readonly ? '#e2e7e4' : null);
        demo.show(readonly ? '水曜11時の枠を選択不可にしました。' : '水曜11時の枠を選択できるようにしました。');
      });
      grid.select(0, 0);
    }),

  example('order-status', '発送の進捗を入力する', '注文の行や進捗列を選択対象から外せます。選択対象から外した行でも、プルダウンと発送ボタンで進捗を更新できます。',
    ['dropdown', 'setDropdown', 'setDropdownValue', 'setRowReadonly', 'setColumnReadonly'], function (grid, RegionGrid, host, demo) {
      const stages = { waiting: '確認待ち', packed: '梱包済み', shipped: '発送済み' };
      grid.fromArray([
        ['注文 A-01', RegionGrid.dropdown(stages, { value: 'waiting', label: 'A-01の進捗' })],
        ['注文 A-02', null],
        ['注文 A-03', null]
      ]);
      grid.setDropdown(1, 1, stages, { value: 'packed', label: 'A-02の進捗' });
      grid.setDropdown(2, 1, stages, { value: 'shipped', label: 'A-03の進捗' });
      function updateCount() {
        const shipped = grid.toArray().filter(([, stage]) => stage.value === 'shipped').length;
        demo.show(`発送済み ${shipped} / ${grid.rows} 件`);
      }
      host.addEventListener('regiongrid:input', updateCount);
      demo.button('注文 A-01 を発送済みにする', () => grid.setDropdownValue(0, 1, 'shipped'));
      let rowLocked = false, columnLocked = false;
      demo.button('注文 A-01 の行選択可否を切り替え', () => {
        rowLocked = !rowLocked;
        grid.setRowReadonly(0, rowLocked);
        demo.show(rowLocked ? '注文 A-01 の行を選択不可にしました。' : '注文 A-01 の行単位の選択制限を解除しました。');
      });
      demo.button('進捗列の選択可否を切り替え', () => {
        columnLocked = !columnLocked;
        grid.setColumnReadonly(1, columnLocked);
        demo.show(columnLocked ? '進捗列を選択不可にしました。' : '進捗列の選択制限を解除しました。');
      });
      updateCount();
    }),

  example('import-orders', '出荷データを取り込んで差分を反映する', '同じ出荷明細を一覧と棚ラベルに展開できます。差分反映では数量の変更と備考の追加を確認できます。',
    ['fromRecords', 'fromItems', 'setRange', 'setMany', 'resize'], function (grid, RegionGrid, host, demo) {
      const orders = [{ sku: 'A-01', units: 12 }, { sku: 'A-02', units: 8 }, { sku: 'B-01', units: 24 }, { sku: 'B-02', units: 16 }];
      function showOrders() {
        grid.fromRecords(orders, { columns: ['sku', 'units'] });
        demo.show('左列は品番、右列は出荷数です。');
      }
      demo.button('出荷明細を表示', showOrders);
      demo.button('棚ラベルに並べる', () => {
        grid.fromItems(orders, { cols: 2, map: order => `棚 ${order.sku}` });
        demo.show('4件の品番を2列に折り返しました。');
      });
      demo.button('出荷明細に差分を反映', () => {
        showOrders();
        grid.resize(4, 3);
        grid.setRange([[10], [9]], { row: 0, col: 1 });
        grid.setMany([{ row: 0, col: 2, value: '数量訂正' }, { row: 3, col: 2, value: '至急' }]);
        demo.show('先頭2件の出荷数を修正し、備考列に2件追記しました。');
      });
      showOrders();
    }),

  example('floor-plan', 'フロア案内で区画を指定する', '既存のHTMLの上にグリッドを重ね、クリックした位置がどの区画に当たるか調べます。',
    ['constructor', 'getCellFromPoint', 'getCellFromPixel', 'destroy'], function (grid, RegionGrid, host, demo) {
      grid.destroy();
      const floor = document.createElement('article');
      floor.style.cssText = 'height:180px;box-sizing:border-box;padding:18px;background:linear-gradient(115deg,#e0eee2,#e5eff5)';
      floor.innerHTML = '<strong>受付フロア</strong><p>西口　・　受付　・　東口</p><p>待合スペース</p>';
      host.append(floor);
      const map = new RegionGrid(host, { rows: 3, cols: 3, border: { width: 1, color: '#85a398' }, selectionColor: '#14796840' });
      function showLocation(cell) {
        if (!cell) return;
        map.select(cell.row, cell.col);
        demo.show(`案内区画 ${cell.row + 1}行・${cell.col + 1}列`);
      }
      host.addEventListener('click', event => {
        if (map.element.contains(event.target)) showLocation(map.getCellFromPoint(event.clientX, event.clientY));
      });
      const center = demo.button('中央の受付を指定', () => {
        const rect = host.getBoundingClientRect();
        showLocation(map.getCellFromPixel({ left: rect.left + rect.width / 2, top: rect.top + rect.height / 2 }));
      });
      const finish = demo.button('案内のグリッドを外す', () => {
        map.destroy();
        center.disabled = finish.disabled = true;
        demo.show('案内用グリッドを外しました。元のフロア案内はそのまま読めます。');
      });
      demo.show('フロアをクリックすると、案内に使う区画を表示します。');
      return map;
    }),

  example('photo-layout', '写真の編集範囲を選ぶ', '写真全体にグリッドを敷いて編集範囲を指定し、単独セルに写真を置くレイアウトとも比較できます。',
    ['splitImage', 'image'], function (grid, RegionGrid, host, demo) {
      const photo = 'assets/coast.svg';
      function showPhoto() {
        grid.splitImage(photo, { rows: 3, cols: 4, alt: '海辺の風景' });
        grid.setBorder({ width: 1, color: '#81a498' });
        grid.selectRange(0, 0, 1, 1);
        demo.show('ドラッグして写真の編集範囲を選べます。');
      }
      host.addEventListener('regiongrid:select', ({ detail: { range } }) => {
        demo.show(`選択した編集範囲 ${range.rows * range.cols}区画`);
      });
      demo.button('写真全体を分割', showPhoto);
      demo.button('写真を説明文の横に置く', () => {
        grid.deselect().fromArray([[RegionGrid.image(photo, { alt: '海辺の風景', fit: 'contain' }), '海辺の風景']]);
        demo.show('左セルに写真、右セルに説明文を置きました。');
      });
      showPhoto();
    }),

  example('receiving', '入荷予定を更新・中止する', '取得中に中止すると、表示中の一覧を保てます。再実行して更新後の入荷予定を確認できます。',
    ['load', 'cancelLoad'], function (grid, RegionGrid, host, demo) {
      grid.fromArray([['入荷 A-01', '10時'], ['入荷 B-04', '14時']]);
      const refresh = demo.button('最新の入荷予定を取得', async () => {
        refresh.disabled = true;
        cancel.disabled = false;
        demo.show('倉庫に問い合わせ中…');
        try {
          const source = new Promise(resolve => setTimeout(() => resolve([
            ['入荷 A-01', '11時'], ['入荷 B-04', '14時'], ['入荷 C-07', '16時']
          ]), 1200));
          await grid.load(source);
          demo.show('入荷時刻を更新し、C-07を追加しました。');
        } catch (error) {
          if (error.name !== 'AbortError') throw error;
          demo.show('更新を中止しました。表示中の予定は保持されています。');
        } finally {
          refresh.disabled = false;
          cancel.disabled = true;
        }
      });
      const cancel = demo.button('取得を中止', () => grid.cancelLoad());
      cancel.disabled = true;
      demo.show('取得元を模擬しているため、オフラインでも試せます。');
    }),

  example('colors', '予約表を状態ごとに色分けする', '行・列・セルの色が重なる箇所を選ぶと、最終的に適用された色を確認できます。',
    ['setBackgroundColor', 'setRowBackground', 'setColumnBackground', 'setCellBackground', 'getCellBackground', 'setBorder', 'setSelectionColor'], function (grid, RegionGrid, host, demo) {
      grid.fromArray([['会議室 A', '午前 空き', '午後 空き'], ['会議室 B', '午前 点検', '午後 予約済'], ['会議室 C', '午前 空き', '午後 空き']]);
      grid.setBackgroundColor('#f4f8f3').setColumnBackground(2, '#d6eaff').setRowBackground(1, '#fff2c9').setCellBackground(1, 2, '#ffd3c4');
      grid.setBorder({ width: 1, color: '#94b2a3' }).setSelectionColor('#14796828');
      function showColor() {
        const cell = grid.selected;
        if (cell) demo.show(`${grid.get(cell.row, cell.col)}の背景色 ${grid.getCellBackground(cell.row, cell.col)}`);
      }
      host.addEventListener('regiongrid:select', showColor);
      demo.button('予約済みセルの個別色を外す', () => {
        grid.setCellBackground(1, 2, null).select(1, 2);
      });
      demo.button('予約済みセルの個別色を戻す', () => {
        grid.setCellBackground(1, 2, '#ffd3c4').select(1, 2);
      });
      grid.select(1, 2);
    }),

  example('save-board', '取り置きボードを保存・復元する', '数量と選択状態を保存してから内容を変え、保存した時点へ戻してください。',
    ['save', 'restore', 'render'], function (grid, RegionGrid, host, demo) {
      grid.destroy();
      const board = new RegionGrid(host, {
        data: [['取り置き A', { count: 2 }], ['取り置き B', { count: 5 }]],
        height: 180, border: { width: 1 }, selectionColor: '#14796840',
        render: value => value && typeof value === 'object' ? `${value.count}点` : value
      });
      let snapshot;
      demo.button('Aの取り置きを1点追加', () => {
        // 外部から参照している注文データの変更を再描画で反映する。
        const order = board.get(0, 1);
        order.count++;
        board.render().select(0, 1);
        demo.show(`取り置き A は ${order.count}点です。`);
      });
      demo.button('作業状態を保存', () => {
        snapshot = board.save();
        restore.disabled = false;
        demo.show('現在の数量と選択状態を保存しました。');
      });
      const restore = demo.button('保存した状態に戻す', () => {
        board.restore(snapshot);
        demo.show(`取り置き A を保存時の ${board.get(0, 1).count}点に戻しました。`);
      });
      restore.disabled = true;
      return board;
    }),

  example('touch-map', 'タッチで倉庫の棚を点検する', 'ピンチで棚マップを拡大し、スワイプで移動できます。長押しで点検済みにし、ダブルタップで全体表示に戻せます。',
    ['setTouchGestures'], function (grid, RegionGrid, host, demo) {
      grid.fromItems(['A-01', 'A-02', 'A-03', 'B-01', 'B-02', 'B-03', 'C-01', 'C-02', 'C-03'], { cols: 3 });
      host.style.cssText = 'height:180px;overflow:auto';
      grid.setTouchGestures(true, { swipe: true });
      let zoom = 1;
      let startZoom = 1;
      function setZoom(value) {
        zoom = Math.min(2.5, Math.max(1, value));
        grid.element.style.width = `${zoom * 100}%`;
        grid.element.style.height = `${zoom * 180}px`;
        demo.show(`棚マップ ${Math.round(zoom * 100)}%`);
      }
      host.addEventListener('regiongrid:pinch', ({ detail }) => {
        if (detail.phase === 'start') startZoom = zoom;
        if (detail.phase === 'move') setZoom(startZoom * detail.scale);
      });
      host.addEventListener('regiongrid:swipe', ({ detail }) => host.scrollBy(-detail.deltaX, -detail.deltaY));
      host.addEventListener('regiongrid:doubletap', () => setZoom(1));
      host.addEventListener('regiongrid:longpress', ({ detail: { cell } }) => {
        if (!cell || grid.getCellBackground(cell.row, cell.col)) return;
        const shelf = grid.get(cell.row, cell.col);
        grid.set(cell.row, cell.col, `${shelf} 点検済み`).setCellBackground(cell.row, cell.col, '#d0efdb');
        demo.show(`棚 ${shelf} を点検済みにしました。`);
      });
      demo.button('拡大', () => setZoom(zoom + .25));
      demo.button('全体表示', () => setZoom(1));
      setZoom(1);
    })
];
