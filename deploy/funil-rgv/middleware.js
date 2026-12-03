export const config = { matcher: '/(.*)' };

const COOKIE = 'rgv_auth';

async function token(pw) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('funil-rgv:' + pw));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
}

function loginPage(erro) {
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Funil RGV Empresarial · Acesso</title><meta name="robots" content="noindex">
<style>
:root{--bg:#f4f6fa;--card:#fff;--tx:#1b2230;--mut:#5b6577;--ac:#2f5bea;--bd:#dfe3ec;--err:#c0392b}
@media (prefers-color-scheme:dark){:root{--bg:#0f131a;--card:#171c26;--tx:#e8ecf3;--mut:#9aa4b5;--ac:#6d8cff;--bd:#2a3140;--err:#ff7b6b}}
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:var(--bg);color:var(--tx);font:16px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;padding:16px}
form{background:var(--card);border:1px solid var(--bd);border-radius:16px;padding:32px;width:100%;max-width:380px;box-shadow:0 8px 30px rgba(0,0,0,.06)}
h1{font-size:20px;margin:0 0 4px}p{margin:0 0 20px;color:var(--mut);font-size:14px}
input{width:100%;padding:12px 14px;border:1px solid var(--bd);border-radius:10px;font-size:16px;background:transparent;color:var(--tx)}
input:focus{outline:2px solid var(--ac);border-color:transparent}
button{margin-top:14px;width:100%;padding:12px;border:0;border-radius:10px;background:var(--ac);color:#fff;font-weight:600;font-size:16px;cursor:pointer}
.e{color:var(--err);font-size:14px;margin:10px 0 0}
</style></head><body><form method="POST" action="/__login">
<h1>Funil RGV Empresarial</h1><p>Digite a senha de acesso para ver o relatório.</p>
<input type="password" name="senha" placeholder="Senha" autofocus required autocomplete="current-password">
${erro ? '<div class="e">Senha incorreta. Tente de novo.</div>' : ''}
<button type="submit">Entrar</button></form></body></html>`;
}

export default async function middleware(request) {
  const pw = process.env.SITE_PASSWORD;
  if (!pw) return new Response('Senha não configurada.', { status: 500 });
  const url = new URL(request.url);
  const expected = await token(pw);

  if (url.pathname === '/__login' && request.method === 'POST') {
    const form = await request.formData();
    if ((form.get('senha') || '') === pw) {
      return new Response(null, { status: 303, headers: {
        Location: '/',
        'Set-Cookie': `${COOKIE}=${expected}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=2592000`
      }});
    }
    return new Response(loginPage(true), { status: 401, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
  }
  if (url.pathname === '/__logout') {
    return new Response(null, { status: 303, headers: { Location: '/', 'Set-Cookie': `${COOKIE}=; Path=/; Max-Age=0` } });
  }

  const cookies = request.headers.get('cookie') || '';
  const m = cookies.match(new RegExp('(?:^|;\\s*)' + COOKIE + '=([a-f0-9]+)'));
  if (m && m[1] === expected) {
    return new Response(null, { headers: { 'x-middleware-next': '1' } });
  }
  return new Response(loginPage(false), { status: 401, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
}
