import http.server,os,sys
D=sys.argv[1];os.makedirs(D,exist_ok=True)
class S(http.server.BaseHTTPRequestHandler):
    def do_POST(s):
        n=os.path.basename(s.path);b=s.rfile.read(int(s.headers['Content-Length']));open(os.path.join(D,n),'wb').write(b)
        s.send_response(200);s.send_header('Access-Control-Allow-Origin','*');s.end_headers();s.wfile.write(b'ok')
    def log_message(s,*a):pass
http.server.ThreadingHTTPServer(('127.0.0.1',1497),S).serve_forever()
