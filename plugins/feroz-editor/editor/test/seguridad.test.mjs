// Pruebas de seguridad del servidor local. Sin dependencias: node --test
// Cada grupo arranca servidor.mjs en un puerto libre, con una carpeta de datos temporal
// y sin ningun Claude a mano (FEROZ_CLAUDE=/no/existe, HOME temporal y sin terminal), asi nunca se llama a Claude de verdad.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SERVIDOR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'servidor.mjs');

const puertoLibre = () => new Promise((ok, mal) => {
  const s = net.createServer(); s.on('error', mal);
  s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); });
});

// arranca el servidor; antes() deja la carpeta de datos lista (por ejemplo con un claude.txt)
async function arrancar({ antes, entorno = {} } = {}) {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'feroz-seguridad-'));
  const datos = path.join(raiz, 'datos'), casa = path.join(raiz, 'casa');
  fs.mkdirSync(datos); fs.mkdirSync(casa);
  antes?.({ raiz, datos });
  const puerto = await puertoLibre();
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^CLAUDE_?CODE|^FEROZ_/.test(k)));
  Object.assign(env, { PORT: String(puerto), FEROZ_DATOS: datos, FEROZ_CLAUDE: '/no/existe', HOME: casa, USERPROFILE: casa, SHELL: '/usr/bin/false', ...entorno });
  const hijo = spawn(process.execPath, [SERVIDOR], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  await new Promise((ok, mal) => {
    const t = setTimeout(() => mal(new Error('el servidor no arrancó:\n' + log)), 15000);
    hijo.stdout.on('data', (c) => { log += c; if (log.includes('Feroz Editor en')) { clearTimeout(t); ok(); } });
    hijo.stderr.on('data', (c) => (log += c));
    hijo.on('exit', (cod) => { clearTimeout(t); mal(new Error(`el servidor salió (${cod}):\n${log}`)); });
  });
  const parar = () => new Promise((ok) => { hijo.removeAllListeners('exit'); hijo.on('exit', () => ok()); hijo.kill(); });
  return { puerto, raiz, datos, parar };
}

// pide algo al servidor tal cual, sin que el cliente arregle la ruta ni las cabeceras
function pedir(puerto, ruta, { method = 'GET', headers = {}, body } = {}) {
  return new Promise((ok, mal) => {
    const r = http.request({ host: '127.0.0.1', port: puerto, path: ruta, method, headers: { host: `localhost:${puerto}`, ...headers } }, (res) => {
      const b = []; res.on('data', (c) => b.push(c)); res.on('end', () => ok({ status: res.statusCode, texto: Buffer.concat(b).toString('utf8') }));
    });
    r.on('error', mal); r.end(body);
  });
}
const leerTxt = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch { return null; } };

let S;
before(async () => { S = await arrancar(); });
after(async () => { await S.parar(); fs.rmSync(S.raiz, { recursive: true, force: true }); });

// ---------- los tres fallos que se confirmaron ----------
test('fallo 1: un POST text/plain desde otra web no puede cambiar el Claude que se ejecuta', async () => {
  const f = path.join(S.datos, 'claude.txt'), antes = leerTxt(f);
  const r = await pedir(S.puerto, '/api/claude', { method: 'POST', headers: { 'content-type': 'text/plain', origin: 'https://pagina-maliciosa.example' }, body: JSON.stringify({ ruta: '/usr/bin/true' }) });
  assert.equal(r.status, 403);
  assert.equal(leerTxt(f), antes);
});

test('fallo 2: con Host ajeno (DNS rebinding) responde 403', async () => {
  for (const ruta of ['/', '/api/proyectos', '/api/banco', '/api/broll']) {
    const r = await pedir(S.puerto, ruta, { headers: { host: `atacante.example:${S.puerto}` } });
    assert.equal(r.status, 403, ruta);
  }
});

test('fallo 3: un POST desde otra web no puede apuntar el índice a otra carpeta', async () => {
  const carpeta = fs.mkdtempSync(path.join(S.raiz, 'ajena-'));
  const r = await pedir(S.puerto, '/api/indice', { method: 'POST', headers: { 'content-type': 'text/plain', origin: 'https://pagina-maliciosa.example' }, body: JSON.stringify({ carpetas: [carpeta] }) });
  assert.equal(r.status, 403);
  assert.equal(fs.existsSync(path.join(S.datos, 'indice', 'carpetas.json')), false);
});

