"""Make three small static specimens from the bundled variable font.
Run from scripts/quest-type with fontTools and Brotli installed.
"""
import base64
import io
import json
from pathlib import Path
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

src = TTFont("../../public/quest/PretendardVariable.woff2")
axes = {a.axisTag: (a.minValue, a.defaultValue, a.maxValue) for a in src["fvar"].axes}
print("Actual axes", axes)
assert set(axes) == {"wght"} and axes["wght"] == (45, 400, 930)
text = "봄 전시 안내"
specimens = []
for weight, style in [(400, "Regular"), (500, "Medium"), (700, "Bold")]:
    opts = subset.Options()
    opts.name_IDs = [0, 8, 13, 14]
    opts.hinting = False
    opts.drop_tables += ["STAT", "DSIG"]
    font = TTFont("../../public/quest/PretendardVariable.woff2")
    cutter = subset.Subsetter(options=opts)
    cutter.populate(text=text)
    cutter.subset(font)
    instantiateVariableFont(font, {"wght": weight}, inplace=True)
    font.flavor = None
    family = "Bloom Study"
    ps = "BloomStudy-" + style
    names = {1:family+" "+style, 2:"Regular", 3:ps+"-1.0", 4:family+" "+style,
             5:"Version 1.0", 6:ps, 16:family, 17:style}
    for k, val in names.items():
        font["name"].setName(val, k, 3, 1, 1033)
    stream = io.BytesIO()
    font.save(stream)
    check = TTFont(io.BytesIO(stream.getvalue()))
    assert "fvar" not in check and check["OS/2"].usWeightClass == weight
    assert set(map(ord,text)) <= set(check.getBestCmap())
    specimens.append(dict(weight=weight, style=style, file=ps+".ttf", data=base64.b64encode(stream.getvalue()).decode()))
    print(ps, len(stream.getvalue()))
Path("specimens.json").write_text(json.dumps(specimens, indent=2)+"\n")
