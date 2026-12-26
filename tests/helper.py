# The photo tool's front door, with a pretend Blender and nobody asked on screen.
import http.client, json, os, struct, sys, tempfile, threading, shutil, pathlib
sys.dont_write_bytecode = True
T = pathlib.Path(tempfile.mkdtemp()); src = pathlib.Path(sys.argv[1]); shutil.copy(src / 'helper.py', T); B = T / 'B.app/Contents/MacOS'; B.mkdir(parents=True); (B / 'Blender').write_text('#!/bin/bash\n[ -n "$SLOW" ] && exec sleep 8\nshift 7\necho x > "$2"\n'); (B / 'Blender').chmod(0o755)
os.environ.update(MYFLAT101_PORT='47899', MYFLAT101_BLENDER=str(T / 'B.app')); sys.path.insert(0, str(T)); import helper as h
yes = [False]; h.permit = lambda: yes[0]; s = h.ThreadingHTTPServer(('127.0.0.1', 47899), h.Web); threading.Thread(target=s.serve_forever, daemon=True).start()
def go(m, p, o='null', k='', b=None):
    c = http.client.HTTPConnection('127.0.0.1', 47899, timeout=10); H = {'Origin': o, 'X-Myflat101': '1'}
    if k: H['X-Myflat101-Key'] = k
    c.request(m, p, b, H); r = c.getresponse(); d = r.read(); return r.status, (json.loads(d) if d[:1] == b'{' else d)
bad = [0]
def ok(n, v, x=''):
    bad[0] |= not v; print('ok  ' if v else 'FAIL', n, '' if v else x)
def glb(j): d = json.dumps(j).encode(); return b'glTF' + struct.pack('<II', 2, 20 + len(d)) + struct.pack('<I', len(d)) + b'JSON' + d
def scene(j): g = glb(j); q = json.dumps({'width': 640, 'samples': 16, 'files': {'flat.glb': len(g)}, 'info': {'kind': 'photo'}}).encode(); return struct.pack('<I', len(q)) + q + g
r = go('GET', '/status'); ok('an unknown page is told to ask first', r[0] == 401 and r[1]['error'] == 'pair', r)
r = go('POST', '/render', b=scene({})); ok('and cannot start a picture', r[0] == 401, r)
r = go('GET', '/status', k='x' * 43); ok('a wrong key does not work', r[0] == 401, r)
r = go('POST', '/pair'); ok('pressing Do not allow gives no key', r[0] == 403 and 'key' not in r[1], r)
yes[0] = True; r = go('POST', '/pair'); k = r[1].get('key', ''); ok('pressing Allow gives a key', r[0] == 200 and len(k) > 30, r[0])
ok('the key file is private', oct((T / 'key.txt').stat().st_mode)[-3:] == '600')
r = go('GET', '/status', k=k); ok('with the key it works', r[0] == 200 and r[1]['blender'], r)
r = go('POST', '/render', k=k, b=scene({'images': [{'uri': '/etc/hosts'}]})); ok('a scene that points at files is refused', r[0] == 400, r)
r = go('POST', '/render', k=k, b=scene({'images': [{'bufferView': 0}], 'buffers': [{'byteLength': 4}]})); ok('a normal scene is taken', r[0] == 200, r)
ok('the website needs no key', go('GET', '/status', o='http://localhost:5188')[0] == 200); ok('other websites are refused', go('GET', '/status', o='https://example.com')[0] == 403 and go('POST', '/pair', o='https://example.com')[0] == 403)
yes[0] = False; n = [go('POST', '/pair')[0] for _ in range(4)]; ok('after three times no it stops asking', n == [403, 403, 403, 409], n)
# Stop is pressed in the short moment before Blender is there.
import time; os.environ['SLOW'] = '1'; real = h.subprocess.Popen; j = h.Picture({}, 640, 16)
def slow(*a, **o): p = real(*a, **o); j.cancel(); return p
h.subprocess.Popen = slow; t = time.time(); j.work(); ok('stopping early really stops it', j.state == 'stopped' and time.time() - t < 4, [j.state, time.time() - t]); shutil.rmtree(j.dir, True); shutil.rmtree(T); sys.exit(bad[0])
