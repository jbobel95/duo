import http.server,json,base64,time,datetime,os
base=json.loads(open('base.json',encoding='utf-8').read().replace('JOUR',datetime.date.today().isoformat())); S={'d':base,'v':1}
def show(*a): print(time.strftime('%X'),*a,flush=True)
class H(http.server.BaseHTTPRequestHandler):
    def log_message(s,*a): pass
    def out(s,c,b=b'{}',**h):
        s.send_response(c)
        for k,v in h.items(): s.send_header(k,v)
        s.send_header('Content-Length',str(len(b))); s.end_headers(); s.wfile.write(b)
    def do_GET(s):
        if s.path=='/latest': return s.out(302,b'',Location='http://10.0.2.2:8000/tag/widget-1')
        b=json.dumps(S['d'],ensure_ascii=False).encode()
        if 'raw' in s.headers.get('Accept',''): return s.out(200,b,ETag='"%d"'%S['v'])
        s.out(200,json.dumps({'sha':'s%d'%S['v'],'content':base64.encodebytes(b).decode()}).encode())
    def do_PUT(s):
        b=json.loads(s.rfile.read(int(s.headers['Content-Length'])))
        if os.path.exists('conflit'):
            os.remove('conflit'); S['v']+=1; S['d']['items']['neuf']={'name':'Ajout entre-temps','createdAt':1}; show('409 simule'); return s.out(409)
        if b['sha']!='s%d'%S['v']: show('409 sha'); return s.out(409)
        n=json.loads(base64.b64decode(b['content'])); mine={k:v for k,v in n['pokes'].items() if '|w' in k}
        rest=json.loads(json.dumps(n)); old=json.loads(json.dumps(S['d']))
        for k in mine: rest['pokes'].pop(k); old['pokes'].pop(k,None)
        show('PUT',b['message'],'RESTE_INTACT='+str(rest==old),json.dumps(mine,ensure_ascii=False)); S['d']=n; S['v']+=1; s.out(200)
http.server.ThreadingHTTPServer(('0.0.0.0',8000),H).serve_forever()
