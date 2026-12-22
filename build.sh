#!/bin/sh
# Full site build: run from the repo root.
set -e
python3 src/build.py && python3 src/cruise.py && python3 src/cruise_guides.py && python3 src/events.py && python3 src/airports.py && python3 src/landing_i18n.py && python3 src/legal.py && python3 src/notfound.py && python3 src/postbuild.py && python3 src/seo_finish.py
