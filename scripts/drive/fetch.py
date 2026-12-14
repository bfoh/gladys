#!/usr/bin/env python3
# Downloads the CC0 models and textures the drive is made of from Poly Haven (polyhaven.com).
#   python3 scripts/drive/fetch.py media-src/drive
import json,subprocess,sys,os
from concurrent.futures import ThreadPoolExecutor
here=os.path.abspath(sys.argv[1]);A=os.path.join(here,'assets')
def get(u): return json.loads(subprocess.run(['curl','-s','--retry','4','-A','asset-fetch/1.0',u],capture_output=True).stdout)
jobs=[]
def add(url,size,path):
    if os.path.exists(path) and os.path.getsize(path)==size: return
    os.makedirs(os.path.dirname(path),exist_ok=True); jobs.append((url,path,size))
M='jacaranda_tree tree_small_02 shrub_02 island_tree_01 island_tree_02 grass_medium_02'.split()
for m in M:
    b=get('https://api.polyhaven.com/files/'+m)['blend']['1k']['blend']
    add(b['url'],b['size'],f'{A}/{m}/{m}.blend')
    for p,v in b.get('include',{}).items():
        q=os.path.normpath(f'{A}/{m}/{p}'); assert q.startswith(f'{A}/{m}/'),q
        add(v['url'],v['size'],q)
T={'aerial_grass_rock':'2k','asphalt_04':'2k','box_profile_metal_sheet':'2k','concrete_block_wall':'2k','dirt_aerial_02':'2k','leafy_grass':'2k','painted_plaster_wall':'2k','red_dirt_mud_01':'2k','red_laterite_soil_stones':'2k','rusty_corrugated_iron':'2k'}
for t,r in T.items():
    f=get('https://api.polyhaven.com/files/'+t)
    for k,n in (('Diffuse','diff'),('Rough','rough'),('nor_gl','nor')):
        if k in f:
            v=f[k][r]['jpg']; add(v['url'],v['size'],f'{A}/tex/{t}_{n}.jpg')
def run(j):
    subprocess.run(['curl','-s','--retry','5','-A','asset-fetch/1.0','-o',j[1],j[0]]); return j,os.path.exists(j[1]) and os.path.getsize(j[1])==j[2]
print(len(jobs),'files',round(sum(j[2] for j in jobs)/1e6),'MB',flush=True)
with ThreadPoolExecutor(8) as ex:
    bad=[j[1] for j,ok in ex.map(run,jobs) if not ok]
print('failed',bad)
