#!/usr/bin/env python3
"""The fonts the December mails' receipt picture is drawn with (app/m/receipt).

    python3 scripts/build-receipt-fonts.py DMSANS_VARIABLE_TTF ONEST_LATIN_WOFF2 OUT_DIR

Satori, which draws the picture, takes only static fonts. Figma sets DM Sans's optical size to the
text's size, so every size the receipt prints gets its own static instance: DM Sans at
(weight, optical size), and Onest Regular and Medium (the button in mail 9's own bill). Each is cut to Latin-1, which holds Danish and the
companies' names. DMSANS_VARIABLE_TTF: Google Fonts' DM Sans variable font (opsz, wght).
ONEST_LATIN_WOFF2: the Latin file next/font fetches for Onest (variable, wght).
The instances are the ones app/m/receipt/fonts.ts names; it refuses to draw with any other.
"""
import json
import os
import sys

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

DMSANS, ONEST, OUT = sys.argv[1:4]
os.makedirs(OUT, exist_ok=True)
SPEC = json.load(open(os.path.join(os.path.dirname(__file__), '..', 'app', 'm', 'receipt', 'fonts.json')))
UNICODES = list(range(0x20, 0x7F)) + list(range(0xA0, 0x100)) + [0x2013, 0x2014, 0x2019, 0x201C, 0x201D, 0x2026]


def cut(font, out):
    options = subset.Options()
    options.layout_features = ['kern', 'liga', 'calt']
    options.name_IDs = ['*']
    s = subset.Subsetter(options)
    s.populate(unicodes=UNICODES)
    s.subset(font)
    font.flavor = None
    font.save(out)
    print(out, os.path.getsize(out))


for face in SPEC['dmSans']:
    font = TTFont(DMSANS)
    instancer.instantiateVariableFont(font, {'wght': face['weight'], 'opsz': face['opsz']}, inplace=True)
    cut(font, os.path.join(OUT, face['file']))

for key in ('onest', 'onestMedium'):
    font = TTFont(ONEST)
    instancer.instantiateVariableFont(font, {'wght': SPEC[key]['weight']}, inplace=True)
    cut(font, os.path.join(OUT, SPEC[key]['file']))
