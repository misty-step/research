#!/usr/bin/python3 -I
"""overmind"""
import json, os, sys, urllib.request
body = json.dumps(dict(argv=sys.argv[1:], cwd=os.getcwd(), stdin='' if sys.stdin.isatty() else None)).encode()
try:
    with urllib.request.urlopen(urllib.request.Request(os.environ['OVERMIND_URL'] + '/_command', body, {'Content-Type': 'application/json'}), timeout=120) as r: out = json.load(r)
except Exception as e: sys.exit(f'overmind: {e}')
try: sys.stdout.write(out['stdout']); sys.stderr.write(out['stderr'])
except BrokenPipeError: pass
sys.exit(out['exit'])
