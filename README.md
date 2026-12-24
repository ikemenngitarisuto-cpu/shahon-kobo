# 写本工房 v5（shahon-kobo）

ワードのように打ち込み、ファンタジー世界の古い書物や公文書の一頁として絵に書き出す文書エディタ。
この枝（`v5`）は、4.2.1 の組版と台帳を引き継ぎ、**描き方・残し方・画面**を作り直しているところ。いまの版は **5.0.0-trial.3（試し版）**。
仕様は「写本工房 再設計仕様（v5）」、使い方は [`manual/manual.md`](manual/manual.md)（画面の「使い方」と同じ文）。

## 中身

| 場所 | 中身 |
|---|---|
| `src/app/` | 画面。上の帯（`strip.ts`）、右の欄（`panel.ts`）、左の一覧と下の帯（`rail.ts`）、入れる（`insert.ts`）、書き出す（`output.ts`）、開く画面（`start.ts`）、見本棚、起動の順番（`boot.js`） |
| `src/doc/` | 原稿の中身。1 手ごとの記録の形（`kiroku.ts`）、記録を取る（`rec.ts`）、ファイルへ送る（`keep.ts`）、裏方との話し方（`ura.ts`）、元に戻す（`history.js`） |
| `src/edit/` | 打ち込み、探す、表、挿絵、頭書きの欄、置きもの（判・封蝋・添え物・書き込み） |
| `src/layout/` | 組版（CSS の段の折り返し。Chromium 145 以降） |
| `src/render/` | 描き方。紙・墨・箔・蝋の計算（`glsl_*.ts`）、字の写し（`mirror.ts`）、1 丁を描く（`page.ts`）、画面に出す（`live.ts`）、書き出し（`export.js`）。GPU が使えないときは 4.2 の描き方に戻る |
| `src/parts/` | 装丁・文例・枠・頭書き・飾り・紙の台帳（4.2 から引き継ぎ） |
| `server/` | 裏方 `shahon_server.py`（Python の標準の部品だけ）、起動の bat、アイコン、見本棚の絵、配布物に入れる説明 |
| `test/` | 試験（下） |
| `tools/` | 組み立て、見本の絵、配布物 |
| `legacy/` | v3.2 と 4.2.1 の本体（見比べと、4.2 へ戻すため） |

## 使い方（開発）

```
npm install
npm run build                  # dist/shahon.html（ES モジュール → esbuild → 1 つの HTML。型の検査は npm run check）
npm test                       # 単体・画面・合格条件。Chromium 148。CHROME=… で別のブラウザ
node test/run.js accept        # 合格条件 14 項目だけ
node test/fuzz.js 700 2        # でたらめな操作を 700 手。戻す・開き直す・裏方を落とす を混ぜて、姿が合うか
python3 test/server/test_server.py   # 裏方の受け口
node test/kidou.js             # 配る zip を広げて、本物の起動のしかたで通す（Linux と Xvfb、Chrome が要る）
node tools/mihon.js            # 見本棚の絵（server/見本）を描き直す。組版や描き方を変えたら
npm run dist                   # 配布物の zip（dist/）
```

## 決まりごと

- 外とは通信しない。裏方は 127.0.0.1 だけで待ち、起動ごとの合言葉・Host・Origin を確かめる。裏方だけがいきなり止まったときに限り、前の合言葉を知っている窓へ、新しい合言葉を渡す。
- 画面から PC の場所（パス）は受け取らない。受けるのは、原稿の名前と、裏方が配った番号だけ。
- 公開のリポジトリなので、鍵・会社のデータ・本物の原稿は入れない。
- 書き出す絵に、原稿や PC の情報を入れない。
- 確かめていないことは「できた」と言わない。Windows・Edge・実物の GPU での確かめは、使う人の実機で行う。
