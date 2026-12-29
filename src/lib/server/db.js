import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { building } from '$app/environment';

const DATA_DIR = process.env.DATA_DIR || path.resolve('data');
const SEED_DIR = process.env.SEED_DIR || path.resolve('seed');
fs.mkdirSync(DATA_DIR, { recursive: true });

export const DB_PATH = path.join(DATA_DIR, 'separados.db');
export const BACKUP_DIR = path.join(DATA_DIR, 'respaldos');

/** @type {import('better-sqlite3').Database} */
// Durante `npm run build` no se toca la base real.
export const db = new Database(building ? ':memory:' : DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('synchronous = NORMAL');
db.pragma('foreign_keys = ON');
db.pragma('busy_timeout = 5000');

db.exec(`
CREATE TABLE IF NOT EXISTS usuarios (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  usuario TEXT NOT NULL UNIQUE COLLATE NOCASE,
  nombre TEXT NOT NULL,
  rol TEXT NOT NULL CHECK (rol IN ('admin','asesor','separador')),
  pass_hash TEXT NOT NULL,
  activo INTEGER NOT NULL DEFAULT 1,
  creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS sesiones (
  token TEXT PRIMARY KEY,
  usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS clientes (
  cedula TEXT PRIMARY KEY,
  nombre TEXT NOT NULL,
  telefono TEXT DEFAULT '',
  email TEXT DEFAULT '',
  pais TEXT DEFAULT 'Colombia',
  departamento TEXT DEFAULT '',
  ciudad TEXT DEFAULT '',
  direccion TEXT DEFAULT '',
  sexo TEXT DEFAULT '',
  edad INTEGER,
  creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS catalogo (
  ref TEXT PRIMARY KEY COLLATE NOCASE,
  tipo_prenda TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS inventario (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ref TEXT NOT NULL COLLATE NOCASE,
  tipo_prenda TEXT NOT NULL DEFAULT '',
  color TEXT NOT NULL COLLATE NOCASE,
  cantidad INTEGER NOT NULL DEFAULT 0 CHECK (cantidad >= 0),
  precio_detal REAL NOT NULL DEFAULT 0,
  precio_mayor REAL NOT NULL DEFAULT 0,
  creado TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (ref, color)
);
CREATE TABLE IF NOT EXISTS pedidos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  cliente_cedula TEXT REFERENCES clientes(cedula) ON UPDATE CASCADE,
  total REAL NOT NULL DEFAULT 0,
  linea TEXT DEFAULT '',
  envio TEXT DEFAULT '',
  medio_conocimiento TEXT DEFAULT '',
  fecha_pedido TEXT NOT NULL DEFAULT (datetime('now')),
  fecha_limite TEXT,
  estado TEXT NOT NULL DEFAULT 'abierto' CHECK (estado IN ('abierto','cerrado','eliminado')),
  observaciones TEXT DEFAULT '',
  separado_check INTEGER NOT NULL DEFAULT 0,
  desarmado INTEGER NOT NULL DEFAULT 0,
  importado INTEGER NOT NULL DEFAULT 0,
  creado_por INTEGER REFERENCES usuarios(id),
  creado_por_nombre TEXT DEFAULT '',
  actualizado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_pedidos_estado ON pedidos(estado);
CREATE INDEX IF NOT EXISTS idx_pedidos_cliente ON pedidos(cliente_cedula);
CREATE TABLE IF NOT EXISTS detalle_pedido (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  pedido_id INTEGER NOT NULL REFERENCES pedidos(id) ON DELETE CASCADE,
  ref TEXT NOT NULL COLLATE NOCASE,
  color TEXT NOT NULL COLLATE NOCASE,
  tipo_prenda TEXT DEFAULT '',
  cantidad INTEGER NOT NULL CHECK (cantidad > 0),
  precio_unitario REAL NOT NULL DEFAULT 0,
  subtotal REAL NOT NULL DEFAULT 0,
  tipo_precio TEXT DEFAULT '',
  separado INTEGER NOT NULL DEFAULT 0,
  separado_por TEXT DEFAULT '',
  creado TEXT NOT NULL DEFAULT (datetime('now')),
  creado_por_nombre TEXT DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_detalle_pedido ON detalle_pedido(pedido_id);
CREATE INDEX IF NOT EXISTS idx_detalle_ref ON detalle_pedido(ref);
CREATE TABLE IF NOT EXISTS solicitudes (
  clave TEXT PRIMARY KEY,
  pedido_id INTEGER NOT NULL,
  creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS actividad (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  fecha TEXT NOT NULL DEFAULT (datetime('now')),
  usuario TEXT NOT NULL DEFAULT '',
  tipo TEXT NOT NULL,
  mensaje TEXT NOT NULL,
  pedido_id INTEGER,
  ref TEXT,
  color TEXT,
  delta INTEGER
);
CREATE INDEX IF NOT EXISTS idx_actividad_fecha ON actividad(id DESC);
CREATE TABLE IF NOT EXISTS meta (clave TEXT PRIMARY KEY, valor TEXT);
`);

// ---------- contraseñas ----------
export function hashPassword(plain) {
	const salt = crypto.randomBytes(16).toString('hex');
	const hash = crypto.scryptSync(String(plain), salt, 32).toString('hex');
	return `${salt}:${hash}`;
}
export function verifyPassword(plain, stored) {
	const [salt, hash] = String(stored).split(':');
	if (!salt || !hash) return false;
	const test = crypto.scryptSync(String(plain), salt, 32);
	const real = Buffer.from(hash, 'hex');
	return real.length === test.length && crypto.timingSafeEqual(real, test);
}

// ---------- carga inicial ----------
const limpio = (s) => String(s ?? '').replace(/[\t\r\n]+/g, ' ').replace(/[{}]/g, '').trim();
const ref_ = (s) => limpio(s).toUpperCase();

function leerTabla(archivo, separador) {
	const ruta = path.join(SEED_DIR, archivo);
	if (!fs.existsSync(ruta)) return [];
	const texto = fs.readFileSync(ruta, 'utf8').replace(/^\uFEFF/, '');
	return texto
		.split(/\r?\n/)
		.slice(1)
		.filter((l) => l.trim() !== '')
		.map((l) => separador(l));
}

function csvLinea(linea) {
	const out = [];
	let cur = '';
	let q = false;
	for (let i = 0; i < linea.length; i++) {
		const c = linea[i];
		if (q) {
			if (c === '"' && linea[i + 1] === '"') {
				cur += '"';
				i++;
			} else if (c === '"') q = false;
			else cur += c;
		} else if (c === '"') q = true;
		else if (c === ',') {
			out.push(cur);
			cur = '';
		} else cur += c;
	}
	out.push(cur);
	return out;
}

function sembrar() {
	const ya = db.prepare("SELECT valor FROM meta WHERE clave = 'sembrado'").get();
	if (ya) return;

	const tx = db.transaction(() => {
		// 1) Catálogo de referencias (inventario unificado)
		const insCat = db.prepare(
			'INSERT INTO catalogo (ref, tipo_prenda) VALUES (?, ?) ON CONFLICT(ref) DO NOTHING'
		);
		for (const f of leerTabla('inventario_unificado.csv', csvLinea)) {
			const r = ref_(f[0]);
			if (r) insCat.run(r, limpio(f[1]).toUpperCase());
		}

		// 2) Inventario disponible
		const insInv = db.prepare(
			`INSERT INTO inventario (ref, tipo_prenda, color, cantidad, precio_detal, precio_mayor, creado)
			 VALUES (?, ?, ?, ?, ?, ?, ?)
			 ON CONFLICT(ref, color) DO UPDATE SET cantidad = cantidad + excluded.cantidad`
		);
		let unidades = 0;
		for (const linea of leerTabla('inventario_disponible.tsv', (l) => l.split('\t'))) {
			// Una fila trae una tabulación dentro de la referencia: se descartan campos vacíos.
			const f = linea.length > 7 ? linea.filter((x) => x.trim() !== '') : linea;
			const r = ref_(f[0]);
			const color = limpio(f[2]).toUpperCase();
			const cant = parseInt(f[3], 10);
			if (!r || !color || !Number.isFinite(cant)) continue;
			insInv.run(
				r,
				limpio(f[1]).toUpperCase(),
				color,
				Math.max(0, cant),
				parseFloat(f[4]) || 0,
				parseFloat(f[5]) || 0,
				limpio(f[6]).slice(0, 19) || new Date().toISOString().slice(0, 19).replace('T', ' ')
			);
			insCat.run(r, limpio(f[1]).toUpperCase());
			unidades += Math.max(0, cant);
		}

		// 3) Separados vigentes -> pedidos abiertos con su ID original
		const insPed = db.prepare(
			`INSERT INTO pedidos (id, estado, importado, separado_check, observaciones, creado_por_nombre)
			 VALUES (?, 'abierto', 1, 1, 'Separado importado del sistema anterior. Cliente y valores por confirmar.', 'Importación')
			 ON CONFLICT(id) DO NOTHING`
		);
		const insDet = db.prepare(
			`INSERT INTO detalle_pedido (pedido_id, ref, color, tipo_prenda, cantidad, separado, separado_por, creado_por_nombre)
			 VALUES (?, ?, ?, ?, ?, 1, 'Importación', 'Importación')`
		);
		const tipoDe = db.prepare('SELECT tipo_prenda FROM catalogo WHERE ref = ?');
		let sep = 0;
		for (const f of leerTabla('separados.tsv', (l) => l.split('\t'))) {
			const id = parseInt(f[0], 10);
			const r = ref_(f[1]);
			const color = limpio(f[2]).toUpperCase();
			const cant = parseInt(f[3], 10);
			if (!Number.isFinite(id) || !r || !Number.isFinite(cant) || cant <= 0) continue;
			insPed.run(id);
			insDet.run(id, r, color || 'SIN COLOR', tipoDe.get(r)?.tipo_prenda ?? '', cant);
			insCat.run(r, '');
			sep += cant;
		}

		// 4) Usuarios iniciales
		const rutaUsuarios = path.join(SEED_DIR, 'usuarios.json');
		if (fs.existsSync(rutaUsuarios)) {
			const insU = db.prepare(
				'INSERT INTO usuarios (usuario, nombre, rol, pass_hash) VALUES (?, ?, ?, ?) ON CONFLICT(usuario) DO NOTHING'
			);
			for (const u of JSON.parse(fs.readFileSync(rutaUsuarios, 'utf8'))) {
				insU.run(u.usuario, u.nombre, u.rol, hashPassword(u.clave));
			}
		}

		db.prepare("INSERT INTO meta (clave, valor) VALUES ('sembrado', datetime('now'))").run();
		db.prepare('INSERT INTO actividad (usuario, tipo, mensaje) VALUES (?, ?, ?)').run(
			'Sistema',
			'sistema',
			`Carga inicial: ${unidades} unidades disponibles y ${sep} unidades separadas importadas.`
		);
	});
	tx();
}
if (!building) sembrar();

// ---------- respaldo automático diario ----------
export async function respaldar(etiqueta = '') {
	fs.mkdirSync(BACKUP_DIR, { recursive: true });
	const sello = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19);
	const destino = path.join(BACKUP_DIR, `separados-${sello}${etiqueta ? '-' + etiqueta : ''}.db`);
	await db.backup(destino);
	const viejos = fs
		.readdirSync(BACKUP_DIR)
		.filter((f) => f.endsWith('.db'))
		.sort()
		.reverse()
		.slice(14);
	for (const f of viejos) fs.rmSync(path.join(BACKUP_DIR, f), { force: true });
	return destino;
}

if (!building && !globalThis.__dg_respaldo) {
	globalThis.__dg_respaldo = setInterval(
		() => respaldar('auto').catch((e) => console.error('Respaldo automático falló:', e)),
		6 * 60 * 60 * 1000
	);
	globalThis.__dg_respaldo.unref?.();
}
