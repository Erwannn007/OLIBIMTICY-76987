#!/bin/bash
# Reconstruit assets/figure.glb (figurine + pieces de assets/source/) et affiche les pieces importees.
cd "$(dirname "$0")/.." || exit 1
blender --background --factory-startup --python tools/blender/build_figure.py -- assets/figure.glb /tmp/olibimticy_figure.blend 2>&1 | grep -E "IMPORT|EXPORTED|Error|Traceback"
