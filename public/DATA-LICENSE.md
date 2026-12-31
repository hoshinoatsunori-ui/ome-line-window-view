# 地図データの出典と使用許諾

`cells/` と `overview/` の地図データには、プログラムの MIT License は適用されません。

## 線路・駅・道路・川・建物・地面の種類

対象: `cells/*.json`、`cells/*.bld.json`、`cells/*.land`、`overview/*.json`

OpenStreetMap のデータを抽出・加工して作成したデータベースです。Open Database License (ODbL) 1.0 で提供します。

- © OpenStreetMap contributors: https://www.openstreetmap.org/copyright
- ODbL 1.0: https://opendatacommons.org/licenses/odbl/1-0/
- 加工に使ったプログラム: `tools/fetch_area.py`

高さの情報がない建物の高さは推定です。

## 標高

対象: `cells/*.dem`

地理院タイル（標高タイル）を加工して作成しました。

- 地理院タイル: https://maps.gsi.go.jp/development/ichiran.html
- 国土地理院コンテンツ利用規約: https://www.gsi.go.jp/kikakuchousei/kikakuchousei40182.html

## 航空写真と背景地図

このリポジトリには含めていません。表示するときに、国土地理院の地理院タイルを直接読み込みます。航空写真の上には、森や草地の色を重ねて表示しています。
