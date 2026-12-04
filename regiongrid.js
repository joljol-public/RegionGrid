/* RegionGrid v1.0.0 — See LICENSE. */
/* Generated from src/regiongrid.js. Run npm run build. */
// scriptタグではグローバル、CommonJSではmodule.exportsに本体を公開するラッパー。
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RegionGrid = factory();
  // クラスとインスタンス管理を外部から独立させるファクトリー。
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const instances = new WeakMap();
  const fits = new Set(['cover', 'contain', 'fill', 'none', 'scale-down']);

  /** @regiongrid-doc
   * ドット区切りのパスで所有プロパティをたどります。
   * 引数: record: 対象データ、path: フィールドパス。
   * 戻り値: フィールドの値。存在しない場合はundefined。
   */
  function readPath(record, path) {
    if (typeof path !== 'string') throw new TypeError('A field path must be a string.');
    if (!path) return record;
    return path.split('.').reduce((value, key) => value != null && Object.prototype.hasOwnProperty.call(Object(value), key) ? value[key] : undefined, record);
  }

  /** @regiongrid-doc
   * 長さ設定をCSS仕様で検証し、数値をpx・autoを小文字に正規化します。
   * 引数: value: 数値・CSS文字列、name: エラー項目名、allowAuto: autoを許可するか、css: 所属ウィンドウのCSSオブジェクト。
   * 戻り値: CSS長さ文字列。不正値はTypeError。
   */
  function cssLength(value, name, allowAuto = false, css) {
    let normalized = typeof value === 'number' && Number.isFinite(value) && value > 0 ? `${value}px` : typeof value === 'string' ? value.trim() : '';
    if (normalized.toLowerCase() === 'auto') normalized = allowAuto ? 'auto' : '';
    if (normalized && css.supports('height', normalized)) return normalized;
    throw new TypeError(`${name} must be a positive number or CSS length.`);
  }

  /** @regiongrid-doc
   * 取得の中止・置換を表す例外を作成します。
   * 引数: なし。
   * 戻り値: 名前がAbortErrorのDOMException。
   */
  function abortError() { return new DOMException('The load was aborted or superseded.', 'AbortError'); }

  /** @regiongrid-doc
   * 非同期処理をAbortSignalによる中止に対応させます。
   * 引数: value: 値またはPromise、signal: 中止シグナル。
   * 戻り値: 完了値を返すPromise。中止時はAbortErrorでreject。
   */
  function abortable(value, signal) {
    return new Promise((resolve, reject) => {
      // 中止通知を受けたら待機中のPromiseをrejectするコールバック。
      const onAbort = () => reject(abortError());
      if (signal.aborted) reject(abortError());
      else signal.addEventListener('abort', onAbort, { once: true });
      Promise.resolve(value).then(resolve, reject).finally(() => signal.removeEventListener('abort', onAbort));
    });
  }

  /** @regiongrid-doc
   * 行数・列数が正の整数か検証します。
   * 引数: value: 検証値、name: エラー項目名。
   * 戻り値: 検証済みの整数。不正値はRangeError。
   */
  function dimension(value, name) {
    if (!Number.isInteger(value) || value < 1) throw new RangeError(`${name} must be a positive integer.`);
    return value;
  }

  /** @regiongrid-doc
   * 空でない長方形の二次元配列か検証します。
   * 引数: data: 二次元配列。
   * 戻り値: {rows, cols}。不正な配列はTypeError。
   */
  function matrixShape(data) {
    if (!Array.isArray(data) || !data.length || !Array.isArray(data[0]) || !data[0].length) {
      throw new TypeError('data must be a non-empty rectangular two-dimensional array.');
    }
    const cols = data[0].length;
    for (let index = 0; index < data.length; index++) {
      if (!Array.isArray(data[index]) || data[index].length !== cols) {
        throw new TypeError('All rows must have the same length.');
      }
    }
    return { rows: data.length, cols };
  }

  /** @regiongrid-doc
   * 標準セル表示のため値を文字列化します。
   * 引数: value: 任意の値。
   * 戻り値: 文字列。nullは空文字、オブジェクトは可能ならJSON。
   */
  function printable(value) {
    if (value == null) return '';
    if (typeof value === 'object') {
      try { return JSON.stringify(value, null, 2); } catch (_) { return String(value); }
    }
    return String(value);
  }

  /** @regiongrid-doc
   * JSONで保持できる値だけを受け付け、独立したコピーを作成します。
   * 引数: value: スナップショットまたは保存対象データ。
   * 戻り値: JSON互換コピー。非対応の値・循環参照はTypeError。
   */
  function jsonCopy(value) {
    const ancestors = new Set();
    // オブジェクトを再帰走査し、循環参照とJSON非対応値を拒否する検証関数。
    const check = item => {
      if (item === null || typeof item === 'string' || typeof item === 'boolean') return;
      if (typeof item === 'number' && Number.isFinite(item)) return;
      if (typeof item !== 'object' || (!Array.isArray(item) && Object.prototype.toString.call(item) !== '[object Object]') || item.nodeType || ancestors.has(item)) throw new TypeError('Snapshots require JSON-compatible data (no DOM, functions, undefined, non-finite numbers, or cycles).');
      ancestors.add(item);
      for (const entry of Array.isArray(item) ? item : Object.values(item)) check(entry);
      ancestors.delete(item);
    };
    check(value);
    return JSON.parse(JSON.stringify(value));
  }

  const interactiveContent = 'input,textarea,select,button,a,[contenteditable]';
  const touchSlop = 10;

  /** @regiongrid-doc
   * タッチの開始・移動・終了からジェスチャーを判定します。
   * 引数: grid: RegionGrid、swipe: 1本指ドラッグをスワイプとして扱うか。
   * 戻り値: 設定値、開始処理、停止処理。停止時はリスナーとタイマーを解除し、進行中のピンチ情報を返す。
   */
  function bindTouchGestures(grid, swipe) {
    const doc = grid.host.ownerDocument;
    const win = doc.defaultView;
    const controller = new win.AbortController();
    const options = { signal: controller.signal, capture: true };
    const pointers = new Map();
    const point = ({ clientX, clientY }) => ({ clientX, clientY });
    const distance = (a, b) => Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY);
    const withCell = position => ({ ...position, cell: grid.getCellFromPoint(position.clientX, position.clientY) });
    let single, pinch, holdTimer, lastTap;
    let hadMultiple = false;

    const clearHold = () => win.clearTimeout(holdTimer);
    const pinchDetail = phase => {
      const [a, b] = pinch.ids.map(id => pointers.get(id));
      const center = { clientX: (a.clientX + b.clientX) / 2, clientY: (a.clientY + b.clientY) / 2 };
      return { ...withCell(center), phase, scale: phase === 'start' ? 1 : distance(a, b) / pinch.distance };
    };

    function reset() {
      clearHold();
      for (const id of pointers.keys()) {
        if (grid.element.hasPointerCapture(id)) grid.element.releasePointerCapture(id);
      }
      pointers.clear();
      single = pinch = lastTap = null;
      hadMultiple = false;
    }

    function start(event) {
      if (!pointers.size && event.isPrimary === false) return false;
      pointers.set(event.pointerId, point(event));
      grid._skipTouchClick = true;
      // Keep delivery on the grid even if the finger moves outside it or its cells are redrawn.
      if (event.isTrusted) grid.element.setPointerCapture(event.pointerId);
      if (pointers.size === 1) {
        single = { start: point(event), moved: false, held: false };
        holdTimer = win.setTimeout(() => {
          single.held = true;
          lastTap = null;
          grid._stopDrag?.();
          grid._emit('longpress', withCell(single.start));
        }, 500);
        return !swipe;
      }
      if (!hadMultiple) {
        hadMultiple = true;
        clearHold();
        lastTap = null;
        grid._stopDrag?.();
        const [a, b] = pointers.values();
        pinch = { ids: Array.from(pointers.keys()), distance: Math.max(1, distance(a, b)) };
        grid._emit('pinch', pinchDetail('start'));
      }
      return false;
    }

    function move(event) {
      if (event.pointerType !== 'touch' || !pointers.has(event.pointerId)) return;
      const position = point(event);
      pointers.set(event.pointerId, position);
      if (pinch?.ids.includes(event.pointerId)) grid._emit('pinch', pinchDetail('move'));
      if (!hadMultiple && single && distance(single.start, position) >= touchSlop) {
        single.moved = true;
        clearHold();
      }
    }

    function finishSingle(event, touch) {
      const position = point(event);
      const deltaX = position.clientX - touch.start.clientX;
      const deltaY = position.clientY - touch.start.clientY;
      if (touch.held || touch.moved || distance(touch.start, position) >= touchSlop) {
        lastTap = null;
        if (swipe && !touch.held && Math.max(Math.abs(deltaX), Math.abs(deltaY)) >= 32) {
          const direction = Math.abs(deltaX) >= Math.abs(deltaY)
            ? (deltaX < 0 ? 'left' : 'right') : (deltaY < 0 ? 'up' : 'down');
          grid._emit('swipe', { ...withCell(position), deltaX, deltaY, direction });
        }
        return;
      }

      const detail = withCell(position);
      if (!detail.cell) { lastTap = null; return; }
      const { row, col } = detail.cell;
      if (lastTap && event.timeStamp - lastTap.time <= 300 &&
          lastTap.cell.row === row && lastTap.cell.col === col && distance(lastTap, position) <= 24) {
        lastTap = null;
        grid._emit('doubletap', detail);
      } else {
        lastTap = { ...detail, time: event.timeStamp };
        grid.select(row, col);
      }
    }

    function end(event) {
      if (event.pointerType !== 'touch' || !pointers.has(event.pointerId)) return;
      clearHold();
      const complete = event.type === 'pointerup';
      if (complete) pointers.set(event.pointerId, point(event));
      const detail = pinch?.ids.includes(event.pointerId) ? pinchDetail(complete ? 'end' : 'cancel') : null;
      const touch = hadMultiple ? null : single;
      if (detail) pinch = null;
      pointers.delete(event.pointerId);
      if (!pointers.size) { single = null; hadMultiple = false; }
      if (!complete) lastTap = null;
      if (detail) grid._emit('pinch', detail);
      if (complete && touch) finishSingle(event, touch);
    }

    doc.addEventListener('pointermove', move, options);
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) doc.addEventListener(type, end, options);
    win.addEventListener('blur', () => {
      const detail = pinch && pinchDetail('cancel');
      reset();
      if (detail) grid._emit('pinch', detail);
    }, options);
    grid.element.addEventListener('contextmenu', event => {
      if ((event.target === grid.element || grid._eventCell(event)) &&
          (event.pointerType === 'touch' || (!event.pointerType && pointers.size)) &&
          !event.target.closest?.(interactiveContent)) event.preventDefault();
    }, options);

    return {
      swipe,
      start,
      stop() {
        const detail = pinch && pinchDetail('cancel');
        controller.abort();
        reset();
        return detail;
      }
    };
  }

  class RegionGrid {
    /** @regiongrid-doc
     * HTMLコンテナーにグリッドを作成します。
     * 引数 target (string / HTMLElement): CSSセレクターまたはdivを子として表示できるHTML要素。同じ要素への二重初期化は不可。
     * 引数 options.rows / cols (正の整数): 行・列数。既定は3 / 4。data指定時は配列から推定。
     * 引数 options.data (二次元配列): 空でない長方形。rows / colsを併記する場合は一致が必要。
     * 引数 options.readonlyCells (Array<{row, col}>): 初期状態で選択できない0始まりのセル座標。既定は空配列。
     * 引数 options.readonlyRows / readonlyColumns (number[]): 初期状態で選択できない0始まりの行 / 列番号。既定は空配列。
     * 引数 options.overlay (boolean): 既存の子要素がある場合は既定true。画像やHTMLの上に透明グリッドを重ねます。falseで通常のデータ配置。重ね表示は親領域の大きさに追従し、heightより親の高さを優先します。
     * 引数 options.height / cellHeight (number / string): 全体の高さ（既定auto）/ auto時の行の最小高さ（既定120px）。数値はpx。
     * 引数 options.gap (number / string): 隙間。既定0px。数値はpx。
     * 引数 options.border (object): color・width・style・radius。詳細はsetBorder。
     * 引数 options.backgroundColor (string / null): 全セルの背景色。既定null。
     * 引数 options.interactionEnabled (boolean): 操作を受け取るか。既定true。
     * 引数 options.selectionStyle (object): outlineColor・outlineWidth・dimColor。詳細はsetSelectionStyle。
     * 引数 options.selectionColor / label (string): 選択の重ね色（既定は透明）/ 領域名（既定2D data grid）。
     * 引数 options.render (function): render(value, {row, col, cell, grid})。DOM・文字列を返すか、cellを編集してundefinedを返す。
     * 戻り値: 新しいRegionGridインスタンス。
     * 外部依存は不要です。img・canvas・tableなどは対象外。mode・cellWidth・columnHeadersは未対応です。
     */
    constructor(target, options = {}) {
      const host = typeof target === 'string' ? document.querySelector(target) : target;
      if (!host || host.nodeType !== 1 || host.namespaceURI !== 'http://www.w3.org/1999/xhtml') {
        throw new TypeError('target must be an HTML container element or a matching selector.');
      }
      if (/^(AREA|BASE|BR|COL|EMBED|HR|IMG|INPUT|LINK|META|PARAM|SOURCE|TRACK|WBR|CANVAS|IFRAME|SCRIPT|STYLE|TEXTAREA|SELECT|TABLE|THEAD|TBODY|TFOOT|TR|UL|OL|DL)$/.test(host.tagName)) {
        throw new TypeError('Use a container that accepts visible div children (for example div, section, or td).');
      }
      if (instances.has(host)) throw new Error('This element already has a RegionGrid instance.');
      if (options.render != null && typeof options.render !== 'function') throw new TypeError('render must be a function.');
      for (const key of ['mode', 'cellWidth', 'columnHeaders']) {
        if (options[key] !== undefined) throw new TypeError(`RegionGrid does not support ${key}.`);
      }
      const shape = options.data === undefined ? null : matrixShape(options.data);
      this._rows = dimension(options.rows ?? shape?.rows ?? 3, 'rows');
      this._cols = dimension(options.cols ?? shape?.cols ?? 4, 'cols');
      if (shape && (shape.rows !== this._rows || shape.cols !== this._cols)) {
        throw new RangeError('rows and cols must match the initial data.');
      }
      this.host = host;
      this._document = host.ownerDocument;
      if (options.overlay !== undefined && typeof options.overlay !== 'boolean') throw new TypeError('overlay must be a boolean.');
      this._overlay = options.overlay ?? Array.from(host.childNodes).some(node => node.nodeType === 1 || (node.nodeType === 3 && node.textContent.trim()));
      this._positionOwned = false;
      this._renderer = options.render ?? null;
      this._cellHeight = options.cellHeight == null ? null : cssLength(options.cellHeight, 'cellHeight', false, this._document.defaultView.CSS);
      this._height = cssLength(options.height ?? 'auto', 'height', true, this._document.defaultView.CSS);
      this._gap = typeof options.gap === 'number' ? `${options.gap}px` : (options.gap ?? '0px');
      if (typeof this._gap !== 'string' || !this._document.defaultView.CSS.supports('gap', this._gap)) throw new TypeError('gap must be a valid CSS gap.');
      this._loadId = 0;
      this._loadController = null;
      this._loading = false;
      this._error = null;
      this._destroyed = false;
      this._selected = null;
      this._range = null;
      this._anchor = null;
      this._rangeEnd = null;
      this._merges = [];
      this._readonlyCells = new Set();
      this._readonlyMerges = new Set();
      this._readonlyRows = this._readonlyIndices(options.readonlyRows, this.rows, 'readonlyRows');
      this._readonlyColumns = this._readonlyIndices(options.readonlyColumns, this.cols, 'readonlyColumns');
      if (options.readonlyCells !== undefined) {
        if (!Array.isArray(options.readonlyCells)) throw new TypeError('readonlyCells must be an array.');
        for (const { row, col } of options.readonlyCells) {
          this._check(row, col);
          this._readonlyCells.add(`${row},${col}`);
        }
      }
      this._backgrounds = { color: null, rows: {}, columns: {}, cells: {} };
      this._cellLabels = {};
      this._interactionEnabled = true;
      if (options.interactionEnabled !== undefined && typeof options.interactionEnabled !== 'boolean') throw new TypeError('interactionEnabled must be a boolean.');
      this._selectionStyle = { outlineColor: null, outlineWidth: '0px', dimColor: null };
      this._data = shape ? options.data.map(row => row.map(value => this._prepareValue(value))) : this._empty(this._rows, this._cols);
      this.element = this._document.createElement('div');
      this.element.className = 'regiongrid';
      this.element.setAttribute('role', 'group');
      this.element.setAttribute('aria-label', options.label ?? '2D data grid');
      // Basic layout works even without regiongrid.css.
      this.element.style.display = 'grid';
      this._border = {};
      this.setBorder(options.border ?? {});
      this.setSelectionColor(options.selectionColor ?? null);
      this.setBackgroundColor(options.backgroundColor ?? null);
      this.setSelectionStyle(options.selectionStyle ?? {});
      // ドラッグ直後のclickを抑止し、通常クリックまたはShift選択へ振り分ける。
      this._onClick = event => {
        if (!this._interactionEnabled) return;
        if (this._skipTouchClick && (event.pointerType === 'touch' || (!event.pointerType && event.detail > 0))) return;
        if (this._skipClick) { this._skipClick = false; return; }
        if (event.target.closest?.(interactiveContent)) return;
        const cell = this._eventCell(event);
        if (cell) this._choose(Number(cell.dataset.row), Number(cell.dataset.col), event.shiftKey);
      };
      // 登録・解除で同じ参照を使うキーボードイベントハンドラー。
      this._onKey = event => { if (this._interactionEnabled) this._keyboard(event); };
      // 登録・解除で同じ参照を使うポインター開始ハンドラー。
      this._onPointerDown = event => this._pointerDown(event);
      // ネイティブselectの選択変更を、元の型を保ってセルデータへ反映する。
      this._onChange = event => {
        if (!this._interactionEnabled) return;
        const cell = this._eventCell(event);
        if (cell && event.target.matches('.regiongrid__select')) {
          const row = Number(cell.dataset.row), col = Number(cell.dataset.col);
          const descriptor = this._data[row][col];
          if (descriptor?.type !== 'select') return;
          const option = descriptor.options[event.target.selectedIndex];
          if (option) this.setDropdownValue(row, col, option.value);
        }
      };
      this.element.addEventListener('click', this._onClick);
      this.element.addEventListener('keydown', this._onKey);
      this.element.addEventListener('pointerdown', this._onPointerDown);
      this.element.addEventListener('change', this._onChange);
      try {
        this._build();
        host.append(this.element);
        this.setInteractionEnabled(options.interactionEnabled ?? true);
        this._selectionObserver = new this._document.defaultView.ResizeObserver(() => {
          if (!this._destroyed) this._syncSelectionDecoration();
        });
        this._selectionObserver.observe(this.element);
        instances.set(host, this);
      } catch (error) {
        this._selectionObserver?.disconnect();
        this.element.remove();
        this._setOverlay(false);
        throw error;
      }
    }

    /** @regiongrid-doc
     * 配列やJSONからプルダウンのセルデータを作成します。
     * 引数 items (配列 / object): 文字列・数値・booleanの配列、{value, label, disabled}の配列、または{値: 表示名}のJSONオブジェクト。値は重複不可。
     * 引数 options.value (string / number / boolean / null): 初期選択値。省略時は最初の有効な選択肢。nullで未選択。
     * 引数 options.label / disabled (string / boolean): 支援技術向けラベル / 全体の操作を無効化。
     * 戻り値: {type: "select", options, value, label, disabled}。JSONで保存可能。
     */
    static dropdown(items, options = {}) {
      const entries = Array.isArray(items) ? items : items && typeof items === 'object' ? Object.entries(items).map(([value, label]) => ({ value, label })) : null;
      if (!entries) throw new TypeError('Dropdown items must be an array or object map.');
      const choices = entries.map(item => {
        const choice = item && typeof item === 'object' ? item : { value: item, label: String(item) };
        if (!['string', 'number', 'boolean'].includes(typeof choice.value) || (typeof choice.value === 'number' && !Number.isFinite(choice.value))) throw new TypeError('Dropdown values must be strings, finite numbers, or booleans.');
        if (choice.disabled !== undefined && typeof choice.disabled !== 'boolean') throw new TypeError('Option disabled must be a boolean.');
        return { value: choice.value, label: String(choice.label ?? choice.value), disabled: choice.disabled ?? false };
      });
      if (choices.some((choice, index) => choices.slice(0, index).some(other => Object.is(other.value, choice.value)))) throw new TypeError('Dropdown values must be unique.');
      if (options.disabled !== undefined && typeof options.disabled !== 'boolean') throw new TypeError('disabled must be a boolean.');
      const value = options.value === undefined ? choices.find(choice => !choice.disabled)?.value ?? null : options.value;
      if (value !== null && !choices.some(choice => Object.is(choice.value, value))) throw new RangeError('Selected value is not a dropdown option.');
      return { type: 'select', options: choices, value, label: String(options.label ?? '選択してください'), disabled: options.disabled ?? false };
    }

    /** @regiongrid-doc
     * 1セル内にプルダウンを配置します。
     * 引数 row / col (整数): 0始まりの配置位置。
     * 引数 items / options (配列・JSON / object): RegionGrid.dropdownと同じ形式。
     * 戻り値: 同じRegionGridインスタンス。
     * 配列やJSONは通常のsetではデータとして表示します。プルダウン表示はこの関数、RegionGrid.dropdown、またはtype: selectのJSONを使用してください。
     */
    setDropdown(row, col, items, options = {}) {
      return this.set(row, col, RegionGrid.dropdown(items, options));
    }

    /** @regiongrid-doc
     * プルダウンの選択値を変更します。
     * 引数 row / col (整数): プルダウンがある座標。
     * 引数 value (string / number / boolean / null): 登録済みの値、または未選択を表すnull。元の型を保持。
     * 戻り値: 同じRegionGridインスタンス。選択値はgrid.get(row, col).valueで取得。
     * 画面からの変更とAPIからの変更でregiongrid:inputを通知します。detailはrow・col・value・previous・grid。regiongrid:changeのactionはinputです。
     */
    setDropdownValue(row, col, value) {
      this._check(row, col);
      const previous = this._data[row][col];
      if (previous?.type !== 'select') throw new TypeError('This cell is not a dropdown.');
      const next = RegionGrid.dropdown(previous.options, { ...previous, value });
      this._data[row][col] = next;
      const select = this._cells[row][col].querySelector('.regiongrid__select');
      if (select) select.selectedIndex = next.options.findIndex(option => Object.is(option.value, next.value));
      if (this._renderer) this._repaintAt(row, col);
      this._emit('change', { action: 'input', row, col, value: next, previous });
      this._emit('input', { row, col, value: next.value, previous: previous.value });
      return this;
    }

    /** @regiongrid-doc
     * 単一セル用の画像記述子を作成します。
     * 引数 src (空でないstring): 画像URL。
     * 引数 options.alt (string): 代替テキスト。
     * 引数 options.fit (string): cover / contain / fill / none / scale-down。
     * 戻り値: {type: "image", src, alt, fit}。DOM生成や読込完了の待機は行いません。
     */
    static image(src, options = {}) {
      if (typeof src !== 'string' || !src.trim()) throw new TypeError('Image src must be a non-empty string.');
      const fit = options.fit ?? 'cover';
      if (!fits.has(fit)) throw new TypeError('Invalid image fit.');
      return { type: 'image', src, alt: String(options.alt ?? ''), fit };
    }

    /** @regiongrid-doc
     * 現在の行数を返します。
     * 引数なし。
     */
    get rows() { return this._rows; }
    /** @regiongrid-doc
     * 現在の列数を返します。
     * 引数なし。
     */
    get cols() { return this._cols; }
    /** @regiongrid-doc
     * 選択終点の表示座標のコピー、またはnullを返します。
     * 引数なし。
     */
    get selected() { return this._selected ? { ...this._selected } : null; }
    /** @regiongrid-doc
     * 選択長方形のコピー、またはnullを返します。
     * 引数なし。
     */
    get selectedRange() { return this._range ? { ...this._range } : null; }
    /** @regiongrid-doc
     * 結合一覧と各長方形のコピーを返します。
     * 引数なし。
     */
    get merges() { return this._merges.map(range => ({ ...range })); }
    /** @regiongrid-doc
     * loadが実行中かをbooleanで返します。
     * 引数なし。
     */
    get loading() { return this._loading; }
    /** @regiongrid-doc
     * 直近の取得エラー、またはnullを返します。
     * 引数なし。
     */
    get error() { return this._error; }
    /** @regiongrid-doc
     * 明示設定した枠線オプションのコピーを返します。
     * 引数なし。
     */
    get border() { return { ...this._border }; }

    /** @regiongrid-doc
     * 枠線設定を部分更新します。
     * 引数 options.color / style (string / null): CSS色 / 線種。nullで明示設定を解除。
     * 引数 options.width / radius (非負数 / string / null): 幅 / 角丸。数値はpx。0で非表示、nullで明示設定を解除。
     * 戻り値: 同じRegionGridインスタンス。
     * 未知のキー・不正な値は反映前に例外になります。
     */
    setBorder(options = {}) {
      this._assertAlive();
      if (!options || typeof options !== 'object' || Array.isArray(options)) throw new TypeError('border must be an object.');
      const properties = { color: 'border-top-color', width: 'border-top-width', style: 'border-top-style', radius: 'border-radius' };
      const next = { ...this._border };
      // Validate everything before applying so invalid options leave styling intact.
      for (const [key, value] of Object.entries(options)) {
        if (!Object.prototype.hasOwnProperty.call(properties, key)) throw new TypeError(`Unknown border option: ${key}`);
        if (value === null) { delete next[key]; continue; }
        const length = key === 'width' || key === 'radius';
        const normalized = length && typeof value === 'number' && Number.isFinite(value) && value >= 0 ? `${value}px` : value;
        if (typeof normalized !== 'string' || !normalized.trim() || !this._document.defaultView.CSS.supports(properties[key], normalized)) {
          throw new TypeError(`Invalid border ${key}.`);
        }
        next[key] = normalized;
      }
      for (const key of Object.keys(properties)) {
        const variable = key === 'color' ? '--regiongrid-border' : `--regiongrid-border-${key}`;
        if (next[key] === undefined) this.element.style.removeProperty(variable);
        else this.element.style.setProperty(variable, next[key]);
      }
      this._border = next;
      return this;
    }

    /** @regiongrid-doc
     * 全セルの背景色の既定値を設定します。
     * 引数 color (CSS色string / null): 例: #fff、rgba(0,100,200,.2)。nullで全体の明示設定だけを解除。
     * 戻り値: 同じRegionGridインスタンス。
     * 優先順位はセル指定 → 行指定 → 列指定 → 全体設定 → CSS。個別指定が残っている箇所はそちらが優先されます。画像などの不透明な内容の背面に適用されます。
     */
    setBackgroundColor(color = null) {
      return this._setBackground('color', null, color);
    }

    /** @regiongrid-doc
     * 指定セルの背景色を設定します。
     * 引数 row / col (整数): 0始まりの行・列。
     * 引数 color (CSS色string / null): nullでセル指定を解除し、行・列・全体の設定へ戻ります。transparentは明示的な透明色。
     * 戻り値: 同じRegionGridインスタンス。
     * 結合セルは左上座標の背景色で表示します。覆われた座標の指定も保持され、解除後に表示されます。
     */
    setCellBackground(row, col, color = null) {
      this._check(row, col);
      return this._setBackground('cells', `${row},${col}`, color);
    }

    /** @regiongrid-doc
     * 指定行の背景色を設定します。
     * 引数 row (整数): 0始まりの行番号。
     * 引数 color (CSS色string / null): nullで行指定を解除。列指定より優先、セル指定より低い優先度。
     * 戻り値: 同じRegionGridインスタンス。
     */
    setRowBackground(row, color = null) {
      this._check(row, 0);
      return this._setBackground('rows', String(row), color);
    }

    /** @regiongrid-doc
     * 指定列の背景色を設定します。
     * 引数 col (整数): 0始まりの列番号。
     * 引数 color (CSS色string / null): nullで列指定を解除。行・セル指定があればそちらを優先。
     * 戻り値: 同じRegionGridインスタンス。
     */
    setColumnBackground(col, color = null) {
      this._check(0, col);
      return this._setBackground('columns', String(col), color);
    }

    /** @regiongrid-doc
     * 指定座標の背景色設定を優先順位に従って取得します。
     * 引数 row / col (整数): 0始まりの元の座標。結合で隠れた位置も個別に取得可能。
     * 戻り値: 設定したCSS色文字列、またはnull（専用APIでの設定なし）。CSS計算後の色ではありません。
     * 背景色はrender・clear・全体置換でも座標単位で保持します。縮小時に範囲外の設定を削除し、save / restoreにも含めます。
     */
    getCellBackground(row, col) {
      this._check(row, col);
      return this._backgrounds.cells[`${row},${col}`] ?? this._backgrounds.rows[row] ?? this._backgrounds.columns[col] ?? this._backgrounds.color;
    }

    /** @regiongrid-doc
     * 背景色を検証して指定スコープへ保存し、全セルの表示を更新します。
     * 引数: scope: color / rows / columns / cells、key: 対象キー、color: CSS色またはnull。
     * 戻り値: 同じRegionGridインスタンス。不正な色は変更前にTypeError。
     */
    _setBackground(scope, key, color) {
      this._assertAlive();
      if (color !== null && (typeof color !== 'string' || !this._document.defaultView.CSS.supports('background-color', color))) throw new TypeError('Invalid background color.');
      if (scope === 'color') this._backgrounds.color = color;
      else if (color === null) delete this._backgrounds[scope][key];
      else this._backgrounds[scope][key] = color;
      for (let row = 0; row < (this._cells?.length ?? 0); row++) for (let col = 0; col < this._cells[row].length; col++) {
        this._cells[row][col].style.backgroundColor = this.getCellBackground(row, col) ?? '';
      }
      return this;
    }

    /** @regiongrid-doc
     * 選択範囲の上に重ねる色を変更します。
     * 引数 color (CSS色string / null): 半透明色を推奨。nullは明示設定を解除し、既定の透明へ戻します。
     * 戻り値: 同じRegionGridインスタンス。
     */
    setSelectionColor(color = null) {
      this._assertAlive();
      if (color !== null && (typeof color !== 'string' || !this._document.defaultView.CSS.supports('color', color))) throw new TypeError('Invalid selection color.');
      if (color === null) this.element.style.removeProperty('--regiongrid-selection-color');
      else this.element.style.setProperty('--regiongrid-selection-color', color);
      return this;
    }

    /** @regiongrid-doc
     * 破棄済みインスタンスへの操作を拒否します。
     * 引数: なし。
     * 戻り値: undefined。破棄済みならError。
     */
    _assertAlive() {
      if (this._destroyed) throw new Error('This RegionGrid instance has been destroyed.');
    }

    /** @regiongrid-doc
     * 座標が現在のグリッド範囲内か検証します。
     * 引数: row / col: 0始まりの行・列。
     * 戻り値: undefined。範囲外・非整数はRangeError。
     */
    _check(row, col) {
      this._assertAlive();
      if (!Number.isInteger(row) || !Number.isInteger(col) || row < 0 || col < 0 || row >= this.rows || col >= this.cols) {
        throw new RangeError(`Cell [${row}, ${col}] is outside ${this.rows} × ${this.cols}.`);
      }
    }

    /** @regiongrid-doc
     * readonlyの行・列のインデックス一覧を検証します。
     * 引数: indices: インデックス配列、limit: 行数または列数、name: 設定名。
     * 戻り値: 検証済みのSet。
     */
    _readonlyIndices(indices = [], limit, name) {
      if (!Array.isArray(indices)) throw new TypeError(`${name} must be an array.`);
      for (const index of indices) {
        if (!Number.isInteger(index) || index < 0 || index >= limit) throw new RangeError(`Invalid ${name} index: ${index}.`);
      }
      return new Set(indices);
    }

    /** @regiongrid-doc
     * nullで埋めた独立した行を持つ配列を作成します。
     * 引数: rows / cols: 行数・列数。
     * 戻り値: 二次元配列。
     */
    _empty(rows, cols) { return Array.from({ length: rows }, () => Array(cols).fill(null)); }

    /** @regiongrid-doc
     * hostからRegionGridのカスタムイベントを通知します。
     * 引数: type: 接頭辞なしのイベント名、detail: 通知データ。
     * 戻り値: undefined。detail.gridにこのインスタンスを付与。
     */
    _emit(type, detail) {
      const EventClass = this._document.defaultView.CustomEvent;
      this.host.dispatchEvent(new EventClass(`regiongrid:${type}`, { bubbles: true, detail: { ...detail, grid: this } }));
    }

    /** @regiongrid-doc
     * イベント発生元に対応する、このグリッドのセルを探します。
     * 引数: event: DOMイベント。
     * 戻り値: セル要素またはnull。入れ子の別グリッドは対象外。
     */
    _eventCell(event) {
      const cell = event.target.closest?.('.regiongrid__cell');
      return cell?.closest('.regiongrid') === this.element ? cell : null;
    }

    /** @regiongrid-doc
     * 指定座標を覆う結合範囲を探します。
     * 引数: row / col: 元の座標。
     * 戻り値: 内部の結合オブジェクトまたはundefined。
     */
    _mergeAt(row, col) {
      return this._merges.find(m => row >= m.row && row < m.row + m.rows && col >= m.col && col < m.col + m.cols);
    }

    /** @regiongrid-doc
     * readonlyの座標を含む結合一覧を更新します。
     * 引数: なし。
     * 戻り値: undefined。
     */
    _syncReadonlyMerges() {
      this._readonlyMerges.clear();
      if (!this._merges.length) return;
      for (const key of this._readonlyCells) {
        const [row, col] = key.split(',').map(Number);
        const merge = this._mergeAt(row, col);
        if (merge) this._readonlyMerges.add(merge);
      }
      const rows = [...this._readonlyRows], columns = [...this._readonlyColumns];
      if (!rows.length && !columns.length) return;
      for (const merge of this._merges) {
        if (rows.some(row => row >= merge.row && row < merge.row + merge.rows) ||
            columns.some(col => col >= merge.col && col < merge.col + merge.cols)) this._readonlyMerges.add(merge);
      }
    }

    /** @regiongrid-doc
     * セルまたは結合セルが選択不可か調べます。
     * 引数: row / col: グリッド内の座標。
     * 戻り値: boolean。
     */
    _isReadonly(row, col) {
      return this._readonlyRows.has(row) || this._readonlyColumns.has(col) ||
        (this._readonlyCells.size > 0 && this._readonlyCells.has(`${row},${col}`)) ||
        (this._readonlyMerges.size > 0 && this._readonlyMerges.has(this._mergeAt(row, col)));
    }

    /** @regiongrid-doc
     * 結合内の座標を左上の表示座標へ正規化します。
     * 引数: row / col: 元の座標。
     * 戻り値: 新しい{row, col}。
     */
    _position(row, col) {
      const merge = this._mergeAt(row, col);
      return merge ? { row: merge.row, col: merge.col } : { row, col };
    }

    /** @regiongrid-doc
     * 両端を検証し、方向に依存しない長方形へ変換します。
     * 引数: row / col: 始点、endRow / endCol: 終点。
     * 戻り値: {row, col, rows, cols}。
     */
    _rectangle(row, col, endRow, endCol) {
      this._check(row, col); this._check(endRow, endCol);
      const top = Math.min(row, endRow), left = Math.min(col, endCol);
      return { row: top, col: left, rows: Math.abs(endRow - row) + 1, cols: Math.abs(endCol - col) + 1 };
    }

    /** @regiongrid-doc
     * 2つの長方形がセル単位で重なるか判定します。
     * 引数: a / b: {row, col, rows, cols}。
     * 戻り値: boolean。辺が接するだけならfalse。
     */
    _intersects(a, b) {
      return a.row < b.row + b.rows && b.row < a.row + a.rows && a.col < b.col + b.cols && b.col < a.col + a.cols;
    }

    /** @regiongrid-doc
     * 交差する結合全体が含まれるまで選択範囲を拡張します。
     * 引数: range: 選択長方形。
     * 戻り値: 拡張後の長方形。結合の連鎖的な交差も解決。
     */
    _expandRange(range) {
      let changed;
      do {
        changed = false;
        for (const merge of this._merges) {
          if (this._readonlyMerges.has(merge) || !this._intersects(range, merge)) continue;
          const row = Math.min(range.row, merge.row), col = Math.min(range.col, merge.col);
          const bottom = Math.max(range.row + range.rows, merge.row + merge.rows);
          const right = Math.max(range.col + range.cols, merge.col + merge.cols);
          if (row !== range.row || col !== range.col || bottom !== range.row + range.rows || right !== range.col + range.cols) {
            range = { row, col, rows: bottom - row, cols: right - col }; changed = true;
          }
        }
      } while (changed);
      return range;
    }

    /** @regiongrid-doc
     * 通常選択とShiftによる範囲拡張を切り替えます。
     * 引数: row / col: 終点、extend: 範囲拡張、focus: フォーカスするか。
     * 戻り値: 同じRegionGridインスタンス。
     */
    _choose(row, col, extend, focus = false) {
      if (this._isReadonly(row, col)) return this;
      if (extend && this._anchor) return this.selectRange(this._anchor.row, this._anchor.col, row, col, { focus });
      return this.select(row, col, { focus });
    }

    /** @regiongrid-doc
     * 主ポインターのドラッグ選択を開始し、一時リスナーを登録します。
     * 引数: event: pointerdownイベント。
     * 戻り値: undefined。入力要素からの開始は無視。
     */
    _pointerDown(event) {
      if (!this._interactionEnabled) return;
      if (event.button !== 0) return;
      const cell = this._eventCell(event);
      const touchGestures = event.pointerType === 'touch' && this._touchGestures;
      if ((!cell && !(touchGestures && event.target === this.element)) || event.target.closest(interactiveContent)) return;
      this._skipTouchClick = false;
      if (touchGestures) this._skipClick = false;
      if (touchGestures ? !touchGestures.start(event) : event.isPrimary === false) return;
      if (!cell) return;
      const row = Number(cell.dataset.row), col = Number(cell.dataset.col);
      if (this._isReadonly(row, col)) return;
      this._stopDrag?.();
      this._skipClick = false;
      const start = event.shiftKey && this._anchor ? { ...this._anchor } : { row, col };
      let moved = false;
      // 開始ポインターの移動をセル座標へ変換し、範囲選択を更新する。
      const move = e => {
        if (e.pointerId !== event.pointerId) return;
        const dx = e.clientX - event.clientX, dy = e.clientY - event.clientY;
        if (!moved && (touchGestures ? Math.hypot(dx, dy) < touchSlop : Math.abs(dx) + Math.abs(dy) < 4)) return;
        const position = this.getCellFromPoint(e.clientX, e.clientY);
        if (!position) return;
        moved = true;
        e.preventDefault();
        this.selectRange(start.row, start.col, position.row, position.col, { focus: true });
      };
      // 操作終了・中止・ウィンドウ離脱で一時リスナーを解除する。
      const end = e => {
        if (e.pointerId !== undefined && e.pointerId !== event.pointerId) return;
        this._skipClick = !touchGestures && moved && e.type === 'pointerup';
        this._stopDrag();
      };
      const doc = this._document;
      // ドラッグ用リスナーを一括除去する。再描画・破棄からも呼び出せる。
      this._stopDrag = () => {
        doc.removeEventListener('pointermove', move);
        doc.removeEventListener('pointerup', end);
        doc.removeEventListener('pointercancel', end);
        doc.defaultView.removeEventListener('blur', end);
        this._stopDrag = null;
      };
      doc.addEventListener('pointermove', move, { passive: false });
      doc.addEventListener('pointerup', end);
      doc.addEventListener('pointercancel', end);
      doc.defaultView.addEventListener('blur', end);
    }

    /** @regiongrid-doc
     * 既存コンテンツの上に透明グリッドを配置し、必要な親要素の位置指定を管理します。
     * 引数: enabled: 重ね表示するか。
     * 戻り値: undefined。無効化・破棄時はライブラリが設定した親の位置指定を元に戻す。
     */
    _setOverlay(enabled) {
      if (enabled && !this._positionOwned && this._document.defaultView.getComputedStyle(this.host).position === 'static') {
        this._hostPosition = this.host.style.getPropertyValue('position');
        this._hostPositionPriority = this.host.style.getPropertyPriority('position');
        this.host.style.position = 'relative';
        this._positionOwned = true;
      } else if (!enabled && this._positionOwned) {
        if (this.host.style.position === 'relative') {
          if (this._hostPosition) this.host.style.setProperty('position', this._hostPosition, this._hostPositionPriority);
          else this.host.style.removeProperty('position');
        }
        this._positionOwned = false;
      }
      this._overlay = enabled;
      Object.assign(this.element.style, { position: enabled ? 'absolute' : 'relative', inset: enabled ? '0' : '', width: enabled ? '100%' : '', zIndex: enabled ? '1' : '' });
    }

    /** @regiongrid-doc
     * 結合・データ・レイアウトからセルDOMを再構築します。
     * 引数: なし。
     * 戻り値: undefined。選択状態と範囲内のフォーカスを復元。
     */
    _build() {
      this._stopDrag?.();
      this._setOverlay(this._overlay);
      const focusedCell = this.element.contains(this._document.activeElement)
        ? this._document.activeElement.closest('.regiongrid__cell') : null;
      const focusPosition = focusedCell ? { row: Number(focusedCell.dataset.row), col: Number(focusedCell.dataset.col) } : null;
      const fit = this._overlay || this._height !== 'auto';
      this.element.classList.toggle('regiongrid--fit', fit);
      this.element.style.gap = this._gap;
      this.element.style.height = this._overlay ? '100%' : this._height;
      this.element.style.setProperty('--regiongrid-cell-height', this._cellHeight ?? '120px');
      this.element.style.gridTemplateColumns = `repeat(${this.cols}, minmax(0, 1fr))`;
      this.element.style.gridTemplateRows = fit ? `repeat(${this.rows}, minmax(0, 1fr))` : `repeat(${this.rows}, minmax(var(--regiongrid-cell-height), auto))`;
      const fragment = this._document.createDocumentFragment();
      this._cells = Array.from({ length: this.rows }, (_, row) => {
        return Array.from({ length: this.cols }, (_, col) => {
          const cell = this._document.createElement('div');
          cell.className = 'regiongrid__cell';
          cell.dataset.row = String(row);
          cell.dataset.col = String(col);
          cell.setAttribute('role', 'button');
          cell.setAttribute('aria-label', `Cell [${row}, ${col}]`);
          cell.style.minWidth = '0';
          cell.style.minHeight = fit ? '0' : 'var(--regiongrid-cell-height)';
          const merge = this._mergeAt(row, col);
          const covered = merge && (merge.row !== row || merge.col !== col);
          cell.hidden = Boolean(covered);
          cell.style.display = covered ? 'none' : '';
          cell.style.gridRow = `${row + 1} / span ${covered ? 1 : merge?.rows ?? 1}`;
          cell.style.gridColumn = `${col + 1} / span ${covered ? 1 : merge?.cols ?? 1}`;
          if (merge && !covered) cell.setAttribute('aria-label', `Cells [${row}, ${col}] to [${row + merge.rows - 1}, ${col + merge.cols - 1}]`);
          this._paint(cell, row, col);
          fragment.append(cell);
          return cell;
        });
      });
      this.element.replaceChildren(fragment);
      this._syncSelection();
      if (focusPosition) {
        const row = Math.min(focusPosition.row, this.rows - 1), col = Math.min(focusPosition.col, this.cols - 1);
        if (this._isReadonly(row, col)) this.element.querySelector('.regiongrid__cell[tabindex="0"]')?.focus();
        else this.cell(row, col).focus();
      }
    }

    /** @regiongrid-doc
     * 1座標の値を既存のセルDOMに描画します。
     * 引数: cell: セル要素、row / col: データ座標。
     * 戻り値: undefined。カスタム描画・画像・DOM・テキストを処理。
     */
    _paint(cell, row, col) {
      this._applyCellLabel(cell, row, col);
      const value = this._data[row][col];
      cell.style.backgroundColor = this.getCellBackground(row, col) ?? '';
      cell.replaceChildren();
      cell.classList.toggle('regiongrid__cell--empty', value == null);
      cell.classList.toggle('regiongrid__cell--slice', value?.type === 'image-slice');
      if (this._renderer) {
        const content = this._renderer(value, { row, col, cell, grid: this });
        if (content !== undefined) this._append(cell, content);
        return;
      }
      if (value?.type === 'select') {
        const descriptor = RegionGrid.dropdown(value.options, value);
        this._data[row][col] = descriptor;
        const select = this._document.createElement('select');
        select.className = 'regiongrid__select';
        select.setAttribute('aria-label', descriptor.label);
        select.disabled = descriptor.disabled;
        descriptor.options.forEach((choice, index) => {
          const option = this._document.createElement('option');
          option.value = String(index); option.textContent = choice.label; option.disabled = choice.disabled;
          select.append(option);
        });
        select.selectedIndex = descriptor.options.findIndex(choice => Object.is(choice.value, descriptor.value));
        cell.append(select);
        return;
      }
      if (value?.type === 'image-slice' && typeof value.src === 'string') {
        dimension(value.rows, 'slice rows'); dimension(value.cols, 'slice cols');
        if (!Number.isInteger(value.row) || !Number.isInteger(value.col) || value.row < 0 || value.col < 0 || value.row >= value.rows || value.col >= value.cols) throw new RangeError('Invalid image slice coordinates.');
        const img = this._document.createElement('img');
        img.className = 'regiongrid__slice';
        img.src = value.src;
        img.alt = String(value.alt ?? '');
        img.draggable = false;
        Object.assign(img.style, { position: 'absolute', maxWidth: 'none', width: `${value.cols * 100}%`, height: `${value.rows * 100}%`, left: `${-value.col * 100}%`, top: `${-value.row * 100}%`, objectFit: 'fill', pointerEvents: 'none' });
        // A merge of contiguous original slices shows the entire merged region.
        const merge = this._mergeAt(row, col);
        if (merge && merge.row === row && merge.col === col && this._contiguousSlices(merge, value)) {
          Object.assign(img.style, { width: `${value.cols * 100 / merge.cols}%`, height: `${value.rows * 100 / merge.rows}%`, left: `${-value.col * 100 / merge.cols}%`, top: `${-value.row * 100 / merge.rows}%` });
        }
        cell.append(img);
      } else if (value && typeof value === 'object' && value.type === 'image' && typeof value.src === 'string') {
        const img = this._document.createElement('img');
        img.className = 'regiongrid__image';
        img.src = value.src;
        img.alt = String(value.alt ?? '');
        img.loading = 'lazy';
        img.draggable = false;
        img.style.objectFit = fits.has(value.fit) ? value.fit : 'cover';
        cell.append(img);
      } else if (value && typeof value.nodeType === 'number' && typeof value.cloneNode === 'function') {
        cell.append(value.cloneNode(true));
      } else if (value != null) {
        const text = this._document.createElement('span');
        text.className = 'regiongrid__value';
        text.textContent = printable(value);
        cell.append(text);
      }
    }

    /** @regiongrid-doc
     * カスタム描画の戻り値をセルへ追加します。
     * 引数: cell: 対象セル、content: DOMまたは任意の値。
     * 戻り値: undefined。DOM以外は文字列として表示。
     */
    _append(cell, content) {
      if (content && typeof content.nodeType === 'number') cell.append(content);
      else cell.textContent = printable(content);
    }

    /** @regiongrid-doc
     * 結合範囲が同一画像の連続スライスか判定します。
     * 引数: merge: 結合範囲、value: 左上の画像スライス。
     * 戻り値: boolean。元の画像位置が連続している場合のみtrue。
     */
    _contiguousSlices(merge, value) {
      for (let r = 0; r < merge.rows; r++) for (let c = 0; c < merge.cols; c++) {
        const other = this._data[merge.row + r][merge.col + c];
        if (other?.type !== 'image-slice' || other.src !== value.src || other.rows !== value.rows || other.cols !== value.cols || other.row !== value.row + r || other.col !== value.col + c) return false;
      }
      return true;
    }

    /** @regiongrid-doc
     * 選択範囲とARIA・Tab移動の状態を同期します。
     * 引数: なし。
     * 戻り値: undefined。表示セルのTab停止位置を1つに保つ。
     */
    _syncSelection() {
      let needsTabStop = !this._selected;
      this._cells.forEach((cells, row) => cells.forEach((cell, col) => {
        const readonly = this._isReadonly(row, col);
        const selectable = !cell.hidden && !readonly;
        const selected = Boolean(selectable && this._range && row >= this._range.row && row < this._range.row + this._range.rows && col >= this._range.col && col < this._range.col + this._range.cols);
        this._syncReadonlyCell(cell, readonly);
        cell.setAttribute('aria-pressed', String(selected));
        const tabStop = this._interactionEnabled && selectable && (needsTabStop || (this._selected?.row === row && this._selected?.col === col));
        cell.tabIndex = tabStop ? 0 : -1;
        if (tabStop) needsTabStop = false;
      }));
      this._syncSelectionDecoration();
    }

    /** @regiongrid-doc
     * ユーザーによるグリッド操作が有効かを返します。
     * 引数なし。
     */
    get interactionEnabled() { return this._interactionEnabled; }

    /** @regiongrid-doc
     * 選択表示設定のコピーを返します。
     * 引数なし。
     */
    get selectionStyle() { return { ...this._selectionStyle }; }

    /** @regiongrid-doc
     * マウス・タッチ・キーボード操作を切り替えます。
     * 引数 enabled (boolean): falseでグリッド全体を操作対象から外し、重ね表示の背面にあるリンクやボタンを操作可能にします。
     * 戻り値: 同じRegionGridインスタンス。
     * 選択状態とタッチ設定は保持します。無効中もselectなどのAPI操作は可能です。interactionEnabledで現在値を取得します。
     */
    setInteractionEnabled(enabled = true) {
      this._assertAlive();
      if (typeof enabled !== 'boolean') throw new TypeError('enabled must be a boolean.');
      if (enabled === this._interactionEnabled) return this;
      this._interactionEnabled = enabled;
      this._stopDrag?.();
      this._skipClick = this._skipTouchClick = false;
      if (this._touchOptions) this.setTouchGestures(true, this._touchOptions);
      this.element.inert = !enabled;
      this.element.style.pointerEvents = enabled ? '' : 'none';
      if (enabled) this.element.removeAttribute('aria-disabled');
      else {
        this.element.setAttribute('aria-disabled', 'true');
        if (this.element.contains(this._document.activeElement)) this._document.activeElement.blur();
      }
      this._syncSelection();
      return this;
    }

    /** @regiongrid-doc
     * 高さ・隙間・領域名を後から変更します。
     * 引数 options.height / cellHeight (number / string): 全体の高さ / auto時の行の最小高さ。cellHeightはnullで既定値へ戻します。
     * 引数 options.gap (number / string): セル間の隙間。数値はpx。
     * 引数 options.label (string): 支援技術向けの領域名。
     * 戻り値: 同じRegionGridインスタンス。
     * 不正・未知の設定は反映前に例外。データ・結合・選択を保持して再描画します。行列数はresize、枠線などは専用メソッドで変更します。重ね表示の高さは親要素の高さが優先です。
     */
    setOptions(options = {}) {
      this._assertAlive();
      if (!options || typeof options !== 'object' || Array.isArray(options)) throw new TypeError('options must be an object.');
      const next = { height: this._height, cellHeight: this._cellHeight, gap: this._gap, label: this.element.getAttribute('aria-label') };
      const css = this._document.defaultView.CSS;
      for (const [key, value] of Object.entries(options)) {
        if (key === 'height') next.height = cssLength(value, key, true, css);
        else if (key === 'cellHeight') next.cellHeight = value === null ? null : cssLength(value, key, false, css);
        else if (key === 'gap') {
          const gap = typeof value === 'number' ? `${value}px` : value;
          if (typeof gap !== 'string' || !css.supports('gap', gap)) throw new TypeError('gap must be a valid CSS gap.');
          next.gap = gap;
        } else if (key === 'label' && typeof value === 'string') next.label = value;
        else throw new TypeError(`Unsupported or invalid option: ${key}`);
      }
      this._height = next.height; this._cellHeight = next.cellHeight; this._gap = next.gap;
      this.element.setAttribute('aria-label', next.label);
      this._build();
      return this;
    }

    /** @regiongrid-doc
     * 選択された表示セルを囲む長方形を取得します。
     * 引数 options.unit (px / ratio): pxは表示上のCSSピクセル。ratioは親要素の表示幅・高さに対する割合。
     * 戻り値: {left, top, width, height}またはnull。親要素のborder-box左上が原点です。
     * 未選択ならnull。ratioで親の大きさが0ならnull。結合・隙間・スクロールを反映し、readonlyのセルは除外します。はみ出し・スクロールにより割合が0〜1の外になる場合があります。画像の自然ピクセルではありません。
     */
    getSelectedRect({ unit = 'px' } = {}) {
      this._assertAlive();
      if (!['px', 'ratio'].includes(unit)) throw new TypeError('unit must be px or ratio.');
      if (!this._range) return null;
      let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
      for (const cells of this._cells) for (const cell of cells) {
        if (cell.hidden || cell.getAttribute('aria-pressed') !== 'true') continue;
        const rect = cell.getBoundingClientRect();
        left = Math.min(left, rect.left); top = Math.min(top, rect.top);
        right = Math.max(right, rect.right); bottom = Math.max(bottom, rect.bottom);
      }
      if (left === Infinity) return null;
      const host = this.host.getBoundingClientRect();
      if (unit === 'ratio' && (!host.width || !host.height)) return null;
      return { left: (left - host.left) / (unit === 'ratio' ? host.width : 1), top: (top - host.top) / (unit === 'ratio' ? host.height : 1),
        width: (right - left) / (unit === 'ratio' ? host.width : 1), height: (bottom - top) / (unit === 'ratio' ? host.height : 1) };
    }

    /** @regiongrid-doc
     * 選択範囲の外周線と非選択セルの暗転色を設定します。
     * 引数 options.outlineColor / dimColor (CSS色string / null): 外周線の色 / 非選択セルに重ねる色。nullで透明へ戻す。
     * 引数 options.outlineWidth (number / string): 外周線の幅。数値はpx。0で非表示。
     * 戻り値: 同じRegionGridインスタンス。
     * 部分更新です。初期状態は外周線・暗転とも透明。selectionStyleは設定のコピーを返します。外周線は選択セル全体を囲み、親サイズ変更にも追従します。
     */
    setSelectionStyle(options = {}) {
      this._assertAlive();
      if (!options || typeof options !== 'object' || Array.isArray(options)) throw new TypeError('selectionStyle must be an object.');
      const next = { ...this._selectionStyle }, css = this._document.defaultView.CSS;
      for (const [key, value] of Object.entries(options)) {
        if (key === 'outlineColor' || key === 'dimColor') {
          if (value !== null && (typeof value !== 'string' || !css.supports('color', value))) throw new TypeError(`Invalid ${key}.`);
          next[key] = value;
        } else if (key === 'outlineWidth') {
          const width = typeof value === 'number' && value >= 0 ? `${value}px` : value;
          if (typeof width !== 'string' || !css.supports('border-top-width', width)) throw new TypeError('Invalid outlineWidth.');
          next.outlineWidth = width;
        } else throw new TypeError(`Unknown selection style: ${key}`);
      }
      this._selectionStyle = next;
      this.element.style.setProperty('--regiongrid-selection-outline-color', next.outlineColor ?? 'transparent');
      this.element.style.setProperty('--regiongrid-selection-outline-width', next.outlineWidth);
      this.element.style.setProperty('--regiongrid-selection-dim-color', next.dimColor ?? 'transparent');
      if (this._cells) this._syncSelectionDecoration();
      return this;
    }

    /** @regiongrid-doc
     * 選択セルの表示領域から外周線の位置を更新します。
     * 引数: なし。
     * 戻り値: undefined。装飾はセルDOMを増やさずCSSで描画。
     */
    _syncSelectionDecoration() {
      this.element.dataset.hasSelection = String(Boolean(this._range));
      if (!this._range || !this._selectionStyle.outlineColor) return;
      const rect = this.getSelectedRect();
      const host = this.host.getBoundingClientRect(), root = this.element.getBoundingClientRect();
      this.element.dataset.hasSelection = String(Boolean(rect));
      if (!rect || !root.width || !root.height) return;
      for (const [key, value] of Object.entries({ left: rect.left + host.left - root.left, top: rect.top + host.top - root.top, width: rect.width, height: rect.height })) {
        this.element.style.setProperty(`--regiongrid-selection-${key}`, `${value / (key === 'left' || key === 'width' ? root.width : root.height) * 100}%`);
      }
    }

    /** @regiongrid-doc
     * セルの説明をツールチップと読み上げ用ラベルに設定します。
     * 引数 row / col (整数): 0始まりの元のセル座標。
     * 引数 label (string / null): テキスト。nullで座標の既定ラベルへ戻します。
     * 戻り値: 同じRegionGridインスタンス。
     * 結合セルでは左上のラベルを表示します。隠れた座標のラベルも保持し、結合解除で再表示します。save / restoreに対応します。
     */
    setCellLabel(row, col, label = null) {
      this._check(row, col);
      if (label !== null && typeof label !== 'string') throw new TypeError('label must be a string or null.');
      if (label === null) delete this._cellLabels[`${row},${col}`];
      else this._cellLabels[`${row},${col}`] = label;
      this._applyCellLabel(this._cells[row][col], row, col);
      return this;
    }

    /** @regiongrid-doc
     * セルに明示設定した説明を取得します。
     * 引数 row / col (整数): 0始まりの元のセル座標。
     * 戻り値: stringまたはnull（未設定）。
     */
    getCellLabel(row, col) {
      this._check(row, col);
      return this._cellLabels[`${row},${col}`] ?? null;
    }

    /** @regiongrid-doc
     * セルの説明をtitleとaria-labelへ反映します。
     * 引数: cell: セル要素、row / col: 元の座標。
     * 戻り値: undefined。未設定の場合は座標ラベルを使用。
     */
    _applyCellLabel(cell, row, col) {
      const label = this._cellLabels[`${row},${col}`];
      const merge = this._mergeAt(row, col);
      cell.setAttribute('aria-label', label ?? (merge && merge.row === row && merge.col === col
        ? `Cells [${row}, ${col}] to [${row + merge.rows - 1}, ${col + merge.cols - 1}]` : `Cell [${row}, ${col}]`));
      if (label === undefined) cell.removeAttribute('title');
      else cell.setAttribute('title', label);
    }

    /** @regiongrid-doc
     * セルの選択可否をDOM属性に反映します。
     * 引数: cell: 対象セル、readonly: 選択不可か。
     * 戻り値: undefined。セル内の操作要素の利用可否は維持。
     */
    _syncReadonlyCell(cell, readonly) {
      if (readonly) {
        cell.setAttribute('data-readonly', 'true');
        // aria-disabled also applies to descendants. Keep embedded controls operable.
        if (cell.querySelector(interactiveContent)) cell.removeAttribute('aria-disabled');
        else cell.setAttribute('aria-disabled', 'true');
      } else if (cell.hasAttribute('data-readonly')) {
        cell.removeAttribute('data-readonly');
        cell.removeAttribute('aria-disabled');
      }
    }

    /** @regiongrid-doc
     * 矢印・Shift・行列選択・Escapeなどのキー操作を処理します。
     * 引数: event: keydownイベント。
     * 戻り値: undefined。入力要素内の操作は奪わない。
     */
    _keyboard(event) {
      const cell = this._eventCell(event);
      if (!cell || event.altKey || event.metaKey) return;
      // Do not take arrow keys away from editors or interactive custom content.
      if (event.target !== cell) return;
      let row = Number(cell.dataset.row), col = Number(cell.dataset.col);
      if (event.key === ' ' && (event.ctrlKey || event.shiftKey)) {
        event.preventDefault();
        if (event.ctrlKey && event.shiftKey) this.selectRange(0, 0, this.rows - 1, this.cols - 1, { focus: true });
        else if (event.ctrlKey) this.selectColumn(col, { focus: true });
        else this.selectRow(row, { focus: true });
        return;
      }
      if (event.ctrlKey) return;
      const merge = this._mergeAt(row, col);
      let rowStep = 0, colStep = 0;
      switch (event.key) {
        case 'ArrowUp': row = Math.max(0, row - 1); rowStep = -1; break;
        case 'ArrowDown': row = Math.min(this.rows - 1, row + (merge?.rows ?? 1)); rowStep = 1; break;
        case 'ArrowLeft': col = Math.max(0, col - 1); colStep = -1; break;
        case 'ArrowRight': col = Math.min(this.cols - 1, col + (merge?.cols ?? 1)); colStep = 1; break;
        case 'Home': col = 0; colStep = 1; break;
        case 'End': col = this.cols - 1; colStep = -1; break;
        case 'Enter': case ' ': break;
        case 'Escape': event.preventDefault(); this.deselect(); if (!this._isReadonly(row, col)) cell.focus(); return;
        default: return;
      }
      event.preventDefault();
      while (this._isReadonly(row, col)) {
        if (!rowStep && !colStep) return;
        row += rowStep;
        col += colStep;
        if (row < 0 || row >= this.rows || col < 0 || col >= this.cols) return;
      }
      this._choose(row, col, event.shiftKey, true);
    }

    /** @regiongrid-doc
     * 元の座標の値を取得します。
     * 引数 row / col (整数): 0始まりの行・列。
     * 戻り値: 保存されている値。オブジェクトは参照を返します。
     */
    get(row, col) { this._check(row, col); return this._data[row][col]; }

    /** @regiongrid-doc
     * 1セルの値を変更します。
     * 引数 row / col (整数): 0始まりの行・列。
     * 引数 value (任意): null / undefinedは空。文字列はHTMLとして解釈しません。DOMは複製して表示。
     * 戻り値: 同じRegionGridインスタンス。
     * 結合内の隠れた値も座標で変更できます。表示は結合の左上の値です。
     */
    set(row, col, value) {
      this._check(row, col);
      value = this._prepareValue(value);
      const previous = this._data[row][col];
      this._data[row][col] = value;
      this._repaintAt(row, col);
      this._emit('change', { row, col, value, previous, action: 'set' });
      return this;
    }

    /** @regiongrid-doc
     * 標準セル記述子を状態変更前に検証し、プルダウンを正規化します。
     * 引数: value: セルに配置する値。
     * 戻り値: 検証済みの値。不正なプルダウン・画像スライスは反映前に例外。
     */
    _prepareValue(value) {
      if (value?.type === 'select') return RegionGrid.dropdown(value.options, value);
      if (!this._renderer && value?.type === 'image-slice' && typeof value.src === 'string') {
        dimension(value.rows, 'slice rows'); dimension(value.cols, 'slice cols');
        if (!Number.isInteger(value.row) || !Number.isInteger(value.col) || value.row < 0 || value.col < 0 || value.row >= value.rows || value.col >= value.cols) throw new RangeError('Invalid image slice coordinates.');
      }
      return value;
    }

    /** @regiongrid-doc
     * 変更したセルと、それを覆う結合の表示を更新します。
     * 引数: row / col: 変更した元の座標。
     * 戻り値: undefined。結合画像の連続性も再判定。
     */
    _repaintAt(row, col) {
      const cell = this._cells[row][col];
      this._paint(cell, row, col);
      const readonly = this._isReadonly(row, col);
      if (readonly) this._syncReadonlyCell(cell, true);
      const position = this._position(row, col);
      if (position.row !== row || position.col !== col) {
        const displayCell = this._cells[position.row][position.col];
        this._paint(displayCell, position.row, position.col);
        if (readonly) this._syncReadonlyCell(displayCell, true);
      }
    }

    /** @regiongrid-doc
     * セルの表示DOMを取得します。
     * 引数 row / col (整数): 0始まりの行・列。
     * 戻り値: HTMLDivElement。結合内は左上の表示要素。
     * 再描画・結合・サイズ変更後はDOMを再取得してください。
     */
    cell(row, col) { this._check(row, col); const p = this._position(row, col); return this._cells[p.row][p.col]; }

    /** @regiongrid-doc
     * 指定セルを選択不可にします。
     * 引数 row / col (整数): 0始まりの元のセル座標。
     * 引数 readonly (boolean): trueで選択不可、falseでセル単位の設定を解除。
     * 戻り値: 同じRegionGridインスタンス。
     * セル・行・列のうち一つでもreadonlyなら選択不可です。結合内にreadonlyの座標があれば結合全体が選択不可になります。get()やset()で値を読み書きできます。
     */
    setCellReadonly(row, col, readonly = true) {
      this._check(row, col);
      return this._setReadonlyFlag(this._readonlyCells, `${row},${col}`, readonly, { row, col });
    }

    /** @regiongrid-doc
     * 指定行のセルを選択不可にします。
     * 引数 row (整数): 0始まりの行番号。
     * 引数 readonly (boolean): trueで選択不可、falseで行単位の設定を解除。
     * 戻り値: 同じRegionGridインスタンス。
     * 指定行に後から追加したセルにも適用します。set()などで値を更新できます。
     */
    setRowReadonly(row, readonly = true) {
      this._check(row, 0);
      return this._setReadonlyFlag(this._readonlyRows, row, readonly, { row });
    }

    /** @regiongrid-doc
     * 指定列のセルを選択不可にします。
     * 引数 col (整数): 0始まりの列番号。
     * 引数 readonly (boolean): trueで選択不可、falseで列単位の設定を解除。
     * 戻り値: 同じRegionGridインスタンス。
     * 指定列に後から追加したセルにも適用します。set()などで値を更新できます。
     */
    setColumnReadonly(col, readonly = true) {
      this._check(0, col);
      return this._setReadonlyFlag(this._readonlyColumns, col, readonly, { col });
    }

    /** @regiongrid-doc
     * readonly設定を更新し、選択状態と表示を同期します。
     * 引数: flags / key: 設定先、readonly: 設定値、coordinates: 通知する座標。
     * 戻り値: 同じRegionGridインスタンス。
     */
    _setReadonlyFlag(flags, key, readonly, coordinates) {
      if (typeof readonly !== 'boolean') throw new TypeError('readonly must be a boolean.');
      if (flags.has(key) === readonly) return this;
      if (readonly) flags.add(key);
      else flags.delete(key);
      const previous = this._selected;
      const focused = this._document.activeElement;
      this._stopDrag?.();
      this._keepSelection();
      this._syncSelection();
      if (focused?.parentElement === this.element && focused.matches('.regiongrid__cell[data-readonly]')) {
        const tabStop = this.element.querySelector('.regiongrid__cell[tabindex="0"]');
        if (tabStop) tabStop.focus();
        else focused.blur();
      }
      if (previous && !this._selected) this._emit('deselect', {});
      else if (previous && (previous.row !== this._selected.row || previous.col !== this._selected.col)) this._emitSelection();
      this._emit('change', { action: 'readonly', ...coordinates, readonly });
      return this;
    }

    /** @regiongrid-doc
     * セルが選択不可か確認します。
     * 引数 row / col (整数): 0始まりのセル座標。
     * 戻り値: boolean。セル・行・列の設定を考慮し、結合セルでは結合全体の状態を返します。
     */
    isCellReadonly(row, col) {
      this._check(row, col);
      return this._isReadonly(row, col);
    }

    /** @regiongrid-doc
     * セルを選択します。結合セルは全体を選択します。
     * 引数 row / col (整数): 選択位置。結合内は左上に正規化。
     * 引数 options.focus (boolean): trueで選択セルへフォーカス。
     * 戻り値: 同じRegionGridインスタンス。
     */
    select(row, col, { focus = false } = {}) {
      this._check(row, col);
      if (this._isReadonly(row, col)) return this;
      this._selected = this._position(row, col);
      this._anchor = { ...this._selected };
      this._rangeEnd = { ...this._selected };
      this._range = this._expandRange({ ...this._selected, rows: 1, cols: 1 });
      this._syncSelection();
      if (focus) this.cell(row, col).focus();
      this._emitSelection();
      return this;
    }

    /** @regiongrid-doc
     * 始点と終点を含む長方形を選択します。
     * 引数 row / col (整数): 始点。Shift操作の基準点になります。
     * 引数 endRow / endCol (整数): 終点。始点より小さい座標も指定可能。
     * 引数 options.focus (boolean): trueで終点の表示セルへフォーカス。
     * 戻り値: 同じRegionGridインスタンス。
     * 結合と交差する範囲は結合全体へ拡張します。ドラッグ・Shift＋クリック・Shift＋矢印でも操作できます。
     */
    selectRange(row, col, endRow, endCol, { focus = false } = {}) {
      if (!this._assignRange(row, col, endRow, endCol)) return this;
      this._syncSelection();
      if (focus) this.cell(this._selected.row, this._selected.col).focus();
      this._emitSelection();
      this._emit('rangeselect', { range: this.selectedRange });
      return this;
    }

    /** @regiongrid-doc
     * 選択可能なセルを含む範囲を選択状態に反映します。
     * 引数: row / col: 始点、endRow / endCol: 終点。
     * 戻り値: boolean。選択対象がなければ状態を変えずfalse。
     */
    _assignRange(row, col, endRow, endCol) {
      const range = this._expandRange(this._rectangle(row, col, endRow, endCol));
      const focusBlocked = this._isReadonly(endRow, endCol);
      const selected = focusBlocked ? this._rangeFallback(range, row > endRow, col > endCol) : this._position(endRow, endCol);
      if (!selected) return false;
      this._anchor = this._isReadonly(row, col) ? { row, col } : this._position(row, col);
      this._rangeEnd = focusBlocked ? { row: endRow, col: endCol } : { ...selected };
      this._selected = selected;
      this._range = range;
      return true;
    }

    /** @regiongrid-doc
     * 終点がreadonlyの場合の表示上の終点を探します。
     * 引数: range: 選択長方形、fromTop / fromLeft: 探索する行・列の向き。
     * 戻り値: {row, col}またはnull。
     */
    _rangeFallback(range, fromTop, fromLeft) {
      for (let r = 0; r < range.rows; r++) {
        const row = range.row + (fromTop ? r : range.rows - 1 - r);
        for (let c = 0; c < range.cols; c++) {
          const col = range.col + (fromLeft ? c : range.cols - 1 - c);
          if (!this._isReadonly(row, col)) return this._position(row, col);
        }
      }
      return null;
    }

    /** @regiongrid-doc
     * 選択した表示セルと範囲を通知します。
     * 引数: なし。
     * 戻り値: undefined。
     */
    _emitSelection() {
      const { row, col } = this._selected;
      this._emit('select', { row, col, value: this.get(row, col), range: this.selectedRange });
    }

    /** @regiongrid-doc
     * 選択した範囲の値を取得します。
     * 戻り値: 行ごとの浅いコピーの二次元配列。未選択なら[]。
     * 範囲内のreadonlyの位置はnullです。選択可能な結合に隠れている座標の値も含みます。
     */
    getSelectedData() {
      this._assertAlive();
      if (!this._range) return [];
      const { row, col, rows, cols } = this._range;
      return this._data.slice(row, row + rows).map((values, r) =>
        values.slice(col, col + cols).map((value, c) => this._isReadonly(row + r, col + c) ? null : value));
    }

    /** @regiongrid-doc
     * 指定した行を全列にわたって選択します。
     * 引数 row (整数): 開始行。0始まり。
     * 引数 options.endRow (整数): 終了行。省略時は1行、指定時は両端を含む複数行。逆順も可。
     * 引数 options.focus (boolean): trueで終点の表示セルへフォーカス。
     * 戻り値: 同じRegionGridインスタンス。
     * Shift＋Spaceで現在の行を選択。結合にかかる場合は隣接行も含めて拡張します。
     */
    selectRow(row, { endRow = row, focus = false } = {}) {
      return this.selectRange(row, 0, endRow, this.cols - 1, { focus });
    }

    /** @regiongrid-doc
     * 指定した列を全行にわたって選択します。
     * 引数 col (整数): 開始列。0始まり。
     * 引数 options.endCol (整数): 終了列。省略時は1列、指定時は両端を含む複数列。逆順も可。
     * 引数 options.focus (boolean): trueで終点の表示セルへフォーカス。
     * 戻り値: 同じRegionGridインスタンス。
     * Ctrl＋Spaceで現在の列、Ctrl＋Shift＋Spaceで全体を選択します。
     */
    selectColumn(col, { endCol = col, focus = false } = {}) {
      return this.selectRange(0, col, this.rows - 1, endCol, { focus });
    }

    /** @regiongrid-doc
     * セル・範囲の選択を解除します。
     * 戻り値: 同じRegionGridインスタンス。
     */
    deselect() {
      this._assertAlive();
      this._clearSelection();
      this._syncSelection();
      this._emit('deselect', {});
      return this;
    }

    /** @regiongrid-doc
     * 内部の選択座標と範囲を解除します。
     * 引数: なし。
     * 戻り値: undefined。
     */
    _clearSelection() {
      this._selected = this._range = this._anchor = this._rangeEnd = null;
    }

    /** @regiongrid-doc
     * 全セルの元の値を取得します。
     * 戻り値: 行ごとの浅いコピーの二次元配列。
     */
    toArray() { this._assertAlive(); return this._data.map(row => row.slice()); }

    /** @regiongrid-doc
     * 長方形のセルを結合します。
     * 引数 row / col (整数): 左上の行・列。
     * 引数 rows / cols (正の整数): 結合する行数・列数。終点座標ではありません。少なくとも2セル必要。
     * 戻り値: 同じRegionGridインスタンス。
     * 重複・範囲外は例外。左上の値を表示し、隠れた値は保持します。連続した元の画像スライスなら画像範囲をつなげて表示します。
     */
    merge(row, col, rows = 1, cols = 1) {
      dimension(rows, 'merge rows'); dimension(cols, 'merge cols');
      this._check(row, col); this._check(row + rows - 1, col + cols - 1);
      if (rows * cols === 1) throw new RangeError('A merge must contain at least two cells.');
      const range = { row, col, rows, cols };
      if (this._merges.some(other => this._intersects(range, other))) throw new RangeError('Merged regions must not overlap. Unmerge first.');
      this._merges.push(range);
      this._keepSelection(); this._build();
      this._emit('change', { action: 'merge', range: { ...range } });
      return this;
    }

    /** @regiongrid-doc
     * 指定位置を含む結合を解除します。
     * 引数 row / col (整数): 結合内の任意の座標。結合がなければ何もしません。
     * 戻り値: 同じRegionGridインスタンス。
     */
    unmerge(row, col) {
      this._check(row, col);
      const merge = this._mergeAt(row, col);
      if (!merge) return this;
      this._merges = this._merges.filter(other => other !== merge);
      this._keepSelection(); this._build();
      this._emit('change', { action: 'unmerge', range: { ...merge } });
      return this;
    }

    /** @regiongrid-doc
     * すべての結合を解除します。
     * 戻り値: 同じRegionGridインスタンス。
     */
    unmergeAll() {
      this._assertAlive();
      if (!this._merges.length) return this;
      this._merges = [];
      this._keepSelection(); this._build();
      this._emit('change', { action: 'unmergeAll' });
      return this;
    }

    /** @regiongrid-doc
     * 2座標のデータを入れ替えます。
     * 引数 row / col (整数): 1つ目の座標。
     * 引数 otherRow / otherCol (整数): 2つ目の座標。
     * 戻り値: 同じRegionGridインスタンス。
     * 結合の形や座標は変えず、内部データを入れ替えます。
     */
    swap(row, col, otherRow, otherCol) {
      this._check(row, col); this._check(otherRow, otherCol);
      const previous = this._data[row][col];
      this._data[row][col] = this._data[otherRow][otherCol];
      this._data[otherRow][otherCol] = previous;
      this._repaintAt(row, col); this._repaintAt(otherRow, otherCol);
      this._emit('change', { action: 'swap', from: { row, col }, to: { row: otherRow, col: otherCol } });
      return this;
    }

    /** @regiongrid-doc
     * ビューポート上の座標からセルを取得します。
     * 引数 clientX / clientY (有限数): PointerEvent.clientX / clientYと同じCSSピクセル。
     * 戻り値: {row, col}。隙間・領域外ならnull。結合は左上。
     */
    getCellFromPoint(clientX, clientY) {
      this._assertAlive();
      if (!Number.isFinite(clientX) || !Number.isFinite(clientY)) throw new TypeError('Point coordinates must be finite numbers.');
      for (const cells of this._cells) for (const cell of cells) {
        if (cell.hidden) continue;
        const rect = cell.getBoundingClientRect();
        if (clientX >= rect.left && clientX < rect.right && clientY >= rect.top && clientY < rect.bottom) return { row: Number(cell.dataset.row), col: Number(cell.dataset.col) };
      }
      return null;
    }

    /** @regiongrid-doc
     * オブジェクト引数で座標からセルを取得します。
     * 引数 position.left / top (有限数): ビューポート基準のCSSピクセル。getCellFromPointと同じ基準。
     * 戻り値: {row, col}またはnull。
     */
    getCellFromPixel({ left, top }) { return this.getCellFromPoint(left, top); }

    /** @regiongrid-doc
     * データ・結合・選択・表示設定を保存します。
     * 戻り値: 独立したJSON互換オブジェクト。readonlyが設定されたセル・行・列、セルラベル、操作の有効状態、選択範囲の表示設定も保存します。
     * 関数・DOM・undefined・非有限数・循環参照などは例外。画像本体・親CSS・render関数・イベントリスナー・タッチジェスチャーの設定は含めません。blob URLはページを閉じると無効です。
     */
    save() {
      this._assertAlive();
      return jsonCopy({
        version: 1, data: this.toArray(), merges: this.merges, backgrounds: this._backgrounds, cellLabels: this._cellLabels,
        ...(this._readonlyCells.size && { readonlyCells: Array.from(this._readonlyCells, key => {
          const [row, col] = key.split(',').map(Number);
          return { row, col };
        }) }),
        ...(this._readonlyRows.size && { readonlyRows: [...this._readonlyRows] }),
        ...(this._readonlyColumns.size && { readonlyColumns: [...this._readonlyColumns] }),
        options: { overlay: this._overlay, height: this._height, cellHeight: this._cellHeight, gap: this._gap, border: this.border,
          selectionColor: this.element.style.getPropertyValue('--regiongrid-selection-color') || null,
          label: this.element.getAttribute('aria-label'), interactionEnabled: this.interactionEnabled, selectionStyle: this.selectionStyle },
        selection: this._selected ? { anchor: { ...this._anchor }, focus: { ...this._rangeEnd } } : null
      });
    }

    /** @regiongrid-doc
     * saveで保存した状態を復元します。
     * 引数 snapshot (object): saveの戻り値、またはそのJSONを解析した値。versionは1。
     * 戻り値: 同じRegionGridインスタンス。
     * 構造・結合・選択を検証してから反映し、実行中のloadを中止します。復元先のrender関数とイベントリスナーを使用します。
     */
    restore(snapshot) {
      this._assertAlive();
      const state = jsonCopy(snapshot);
      if (!state || state.version !== 1 || !state.options || !Array.isArray(state.merges) || !Object.prototype.hasOwnProperty.call(state, 'selection')) throw new TypeError('Invalid RegionGrid snapshot.');
      matrixShape(state.data);
      // Validate in isolation before changing this grid or aborting its pending load.
      const staging = new RegionGrid(this._document.createElement('div'), {
        ...state.options, data: state.data, readonlyCells: state.readonlyCells,
        readonlyRows: state.readonlyRows, readonlyColumns: state.readonlyColumns
      });
      try {
        if (state.cellLabels !== undefined) {
          if (!state.cellLabels || typeof state.cellLabels !== 'object' || Array.isArray(state.cellLabels)) throw new TypeError('Invalid cellLabels.');
          for (const [key, label] of Object.entries(state.cellLabels)) {
            if (!/^(0|[1-9]\d*),(0|[1-9]\d*)$/.test(key)) throw new TypeError('Invalid cell label coordinate.');
            const [row, col] = key.split(',').map(Number);
            staging.setCellLabel(row, col, label);
          }
        }
        if (state.backgrounds !== undefined) {
          const backgrounds = state.backgrounds;
          if (!backgrounds || typeof backgrounds !== 'object' || Array.isArray(backgrounds)) throw new TypeError('Invalid backgrounds.');
          staging.setBackgroundColor(backgrounds.color ?? null);
          for (const scope of ['rows', 'columns', 'cells']) {
            const values = backgrounds[scope];
            if (!values || typeof values !== 'object' || Array.isArray(values)) throw new TypeError('Invalid background scope.');
            for (const [key, color] of Object.entries(values)) {
              const pattern = scope === 'cells' ? /^(0|[1-9]\d*),(0|[1-9]\d*)$/ : /^(0|[1-9]\d*)$/;
              if (!pattern.test(key)) throw new TypeError('Invalid background coordinate.');
              if (scope === 'cells') { const [row, col] = key.split(',').map(Number); staging.setCellBackground(row, col, color); }
              else if (scope === 'rows') staging.setRowBackground(Number(key), color);
              else staging.setColumnBackground(Number(key), color);
            }
          }
        }
        for (const merge of state.merges) {
          dimension(merge.rows, 'merge rows'); dimension(merge.cols, 'merge cols');
          staging.merge(merge.row, merge.col, merge.rows, merge.cols);
        }
        if (state.selection !== null) {
          const { anchor, focus } = state.selection;
          staging.selectRange(anchor.row, anchor.col, focus.row, focus.col);
        }
        this._stopDrag?.();
        this.cancelLoad();
        this._rows = staging.rows; this._cols = staging.cols;
        this._data = staging.toArray(); this._merges = staging.merges;
        this._readonlyCells = new Set(staging._readonlyCells);
        this._readonlyRows = new Set(staging._readonlyRows);
        this._readonlyColumns = new Set(staging._readonlyColumns);
        this._syncReadonlyMerges();
        this._backgrounds = jsonCopy(staging._backgrounds);
        this._cellLabels = { ...staging._cellLabels };
        this._height = staging._height; this._cellHeight = staging._cellHeight; this._gap = staging._gap;
        this._overlay = staging._overlay;
        this.setBorder({ color: null, width: null, style: null, radius: null, ...staging.border });
        this.setSelectionColor(state.options.selectionColor ?? null);
        this.setSelectionStyle(staging.selectionStyle);
        this.setInteractionEnabled(staging.interactionEnabled);
        this.element.setAttribute('aria-label', staging.element.getAttribute('aria-label'));
        this._selected = staging.selected; this._anchor = staging._anchor ? { ...staging._anchor } : null;
        this._rangeEnd = staging._rangeEnd ? { ...staging._rangeEnd } : null;
        this._range = staging.selectedRange;
        this._build();
      } finally { staging.destroy(); }
      this._emit('change', { action: 'restore' });
      return this;
    }

    /** @regiongrid-doc
     * 1枚の画像をセルに分割します。
     * 引数 src (空でないstring): 画像URL。
     * 引数 options.rows / cols (正の整数): 分割する行数・列数。
     * 引数 options.alt (string): 画像の代替テキスト。
     * 戻り値: 同じRegionGridインスタンス。
     * 全体の値と結合を置換し、隙間・枠線幅・角丸を0にします。独自renderとの併用は例外。画像は領域に合わせて伸縮するため、縦横比は親要素側で設定します。
     */
    splitImage(src, { rows = this.rows, cols = this.cols, alt = '' } = {}) {
      this._assertAlive();
      if (this._renderer) throw new Error('splitImage requires the default renderer.');
      RegionGrid.image(src);
      dimension(rows, 'rows'); dimension(cols, 'cols');
      const data = Array.from({ length: rows }, (_, row) => Array.from({ length: cols }, (_, col) => ({
        type: 'image-slice', src, alt: String(alt), row, col, rows, cols
      })));
      this._gap = '0px';
      this.setBorder({ width: 0, radius: 0 });
      return this.fromArray(data);
    }

    /** @regiongrid-doc
     * 二次元配列で全体を置換します。
     * 引数 data (二次元配列): 空でない長方形。行列数も配列に合わせて変更します。
     * 戻り値: 同じRegionGridインスタンス。
     * 既存の結合をすべて解除します。範囲内にある選択は保持します。
     */
    fromArray(data) {
      this._assertAlive();
      const shape = matrixShape(data);
      const prepared = data.map(row => row.map(value => this._prepareValue(value)));
      this._rows = shape.rows;
      this._cols = shape.cols;
      this._data = prepared;
      this._merges = [];
      this._keepSelection();
      this._build();
      this._emit('change', { action: 'load' });
      return this;
    }

    /** @regiongrid-doc
     * 離れた複数セルをまとめて変更します。
     * 引数 changes (Array<{row, col, value}>): すべての座標を検証してから反映。空配列も可。
     * 戻り値: 同じRegionGridインスタンス。
     */
    setMany(changes) {
      this._assertAlive();
      if (!Array.isArray(changes)) throw new TypeError('changes must be an array of { row, col, value }.');
      const prepared = Array.from(changes, change => {
        if (!change || typeof change !== 'object') throw new TypeError('Invalid cell change.');
        this._check(change.row, change.col);
        return { row: change.row, col: change.col, value: this._prepareValue(change.value) };
      });
      const applied = [];
      for (const { row, col, value } of prepared) {
        const previous = this._data[row][col];
        this._data[row][col] = value;
        this._repaintAt(row, col);
        applied.push({ row, col, value, previous });
      }
      if (applied.length) this._emit('change', { action: 'batch', changes: applied });
      return this;
    }

    /** @regiongrid-doc
     * 指定位置に二次元配列を上書きします。
     * 引数 data (二次元配列): 空でない長方形。
     * 引数 options.row / col (非負整数): 配置の開始位置。
     * 引数 options.resize (boolean): trueなら必要な行列だけ拡張。falseで範囲外なら例外。
     * 戻り値: 同じRegionGridインスタンス。
     * 結合と範囲外のデータを保持します。
     */
    setRange(data, { row = 0, col = 0, resize = false } = {}) {
      this._assertAlive();
      const shape = matrixShape(data);
      if (typeof resize !== 'boolean') throw new TypeError('resize must be a boolean.');
      if (!Number.isInteger(row) || !Number.isInteger(col) || row < 0 || col < 0) throw new RangeError('Range offsets must be non-negative integers.');
      const rows = Math.max(this.rows, row + shape.rows), cols = Math.max(this.cols, col + shape.cols);
      if (!resize && (rows !== this.rows || cols !== this.cols)) throw new RangeError('The range exceeds grid bounds. Use resize: true to expand.');
      // Snapshot first: caller may have passed rows shared with the stored data.
      const incoming = data.map(values => values.map(value => this._prepareValue(value)));
      const next = this._empty(rows, cols);
      for (let r = 0; r < this.rows; r++) for (let c = 0; c < this.cols; c++) next[r][c] = this._data[r][c];
      for (let r = 0; r < shape.rows; r++) for (let c = 0; c < shape.cols; c++) next[row + r][col + c] = incoming[r][c];
      this._rows = rows;
      this._cols = cols;
      this._data = next;
      this._build();
      this._emit('change', { action: 'range', row, col, rows: shape.rows, cols: shape.cols });
      return this;
    }

    /** @regiongrid-doc
     * レコードのフィールドを行・列に展開します。
     * 引数 records (object[]): 各要素はオブジェクト。空配列ではcolumnsが必須。
     * 引数 options.columns (配列): 文字列キーまたは{key, value, map, label}。省略時は先頭レコードのキー。
     * 引数 column.key / value / map (string / function): keyはprofile.nameのようなパス。value(record, index)で取得、map(value, record, index)で変換。labelは列定義のメタデータで見出し表示はありません。
     * 戻り値: 同じRegionGridインスタンス。
     */
    fromRecords(records, { columns } = {}) {
      this._assertAlive();
      if (!Array.isArray(records)) throw new TypeError('records must be an array.');
      for (const record of records) {
        if (!record || typeof record !== 'object' || Array.isArray(record)) throw new TypeError('Each record must be an object.');
      }
      const source = columns ?? (records.length ? Object.keys(records[0]) : null);
      if (!Array.isArray(source) || !source.length) throw new TypeError('Provide at least one column (required for empty records).');
      const definitions = source.map((column, index) => {
        const definition = typeof column === 'string' ? { key: column } : column;
        if (!definition || typeof definition !== 'object' || (typeof definition.key !== 'string' && typeof definition.value !== 'function')) throw new TypeError('Columns require a key or value function.');
        if (definition.value !== undefined && typeof definition.value !== 'function') throw new TypeError('column.value must be a function.');
        if (definition.map !== undefined && typeof definition.map !== 'function') throw new TypeError('column.map must be a function.');
        return { ...definition, label: definition.label ?? definition.key ?? String(index + 1) };
      });
      const data = records.length ? records.map((record, index) => definitions.map(definition => {
        const value = definition.value ? definition.value(record, index) : readPath(record, definition.key);
        return definition.map ? definition.map(value, record, index) : value;
      })) : [Array(definitions.length).fill(null)];
      return this.fromArray(data);
    }

    /** @regiongrid-doc
     * 一次元配列を折り返して配置します。
     * 引数 items (配列): 空配列も可。不足するセルはnull。
     * 引数 options.cols (正の整数): 列数。
     * 引数 options.map (function): map(value, index)で表示用の値へ変換。
     * 戻り値: 同じRegionGridインスタンス。
     */
    fromItems(items, { cols = this.cols, map = value => value } = {}) {
      this._assertAlive();
      if (!Array.isArray(items)) throw new TypeError('items must be an array.');
      dimension(cols, 'cols');
      if (typeof map !== 'function') throw new TypeError('map must be a function.');
      const data = this._empty(Math.max(1, Math.ceil(items.length / cols)), cols);
      for (let index = 0; index < items.length; index++) data[Math.floor(index / cols)][index % cols] = map(items[index], index);
      return this.fromArray(data);
    }

    /** @regiongrid-doc
     * URL・Promise・非同期関数からデータを取得します。
     * 引数 source (string / URL / Promise / function / data): URLはfetchしてJSON解析。関数はsource({signal, grid})として呼び、解析済みデータを返します。
     * 引数 options.format (string): matrix（既定）/ items / records。
     * 引数 options.select (string / function): JSON内のパス、またはselect(result)でデータを抽出。Promiseも可。
     * 引数 options.cols / map / columns (各アダプターと同じ): itemsはfromItems、recordsはfromRecordsのオプション。
     * 引数 options.request / fetch / signal (RequestInit / function / AbortSignal): fetch設定・fetchの差し替え・外部からの中止。request.signalも可。
     * 戻り値: Promise<同じRegionGrid>。失敗はreject、中止・後続loadによる置換はAbortError。
     * 後続のloadは前の取得を中止します。エラー時は直前のデータを保持します。
     */
    async load(source, options = {}) {
      this._assertAlive();
      const format = options.format ?? 'matrix';
      if (!['matrix', 'records', 'items'].includes(format)) throw new TypeError('format must be matrix, records, or items.');
      if (options.select !== undefined && typeof options.select !== 'string' && typeof options.select !== 'function') throw new TypeError('select must be a field path or function.');
      this._loadController?.abort();
      const id = ++this._loadId;
      const Controller = this._document.defaultView.AbortController;
      const controller = new Controller();
      this._loadController = controller;
      const { signal } = controller;
      const externalSignal = options.signal ?? options.request?.signal;
      // 呼び出し元のAbortSignalによる中止を内部コントローラーへ伝える。
      const forwardAbort = () => controller.abort();
      if (externalSignal?.aborted) controller.abort();
      else externalSignal?.addEventListener('abort', forwardAbort, { once: true });
      this._loading = true;
      this._error = null;
      this.element.setAttribute('aria-busy', 'true');
      let state = 'ready';
      try {
        this._emit('loadstart', { requestId: id });
        if (signal.aborted) throw abortError();
        let result;
        if (typeof source === 'string' || source instanceof this._document.defaultView.URL) {
          const fetcher = options.fetch ?? this._document.defaultView.fetch.bind(this._document.defaultView);
          result = await abortable(fetcher(source, { ...options.request, signal }), signal);
          if (!result.ok) throw new Error(`HTTP ${result.status}: ${result.statusText || 'Request failed'}`);
          result = await abortable(result.json(), signal);
        } else {
          result = await abortable(typeof source === 'function' ? source({ signal, grid: this }) : source, signal);
        }
        result = typeof options.select === 'function' ? await abortable(options.select(result), signal) : (options.select ? readPath(result, options.select) : result);
        if (signal.aborted || id !== this._loadId || this._destroyed) throw abortError();
        if (format === 'records') this.fromRecords(result, options);
        else if (format === 'items') this.fromItems(result, options);
        else this.fromArray(result, options);
        // A change listener can synchronously start another load or destroy this grid.
        if (signal.aborted || id !== this._loadId || this._destroyed) throw abortError();
        this._emit('load', { requestId: id, format });
        return this;
      } catch (error) {
        const aborted = signal.aborted || id !== this._loadId || this._destroyed;
        state = aborted ? 'aborted' : 'error';
        if (!aborted) {
          this._error = error;
          this._emit('loaderror', { requestId: id, error });
        }
        throw aborted ? abortError() : error;
      } finally {
        externalSignal?.removeEventListener('abort', forwardAbort);
        if (id === this._loadId) {
          this._loading = false;
          this._loadController = null;
          this.element.setAttribute('aria-busy', 'false');
        }
        if (!this._destroyed) this._emit('loadend', { requestId: id, state });
      }
    }

    /** @regiongrid-doc
     * 実行中のloadを中止します。
     * 戻り値: 同じRegionGridインスタンス。loadのPromiseはAbortErrorでrejectします。
     */
    cancelLoad() { this._assertAlive(); this._loadController?.abort(); return this; }

    /** @regiongrid-doc
     * 重なる位置の値を保持して行列数を変更します。
     * 引数 rows / cols (正の整数): 変更後の行数・列数。増えたセルはnull。
     * 戻り値: 同じRegionGridインスタンス。
     * 完全に収まる結合だけを保持します。画像全体の分割数変更にはsplitImageを使用してください。
     */
    resize(rows, cols) {
      this._assertAlive();
      dimension(rows, 'rows'); dimension(cols, 'cols');
      const data = this._empty(rows, cols);
      for (let row = 0; row < Math.min(rows, this.rows); row++) {
        for (let col = 0; col < Math.min(cols, this.cols); col++) data[row][col] = this._data[row][col];
      }
      this._rows = rows;
      this._cols = cols;
      this._data = data;
      this._keepSelection();
      this._build();
      this._emit('change', { action: 'resize' });
      return this;
    }

    /** @regiongrid-doc
     * サイズ変更・結合変更後の結合と選択を有効範囲へ整えます。
     * 引数: なし。
     * 戻り値: undefined。範囲外の結合・選択は除去。
     */
    _keepSelection() {
      for (const key of Object.keys(this._cellLabels)) {
        const [row, col] = key.split(',').map(Number);
        if (row >= this.rows || col >= this.cols) delete this._cellLabels[key];
      }
      for (const scope of ['rows', 'columns', 'cells']) for (const key of Object.keys(this._backgrounds[scope])) {
        const [row, col] = scope === 'cells' ? key.split(',').map(Number) : scope === 'rows' ? [Number(key), 0] : [0, Number(key)];
        if (row >= this.rows || col >= this.cols) delete this._backgrounds[scope][key];
      }
      this._merges = this._merges.filter(m => m.row + m.rows <= this.rows && m.col + m.cols <= this.cols);
      for (const key of this._readonlyCells) {
        const [row, col] = key.split(',').map(Number);
        if (row >= this.rows || col >= this.cols) this._readonlyCells.delete(key);
      }
      for (const row of this._readonlyRows) if (row >= this.rows) this._readonlyRows.delete(row);
      for (const col of this._readonlyColumns) if (col >= this.cols) this._readonlyColumns.delete(col);
      this._syncReadonlyMerges();
      if (!this._selected) return;
      const { row, col } = this._anchor;
      const { row: endRow, col: endCol } = this._rangeEnd;
      if (row >= this.rows || col >= this.cols || endRow >= this.rows || endCol >= this.cols ||
          !this._assignRange(row, col, endRow, endCol)) this._clearSelection();
    }

    /** @regiongrid-doc
     * セルの値をnullにします。
     * 引数 row / col (整数（両方省略可能）): 両方指定で1セル、省略で全セル。
     * 戻り値: 同じRegionGridインスタンス。
     * 結合の形は保持します。
     */
    clear(row, col) {
      this._assertAlive();
      if (arguments.length) return this.set(row, col, null);
      this._data = this._empty(this.rows, this.cols);
      this._build();
      this._emit('change', { action: 'clear' });
      return this;
    }

    /** @regiongrid-doc
     * 現在のデータから全セルを再描画します。
     * 戻り値: 同じRegionGridインスタンス。
     */
    render() { this._assertAlive(); this._build(); return this; }

    /** @regiongrid-doc
     * ピンチ、ダブルタップ、長押しを有効にします。
     * 引数 enabled (boolean): trueで有効、falseで解除。初期状態は無効。
     * 引数 options.swipe (boolean): trueで1本指ドラッグをスワイプとして通知。既定は範囲選択。
     * 戻り値: 同じRegionGridインスタンス。
     * regiongrid:pinch、regiongrid:doubletap、regiongrid:longpress、regiongrid:swipeをhostから通知します。ピンチの倍率は開始時を1とした値で、コンテンツへの反映はイベントの購読側で行います。
     */
    setTouchGestures(enabled = true, { swipe = false } = {}) {
      this._assertAlive();
      if (typeof enabled !== 'boolean' || typeof swipe !== 'boolean') throw new TypeError('enabled and swipe must be booleans.');
      this._touchOptions = enabled ? { swipe } : null;
      if (!enabled || !this._interactionEnabled || this._touchGestures?.swipe !== swipe) {
        const canceled = this._touchGestures?.stop();
        if (this._touchGestures) this._stopDrag?.();
        this._touchGestures = enabled && this._interactionEnabled ? bindTouchGestures(this, swipe) : null;
        this.element.classList.toggle('regiongrid--touch-gestures', enabled && this._interactionEnabled);
        if (canceled) this._emit('pinch', canceled);
      }
      return this;
    }

    /** @regiongrid-doc
     * 生成DOM・リスナーを取り除き、取得を中止します。
     * 戻り値: undefined。複数回呼び出しても問題ありません。
     * 同じhostに再初期化できます。破棄後の操作は例外になります。
     */
    destroy() {
      if (this._destroyed) return;
      this._loadController?.abort();
      this._loading = false;
      this._selectionObserver?.disconnect();
      this.element.removeEventListener('click', this._onClick);
      this.element.removeEventListener('keydown', this._onKey);
      this.element.removeEventListener('pointerdown', this._onPointerDown);
      this.element.removeEventListener('change', this._onChange);
      this._touchGestures?.stop();
      this._touchGestures = null;
      this._stopDrag?.();
      this.element.remove();
      this._setOverlay(false);
      instances.delete(this.host);
      this._destroyed = true;
      this._cells = [];
      this._data = [];
      this._clearSelection();
      this._readonlyCells.clear();
      this._readonlyRows.clear();
      this._readonlyColumns.clear();
      this._readonlyMerges.clear();
      this._merges = [];
      this._cellLabels = {};
    }
  }

  return RegionGrid;
});
