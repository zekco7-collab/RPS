"""게임에 쓰인 글자만 남긴 웹폰트를 만든다 (문구를 바꾸면 다시 실행).
원본은 Google Fonts(OFL)에서 .cache/fonts 로 내려받는다. 필요: pip install fonttools brotli"""
import os, re, glob, subprocess, sys, urllib.request
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); os.chdir(ROOT)
B = 'https://raw.githubusercontent.com/google/fonts/main/ofl/'
SRC = {'gasoek': 'gasoekone/GasoekOne-Regular.ttf', 'yeonsung': 'yeonsung/YeonSung-Regular.ttf', 'hans': 'blackhansans/BlackHanSans-Regular.ttf',
       'plex': 'ibmplexsanskr/IBMPlexSansKR-Regular.ttf', 'plexb': 'ibmplexsanskr/IBMPlexSansKR-SemiBold.ttf',
       'emoji': 'notoemoji/NotoEmoji%5Bwght%5D.ttf'}
os.makedirs('.cache/fonts', exist_ok=True); os.makedirs('src/fonts', exist_ok=True)
for k, u in SRC.items():
    f = f'.cache/fonts/{k}.ttf'
    if not os.path.exists(f): urllib.request.urlretrieve(B + u, f)
text = ''.join(open(f, encoding='utf-8').read() for f in glob.glob('src/**/*.js', recursive=True) + glob.glob('src/**/*.html', recursive=True) if 'hands.js' not in f)
chars = {c for c in text if ord(c) >= 32} | {chr(c) for c in range(32, 127)} | set('×·…—–“”‘’→←↑↓★☆✕％')
# 문구를 조금 고쳐도 깨지지 않게 자주 쓰는 음절을 본문 글꼴에 더한다
common = set('가각간감갑강같개거건걸것게겨결경계고곡공과관구국권귀규그근금기긴길까께꼭끝나난날남내너넘네년노놀높누눈느는능니다단달담당대더덕던데도독돌동되된두둘뒤드든들등따때또라락란람랑래량러런럼렇레려력련령로론료루류르른를름리린림립마막만많말맞매머먹멀메면명모목몸못무문물미민밀바밖반받발밤방배버번벌범법벽변별병보복본볼부북분불비빈빛빠빼뿐사산살삼상새색생서석선설성세소속손송수순술쉬스습승시식신실심싶쓰씨아악안알암앞애야약양어억언얼업없에여역연열영예오온올와완왕외요용우운울움원월위유육으은을음의이인일임입있자작잔잘잠장재저적전절점정제조족존종좋주준줄중증지직진질집짜째차착찬찮참창채책처천첫청체초총최추축출충취측치친칠카캐커코크큰키타탄태터테토통투트특파판편평포표품풀프피필하학한할함합항해행향허험현형혜호혼홀화확환활황회획효후훈흐흔흘희히힘')
def sub(src, out, cs):
    t = f'.cache/{out}.txt'; open(t, 'w', encoding='utf-8').write(''.join(sorted(cs)))
    subprocess.run([sys.executable, '-m', 'fontTools.subset', f'.cache/fonts/{src}.ttf', f'--text-file={t}', '--flavor=woff2', '--layout-features=kern,liga,tnum', '--no-hinting', f'--output-file=src/fonts/{out}.woff2'], check=True)
    print(out, os.path.getsize(f'src/fonts/{out}.woff2') // 1024, 'KB')
sub('gasoek', 'gasoek', chars); sub('hans', 'hans', chars); sub('yeonsung', 'yeonsung', chars); sub('plex', 'body', chars | common); sub('plexb', 'bodyb', chars | common)
# IBM Plex는 "Plex"가 예약된 이름이라, 줄인 글꼴에는 다른 이름을 붙인다 (OFL 1.1 제3조)
from fontTools.ttLib import TTFont as _T
for out, style in (('body', 'Regular'), ('bodyb', 'SemiBold')):
    f = _T(f'src/fonts/{out}.woff2'); n = f['name']
    for i, v in {1: 'RPS Body', 2: 'Regular', 3: f'RPSBody-{style}', 4: f'RPS Body {style}', 6: f'RPSBody-{style}', 16: 'RPS Body', 17: style}.items():
        for r in [r for r in n.names if r.nameID == i]: n.setName(v, i, r.platformID, r.platEncID, r.langID)
    f.save(f'src/fonts/{out}.woff2')
if not os.path.exists('src/view/hands.js'):
    from fontTools.ttLib import TTFont
    from fontTools.pens.svgPathPen import SVGPathPen
    from fontTools.pens.transformPen import TransformPen
    from fontTools.pens.boundsPen import BoundsPen
    f = TTFont('.cache/fonts/emoji.ttf'); gs, cm = f.getGlyphSet(location={'wght': 700}), f.getBestCmap(); out = []
    for cp in (0x270a, 0x270c, 0x270b):
        g = gs[cm[cp]]; bp = BoundsPen(gs); g.draw(bp); x0, y0, x1, y1 = bp.bounds; k = 1000 / max(x1 - x0, y1 - y0)
        p = SVGPathPen(gs, lambda v: str(round(v))); g.draw(TransformPen(p, (k, 0, 0, -k, 500 - k * (x0 + x1) / 2, 500 + k * (y0 + y1) / 2))); out.append(p.getCommands())
    open('src/view/hands.js', 'w', encoding='utf-8', newline='\n').write('// 묵·찌·빠 손 모양 (Noto Emoji, SIL OFL 1.1). 1000×1000 상자 기준 SVG 경로\nexport const HANDS = [\n' + ''.join(f"  '{q}',\n" for q in out) + '];\n')
