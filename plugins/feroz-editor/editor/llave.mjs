// La llave de Feroz: la que cada persona crea en el laboratorio, en Mi cuenta › Conectar con Claude Code.
// El editor solo abre con una llave activa: si la persona deja de pagar o la llave se borra, el laboratorio deja de
// aceptarla y el editor se cierra. El laboratorio entrega además la clase Psicología del Hook, que no vive en este repo.
//
// Se guarda donde la guarda la skill feroz-laboratorio (su feroz.sh), así quien ya conectó una no la vuelve a pegar:
// el llavero de macOS, DPAPI en Windows (%APPDATA%\feroz\key.txt), secret-tool en Linux, o ~/.config/feroz/key (600).
// La llave nunca va como argumento de un programa ni se imprime: entra y sale por stdin/stdout.
//
// Uso desde la terminal (la skill feroz-editor-instalar):
//   node llave.mjs login [--url https://…]   la lee por stdin (o la pide), la comprueba y la guarda
//   node llave.mjs estado                    dice si hay llave y si el laboratorio la acepta
//   node llave.mjs clase                     imprime la clase del hook (para la skill feroz-hook)
//   node llave.mjs logout                    la borra de este computador
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const LAB = 'https://lab.ferozcontentlab.com';
const SERVICIO = 'feroz-content-lab';
const CONFIG = process.env.FEROZ_CONFIG_DIR || path.join(os.homedir(), '.config', 'feroz');
const LLAVE = /^feroz_[\w-]{20,100}$/;
const PS_GUARDA = '$k = [Console]::In.ReadToEnd().Trim(); $d = Join-Path $env:APPDATA "feroz"; New-Item -ItemType Directory -Force -Path $d | Out-Null; ConvertTo-SecureString -String $k -AsPlainText -Force | ConvertFrom-SecureString | Set-Content -Path (Join-Path $d "key.txt")';
const PS_LEE = '$p = Join-Path $env:APPDATA "feroz\\key.txt"; if (Test-Path $p) { [Net.NetworkCredential]::new("", (Get-Content $p | ConvertTo-SecureString)).Password }';
const PS_BORRA = '$p = Join-Path $env:APPDATA "feroz\\key.txt"; if (Test-Path $p) { Remove-Item $p }';

// Solo https, salvo el laboratorio de desarrollo en este mismo computador.
export function urlValida(u) {
  try {
    const x = new URL(String(u).trim());
    if (x.username || x.password || x.search || x.hash) return '';
    if (x.protocol === 'https:' || (x.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(x.hostname))) return x.origin;
  } catch { /* no es una dirección */ }
  return '';
}
// FEROZ_URL manda (desarrollo); si no, la que guardó feroz.sh o el editor; si no, el laboratorio.
export const urlLab = () => urlValida(process.env.FEROZ_URL || '') || urlValida(leerArchivo(path.join(CONFIG, 'url'))) || LAB;
export const limpiar = (k) => String(k || '').replace(/[\s"'`]/g, '');
export const pareceLlave = (k) => LLAVE.test(k);

function leerArchivo(f) { try { return fs.readFileSync(f, 'utf8').trim(); } catch { return ''; } }
const correr = (cmd, args, input) => spawnSync(cmd, args, { input, encoding: 'utf8', windowsHide: true, timeout: 20000 });
function almacen() {
  const k = process.env.FEROZ_KEY_STORE || 'auto';
  if (k !== 'auto') return k;
  if (process.platform === 'darwin') return 'keychain';
  if (process.platform === 'win32') return 'dpapi';
  return correr('sh', ['-c', 'command -v secret-tool']).status === 0 ? 'secret-tool' : 'file';
}
function guardarArchivo(llave) {
  fs.mkdirSync(CONFIG, { recursive: true });
  fs.writeFileSync(path.join(CONFIG, 'key'), llave, { mode: 0o600 });
  fs.chmodSync(path.join(CONFIG, 'key'), 0o600);
}

export function leerLlave(url = urlLab()) {
  let k = '';
  switch (almacen()) {
    case 'keychain': k = correr('security', ['find-generic-password', '-s', SERVICIO, '-a', url, '-w']).stdout || ''; break;
    case 'dpapi': k = correr('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', PS_LEE]).stdout || ''; break;
    case 'secret-tool': k = correr('secret-tool', ['lookup', 'service', SERVICIO, 'url', url]).stdout || leerArchivo(path.join(CONFIG, 'key')); break;
    default: k = leerArchivo(path.join(CONFIG, 'key'));
  }
  k = limpiar(k);
  return pareceLlave(k) ? k : '';
}

export function guardarLlave(url, llave) {
  if (!pareceLlave(llave) || !urlValida(url)) throw new Error('llave o dirección no válidas');
  let ok = true;
  switch (almacen()) {
    // security -i lee la orden por stdin: la llave no aparece en la lista de procesos. Llave y url ya están validadas,
    // así que no traen comillas que rompan la orden.
    case 'keychain': ok = correr('security', ['-i'], `add-generic-password -U -s "${SERVICIO}" -a "${url}" -w "${llave}"\n`).status === 0; break;
    case 'dpapi': ok = correr('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', PS_GUARDA], llave).status === 0; break;
    case 'secret-tool': if (correr('secret-tool', ['store', '--label', 'Feroz Content Lab', 'service', SERVICIO, 'url', url], llave).status !== 0) guardarArchivo(llave); break;
    default: guardarArchivo(llave);
  }
  if (!ok) throw new Error('no se pudo guardar la llave en el llavero de este computador');
  fs.mkdirSync(CONFIG, { recursive: true });
  fs.writeFileSync(path.join(CONFIG, 'url'), url + '\n');
}

