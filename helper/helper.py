"""Myflat101 3D helper: makes pictures of a Myflat101 home with Blender, on this Mac only.

It listens on 127.0.0.1, so nothing outside this computer can reach it, and it sends nothing out.
"""
import hmac, json, os, re, secrets, shutil, signal, struct, subprocess, sys, tempfile, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

HERE = Path(__file__).resolve().parent
PORT = int(os.environ.get('MYFLAT101_PORT', 47821))
# The website and a local development server are known by name. A page opened as a file has the origin "null", which other pages can
# also have, so it needs the key that this Mac's owner gives it once, by pressing Allow.
ORIGINS = {'null', 'http://localhost:5188', 'http://127.0.0.1:5188', '@@SITE@@'}
# step, words for the person, usual seconds on a recent Mac
RENDER_STEPS = [('open', 'Setting up your room', 14), ('meter', 'Measuring the light', 8), ('render', 'Taking the picture', 100)]
BLENDER = next((b for b in [Path(os.environ.get('MYFLAT101_BLENDER', HERE / 'Blender.app')), Path('/Applications/Blender.app')] if (b / 'Contents/MacOS/Blender').exists()), None)
MAX_SCENE = 500_000_000


def key():
    f = HERE / 'key.txt'
    try: k = f.read_text().strip()
    except OSError: k = ''
    if len(k) < 30:
        k = secrets.token_urlsafe(32); fd = os.open(f, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
        with os.fdopen(fd, 'w') as o: o.write(k)
    return k
def permit():
    """Asks the person at this Mac."""
    q = 'display dialog "A Myflat101 file on this Mac wants to use the photo tool." & return & return & "Press Allow only if you just pressed Connect in Myflat101." with title "Myflat101 3D" buttons {"Do not allow", "Allow"} default button "Do not allow" giving up after 60'
    try: return 'button returned:Allow' in subprocess.run(['/usr/bin/osascript', '-e', q], capture_output=True, text=True, timeout=70).stdout
    except (OSError, subprocess.TimeoutExpired): return False
def whole(glb):
    """A scene may only use pictures it brings along, never files of this Mac."""
    if glb[:4] != b'glTF': raise ValueError
    n = struct.unpack('<I', glb[12:16])[0]; j = json.loads(glb[20:20 + n])
    if any('uri' in x for k in ('images', 'buffers') for x in j.get(k, [])): raise ValueError


# ---------- the helper itself
class Picture:
    """A picture of the home, made by Blender."""
    def __init__(self, parts, width, samples):
        self.id = secrets.token_urlsafe(18); self.dir = Path(tempfile.mkdtemp(prefix='myflat101-3d-')); self.width, self.samples = width, samples
        for n, d in parts.items(): (self.dir / n).write_bytes(d)
        self.step = 0; self.t0 = self.ts = time.time(); self.state = 'working'; self.error = ''; self.proc = None; self.stop = False; self.seen = time.time(); self.part = 0.0
    def work(self):
        d = self.dir
        try:
            if self.stop: raise InterruptedError
            log = open(d / 'log.txt', 'ab'); self.proc = subprocess.Popen([str(BLENDER / 'Contents/MacOS/Blender'), '-b', '--factory-startup', '--offline-mode', '--python-exit-code', '1', '-P', str(HERE / 'render.py'), '--', str(d), str(d / 'picture.jpg'), str(self.width), str(self.samples)], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, errors='replace', start_new_session=True)
            if self.stop: self.cancel()  # Stop was pressed just before Blender was there.
            for line in self.proc.stdout:
                if line.startswith('FINAL'): self.step = 2; self.ts = time.time(); self.part = 0
                elif line.startswith('STAT'):
                    m = re.search(r'Sample (\d+)/(\d+)', line)
                    if m and self.step == 0: self.step = 1; self.ts = time.time()
                    if m and self.step == 2: self.part = int(m[1]) / max(1, int(m[2]))
                else: log.write(line.encode())
            code = self.proc.wait(); log.close()
            if self.stop: raise InterruptedError
            if code or not (d / 'picture.jpg').exists(): raise RuntimeError((d / 'log.txt').read_text(errors='ignore')[-1200:])
            self.state = 'done'
        except InterruptedError: self.state = 'stopped'
        except Exception as e: self.state = 'failed'; t = str(e); self.error = 'memory' if re.search('memory|-9', t, re.I) else 'other'; print(t, file=sys.stderr)
        for n in ('flat.glb', 'sky.hdr', 'plan.jpg'): (d / n).unlink(missing_ok=True)
    def cancel(self):
        self.stop = True
        if self.proc and self.proc.poll() is None:
            try: os.killpg(self.proc.pid, signal.SIGTERM)
            except ProcessLookupError: pass
    def tell(self):
        spent = time.time() - self.ts; left = 0
        if self.step < 2: done = .02 + .05 * self.step
        else: done = .1 + .89 * self.part; left = round(spent / self.part * (1 - self.part)) if self.part > .03 else 0
        return {'state': self.state, 'error': self.error, 'step': self.step, 'steps': 3, 'label': RENDER_STEPS[self.step][1], 'progress': 1 if self.state == 'done' else round(done, 3), 'left': left, 'elapsed': round(time.time() - self.t0)}


jobs, lock, asking, refused = {}, threading.Lock(), threading.Lock(), []


class Web(BaseHTTPRequestHandler):
    server_version = 'Myflat1013D'; sys_version = ''
    def log_message(self, *a): pass
    def fine(self):
        self.o = self.headers.get('Origin', '')
        return self.headers.get('Host', '') in (f'127.0.0.1:{PORT}', f'localhost:{PORT}') and self.o in ORIGINS
    def reply(self, code, body=b'', kind='application/json'):
        if not isinstance(body, bytes): body = json.dumps(body).encode()
        self.send_response(code)
        if getattr(self, 'o', '') in ORIGINS: self.send_header('Access-Control-Allow-Origin', self.o); self.send_header('Vary', 'Origin')
        self.send_header('Content-Type', kind); self.send_header('Content-Length', str(len(body))); self.send_header('Cache-Control', 'no-store'); self.end_headers(); self.wfile.write(body)
    def do_OPTIONS(self):
        if not self.fine(): return self.reply(403, {'error': 'origin'})
        self.send_response(204)
        for k, v in {'Access-Control-Allow-Origin': self.o, 'Access-Control-Allow-Methods': 'GET, POST, DELETE', 'Access-Control-Allow-Headers': 'content-type, x-myflat101, x-myflat101-key', 'Access-Control-Allow-Private-Network': 'true', 'Access-Control-Max-Age': '600', 'Vary': 'Origin'}.items(): self.send_header(k, v)
        self.end_headers()
    def gate(self):
        # The extra header makes browsers ask permission first, so a stray page cannot start work here.
        if self.fine() and self.headers.get('X-Myflat101') == '1':
            if self.o != 'null' or hmac.compare_digest(self.headers.get('X-Myflat101-Key', '').encode(), key().encode()): return True
            if self.path == '/pair' and self.command == 'POST': return True
            self.reply(401, {'error': 'pair'}); return False
        self.reply(403, {'error': 'origin'}); return False
    def job(self): m = re.fullmatch(r'/job/([\w-]{10,60})(/picture)?', self.path); return (jobs.get(m[1]), m[2]) if m else (None, None)
    def do_GET(self):
        if not self.gate(): return
        if self.path == '/status': return self.reply(200, {'app': 'myflat101-3d', 'v': 3, 'blender': bool(BLENDER), 'busy': any(j.state == 'working' for j in jobs.values())})
        j, what = self.job()
        if not j: return self.reply(404, {'error': 'gone'})
        if not what: return self.reply(200, j.tell())
        f = j.dir / 'picture.jpg'
        if j.state != 'done' or not f.is_file(): return self.reply(404, {'error': 'not yet'})
        self.reply(200, f.read_bytes(), 'image/jpeg')
    def do_POST(self):
        if not self.gate(): return
        n = int(self.headers.get('Content-Length') or 0)
        if self.path == '/render': return self.render(n)
        if self.path == '/pair': return self.pair()
        self.reply(400, {'error': 'request'})
    def pair(self):
        # One question at a time, and after three times no it stops asking until it is started again.
        if len(refused) > 2 or not asking.acquire(blocking=False): return self.reply(409, {'error': 'busy'})
        try:
            if permit(): refused.clear(); return self.reply(200, {'key': key()})
            refused.append(1); self.reply(403, {'error': 'refused'})
        finally: asking.release()
    def take(self, j):
        with lock:
            if any(k.state == 'working' for k in jobs.values()): shutil.rmtree(j.dir, ignore_errors=True); return self.reply(409, {'error': 'busy'})
            for k, old in list(jobs.items()):
                if time.time() - old.t0 > 3600: shutil.rmtree(old.dir, ignore_errors=True); del jobs[k]
            jobs[j.id] = j
        threading.Thread(target=j.work, daemon=True).start(); self.reply(200, {'id': j.id})
    def render(self, n):
        # Four bytes of length, a short description, then the files one after another.
        if not 8 < n < MAX_SCENE: return self.reply(400, {'error': 'request'})
        if not BLENDER: return self.reply(409, {'error': 'not ready'})
        try:
            m = struct.unpack('<I', self.rfile.read(4))[0]
            if m > 4_000_000: raise ValueError
            q = json.loads(self.rfile.read(m)); width, samples = int(q['width']), int(q['samples']); sizes = {k: int(v) for k, v in q['files'].items()}
            if q['info']['kind'] not in ('photo', 'cut', '360') or not 320 <= width <= 8192 or not 8 <= samples <= 1024 or set(sizes) - {'flat.glb', 'sky.hdr', 'plan.jpg'} or min(sizes.values()) < 1 or sum(sizes.values()) + m + 4 != n: raise ValueError
            parts = {k: self.rfile.read(v) for k, v in sizes.items()}; whole(parts['flat.glb']); parts['flat.json'] = json.dumps(q['info']).encode()
        except Exception: return self.reply(400, {'error': 'request'})
        self.take(Picture(parts, width, samples))
    def do_DELETE(self):
        if not self.gate(): return
        j, _ = self.job()
        if j: j.cancel()
        self.reply(200, {})


if __name__ == '__main__':
    if not BLENDER: sys.exit('Blender is missing. Run the setup again; it carries on where it stopped.')
    try: s = ThreadingHTTPServer(('127.0.0.1', PORT), Web)
    except OSError: sys.exit('Myflat101 3D is already running. You can close this window.')
    print('\n  Myflat101 3D is ready.\n\n  Go back to Myflat101 for 4K pictures, 360 tours and cutaways.\n  Keep this window open while you use it. Close it when you are done.\n', flush=True)
    # Closing the window, Ctrl+C and logging out all end the same way: work stops and the pictures are deleted.
    def leave(*_): raise KeyboardInterrupt
    for q in (signal.SIGINT, signal.SIGTERM, signal.SIGHUP): signal.signal(q, leave)
    for old in Path(tempfile.gettempdir()).glob('myflat101-3d-*'): shutil.rmtree(old, ignore_errors=True)
    try: s.serve_forever()
    except KeyboardInterrupt: pass
    finally:
        for q in (signal.SIGINT, signal.SIGTERM, signal.SIGHUP): signal.signal(q, signal.SIG_IGN)
        for j in jobs.values():
            j.cancel()
            if j.proc:
                try: j.proc.wait(5)
                except subprocess.TimeoutExpired: os.killpg(j.proc.pid, signal.SIGKILL)
            shutil.rmtree(j.dir, ignore_errors=True)
