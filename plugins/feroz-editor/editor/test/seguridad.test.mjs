// Pruebas de seguridad del servidor local. Sin dependencias: node --test
// Cada grupo arranca servidor.mjs en un puerto libre, con una carpeta de datos temporal
// y sin ningun Claude a mano (FEROZ_CLAUDE=/no/existe, HOME temporal y sin terminal), asi nunca se llama a Claude de verdad.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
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

// Un laboratorio de mentira: /api/claude/editor acepta la llave BUENA, dice «suspendida» a la PAUSADA y 401 a lo demás.
export const BUENA = 'feroz_' + 'b'.repeat(43), PAUSADA = 'feroz_' + 'p'.repeat(43);
export async function laboratorio() {
  const pedidos = [];
  const s = http.createServer((req, res) => {
    const llave = String(req.headers.authorization || '').replace(/^Bearer /, '');
    pedidos.push({ ruta: req.url, llave, cliente: req.headers['x-feroz-client'] });
    const r = (cod, o) => { res.writeHead(cod, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
    if (req.url !== '/api/claude/editor') return r(404, { code: 'not_found' });
    if (llave === BUENA) return r(200, { email: 'ana@x.com', alias: null, conocimiento: { 'psicologia-del-hook': '# Clase', 'formato-hook-texto': '# Formato' } });
    if (llave === PAUSADA) return r(403, { code: 'suspended', reason: 'payments' });
    return r(401, { code: 'invalid_key' });
  });
  await new Promise((ok) => s.listen(0, '127.0.0.1', ok));
  return { url: `http://127.0.0.1:${s.address().port}`, pedidos, cerrar: () => new Promise((ok) => s.close(ok)) };
}

// arranca el servidor; antes() deja la carpeta de datos lista (por ejemplo con un claude.txt).
// Por defecto con un laboratorio de mentira y la llave BUENA guardada; llave: null arranca sin llave.
async function arrancar({ antes, entorno = {}, llave = BUENA, lab } = {}) {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'feroz-seguridad-'));
  const datos = path.join(raiz, 'datos'), casa = path.join(raiz, 'casa'), config = path.join(casa, '.config', 'feroz');
  fs.mkdirSync(datos); fs.mkdirSync(config, { recursive: true });
  if (llave) fs.writeFileSync(path.join(config, 'key'), llave);
  antes?.({ raiz, datos });
  const propio = lab ? null : await laboratorio();
  lab ??= propio;
  const puerto = await puertoLibre();
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^CLAUDE_?CODE|^FEROZ_/.test(k)));
  Object.assign(env, { PORT: String(puerto), FEROZ_DATOS: datos, FEROZ_CLAUDE: '/no/existe', HOME: casa, USERPROFILE: casa, SHELL: '/usr/bin/false',
    FEROZ_URL: lab.url, FEROZ_KEY_STORE: 'file', FEROZ_CONFIG_DIR: config, ...entorno });
  const hijo = spawn(process.execPath, [SERVIDOR], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  await new Promise((ok, mal) => {
    const t = setTimeout(() => mal(new Error('el servidor no arrancó:\n' + log)), 15000);
    hijo.stdout.on('data', (c) => { log += c; if (log.includes('Feroz Editor en')) { clearTimeout(t); ok(); } });
    hijo.stderr.on('data', (c) => (log += c));
    hijo.on('exit', (cod) => { clearTimeout(t); mal(new Error(`el servidor salió (${cod}):\n${log}`)); });
  });
  const parar = async () => { await new Promise((ok) => { hijo.removeAllListeners('exit'); hijo.on('exit', () => ok()); hijo.kill(); }); await propio?.cerrar(); };
  return { puerto, raiz, datos, config, lab, parar };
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

// ---------- la llave de Feroz ----------
const usar = async (opciones, fn) => { const T = await arrancar(opciones); try { await fn(T); } finally { await T.parar(); fs.rmSync(T.raiz, { recursive: true, force: true }); } };
const llaveGuardada = (T) => leerTxt(path.join(T.config, 'key'));
const json = (r) => JSON.parse(r.texto);

test('con la llave activa el editor atiende y pregunta al laboratorio con la cabecera de Feroz', async () => {
  await usar({}, async (T) => {
    assert.equal((await pedir(T.puerto, '/api/proyectos')).status, 200);
    const a = json(await pedir(T.puerto, '/api/acceso'));
    assert.equal(a.ok, true); assert.equal(a.email, 'ana@x.com');
    assert.equal(T.lab.pedidos[0].cliente, '1');
    assert.ok(!JSON.stringify(a).includes(BUENA), 'nunca devuelve la llave');
  });
});

test('sin llave no atiende nada salvo /api/acceso y /api/llave, pero la interfaz carga', async () => {
  await usar({ llave: null }, async (T) => {
    for (const ruta of ['/api/proyectos', '/api/banco', '/api/canciones']) {
      const r = await pedir(T.puerto, ruta);
      assert.equal(r.status, 403, ruta); assert.equal(json(r).acceso.motivo, 'sin_llave');
    }
    assert.equal(json(await pedir(T.puerto, '/api/acceso')).ok, false);
    assert.equal((await pedir(T.puerto, '/')).status, 200);
  });
});

test('/api/llave rechaza lo que no es una llave y la que el laboratorio no acepta, y no guarda nada', async () => {
  await usar({ llave: null }, async (T) => {
    const post = (llave) => pedir(T.puerto, '/api/llave', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ llave }) });
    assert.equal((await post('hola')).status, 400);
    assert.equal((await post('feroz_' + 'x'.repeat(43))).status, 400);
    assert.equal(llaveGuardada(T), null);
    assert.equal((await pedir(T.puerto, '/api/proyectos')).status, 403);
  });
});

