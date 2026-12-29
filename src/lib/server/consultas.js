import { db } from './db.js';

const ahora = () => new Date().toISOString();

export function resumen() {
	const n = ahora();
	const en48 = new Date(Date.now() + 48 * 3600 * 1000).toISOString();
	const hoy = new Date(Date.now() - 5 * 3600 * 1000).toISOString().slice(0, 10); // día en Colombia
	const inicioHoy = new Date(`${hoy}T00:00:00-05:00`).toISOString();
	const uno = (sql, ...p) => db.prepare(sql).get(...p);
	return {
		disponibles: uno('SELECT COALESCE(SUM(cantidad),0) n, COUNT(DISTINCT CASE WHEN cantidad>0 THEN ref END) refs FROM inventario'),
		separadas: uno(
			"SELECT COALESCE(SUM(d.cantidad),0) n FROM detalle_pedido d JOIN pedidos p ON p.id = d.pedido_id WHERE p.estado = 'abierto'"
		).n,
		abiertos: uno("SELECT COUNT(*) n FROM pedidos WHERE estado = 'abierto'").n,
		vencidos: uno("SELECT COUNT(*) n FROM pedidos WHERE estado = 'abierto' AND fecha_limite IS NOT NULL AND fecha_limite <= ?", n).n,
		porVencer: uno(
			"SELECT COUNT(*) n FROM pedidos WHERE estado = 'abierto' AND fecha_limite > ? AND fecha_limite <= ?",
			n,
			en48
		).n,
		porSeparar: uno(
			"SELECT COUNT(DISTINCT p.id) pedidos, COALESCE(SUM(d.cantidad),0) unidades FROM detalle_pedido d JOIN pedidos p ON p.id = d.pedido_id WHERE p.estado = 'abierto' AND d.separado = 0"
		),
		porDesarmar: uno("SELECT COUNT(*) n FROM pedidos WHERE estado = 'eliminado' AND desarmado = 0").n,
		hoy: uno(
			"SELECT COUNT(*) pedidos, COALESCE(SUM(total),0) valor FROM pedidos WHERE importado = 0 AND estado != 'eliminado' AND fecha_pedido >= ?",
			inicioHoy
		),
		unidadesHoy: uno(
			"SELECT COALESCE(SUM(d.cantidad),0) n FROM detalle_pedido d JOIN pedidos p ON p.id = d.pedido_id WHERE p.importado = 0 AND p.estado != 'eliminado' AND d.creado >= ?",
			inicioHoy
		).n,
		clientes: uno('SELECT COUNT(*) n FROM clientes').n
	};
}

export function actividadReciente(limite = 40) {
	return db.prepare('SELECT * FROM actividad ORDER BY id DESC LIMIT ?').all(limite);
}

export function porAsesorHoy() {
	const hoy = new Date(Date.now() - 5 * 3600 * 1000).toISOString().slice(0, 10);
	const inicioHoy = new Date(`${hoy}T00:00:00-05:00`).toISOString();
	return db
		.prepare(
			`SELECT d.creado_por_nombre nombre, COUNT(DISTINCT d.pedido_id) pedidos, SUM(d.cantidad) unidades, SUM(d.subtotal) valor
			 FROM detalle_pedido d JOIN pedidos p ON p.id = d.pedido_id
			 WHERE p.importado = 0 AND p.estado != 'eliminado' AND d.creado >= ?
			 GROUP BY d.creado_por_nombre ORDER BY valor DESC`
		)
		.all(inicioHoy);
}

export function inventarioDisponible() {
	return db.prepare('SELECT * FROM inventario ORDER BY cantidad DESC, ref, color').all();
}

export function inventarioSeparados() {
	return db
		.prepare(
			`SELECT d.pedido_id, d.ref, d.color, d.tipo_prenda, SUM(d.cantidad) cantidad, MIN(d.separado) separado,
			        c.nombre cliente, p.fecha_limite
			 FROM detalle_pedido d JOIN pedidos p ON p.id = d.pedido_id
			 LEFT JOIN clientes c ON c.cedula = p.cliente_cedula
			 WHERE p.estado = 'abierto'
			 GROUP BY d.pedido_id, d.ref, d.color
			 ORDER BY d.pedido_id DESC, d.ref, d.color`
		)
		.all();
}

