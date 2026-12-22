import json, os, sys, urllib.request, concurrent.futures as cf
UA = {'User-Agent': 'asset-fetch/1.0'}
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'assets')
def get(url, dest):
    if os.path.exists(dest) and os.path.getsize(dest) > 0: return
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=90) as r, open(dest + '.part', 'wb') as f:
        while True:
            b = r.read(1 << 20)
            if not b: break
            f.write(b)
    os.replace(dest + '.part', dest)
def files(i):
    req = urllib.request.Request(f'https://api.polyhaven.com/files/{i}', headers=UA)
    return json.load(urllib.request.urlopen(req, timeout=60))
def hdri(i, res='4k'):
    f = files(i)['hdri']; r = res if res in f else sorted(f)[-1]
    get(f[r]['hdr']['url'], f'{ROOT}/hdri/{i}.hdr'); return i
def model(i, res='2k'):
    f = files(i)['blend']; r = res if res in f else '1k' if '1k' in f else sorted(f)[0]
    b = f[r]['blend']; get(b['url'], f'{ROOT}/models/{i}/{i}.blend')
    for rel, m in b.get('include', {}).items(): get(m['url'], f'{ROOT}/models/{i}/{rel}')
    return i
def texture(i, res='2k'):
    f = files(i); out = []
    for key, names in {'diff': ['Diffuse', 'diff', 'col_01', 'col_1', 'coll1'], 'rough': ['Rough'], 'nor': ['nor_gl'], 'ao': ['AO']}.items():
        for n in names:
            if n in f and res in f[n]:
                fmt = 'jpg' if 'jpg' in f[n][res] else 'png'
                get(f[n][res][fmt]['url'], f'{ROOT}/tex/{i}/{key}.{fmt}'); out.append(key); break
    return i + ':' + ','.join(out)
jobs = [(hdri, x) for x in ['comfy_cafe','warm_restaurant','warm_restaurant_night','warm_bar','hotel_room','relax_inn_seaview_suite','hospital_room','decor_shop','lythwood_lounge','photo_studio_loft_hall','studio_small_08','studio_small_09','white_studio_05','brown_photostudio_02','kiara_interior','newman_lobby','wooden_lounge','warm_reception_dinner']]
jobs += [(model, x) for x in ['croissant','carrot_cake','tea_set_01','potted_plant_01','potted_plant_02','potted_plant_04','ceramic_vase_01','ceramic_vase_02','ceramic_vase_03','clipboard','CashRegister_01','BarberShopChair_01','desk_lamp_arm_01','classic_laptop','standing_chalkboard_01','modern_ceiling_lamp_01','dining_chair_02','calathea_orbifolia_01','anthurium_botany_01','alarm_clock_01','decorative_book_set_01','stationery_supplies','round_spectacles','wooden_cutting_board','wooden_bowl_01','jug_01','brass_vase_01','lemon','food_lime_01','side_table_01','ClassicNightstand_01','cardboard_box_01','office_notepads']]
jobs += [(texture, x) for x in ['american_walnut_veneer','walnut_veneer','white_oak_veneer','oak_veneer_01','black_oak_veneer','smoked_walnut_veneer','terrazzo_tiles','rough_linen','white_plaster_02','painted_plaster_wall','beige_wall_001','grey_plaster_03','smooth_concrete_floor','brown_leather','leather_white','white_maple_veneer','wood_table_001','velour_velvet']]
with cf.ThreadPoolExecutor(10) as ex:
    futs = {ex.submit(fn, a): (fn.__name__, a) for fn, a in jobs}
    for fu in cf.as_completed(futs):
        try: fu.result()
        except Exception as e: print('FAIL', futs[fu], repr(e)[:160])
print('done')
