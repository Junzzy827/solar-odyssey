# 段階 3：遊び（くらしの活動）を置く場所を、模型の物から測る。
#   ISS_SRC=<FBX> WORK=/tmp/iss-work .venv/bin/python -I tools/iss/anchors.py
# 書き出すもの：
#   tools/iss/anchors.json   遊びの場所（下の ANCHORS）：名前 → モジュール・箱（three の座標 m）・真ん中
#   $WORK/objects.json       全部の物の箱（場所さがし用。リポジトリには入れない）
# textures.py が anchors.json を station.json の "anchors" に写す（アプリはそこから読む）。
# FBX は信用しないデータとして読むだけ（このスクリプトは FBX のフォルダの外に置き、-I で動かす）
import json
import os
import sys
import time

import bpy  # noqa: F401

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import iss_common as C  # noqa: E402

SRC = os.environ['ISS_SRC']
WORK = C.env('WORK', '/tmp/iss-work')
HERE = os.path.dirname(os.path.abspath(__file__))

# 遊びの場所 → 模型の物の名前（1 つ以上。箱をまとめる）
ANCHORS = {
    # ユニティの食事の場所（ギャレー：食べ物を温める箱・飲み水の口・冷蔵庫）
    'galley': ['EXPRESS_Racks_ATLAS_Galley_Base', 'EXPRESS_Racks_ATLAS_Galley_Middle'],
    'galleyWarmer': ['EXPRESS_Racks_ATLAS_Galley Food Warmer_01'],
    'galleyWater': ['EXPRESS_Racks_ATLAS_PWD'],
    # トランクウィリティーのランニングマシン（T2。模型の名前は COLBERT）
    'treadmill': ['Node3_Int_Rack.COLBERT'],
    # トランクウィリティーのトイレと体をふく所（WHC）
    'hygiene': ['Node3_Int_Rack_WHC'],
    # コロンバスの野菜を育てる箱（Veggie の光のふた）
    'veggie': ['EXPRESS_Rack_ATLAS_Veggie Lightcap'],
    # ハーモニーの寝室（右舷の寝室の扉 2 枚）
    'crewQuarter': ['Node2_Int_CrwQtr_LftDoor.SBD', 'Node2_Int_CrwQtr_RgtDoor.SBD'],
    # キューポラの窓のガラス（地球を見る）
    'cupolaView': ['Cupola_Int_Glass'],
}


def main():
    # 物 → モジュール（名前で決まらない EXPRESS のラックなどは、split_modules.py が箱で決めた modules.json の objects）
    owner = {}
    for m in json.load(open(os.path.join(HERE, 'modules.json')))['modules']:
        for n in m['objects']:
            owner[n] = m['id']
    t = time.time()
    C.import_fbx(SRC)
    print('import', round(time.time() - t, 1), 's')
    C.to_app_frame()
    objs = {}
    for o in bpy.data.objects:
        if o.type != 'MESH':
            continue
        mn, mx = C.world_bbox(o)
        a, b = C.b2three(mn), C.b2three(mx)
        # Blender の y は three の −z なので、z の小さい・大きいが入れかわる
        lo = [min(a[i], b[i]) for i in range(3)]
        hi = [max(a[i], b[i]) for i in range(3)]
        objs[o.name] = {'module': owner.get(o.name) or C.module_of(o.name), 'min': lo, 'max': hi, 'tris': C.tris_of(o)}
    json.dump(objs, open(os.path.join(WORK, 'objects.json'), 'w'), indent=1)
    print('objects', len(objs))
    out = {}
    for name, parts in ANCHORS.items():
        found = [objs[p] for p in parts if p in objs]
        if not found:
            print('MISSING', name, parts)
            continue
        lo = [round(min(f['min'][i] for f in found), 3) for i in range(3)]
        hi = [round(max(f['max'][i] for f in found), 3) for i in range(3)]
        mods = [f['module'] for f in found if f['module']]
        out[name] = {
            'module': mods[0] if mods else None,
            'min': lo,
            'max': hi,
            'center': [round((lo[i] + hi[i]) / 2, 3) for i in range(3)],
            'from': parts,
        }
        print(name, out[name])
    json.dump(out, open(os.path.join(HERE, 'anchors.json'), 'w'), indent=1)
    print('wrote anchors.json')


main()
sys.exit(0)