export function inventarioUnificado() {
	return db
		.prepare(
			`WITH disp AS (SELECT ref, MAX(tipo_prenda) tipo, SUM(cantidad) n FROM inventario GROUP BY ref),
			      sep AS (SELECT d.ref, SUM(d.cantidad) n FROM detalle_pedido d JOIN pedidos p ON p.id = d.pedido_id
			              WHERE p.estado = 'abierto' GROUP BY d.ref)
			 SELECT c.ref, COALESCE(NULLIF(disp.tipo,''), c.tipo_prenda) tipo_prenda,
			        COALESCE(disp.n,0) disponible, COALESCE(sep.n,0) separado,
			        COALESCE(disp.n,0) + COALESCE(sep.n,0) total
			 FROM catalogo c LEFT JOIN disp ON disp.ref = c.ref LEFT JOIN sep ON sep.ref = c.ref
			 ORDER BY total DESC, c.ref`
		)
		.all();
}

export function buscarReferencias(texto) {
	const t = String(texto ?? '').trim().toUpperCase();
	if (!t) return [];
	return db
		.prepare(
			`SELECT c.ref, c.tipo_prenda, COALESCE((SELECT SUM(cantidad) FROM inventario i WHERE i.ref = c.ref),0) disponible
			 FROM catalogo c WHERE c.ref LIKE ? ESCAPE '\\'
			 ORDER BY (c.ref = ?) DESC, (c.ref LIKE ? ESCAPE '\\') DESC, disponible DESC, c.ref LIMIT 12`
		)
		.all(`%${esc(t)}%`, t, `${esc(t)}%`);
}
const esc = (s) => s.replace(/[\\%_]/g, (m) => '\\' + m);

export function referencia(ref) {
	const r = String(ref ?? '').trim().toUpperCase();
	const colores = db.prepare('SELECT id, ref, color, cantidad, precio_detal, precio_mayor, tipo_prenda FROM inventario WHERE ref = ? ORDER BY cantidad DESC, color').all(r);
	const cat = db.prepare('SELECT * FROM catalogo WHERE ref = ?').get(r);
	if (!cat && !colores.length) return null;
	return {
		ref: colores[0]?.ref ?? cat.ref,
		tipo_prenda: colores[0]?.tipo_prenda || cat?.tipo_prenda || '',
		precio_detal: colores[0]?.precio_detal ?? 0,
		precio_mayor: colores[0]?.precio_mayor ?? 0,
		colores
	};
}

