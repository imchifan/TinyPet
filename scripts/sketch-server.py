# Receives drawings from draw.html (the sketch board) and saves them into ./sketches so Claude can read them.
# Run: python3 scripts/sketch-server.py   (listens on 127.0.0.1:1498)
import http.server, sys, base64, os, json, time
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'sketches')
os.makedirs(ROOT, exist_ok=True)
class H(http.server.BaseHTTPRequestHandler):
    def _c(self):
        self.send_header('Access-Control-Allow-Origin', '*'); self.send_header('Access-Control-Allow-Headers', '*'); self.send_header('Access-Control-Allow-Methods', 'POST, OPTIONS')
    def do_OPTIONS(self): self.send_response(204); self._c(); self.end_headers()
    def do_POST(self):
        n = int(self.headers.get('Content-Length', 0)); d = json.loads(self.rfile.read(n))
        stamp = time.strftime('%H%M%S')
        for key in ('composite', 'overlay'):
            if d.get(key): open(os.path.join(ROOT, f'{stamp}-{key}.png'), 'wb').write(base64.b64decode(d[key].split(',', 1)[1]))
        open(os.path.join(ROOT, f'{stamp}-note.txt'), 'w', encoding='utf-8').write(d.get('note', ''))
        open(os.path.join(ROOT, 'latest.txt'), 'w').write(stamp)
        self.send_response(200); self._c(); self.end_headers(); self.wfile.write(stamp.encode())
    def log_message(self, *a): pass
http.server.ThreadingHTTPServer(('127.0.0.1', 1498), H).serve_forever()