// ---------- Host ----------
test('Host permitido: localhost, 127.0.0.1 y [::1] con el puerto', async () => {
  for (const h of [`localhost:${S.puerto}`, `127.0.0.1:${S.puerto}`, `[::1]:${S.puerto}`, `LOCALHOST:${S.puerto}`]) {
    const r = await pedir(S.puerto, '/api/proyectos', { headers: { host: h } });
    assert.equal(r.status, 200, h);
  }
});

test('Host con otro puerto o sin puerto responde 403', async () => {
  for (const h of ['localhost', `localhost:${S.puerto + 1}`, `127.0.0.1.nip.io:${S.puerto}`, `localhost.atacante.example:${S.puerto}`]) {
    const r = await pedir(S.puerto, '/api/proyectos', { headers: { host: h } });
    assert.equal(r.status, 403, h);
  }
});

// ---------- Sec-Fetch-Site ----------
test('Sec-Fetch-Site cross-site o same-site responde 403, también en GET', async () => {
  for (const sfs of ['cross-site', 'same-site']) {
    for (const ruta of ['/api/claude?probar=1', '/api/broll', '/api/proyecto/prueba', '/']) {
      const r = await pedir(S.puerto, ruta, { headers: { 'sec-fetch-site': sfs } });
      assert.equal(r.status, 403, `${sfs} ${ruta}`);
    }
  }
});

test('Sec-Fetch-Site same-origin o none deja pasar', async () => {
  for (const sfs of ['same-origin', 'none']) {
    const r = await pedir(S.puerto, '/api/proyectos', { headers: { 'sec-fetch-site': sfs } });
    assert.equal(r.status, 200, sfs);
  }
});

// ---------- Origin ----------
test('POST con Origin ajeno o null responde 403', async () => {
  for (const o of ['https://pagina-maliciosa.example', 'null', `http://localhost:${S.puerto + 1}`, `https://localhost:${S.puerto}`, `http://atacante.example:${S.puerto}`]) {
    const r = await pedir(S.puerto, '/api/nuevo/ajeno', { method: 'POST', headers: { origin: o } });
    assert.equal(r.status, 403, o);
  }
  assert.equal(fs.existsSync(path.join(S.datos, 'proyectos', 'ajeno')), false);
});

test('POST desde la propia página (same-origin) funciona', async () => {
  for (const [n, o] of [['propio1', `http://localhost:${S.puerto}`], ['propio2', `http://127.0.0.1:${S.puerto}`]]) {
    const r = await pedir(S.puerto, '/api/nuevo/' + n, { method: 'POST', headers: { origin: o, 'sec-fetch-site': 'same-origin' } });
    assert.equal(r.status, 200, o);
    assert.ok(fs.existsSync(path.join(S.datos, 'proyectos', n, 'plan.json')));
  }
});

test('POST sin Origin (la terminal, la skill de instalar) funciona', async () => {
  const r = await pedir(S.puerto, '/api/nuevo/terminal', { method: 'POST' });
  assert.equal(r.status, 200);
  assert.ok(fs.existsSync(path.join(S.datos, 'proyectos', 'terminal', 'plan.json')));
});

// ---------- /api/claude ----------
test('/api/claude rechaza un programa que no es claude y no toca claude.txt', async () => {
  const f = path.join(S.datos, 'claude.txt'), antes = leerTxt(f);
  const dirClaude = path.join(S.raiz, 'claude'); fs.mkdirSync(dirClaude, { recursive: true });
  for (const ruta of ['/usr/bin/true', 'claude', './claude', dirClaude, path.join(S.raiz, 'no-existe', 'claude')]) {
    const r = await pedir(S.puerto, '/api/claude', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ruta }) });
    assert.equal(r.status, 400, ruta);
    assert.equal(leerTxt(f), antes, ruta);
  }
});

test('/api/claude acepta una ruta absoluta a un archivo llamado claude', { skip: process.platform === 'win32' }, async () => {
  // un "claude" de mentira que solo contesta LISTO: nunca se llama al Claude de verdad
  const bin = path.join(S.raiz, 'bin'), falso = path.join(bin, 'claude');
  fs.mkdirSync(bin, { recursive: true });
  fs.writeFileSync(falso, '#!/bin/sh\ncat >/dev/null\necho LISTO\n'); fs.chmodSync(falso, 0o755);
  const r = await pedir(S.puerto, '/api/claude', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ruta: falso }) });
  assert.equal(r.status, 200);
  const j = JSON.parse(r.texto);
  assert.equal(j.ruta, falso);
  assert.equal(j.responde, true);
  assert.equal(leerTxt(path.join(S.datos, 'claude.txt')), falso);
});