export function listarPedidos({ estado = 'abierto', texto = '', filtro = '', limite = 150 } = {}) {
	const cond = [];
	const p = {};
	if (['abierto', 'cerrado', 'eliminado'].includes(estado)) {
		cond.push('p.estado = @estado');
		p.estado = estado;
	}
	const t = String(texto).trim();
	if (t) {
		cond.push(
			`(CAST(p.id AS TEXT) = @exacto OR p.cliente_cedula LIKE @like OR c.nombre LIKE @like OR c.telefono LIKE @like
			  OR EXISTS (SELECT 1 FROM detalle_pedido x WHERE x.pedido_id = p.id AND x.ref LIKE @like))`
		);
		p.exacto = t.replace(/^#/, '');
		p.like = `%${t}%`;
	}
	p.ahora = ahora();
	p.en48 = new Date(Date.now() + 48 * 3600 * 1000).toISOString();
	if (filtro === 'vencidos') cond.push("p.estado = 'abierto' AND p.fecha_limite IS NOT NULL AND p.fecha_limite <= @ahora");
	if (filtro === 'porvencer') cond.push("p.estado = 'abierto' AND p.fecha_limite > @ahora AND p.fecha_limite <= @en48");
	if (filtro === 'porseparar') cond.push('EXISTS (SELECT 1 FROM detalle_pedido x WHERE x.pedido_id = p.id AND x.separado = 0)');
	if (filtro === 'sincliente') cond.push('p.cliente_cedula IS NULL');
	if (filtro === 'nuevos') cond.push('p.importado = 0');
	p.limite = Math.min(Number(limite) || 150, 500);
	const where = cond.length ? 'WHERE ' + cond.join(' AND ') : '';
	const filas = db
		.prepare(
			`SELECT p.*, c.nombre cliente, c.telefono,
			        (SELECT COALESCE(SUM(cantidad),0) FROM detalle_pedido x WHERE x.pedido_id = p.id) unidades,
			        (SELECT COUNT(*) FROM detalle_pedido x WHERE x.pedido_id = p.id) lineas,
			        (SELECT COALESCE(SUM(cantidad),0) FROM detalle_pedido x WHERE x.pedido_id = p.id AND x.separado = 0) pendientes
			 FROM pedidos p LEFT JOIN clientes c ON c.cedula = p.cliente_cedula
			 ${where} ORDER BY p.importado ASC, p.id DESC LIMIT @limite`
		)
		.all(p);
	const total = db
		.prepare(`SELECT COUNT(*) n FROM pedidos p LEFT JOIN clientes c ON c.cedula = p.cliente_cedula ${where}`)
		.get(p).n;
	return { filas, total };
}

export function pedido(id) {
	const p = db
		.prepare(
			`SELECT p.*, c.nombre cliente, c.telefono, c.ciudad, c.direccion
			 FROM pedidos p LEFT JOIN clientes c ON c.cedula = p.cliente_cedula WHERE p.id = ?`
		)
		.get(Number(id));
	if (!p) return null;
	p.lineas = db.prepare('SELECT * FROM detalle_pedido WHERE pedido_id = ? ORDER BY id').all(p.id);
	p.historial = db.prepare('SELECT * FROM actividad WHERE pedido_id = ? ORDER BY id DESC LIMIT 60').all(p.id);
	return p;
}

export function colaSeparador() {
	const pedidos = db
		.prepare(
			`SELECT p.id, p.fecha_pedido, p.fecha_limite, p.observaciones, p.creado_por_nombre, p.linea, c.nombre cliente, p.cliente_cedula
			 FROM pedidos p LEFT JOIN clientes c ON c.cedula = p.cliente_cedula
			 WHERE p.estado = 'abierto' AND EXISTS (SELECT 1 FROM detalle_pedido d WHERE d.pedido_id = p.id AND d.separado = 0)
			 ORDER BY p.id ASC LIMIT 200`
		)
		.all();
	const lin = db.prepare('SELECT * FROM detalle_pedido WHERE pedido_id = ? ORDER BY separado ASC, ref, color');
	for (const p of pedidos) p.lineas = lin.all(p.id);
	const desarmar = db
		.prepare(
			`SELECT p.id, p.actualizado, p.observaciones, c.nombre cliente
			 FROM pedidos p LEFT JOIN clientes c ON c.cedula = p.cliente_cedula
			 WHERE p.estado = 'eliminado' AND p.desarmado = 0 ORDER BY p.actualizado ASC`
		)
		.all();
	for (const p of desarmar) p.lineas = lin.all(p.id);
	return { pedidos, desarmar };
}

export function listarClientes(texto = '') {
	const t = String(texto).trim();
	const base = `SELECT c.*, (SELECT COUNT(*) FROM pedidos p WHERE p.cliente_cedula = c.cedula AND p.estado != 'eliminado') pedidos,
	              (SELECT COUNT(*) FROM pedidos p WHERE p.cliente_cedula = c.cedula AND p.estado = 'abierto') abiertos
	              FROM clientes c`;
	if (!t) return db.prepare(`${base} ORDER BY c.creado DESC LIMIT 300`).all();
	return db
		.prepare(`${base} WHERE c.cedula LIKE @l OR c.nombre LIKE @l OR c.telefono LIKE @l ORDER BY c.nombre LIMIT 300`)
		.all({ l: `%${t}%` });
}

export function cliente(cedula) {
	const c = db.prepare('SELECT * FROM clientes WHERE cedula = ?').get(String(cedula ?? '').trim());
	if (!c) return null;
	c.abierto = db
		.prepare("SELECT id, total, fecha_limite FROM pedidos WHERE cliente_cedula = ? AND estado = 'abierto' ORDER BY id DESC LIMIT 1")
		.get(c.cedula);
	c.pedidos = db.prepare('SELECT COUNT(*) n FROM pedidos WHERE cliente_cedula = ?').get(c.cedula).n;
	return c;
}

export function usuarios() {
	return db.prepare('SELECT id, usuario, nombre, rol, activo, creado FROM usuarios ORDER BY rol, usuario').all();
}
