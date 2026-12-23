"""Apply the shared code (board features, AI, puzzle studio) inside each standalone game's private closure."""
from pathlib import Path
import re

root = Path(__file__).resolve().parent.parent
fragment = (root / 'tools/studio-fragment.js').read_text(encoding='utf-8')
start, end = '// STUDIO BEGIN', '// STUDIO END'

# draw() needs two one-line hooks so the fragment can paint under and over the balls.
HOOKS = (
    ('  // 조준선\n', '  drawFeatures();\n'),               # insert before: under balls and aim line
    ('  ctx.restore(); // clip 해제\n', '  drawOverlayFx();\n'),  # insert after: over everything
)

for name in ('index.html', 'rps-billiards.html', 'rps-billiards_app.html'):
    path = root / name
    text = path.read_text(encoding='utf-8')
    text = re.sub(r'const MISSIONS = \[\n.*?\n\];', 'const MISSIONS = [];', text, count=1, flags=re.S)
    text = re.sub(r'    if \(currentMission \+ 1 > missionsCleared\(\)\)\{.*?\n    \}', '', text, count=1, flags=re.S)
    if start in text:
        a, b = text.index(start), text.index(end) + len(end)
        text = text[:a] + text[b:].lstrip('\n')
    (anchor1, hook1), (anchor2, hook2) = HOOKS
    if hook1 not in text:
        assert text.count(anchor1) == 1, f'{name}: draw hook anchor 1 not found'
        text = text.replace(anchor1, hook1 + anchor1)
    if hook2 not in text:
        assert text.count(anchor2) == 1, f'{name}: draw hook anchor 2 not found'
        text = text.replace(anchor2, anchor2 + hook2)
    if 'href="puzzle-studio.css"' not in text:
        text = text.replace('</head>', '<link rel="stylesheet" href="puzzle-studio.css">\n</head>')
    assert text.count('loop();\n})();') == 1, f'{name}: closure end not found'
    text = text.replace('loop();\n})();', start + '\n' + fragment + '\n' + end + '\nloop();\n})();')
    path.write_text(text, encoding='utf-8', newline='\n')
    print('built', name)