test('/api/claude acepta el claude del instalador nativo (.../claude/versions/<versión>)', { skip: process.platform === 'win32' }, async () => {
  const dir = path.join(S.raiz, 'share', 'claude', 'versions'), falso = path.join(dir, '9.9.9');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(falso, '#!/bin/sh\ncat >/dev/null\necho LISTO\n'); fs.chmodSync(falso, 0o755);
  const r = await pedir(S.puerto, '/api/claude', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ruta: falso }) });
  assert.equal(r.status, 200);
  assert.equal(JSON.parse(r.texto).ruta, falso);
});

test('un claude.txt que apunta a otro programa se ignora al arrancar', async () => {
  const T = await arrancar({ antes: ({ datos }) => fs.writeFileSync(path.join(datos, 'claude.txt'), '/usr/bin/true') });
  try {
    const r = await pedir(T.puerto, '/api/claude');
    assert.equal(r.status, 200);
    assert.notEqual(JSON.parse(r.texto).ruta, '/usr/bin/true');
  } finally { await T.parar(); fs.rmSync(T.raiz, { recursive: true, force: true }); }
});

// ---------- archivos estaticos ----------
test('no sirve archivos de una carpeta hermana con el mismo prefijo', async () => {
  const hermana = S.datos + 'X'; fs.mkdirSync(hermana, { recursive: true });
  fs.writeFileSync(path.join(hermana, 'secreto.txt'), 'secreto');
  for (const ruta of ['/proyectos/..%2F..%2FdatosX%2Fsecreto.txt', '/canciones/..%2F..%2FdatosX%2Fsecreto.txt', '/proyectos/..%2F..%2Fdatos%2F..%2FdatosX%2Fsecreto.txt']) {
    const r = await pedir(S.puerto, ruta);
    assert.equal(r.status, 404, ruta);
    assert.ok(!r.texto.includes('secreto'), ruta);
  }
});

test('la interfaz solo sirve editor/app, no el resto del programa', async () => {
  for (const ruta of ['/..%2Fservidor.mjs', '/..%2Ftools%2Fingest.py', '/..%2Frequirements.txt', '/..%2F..%2F.claude-plugin%2Fplugin.json']) {
    const r = await pedir(S.puerto, ruta);
    assert.equal(r.status, 404, ruta);
  }
  for (const ruta of ['/', '/index.html', '/app.js', '/motor.js', '/feroz.css']) assert.equal((await pedir(S.puerto, ruta)).status, 200, ruta);
});

test('cada ruta de datos solo sirve su carpeta', async () => {
  fs.writeFileSync(path.join(S.datos, 'claude.txt.prueba'), 'no');
  for (const ruta of ['/proyectos/..%2Fclaude.txt.prueba', '/canciones/..%2Fclaude.txt.prueba', '/fuentes/..%2Fclaude.txt.prueba', '/banco/..%2Fclaude.txt.prueba']) {
    const r = await pedir(S.puerto, ruta);
    assert.equal(r.status, 404, ruta);
  }
});

test('sigue sirviendo los archivos de dentro de la carpeta y la interfaz', async () => {
  fs.mkdirSync(path.join(S.datos, 'proyectos', 'visible'), { recursive: true });
  fs.writeFileSync(path.join(S.datos, 'proyectos', 'visible', 'nota.txt'), 'hola');
  assert.equal((await pedir(S.puerto, '/proyectos/visible/nota.txt')).texto, 'hola');
  const r = await pedir(S.puerto, '/');
  assert.equal(r.status, 200);
  assert.match(r.texto, /<html/i);
  assert.equal((await pedir(S.puerto, '/app.js')).status, 200);
});

// ---------- Pinterest ----------
test('Pinterest está apagado por defecto: /api/pinterest contesta vacío sin buscar', async () => {
  const r = await pedir(S.puerto, '/api/pinterest/propio1', { method: 'POST' });
  assert.equal(r.status, 200);
  const j = JSON.parse(r.texto);
  assert.deepEqual([j.imagenes, j.busquedas, j.ya, j.apagado], [0, [], 1, 1]);
  assert.equal(fs.existsSync(path.join(S.datos, 'proyectos', 'propio1', 'pinterest')), false);
});