export function borrarLlave(url = urlLab()) {
  switch (almacen()) {
    case 'keychain': correr('security', ['delete-generic-password', '-s', SERVICIO, '-a', url]); break;
    case 'dpapi': correr('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', PS_BORRA]); break;
    case 'secret-tool': correr('secret-tool', ['clear', 'service', SERVICIO, 'url', url]); fs.rmSync(path.join(CONFIG, 'key'), { force: true }); break;
    default: fs.rmSync(path.join(CONFIG, 'key'), { force: true });
  }
}

// Le pregunta al laboratorio si la llave sirve. Devuelve { ok, email, conocimiento } o { ok: false, motivo, mensaje }.
export async function comprobar(llave, url = urlLab()) {
  if (!llave) return { ok: false, motivo: 'sin_llave', mensaje: 'Conecta tu cuenta de Feroz para usar el editor.' };
  let r;
  try {
    r = await fetch(url + '/api/claude/editor', { headers: { authorization: `Bearer ${llave}`, 'x-feroz-client': '1' }, signal: AbortSignal.timeout(15000), redirect: 'error' });
  } catch {
    return { ok: false, motivo: 'sin_conexion', mensaje: 'No pudimos conectar con Feroz. Revisa tu internet y vuelve a intentarlo.' };
  }
  const cuerpo = await r.json().catch(() => null);
  if (r.ok && cuerpo?.email) return { ok: true, email: cuerpo.email, conocimiento: cuerpo.conocimiento || {} };
  if (r.status === 401) return { ok: false, motivo: 'llave_invalida', mensaje: 'Esa llave ya no sirve: se borró o no es de Feroz. Crea otra en el laboratorio, en Mi cuenta › Conectar con Claude Code.' };
  if (r.status === 403 && cuerpo?.code === 'suspended') return { ok: false, motivo: 'suspendida', mensaje: cuerpo.reason === 'payments' ? 'Tu acceso a Feroz está pausado porque falta un pago. Cuando se renueve, el editor vuelve a abrir solo.' : 'Tu cuenta de Feroz está pausada. Escríbele a tu mentor.' };
  if (r.status === 429) return { ok: false, motivo: 'sin_conexion', mensaje: 'Feroz recibió muchas consultas seguidas. Espera un minuto y vuelve a intentarlo.' };
  if (!cuerpo) return { ok: false, motivo: 'sin_conexion', mensaje: 'La respuesta no vino de Feroz. Revisa tu internet y vuelve a intentarlo.' };
  return { ok: false, motivo: 'sin_conexion', mensaje: 'Feroz no respondió bien. Vuelve a intentarlo en un rato.' };
}

// La clase del hook tal como la usa el editor: las dos partes, una detrás de otra.
export const clase = (conocimiento = {}) => [conocimiento['psicologia-del-hook'], conocimiento['formato-hook-texto']].filter(Boolean).join('\n\n');

// ---------- desde la terminal ----------
async function leerEntrada() {
  if (process.stdin.isTTY) {
    process.stderr.write('Pega tu llave de Feroz y pulsa Enter: ');
    const rl = (await import('node:readline')).createInterface({ input: process.stdin });
    return new Promise((ok) => rl.once('line', (l) => { rl.close(); ok(l); }));
  }
  let t = ''; for await (const c of process.stdin) t += c; return t;
}

async function principal([orden, ...resto]) {
  const fallo = (m, cod = 1) => { process.stderr.write(m + '\n'); process.exit(cod); };
  if (orden === 'login') {
    const i = resto.indexOf('--url'), dada = i >= 0 ? resto[i + 1] : (resto.find((x) => x.startsWith('--url=')) || '').slice(6);
    const url = dada ? urlValida(dada) : urlLab();
    if (!url) fallo('Esa dirección no es la del laboratorio de Feroz.');
    const llave = limpiar(await leerEntrada());
    if (!llave) fallo('No llegó ninguna llave. Cópiala del laboratorio, en Mi cuenta › Conectar con Claude Code.');
    if (!pareceLlave(llave)) fallo('Eso no parece una llave de Feroz: debe empezar por feroz_. Cópiala del laboratorio, en Mi cuenta › Conectar con Claude Code.');
    const r = await comprobar(llave, url);
    if (!r.ok) fallo(r.mensaje, r.motivo === 'sin_conexion' ? 4 : 1);
    guardarLlave(url, llave);
    return console.log(`Conectado como ${r.email}.`);
  }
  if (orden === 'estado' || orden === 'clase') {
    const r = await comprobar(leerLlave());
    if (!r.ok) fallo(r.mensaje, r.motivo === 'sin_llave' ? 3 : r.motivo === 'sin_conexion' ? 4 : 1);
    if (orden === 'estado') return console.log(`Conectado como ${r.email}.`);
    const c = clase(r.conocimiento);
    if (!c) fallo('Feroz no entregó la clase del hook. Avísale a tu mentor.');
    return process.stdout.write(c + '\n');
  }
  if (orden === 'logout') { borrarLlave(); return console.log('Llave borrada de este computador.'); }
  fallo('Uso: node llave.mjs login [--url https://…] | estado | clase | logout');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await principal(process.argv.slice(2));