test('/api/llave con una llave buena la guarda y abre el editor', async () => {
  await usar({ llave: null }, async (T) => {
    const r = await pedir(T.puerto, '/api/llave', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ llave: ` ${BUENA}\n` }) });
    assert.equal(r.status, 200); assert.equal(json(r).ok, true);
    assert.equal(llaveGuardada(T), BUENA);
    assert.equal(fs.statSync(path.join(T.config, 'key')).mode & 0o777, 0o600);
    assert.equal(leerTxt(path.join(T.config, 'url')).trim(), T.lab.url);
    assert.equal((await pedir(T.puerto, '/api/proyectos')).status, 200);
  });
});

test('/api/llave desde otra web responde 403 y no guarda nada', async () => {
  await usar({ llave: null }, async (T) => {
    const r = await pedir(T.puerto, '/api/llave', { method: 'POST', headers: { 'content-type': 'text/plain', origin: 'https://pagina-maliciosa.example' }, body: JSON.stringify({ llave: BUENA }) });
    assert.equal(r.status, 403); assert.equal(llaveGuardada(T), null);
  });
});

test('una cuenta pausada por pagos no abre el editor y lo dice en simple', async () => {
  await usar({ llave: PAUSADA }, async (T) => {
    const r = await pedir(T.puerto, '/api/proyectos');
    assert.equal(r.status, 403);
    assert.equal(json(r).acceso.motivo, 'suspendida'); assert.match(json(r).error, /pago/);
  });
});

test('sin conexión abre si la última comprobación buena fue hace menos de 3 días, y no si fue antes', async () => {
  const caido = { url: 'http://127.0.0.1:9', pedidos: [] }; // nadie escucha en el puerto 9
  const hace = (horas) => ({ antes: ({ datos }) => fs.writeFileSync(path.join(datos, 'acceso.json'), JSON.stringify({ email: 'ana@x.com', ultima: Date.now() - horas * 3600e3 })) });
  await usar({ lab: caido, ...hace(10) }, async (T) => {
    assert.equal((await pedir(T.puerto, '/api/proyectos')).status, 200);
    assert.equal(json(await pedir(T.puerto, '/api/acceso')).sinConexion, true);
  });
  await usar({ lab: caido, ...hace(80) }, async (T) => {
    const r = await pedir(T.puerto, '/api/proyectos');
    assert.equal(r.status, 403); assert.equal(json(r).acceso.motivo, 'sin_conexion');
  });
});

test('la clase del hook no está en el plugin: solo llega del laboratorio', () => {
  const plugin = path.join(path.dirname(SERVIDOR), '..');
  assert.equal(fs.existsSync(path.join(plugin, 'conocimiento')), false);
});

// ---------- si falta preparar el computador ----------
const hayFfmpeg = (() => { try { return spawnSync('ffmpeg', ['-version']).status === 0; } catch { return false; } })();
test('sin las piezas de transcripción, el error dice en simple que corra /feroz-editor-instalar', { skip: !hayFfmpeg || process.platform === 'win32' }, async () => {
  // un Python como el del sistema: sin faster_whisper
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'feroz-py-')), py = path.join(tmp, 'python');
  fs.writeFileSync(py, '#!/bin/sh\necho "Traceback (most recent call last):" >&2\necho "ModuleNotFoundError: No module named \'faster_whisper\'" >&2\nexit 1\n', { mode: 0o755 });
  const video = path.join(tmp, 'toma.mp4');
  spawnSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=c=black:s=320x568:d=1', '-f', 'lavfi', '-i', 'sine=d=1', '-shortest', video]);
  try {
    await usar({ entorno: { FEROZ_PYTHON: py } }, async (T) => {
      const r = await pedir(T.puerto, '/api/subir/reel1?formato=basico&nombre=toma.mp4', { method: 'PUT', headers: { 'content-type': 'video/mp4' }, body: fs.readFileSync(video) });
      let e = {};
      if (r.status === 400) e = { fase: 'error', ...json(r) }; // sin ffprobe en el computador se avisa desde la subida
      else assert.equal(r.status, 200, r.texto);
      for (let i = 0; i < 50 && e.fase !== 'error'; i++) { await new Promise((ok) => setTimeout(ok, 100)); e = json(await pedir(T.puerto, '/api/estado/reel1')); }
      assert.equal(e.fase, 'error');
      assert.match(e.error, /\/feroz-editor-instalar/);
      assert.doesNotMatch(e.error, /Traceback|ModuleNotFoundError/);
    });
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

// ---------- /api/cerrar ----------
test('/api/cerrar: una pagina ajena no puede cerrar el editor', async () => {
  const r = await pedir(S.puerto, '/api/cerrar', { method: 'POST', headers: { origin: 'https://pagina-maliciosa.example', 'sec-fetch-site': 'cross-site' } });
  assert.equal(r.status, 403);
  assert.equal((await pedir(S.puerto, '/api/acceso')).status, 200);
});
