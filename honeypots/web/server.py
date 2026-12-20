"""PORTAL FICTICIO DE PROVEEDORES. NO ALMACENA PASSWORDS NI DATOS REALES."""
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from html import escape
from urllib.parse import parse_qs
import ipaddress
import json
import os

LOG = '/registros/eventos.jsonl'
DEMO_USER = 'proveedor_demo'
DEMO_PASSWORD = 'Acceso-Lab-2026!'
TRUSTED_PROXY_IP = os.getenv('TRUSTED_PROXY_IP', '172.27.0.1')

def source_ip(handler):
    """Confiar X-Forwarded-For solo en la conexión local del relay host."""
    peer = handler.client_address[0]
    if peer == TRUSTED_PROXY_IP:
        forwarded = handler.headers.get('X-Forwarded-For', '').split(',', 1)[0].strip()
        try:
            return str(ipaddress.ip_address(forwarded))
        except ValueError:
            pass
    return peer

def record(source, logtype, username=''):
    item = {'utc_time': datetime.now(timezone.utc).isoformat(), 'src_host': source,
            'logtype': logtype, 'username': username[:80]}
    with open(LOG, 'a', encoding='utf-8') as out:
        out.write(json.dumps(item, ensure_ascii=False) + '\n')
        out.flush()
        os.fsync(out.fileno())

def page(content, status='200 OK'):
    return f'''<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Portal de proveedores | Sierra Norte</title><style>
:root{{--ink:#15324b;--muted:#657d8f;--line:#d9e6ed;--teal:#087f78;--gold:#f5b840;--paper:#f3f8fa}}
*{{box-sizing:border-box}}body{{margin:0;background:var(--paper);font:16px/1.5 system-ui,Segoe UI,sans-serif;color:var(--ink)}}
.bar{{height:8px;background:linear-gradient(90deg,var(--teal) 0 60%,var(--gold) 60%)}}header{{background:#fff;border-bottom:1px solid var(--line);padding:18px max(24px,calc((100vw - 1100px)/2));display:flex;align-items:center;justify-content:space-between}}
.brand{{font-size:18px;font-weight:800;letter-spacing:.02em}}.brand span{{display:block;color:var(--muted);font-size:11px;font-weight:600;letter-spacing:.15em}}.badge{{color:var(--teal);background:#e5f6f2;border-radius:99px;padding:7px 12px;font-size:12px;font-weight:700}}
main{{max-width:1100px;margin:46px auto;padding:0 24px}}.layout{{display:grid;grid-template-columns:1.2fr .8fr;gap:28px;align-items:start}}.intro{{padding:25px 4px}}.eyebrow{{color:var(--teal);font-weight:800;font-size:12px;letter-spacing:.14em}}h1{{font-size:clamp(32px,5vw,54px);line-height:1.04;letter-spacing:-.04em;margin:13px 0}}.intro p{{max-width:540px;color:var(--muted);font-size:17px}}
.facts{{display:flex;gap:10px;flex-wrap:wrap;margin-top:26px}}.fact{{border:1px solid var(--line);background:white;border-radius:10px;padding:10px 13px;font-size:13px}}.card{{background:#fff;border:1px solid var(--line);border-radius:16px;padding:26px;box-shadow:0 10px 30px #15324b0b}}.card h2{{margin:0 0 6px;font-size:22px}}.card>p{{color:var(--muted);margin:0 0 20px;font-size:14px}}label{{display:block;font-weight:700;font-size:13px;margin:14px 0 6px}}input{{width:100%;padding:12px 13px;border:1px solid #bdcfd9;border-radius:9px;background:#fbfdfe;color:var(--ink);font:inherit}}input:focus{{outline:3px solid #087f7830;border-color:var(--teal)}}button{{width:100%;margin-top:20px;border:0;border-radius:9px;padding:13px;background:var(--teal);color:white;font-size:15px;font-weight:700;font-family:inherit;cursor:pointer}}button:hover{{background:#066a64}}.hint{{margin-top:14px!important;font-size:12px!important}}
.result{{border-radius:10px;padding:14px;margin-top:18px}}.ok{{background:#e5f6f2;border:1px solid #9bd4c8}}.bad{{background:#fff3e8;border:1px solid #f0c38e}}.data{{width:100%;border-collapse:collapse;margin-top:15px;font-size:14px}}.data th,.data td{{text-align:left;border-bottom:1px solid var(--line);padding:10px 6px}}footer{{margin-top:55px;border-top:1px solid var(--line);padding:18px 0;color:var(--muted);font-size:12px}}
@media(max-width:760px){{main{{margin:24px auto}}.layout{{grid-template-columns:1fr}}.intro{{padding:10px 0}}}}
</style></head><body><div class="bar"></div><header><div class="brand">SIERRA NORTE <span>PORTAL DE PROVEEDORES</span></div><span class="badge">Acceso de socios</span></header><main><div class="layout"><section class="intro"><span class="eyebrow">GESTIÓN DE SUMINISTROS</span><h1>Un solo lugar para coordinar.</h1><p>Consulta solicitudes, actualiza tus datos de proveedor y revisa el estado de tus entregas.</p><div class="facts"><span class="fact">◷ Seguimiento de pedidos</span><span class="fact">⌂ Datos de proveedor</span><span class="fact">✓ Acceso protegido</span></div></section><section class="card">{content}</section></div><footer>Portal de demostración · Entorno de laboratorio DeceptionNet · Información ficticia</footer></main></body></html>'''

