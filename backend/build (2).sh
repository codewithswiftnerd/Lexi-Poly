#!/usr/bin/env bash
# Build step for platforms such as Render/Railway.
set -o errexit
pip install -r requirements.txt
python manage.py collectstatic --noinput
python manage.py migrate --noinput
