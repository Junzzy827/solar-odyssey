# 主人公の子ども（Tripo のモデル）に骨を付ける

junji さんが Tripo で作った男の子（boy4）・女の子（girl6）の FBX を、アプリで歩ける glb にする手順。
作業フォルダ `HERO_WORK`（例 `/tmp/hero-work`）に `in/boy/…fbx(+.fbm)`、`in/girl/…` を置き、`out/` を作っておく。
Python は pip の bpy（3.13）。PIL / numpy、eyefix.py は opencv と numpy（ふつうの python3）。

1. `faceproj.py`（bpy）… 顔を正面から見た絵と、その画素ごとの UV（`out/faceproj-*.png`, `faceuv-*.npy`）
2. `eyefix.py`（python3）… 男の子の目を女の子の白目・黒目のバランスで描き直してテクスチャに書き戻す。
   2 人とも目のまわりの法線マップを平らにし、目をつやのある所にする（`out/color-boy-fixed.png`, `normal-*-fixed.png`, `eyegloss-*.npy`）
3. `face_lm.py`（python3, 引数に HERO_WORK）… 目のまぶたの線・口の位置を測って `out/face-lm.json` に（口の値は 2 人分を手で決めて書いてある）
   顔の口まわりの絵は `TAG=m ZT=… ZB=… faceproj.py` で撮る
4. `rig_hero.py`（bpy, `WHO=boy|girl LEG=1.12`：足首〜腰を 1.12 倍にのばす。junji さん「足短い」）… 体の形から関節の位置を測って骨を作り、自前の重みを付ける
   （髪・顔の塊は頭だけ、女の子のかばんは腰、男の子の胴と一体のかばんは腰と背骨、左右の手足は混ぜない）
   `EXPR=1` で `expr_hero.py` が表情の形（シェイプキー）12 個を作る：EyeBlinkLeft/Right、Mouth_Open、Smile、Sad、Angry、Surprised、Vowel_A/I/U/E/O。
   顔の皮膚だけ細かく割り、唇の合わせ目で切って口が開くように。合わせ目の頂点色を暗くして口の中に見せる（glb の COLOR_0）。
   口角は唇の外側 1/3 といっしょにそっと上げ、どれも控えめ。
   口の中（`MOUTH=1`、既定）：合わせ目を切りはなし、奥に口の袋（赤く奥ほど暗い）・上下の歯・舌を足す（材質 `hero_*_mouth`、色は頂点色、両面）。
   下の歯・舌・袋の下はあごと同じ蝶番で回る。正面から見えない面（もとからある口の奥）は消す。
   女の子は下唇の上面が奥まで作ってあるので、その面も消して歯を合わせ目から離す（`THICKLIP`、WHO=girl で自動）。
   合わせ目の高さ：`face-lm.json` の seam は上唇の先（ひさし）の高さで、本当の唇の谷はそこから約 1.7 mm 下・2〜3 mm 奥にある。
   seam でそのまま切ると上唇の裏側が下唇に付いて、口を開くと下唇の前にうすい出っぱり（境界線）が立つ。`find_groove()` が正面からの光線で
   x ごとの谷をさがし、`warp()` で谷が seam の高さに来るよう空間をずらしてから切り、書き出す時に `unwarp()` で戻す（`GROOVE=0` で切る）。
   閉じた口では、唇の折り返しの帯は合わせ目にたたみ、上の歯は合わせ目より上にかくす（開くキーで広がる・下りる）。
   下唇の法線の絵は書き出しで平らにする（生成モデルのでこぼこ）。
   確かめ：view.html の `?cam=mouth&only=0&my=1.158&mx=-0.05&fov=0.9`（`ma` で横から）。`DBGCOL=1` で部品ごとに色分け
5. `export_hero.py`（bpy, `WHO=…`）… 色 2048・法線と粗さ 1024 にして glb に → `node tools/glb/compress.mjs public/earth/heroes/*.glb`

骨の名前は VRM の名前そのまま（hips, spine, …, leftUpperArm …）。アプリは `loadHeroPeople()`（src/components/walk/trialPeople.ts）で読み、
公園の人と同じ動き（public/walk/motions.json）を焼き直して使う。動きの確認は `view.html`（vite で開く）。

表情：瞬き（EyeBlinkLeft/Right）は公園の人と同じく自動。ほかは `VrmPerson.face({ Smile: 0.6 })` のように 0〜1 で。
view.html の `?cam=face&only=1` と `window.__face({...})` で確かめられる。

## 主人公の見た目（段階 1：光と材質）
- export_hero.py が orm.jpg を R = 髪の重み（頭の上の髪色の所）、G = ざらつき、B = 目の重み にして書く。目は法線マップに「目玉の丸み」を足す（目の中心は glb の extras `heroEyes`）。
- アプリ側は `src/components/walk/heroLook.ts`（`applyHeroLook`）：髪のつや（毛の流れに沿う Kajiya-Kay、髪の色を帯びる）、肌の影のふちを少し赤く（明るさは足さない）、目のキャッチライト、空色の輪郭の光。
- 確認：`?herolook=off`（元のまま）、`?herolook=region`（髪 赤・肌 緑・目 青）。
- 注意：日が高いと顔の正面も明暗の境目に近くなる。肌に赤い光を「足す」と顔全体がオレンジになった → 色だけずらす。目の印はまぶたにもかかるので、肌色の所ではつやを出さない（まばたきで白い点）。

## 段階 2：顔の細かい絵（{名前}-face.webp）
- 体の絵（2048 の 1 枚）では顔が 2〜3 % しかなく目やまつげがにじむ。export_hero.py は色の絵を元の 4096 のまま手直しし、顔だけを正面から写した 1024 の絵に取り直す（少しくっきり、頬の赤み BLUSH、唇の血色 LIPTINT）。
- 写し方：頂点の属性 `_FACEUV`（正面から見た位置）と `_FACEW`（使える面だけ 1、境目は 0 で薄れる）。髪・口の中・横や下を向いた面・正面から隠れた面（唇の折り返し・まぶたの裏）は使わない。あごより下は元の絵へ戻す。
- アプリ：heroLook.ts が透明度の分だけ体の絵の上にのせる。`?herolook=noface` で外せる。
- 注意：輪郭の光を肌にかけると鼻のわき・あごに白いふち → 髪だけ。目がつるつるすぎると斜めから空が映り黒目が青く見えた → 目のざらつき 0.22、環境の映りこみを弱める。
- 顔のアップの撮影：`__sv.earth.portrait(0.42, 0, 0)`（目の高さ、正面から。側から見るときは 2 つめを 0.3 など）。主人公の待機の動きは idleHappy を使わない（あごが約 27 度上がる）。
