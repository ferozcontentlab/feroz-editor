// Sigue los pasos 2 a 5 de la skill feroz-editor-instalar en un computador ajeno y mide cada uno.
// Uso: node prueba.mjs <carpeta del plugin> <video>     No usa claves ni datos de nadie.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const [plugin, video] = process.argv.slice(2).map((p) => path.resolve(p));
const win = process.platform === 'win32';
const DATOS = process.env.PRUEBA_DATOS || path.join(os.homedir(), 'FerozEditor');
const py = win ? path.join(DATOS, '.venv', 'Scripts', 'python.exe') : path.join(DATOS, '.venv', 'bin', 'python');
const filas = [];
let fallos = 0;

function anotar(nombre, ok, seg, detalle = '') {
  if (!ok) fallos++;
  filas.push([ok ? 'bien' : 'FALLÓ', nombre, seg.toFixed(0) + ' s', detalle.replace(/[|\r\n]+/g, ' ').slice(-300)]);
  console.log(`\n### ${ok ? 'BIEN' : 'FALLÓ'} · ${nombre} · ${seg.toFixed(1)} s ${detalle}`);
}
function paso(nombre, cmd, args, { env = {}, min = 12, lee } = {}) {
  console.log(`\n>>> ${nombre}\n$ ${cmd} ${args.join(' ')}`);
  const t = Date.now();
  const r = spawnSync(cmd, args, { encoding: 'utf8', env: { ...process.env, PYTHONIOENCODING: 'utf-8', ...env }, timeout: min * 60000, maxBuffer: 1 << 28 });
  const sal = (r.stdout || '') + (r.stderr || '') + (r.error ? String(r.error) : '');
  console.log(sal.slice(-6000));
  const ok = r.status === 0;
  anotar(nombre, ok, (Date.now() - t) / 1000, ok ? (lee ? lee(sal) : '') : sal.trim().slice(-300));
  return ok;
}
const ultima = (s) => s.trim().split(/\r?\n/).pop();

function preparar(titulo, datos) {
  const env = { FEROZ_DATOS: datos }, ingest = path.join(plugin, 'editor', 'tools', 'ingest.py');
  fs.mkdirSync(path.join(datos, 'proyectos', 'prueba'), { recursive: true });
  if (!paso(`${titulo}: transcribir`, py, ['-u', ingest, 'build', video, 'prueba', '--dur', '0', '--sin-corte'], { env })) return;
  if (!paso(`${titulo}: cortar`, py, ['-u', ingest, 'recortar', 'prueba'], { env })) return;
  const d = path.join(datos, 'proyectos', 'prueba');
  const faltan = ['src.mp4', 'sbs.mp4', 'words.json', 'meta.json'].filter((f) => !fs.existsSync(path.join(d, f)));
  let texto = '';
  try { texto = JSON.parse(fs.readFileSync(path.join(d, 'words.json'), 'utf8')).palabras.map((p) => p.w).join(' '); } catch { /* se ve abajo */ }
  anotar(`${titulo}: archivos y texto`, !faltan.length && texto.length > 20, 0, faltan.length ? 'faltan ' + faltan.join(', ') : texto);
}

console.log(`${os.type()} ${os.release()} ${os.arch()} · ${os.cpus()[0]?.model} · ${os.cpus().length} núcleos · Node ${process.version}`);
fs.mkdirSync(DATOS, { recursive: true });
paso('FFmpeg responde', 'ffmpeg', ['-version'], { lee: (s) => s.split('\n')[0].slice(0, 60) });
let listo = fs.existsSync(py);
if (!listo) {
  listo = (win ? paso('Entorno de Python', 'py', ['-3.12', '-m', 'venv', path.join(DATOS, '.venv')]) : paso('Entorno de Python', 'python3.12', ['-m', 'venv', path.join(DATOS, '.venv')]))
    && paso('Piezas de Python', py, ['-m', 'pip', 'install', '-r', path.join(plugin, 'editor', 'requirements.txt')], { lee: ultima });
}
if (listo) paso('Las piezas abren', py, ['-c', 'import faster_whisper, mediapipe, cv2, numpy; print("mediapipe", mediapipe.__version__, "numpy", numpy.__version__, "opencv", cv2.__version__)'], { lee: ultima });

// El editor abre y, sin clave, pide conectar la cuenta.
{
  const t = Date.now(), PORT = '4399';
  const s = spawn(process.execPath, [path.join(plugin, 'editor', 'servidor.mjs')], { env: { ...process.env, FEROZ_DATOS: DATOS, PORT } });
  let log = ''; s.stdout.on('data', (c) => (log += c)); s.stderr.on('data', (c) => (log += c));
  let pagina = 0, acceso = null;
  for (let i = 0; i < 40 && !acceso; i++) {
    await new Promise((ok) => setTimeout(ok, 500));
    try { pagina = (await fetch(`http://localhost:${PORT}/`)).status; acceso = await (await fetch(`http://localhost:${PORT}/api/acceso`)).json(); } catch { /* todavía no */ }
  }
  s.kill();
  anotar('El editor abre y pide la clave', pagina === 200 && !!acceso && (acceso.ok === true || acceso.motivo === 'sin_llave'), (Date.now() - t) / 1000, acceso ? `página ${pagina}, ${acceso.ok ? 'conectado' : acceso.motivo}` : log.slice(-300));
}
if (listo) {
  preparar('Video', DATOS);
  preparar('Video en carpeta con espacio, tilde y ñ', path.join(os.tmpdir(), 'José Peña', 'FerozEditor'));
}

const md = `## ${process.env.EQUIPO || os.type()}: ${fallos ? fallos + ' paso(s) fallaron' : 'todo bien'}\n\n| | Paso | Tardó | Detalle |\n|---|---|---|---|\n${filas.map((f) => `| ${f.join(' | ')} |`).join('\n')}\n`;
console.log('\n' + md);
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md);
process.exit(fallos ? 1 : 0);
