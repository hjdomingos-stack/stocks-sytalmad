// =====================================================================
// "Supabase" FALSO, só para testes no próprio computador (nunca em produção).
//   http://localhost:54321/rest/v1  -> PostgREST (porta 3001) ligado a um Postgres local
//   http://localhost:54321/auth/v1  -> login simples com os utilizadores de teste abaixo
//   http://localhost:54321/app/     -> a app (ficheiros do repositório)
// Uso:  node ferramentas/teste-local/supabase-falso.js <pasta do repositório>
// Escreve no arranque a "ANON key" a colar em Definições (URL: http://localhost:54321).
// Para simular falta de rede: DOWN=/tmp/sem-rede node ... e criar/apagar o ficheiro /tmp/sem-rede.
// Utilizadores: armazem@teste.pt (operador) e outro@teste.pt (gestor, ver README desta pasta).
// =====================================================================
const http = require('http'), crypto = require('crypto'), fs = require('fs'), path = require('path');
const SECRET = 'segredo-de-teste-com-mais-de-32-caracteres!!', ROOT = process.argv[2];
const b64 = o => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url');
const jwt = p => { const h = b64({ alg: 'HS256', typ: 'JWT' }), b = b64(p); return `${h}.${b}.${crypto.createHmac('sha256', SECRET).update(`${h}.${b}`).digest('base64url')}`; };
const USERS = { 'armazem@teste.pt': { pass: 'teste123', id: '11111111-1111-1111-1111-111111111111' }, 'outro@teste.pt': { pass: 'teste123', id: '22222222-2222-2222-2222-222222222222' } };
const user = (email, u) => ({ id: u.id, aud: 'authenticated', role: 'authenticated', email, app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() });
const sessao = email => { const u = USERS[email], exp = Math.floor(Date.now() / 1000) + 3600;
  return { access_token: jwt({ sub: u.id, role: 'authenticated', email, aud: 'authenticated', exp }), token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: 'r:' + email, user: user(email, u) }; };
console.log('ANON', jwt({ role: 'anon', exp: 2e9 }));
http.createServer((req, res) => {
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' };
  if (req.method === 'OPTIONS') { res.writeHead(204, cors); return res.end(); }
  if (process.env.DOWN && fs.existsSync(process.env.DOWN) && !req.url.startsWith('/app')) { req.socket.destroy(); return; }
  let body = ''; req.on('data', c => body += c); req.on('end', () => {
    const json = (code, o) => { res.writeHead(code, { ...cors, 'content-type': 'application/json' }); res.end(o == null ? '' : JSON.stringify(o)); };
    if (req.url.startsWith('/auth/v1/token')) {
      const b = JSON.parse(body || '{}');
      if (req.url.includes('grant_type=password')) { const u = USERS[b.email]; return u && u.pass === b.password ? json(200, sessao(b.email)) : json(400, { error: 'invalid_grant', error_description: 'Invalid login credentials', code: 'invalid_credentials', msg: 'Invalid login credentials' }); }
      if (req.url.includes('grant_type=refresh_token')) return json(200, sessao(b.refresh_token.slice(2)));
    }
    if (req.url.startsWith('/auth/v1/user')) { const t = (req.headers.authorization || '').split('.')[1]; const p = t && JSON.parse(Buffer.from(t, 'base64url')); return p && p.email ? json(200, user(p.email, USERS[p.email])) : json(401, {}); }
    if (req.url.startsWith('/auth/v1/logout')) return json(204);
    if (req.url.startsWith('/rest/v1/')) {
      const h = { ...req.headers }; delete h.host; delete h['content-length'];
      const p = http.request({ host: '127.0.0.1', port: 3001, path: req.url.slice(8), method: req.method, headers: h }, r => { res.writeHead(r.statusCode, { ...r.headers, ...cors }); r.pipe(res); });
      p.on('error', e => json(502, { message: e.message })); return p.end(body);
    }
    if (req.url.startsWith('/app')) {
      let f = path.join(ROOT, decodeURIComponent(req.url.slice(4).split('?')[0]) || '/index.html'); if (f.endsWith('/')) f += 'index.html';
      if (!fs.existsSync(f)) return json(404, {});
      const ext = path.extname(f); res.writeHead(200, { 'content-type': { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }[ext] || 'application/octet-stream' });
      return fs.createReadStream(f).pipe(res);
    }
    json(404, { message: 'not found ' + req.url });
  });
}).listen(54321, () => console.log('fake supabase on 54321'));
