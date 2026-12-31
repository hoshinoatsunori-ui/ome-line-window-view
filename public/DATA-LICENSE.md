# 地図データの出典と使用許諾

`cells/` と `overview/` の地図データには、プログラムの MIT License は適用されません。

## 線路・駅・道路・川・建物・地面の種類

対象: `cells/*.json`、`cells/*.bld.json`、`cells/*.land`、`overview/*.json`

OpenStreetMap のデータを抽出・加工して作成したデータベースです。Open Database License (ODbL) 1.0 で提供します。

- © OpenStreetMap contributors: https://www.openstreetmap.org/copyright
- ODbL 1.0: https://opendatacommons.org/licenses/odbl/1-0/
- 加工に使ったプログラム: `tools/fetch_area.py`

高さの情報がない建物の高さは推定です。

### 駅周辺の建物の高さ

対象: `cells/*.bld.json` のうち、高さが負の値の建物（青梅線の各駅から半径300m）

「3D都市モデル（Project PLATEAU）」（国土交通省、2025年度、https://www.mlit.go.jp/plateau/ ）の計測高さを加工して作成しました。立川市、昭島市、福生市、羽村市、青梅市、奥多摩町、あきる野市のデータを使っています。

- 加工の内容: OpenStreetMap の建物と重なる建物を探し、高さだけを置き換えました。形と位置は変えていません。
- 使用許諾: PLATEAU は CC BY 4.0、ODC BY、ODbL などで提供されています。ここでは ODbL 1.0 で利用しています（[サイトポリシー](https://www.mlit.go.jp/plateau/site-policy/)、[FAQ](https://www.mlit.go.jp/plateau/faq/)）。
- 加工に使ったプログラム: `tools/fit_heights.py`

国土交通省や各市町が作成した地図ではありません。

## 標高

対象: `cells/*.dem`

地理院タイル（標高タイル）を加工して作成しました。

- 地理院タイル: https://maps.gsi.go.jp/development/ichiran.html
- 国土地理院コンテンツ利用規約: https://www.gsi.go.jp/kikakuchousei/kikakuchousei40182.html

## 航空写真と背景地図

このリポジトリには含めていません。表示するときに、国土地理院の地理院タイルを直接読み込みます。航空写真の上には、森や草地の色を重ねて表示しています。