def login_form(message=''):
    return f'''<h2>Iniciar sesión</h2><p>Ingresa con tu cuenta de proveedor.</p>{message}<form method="post" action="/login"><label for="username">Usuario</label><input id="username" name="username" autocomplete="username" required maxlength="80"><label for="password">Contraseña</label><input id="password" name="password" type="password" autocomplete="current-password" required maxlength="128"><button type="submit">Entrar al portal</button></form><p class="hint">¿Necesitas ayuda? Contacta al equipo de proveedores.</p>'''

class Handler(BaseHTTPRequestHandler):
    def log_message(self, *_):
        return

    def reply(self, body, status=200):
        encoded = page(body).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'text/html; charset=utf-8')
        self.send_header('Content-Length', str(len(encoded)))
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.end_headers()
        self.wfile.write(encoded)

    def do_GET(self):
        record(source_ip(self), 3000)
        self.reply(login_form())

    def do_POST(self):
        if self.path != '/login':
            self.reply('<h2>No encontrado</h2><p>La ruta solicitada no existe en este portal.</p>', 404)
            return
        length = min(int(self.headers.get('Content-Length', '0')), 4096)
        fields = parse_qs(self.rfile.read(length).decode('utf-8', 'replace'), keep_blank_values=True)
        username = fields.get('username', [''])[0][:80]
        password = fields.get('password', [''])[0][:128]
        record(source_ip(self), 3001, username)
        if username == DEMO_USER and password == DEMO_PASSWORD:
            record(source_ip(self), 3004, username)
            self.reply(f'''<span class="eyebrow">SESIÓN ABIERTA</span><h2>Bienvenido, {escape(username)}</h2><p>Vista ficticia de proveedores. No contiene información real.</p><table class="data"><thead><tr><th>Proveedor</th><th>Estado</th></tr></thead><tbody><tr><td>Andes Suministros Ficticios</td><td>Activo</td></tr><tr><td>Nube Central Demo</td><td>En revisión</td></tr></tbody></table><p class="result ok">Acceso de demostración aceptado.</p>''')
        else:
            self.reply(login_form('<p class="result bad" role="alert">No se pudo validar la cuenta. Revisa los datos e inténtalo otra vez.</p>'), 401)

ThreadingHTTPServer(('0.0.0.0', 8080), Handler).serve_forever()

