# 開発・配布手順

利用するだけの場合は [導入ガイド](installation.md) を参照してください。以下はリポジトリの保守担当者向けの手順です。すべてのコマンドをリポジトリのルートで実行します。

## 必要な環境

- Node.js 22以上（標準WebSocket APIを使用）
- ChromeまたはEdge（自動ブラウザーテスト用）
- Python 3.9以上（配布ZIPの作成用）

ビルド・テストは標準ライブラリだけを使用します。`npm install` は不要です。WindowsのPowerShellでnpm.ps1の実行が制限されている場合は `npm.cmd` を使用できます。

このプロジェクトはZIPで配布します。package.jsonは開発コマンドと配布対象一覧の管理用で、`private: true` によりnpmレジストリへの公開を防ぎます。`npm test` はライブラリのブラウザー動作とビルドを検証するコマンドです。

## ディレクトリ構成と編集元

```text
src/regiongrid.js             本体の編集元（ブラウザー / CommonJSラッパーを含む）
regiongrid.js                 生成物: ブラウザー / CommonJS配布版
regiongrid.mjs                生成物: ES Modules配布版
regiongrid.css                グリッドの基本スタイル
scripts/api-reference.cjs     関数仕様と生成コメントの定義
scripts/guide-examples.cjs    操作デモの定義
scripts/guide-runtime.js      編集可能なデモの実行処理
scripts/build-*.cjs           生成スクリプト
scripts/package-regiongrid.py 配布ZIPの作成・検証
index.html / demo.js          メインデモ
guide.html                   生成物: 関数ガイド
guide-demos.html / .js        生成物: 操作デモ
guide.css                    ガイド・操作デモのスタイル
samples/                     ローカルでの試用用（Git・配布対象外）
assets/                      サンプル画像
docs/                        導入ガイド・詳細リファレンス・開発手順
tests/                       ブラウザーテスト・ビルド処理のテスト
.github/workflows/ci.yml      GitHub Actionsによる検証
dist/                        配布ZIPとSHA-256（Git管理対象外）
downloads/                   導入専用ZIPとSHA-256（Git管理対象）
.test-artifacts/              配布物の検証用展開先（Git管理対象外）
```

ルートの生成済みファイルは、取得後すぐに利用できるようGit管理します。JavaScript本体を変更するときは `src/regiongrid.js` を編集し、生成済みのJavaScriptを直接編集しないでください。CSS・メインデモはそれぞれのファイルを編集します。`samples/` はローカルでの試用専用で、公開・配布には含めません。

## ビルドと生成物の確認

```sh
npm run build
npm run check
```

buildはAPIコメントの同期、ブラウザー / CommonJS版とES Modules版の生成、関数ガイドと操作デモの生成を順番に行います。公開APIの説明は `scripts/api-reference.cjs`、内部関数の説明は `scripts/sync-api-comments.cjs` で管理します。

checkはファイルを書き換えず、すべての生成物とコメントが最新かを検査します。古いファイルがあれば非ゼロで終了します。変更後は編集元と生成物をまとめてコミットしてください。

既存の `node scripts/build-esm.cjs` も利用でき、ブラウザー / CommonJS版とES Modules版の両方を生成します。通常は全体の整合性を保つ `npm run build` を使用してください。

## テスト

```sh
npm test
```

実ブラウザーでのAPI・デモのテストに加えて、独立した一時ディレクトリでビルドの再現性、生成物の不整合検出、CommonJS / ES Modulesの公開APIを確認します。テスト用ブラウザープロファイルは一時ディレクトリに作成して終了後に削除します。

標準のインストール先にあるChrome / Edgeを自動検出します。別の実行ファイルを使う場合は `REGIONGRID_BROWSER` に絶対パスを指定します。

```powershell
$env:REGIONGRID_BROWSER = 'C:\path\to\chrome.exe'
npm test
```

```sh
REGIONGRID_BROWSER=/path/to/chromium npm test
```

ブラウザーだけなら `npm run test:browser`、ビルド処理だけなら `npm run test:tooling` を使えます。手動では `tests/browser.test.html` をブラウザーで開き、すべてPASSになっていることを確認します。Firefox・Safariなども必要に応じて手動確認してください。

## 配布物の作成

本体やCSSの変更後は `npm run package` で導入用ZIPを更新し、`npm run test:package` で最新の通常版・ES Modules版・CSS・LICENSEとの一致を確認します。この検査はGitHub Actionsでも再生成前に実行し、ZIPの更新漏れを検出します。

`npm run package` は `downloads/regiongrid-<version>.zip` と `.zip.sha256` も作成します。この導入専用ZIPは `regiongrid.js`・`regiongrid.mjs`・`regiongrid.css`・`LICENSE` の4ファイルだけを `regiongrid/` に収めます。GitHubから直接取得できるよう、`downloads/` 内のZIP・SHA-256もコミットしてください。ライブラリ更新時は再作成し、バージョン変更時はREADMEと導入ガイドのダウンロードリンクも更新してください。

配布処理の回帰テストはPython 3.9以上で `npm run test:package` を実行します。ローカル設定・認証ファイルの除外、チェックサム、再生成の再現性を検証します。

配布対象は `package.json` の `files` にファイル単位で列挙します。ソース・文書・サンプルを追加した際は、この一覧も更新してください。ZIP作成時には隠しファイル（`.env.example` を除く）、認証鍵、キャッシュも除外します。

```sh
npm run build
npm run check
npm test
npm run package
```

`dist/regiongrid-<version>.zip` と `.zip.sha256` を作成します。ファイル名のバージョンは `package.json` から取得します。配布対象は `package.json` の `files` と `package.json` 自身です。ZIPにはソース・ビルドスクリプト・テスト・文書も含み、展開したフォルダーだけで再ビルド・テストできます。

ZIP作成時は全エントリーのCRCと内容を検証し、`.test-artifacts/regiongrid-package/RegionGrid/` に展開します。この検証用ディレクトリはパッケージを作り直すたびに置き換えます。同じ入力とPython環境では、元ファイルの更新日時にかかわらず同一のZIPが生成されます。

展開後の確認は、そのフォルダーで実行します。

```sh
cd .test-artifacts/regiongrid-package/RegionGrid
npm run check
npm test
```

CIはライブラリ本体とZIP配布物を検証します。npmパッケージの作成・公開は行いません。GitHubへのpush・Release作成も、このリポジトリのスクリプトやCIでは実行しません。

## GitHubでの公開

`README.md`・`docs/installation.md`・`LICENSE` が公開対象に含まれていることを確認し、`npm run check`・`npm test`・`npm run package` を実行してから、用意したGitHubリポジトリへpushします。認証情報・環境設定・エディター設定・テスト生成物は `.gitignore` で除外します。すでにGitで追跡しているファイルにはignoreが効かないため、コミット対象の差分も確認してください。

GitHub Actionsはpush・pull request・手動実行で、Windows / Linux × Node.js 22 / 24の組み合わせを検証します。依存パッケージのインストールや公開用のシークレットは不要で、読み取り権限のみ使用します。

LinuxのCIではプリインストールされたGoogle Chromeとそのsandbox helperを明示して使用します。Ubuntuのユーザー名前空間制限による起動失敗を避け、ブラウザーのsandboxは有効なまま検証します。

ルートのデモとHTMLガイドは相対パスで構成されており、静的HTTPサーバーからも配信できます。GitHub Pagesを利用する場合は、GitHub側で公開ブランチとルートディレクトリを設定してください。

ライセンス条件は [LICENSE](../LICENSE) を維持します。再配布条件を変更する場合は、著作権者が別途判断してください。
