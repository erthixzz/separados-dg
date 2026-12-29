import { db, hashPassword, respaldar } from './db.js';
import { emitir } from './hub.js';

export class Fallo extends Error {
	constructor(mensaje, status = 400, extra = {}) {
		super(mensaje);
		this.status = status;
		this.extra = extra;
	}
}

const txt = (v, max = 200) => String(v ?? '').replace(/[\t\r\n]+/g, ' ').trim().slice(0, max);
const REF = (v) => txt(v, 60).toUpperCase();
const entero = (v) => {
	const n = Number(v);
	return Number.isInteger(n) ? n : NaN;
};
const ahora = () => new Date().toISOString();

/** Convierte "2026-12-31T18:00" (hora de Colombia) a ISO UTC. */
function fechaBogota(v) {
	if (!v) return null;
	const s = String(v).trim();
	const d = /Z$|[+-]\d\d:\d\d$/.test(s) ? new Date(s) : new Date(`${s.length === 16 ? s + ':00' : s}-05:00`);
	if (isNaN(d.getTime())) throw new Fallo('La fecha límite no es válida.');
	return d.toISOString();
}

function exigir(usuario, ...roles) {
	if (!roles.includes(usuario.rol)) throw new Fallo('No tienes permiso para esta acción.', 403);
}

const q = {
	log: db.prepare(
		'INSERT INTO actividad (fecha, usuario, tipo, mensaje, pedido_id, ref, color, delta) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
	),
	inv: db.prepare('SELECT * FROM inventario WHERE ref = ? AND color = ?'),
	descontar: db.prepare(
		'UPDATE inventario SET cantidad = cantidad - ? WHERE ref = ? AND color = ? AND cantidad >= ?'
	),
	devolver: db.prepare('UPDATE inventario SET cantidad = cantidad + ? WHERE ref = ? AND color = ?'),
	crearInv: db.prepare(
		'INSERT INTO inventario (ref, tipo_prenda, color, cantidad, precio_detal, precio_mayor) VALUES (?, ?, ?, ?, ?, ?)'
	),
	pedido: db.prepare('SELECT * FROM pedidos WHERE id = ?'),
	lineas: db.prepare('SELECT * FROM detalle_pedido WHERE pedido_id = ?'),
	linea: db.prepare('SELECT * FROM detalle_pedido WHERE id = ?'),
	recalcular: db.prepare(
		`UPDATE pedidos SET total = (SELECT COALESCE(SUM(subtotal), 0) FROM detalle_pedido WHERE pedido_id = @id),
		 actualizado = @ahora WHERE id = @id`
	),
	cliente: db.prepare('SELECT * FROM clientes WHERE cedula = ?'),
	catalogo: db.prepare('INSERT INTO catalogo (ref, tipo_prenda) VALUES (?, ?) ON CONFLICT(ref) DO NOTHING')
};

function log(usuario, tipo, mensaje, extra = {}) {
	q.log.run(
		ahora(),
		usuario.nombre,
		tipo,
		mensaje,
		extra.pedido_id ?? null,
		extra.ref ?? null,
		extra.color ?? null,
		extra.delta ?? null
	);
}

/** Valida y agrupa los productos pedidos (misma ref + color se suman). */
function normalizarItems(items) {
	if (!Array.isArray(items) || items.length === 0) throw new Fallo('Agrega al menos un producto.');
	if (items.length > 200) throw new Fallo('Demasiados productos en un solo pedido.');
	const mapa = new Map();
	for (const it of items) {
		const ref = REF(it.ref);
		const color = txt(it.color, 80).toUpperCase();
		const cantidad = entero(it.cantidad);
		const tipo_precio = it.tipo_precio === 'detal' ? 'detal' : 'mayor';
		if (!ref || !color) throw new Fallo('Hay un producto sin referencia o sin color.');
		if (!(cantidad > 0) || cantidad > 10000) throw new Fallo(`Cantidad inválida para ${ref} ${color}.`);
		const k = `${ref}|${color}|${tipo_precio}`;
		const previo = mapa.get(k);
		if (previo) previo.cantidad += cantidad;
		else mapa.set(k, { ref, color, cantidad, tipo_precio });
	}
	return [...mapa.values()];
}

/**
 * Descuenta inventario y crea las líneas. Debe correr dentro de una transacción:
 * si un solo producto no alcanza, se lanza el error y NO se descuenta nada.
 */
function reservarLineas(usuario, pedidoId, items) {
	const faltantes = [];
	const necesarios = new Map();
	for (const it of items) {
		const k = `${it.ref}|${it.color}`;
		necesarios.set(k, (necesarios.get(k) ?? 0) + it.cantidad);
	}
	for (const [k, cant] of necesarios) {
		const [ref, color] = k.split('|');
		const fila = q.inv.get(ref, color);
		const hay = fila?.cantidad ?? 0;
		if (hay < cant) faltantes.push({ ref, color, pedido: cant, disponible: hay });
	}
	if (faltantes.length) {
		const detalle = faltantes
			.map((f) => `${f.ref} ${f.color}: pediste ${f.pedido}, quedan ${f.disponible}`)
			.join(' · ');
		throw new Fallo(`Sin inventario suficiente. ${detalle}`, 409, { faltantes });
	}
	const ins = db.prepare(
		`INSERT INTO detalle_pedido (pedido_id, ref, color, tipo_prenda, cantidad, precio_unitario, subtotal, tipo_precio, creado, creado_por_nombre)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
	);
	let suma = 0;
	for (const it of items) {
		const fila = q.inv.get(it.ref, it.color);
		const r = q.descontar.run(it.cantidad, it.ref, it.color, it.cantidad);
		if (r.changes !== 1) throw new Fallo(`Sin inventario suficiente para ${it.ref} ${it.color}.`, 409);
		const precio = it.tipo_precio === 'detal' ? fila.precio_detal : fila.precio_mayor;
		const subtotal = precio * it.cantidad;
		suma += subtotal;
		ins.run(
			pedidoId,
			fila.ref,
			fila.color,
			fila.tipo_prenda,
			it.cantidad,
			precio,
			subtotal,
			it.tipo_precio,
			ahora(),
			usuario.nombre
		);
		log(usuario, 'reserva', `Separó ${it.cantidad} × ${fila.ref} ${fila.color}`, {
			pedido_id: pedidoId,
			ref: fila.ref,
			color: fila.color,
			delta: -it.cantidad
		});
	}
	return suma;
}

/** Devuelve unidades al inventario disponible (recrea la fila si ya no existe). */
function devolverStock(ref, color, cantidad, tipo = '') {
	const r = q.devolver.run(cantidad, ref, color);
	if (r.changes === 0) {
		const hermana = db.prepare('SELECT * FROM inventario WHERE ref = ? LIMIT 1').get(ref);
		q.crearInv.run(
			ref,
			hermana?.tipo_prenda ?? tipo ?? '',
			color,
			cantidad,
			hermana?.precio_detal ?? 0,
			hermana?.precio_mayor ?? 0
		);
	}
}

function pedidoAbierto(id) {
	const p = q.pedido.get(entero(id));
	if (!p) throw new Fallo('El pedido no existe.', 404);
	if (p.estado !== 'abierto')
		throw new Fallo(`El pedido #${p.id} está ${p.estado}; ya no se puede modificar.`, 409);
	return p;
}

// =====================================================================
//  ACCIONES
// =====================================================================
export const acciones = {
	// ---------------- clientes ----------------
	'cliente.guardar'(u, d) {
		exigir(u, 'admin', 'asesor');
		const cedula = txt(d.cedula, 30).replace(/\s+/g, '');
		const nombre = txt(d.nombre, 120);
		if (!cedula) throw new Fallo('La cédula es obligatoria.');
		if (!nombre) throw new Fallo('El nombre es obligatorio.');
		const edad = d.edad === '' || d.edad == null ? null : entero(d.edad);
		const existe = q.cliente.get(cedula);
		if (existe && d.nuevo) throw new Fallo(`Ya existe un cliente con la cédula ${cedula}: ${existe.nombre}.`, 409);
		db.prepare(
			`INSERT INTO clientes (cedula, nombre, telefono, email, pais, departamento, ciudad, direccion, sexo, edad)
			 VALUES (@cedula, @nombre, @telefono, @email, @pais, @departamento, @ciudad, @direccion, @sexo, @edad)
			 ON CONFLICT(cedula) DO UPDATE SET nombre=@nombre, telefono=@telefono, email=@email, pais=@pais,
			 departamento=@departamento, ciudad=@ciudad, direccion=@direccion, sexo=@sexo, edad=@edad`
		).run({
			cedula,
			nombre,
			telefono: txt(d.telefono, 40),
			email: txt(d.email, 120),
			pais: txt(d.pais, 60) || 'Colombia',
			departamento: txt(d.departamento, 60),
			ciudad: txt(d.ciudad, 60),
			direccion: txt(d.direccion, 200),
			sexo: txt(d.sexo, 20),
			edad: Number.isFinite(edad) ? edad : null
		});
		log(u, 'cliente', `${existe ? 'Actualizó' : 'Registró'} al cliente ${nombre} (${cedula})`);
		emitir({ tipo: 'clientes', por: u.nombre });
		return { cliente: q.cliente.get(cedula) };
	},

	// ---------------- pedidos ----------------
	'pedido.crear'(u, d) {
		exigir(u, 'admin', 'asesor');
		const cedula = txt(d.cedula, 30);
		const items = normalizarItems(d.items);
		const clave = txt(d.clave, 80);
		const limite = fechaBogota(d.fecha_limite);
		if (!limite) throw new Fallo('Indica la fecha límite del separado.');
		if (!txt(d.linea, 40)) throw new Fallo('Selecciona la línea.');
		if (!txt(d.medio_conocimiento, 60)) throw new Fallo('Indica cómo conoció a Dulce Guadalupe.');

		const resultado = db
			.transaction(() => {
				// Un doble clic o un reintento por mala señal no duplica el pedido.
				if (clave) {
					const previa = db.prepare('SELECT pedido_id FROM solicitudes WHERE clave = ?').get(clave);
					if (previa) return { id: previa.pedido_id, repetido: true };
				}
				const cliente = q.cliente.get(cedula);
				if (!cliente) throw new Fallo('El cliente no está registrado. Regístralo primero.', 404);

				const abierto = db
					.prepare("SELECT * FROM pedidos WHERE cliente_cedula = ? AND estado = 'abierto' ORDER BY id DESC LIMIT 1")
					.get(cedula);
				let id;
				let agregado = false;
				if (abierto) {
					id = abierto.id;
					agregado = true;
					db.prepare('UPDATE pedidos SET fecha_limite = ?, separado_check = 0 WHERE id = ?').run(limite, id);
				} else {
					id = db
						.prepare(
							`INSERT INTO pedidos (cliente_cedula, linea, envio, medio_conocimiento, fecha_pedido, fecha_limite, creado_por, creado_por_nombre)
							 VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
						)
						.run(
							cedula,
							txt(d.linea, 40),
							txt(d.envio, 200),
							txt(d.medio_conocimiento, 60),
							ahora(),
							limite,
							u.id,
							u.nombre
						).lastInsertRowid;
				}
				reservarLineas(u, id, items);
				q.recalcular.run({ id: id, ahora: ahora() });
				if (clave) db.prepare('INSERT INTO solicitudes (clave, pedido_id) VALUES (?, ?)').run(clave, id);
				const unidades = items.reduce((s, i) => s + i.cantidad, 0);
				log(
					u,
					'pedido',
					agregado
						? `Agregó ${unidades} unidades al separado abierto #${id} de ${cliente.nombre}`
						: `Creó el pedido #${id} para ${cliente.nombre} (${unidades} unidades)`,
					{ pedido_id: id }
				);
				return { id: Number(id), agregado, cliente: cliente.nombre, unidades };
			})
			.immediate();

		if (!resultado.repetido)
			emitir({
				tipo: 'pedidos',
				inventario: true,
				por: u.nombre,
				aviso: resultado.agregado
					? `${u.nombre} agregó ${resultado.unidades} unidades al pedido #${resultado.id}`
					: `${u.nombre} creó el pedido #${resultado.id}`,
				sonido: 'nuevo',
				pedido_id: resultado.id
			});
		return resultado;
	},

	'pedido.agregarLineas'(u, d) {
		exigir(u, 'admin', 'asesor');
		const items = normalizarItems(d.items);
		const id = db
			.transaction(() => {
				const p = pedidoAbierto(d.id);
				reservarLineas(u, p.id, items);
				db.prepare('UPDATE pedidos SET separado_check = 0 WHERE id = ?').run(p.id);
				q.recalcular.run({ id: p.id, ahora: ahora() });
				return p.id;
			})
			.immediate();
		emitir({
			tipo: 'pedidos',
			inventario: true,
			por: u.nombre,
			aviso: `${u.nombre} agregó productos al pedido #${id}`,
			sonido: 'nuevo',
			pedido_id: id
		});
		return { id };
	},

	'pedido.quitarLinea'(u, d) {
		const id = db
			.transaction(() => {
				const l = q.linea.get(entero(d.linea_id));
				if (!l) throw new Fallo('Ese producto ya no está en el pedido.', 404);
				const p = pedidoAbierto(l.pedido_id);
				devolverStock(l.ref, l.color, l.cantidad, l.tipo_prenda);
				db.prepare('DELETE FROM detalle_pedido WHERE id = ?').run(l.id);
				q.recalcular.run({ id: p.id, ahora: ahora() });
				log(u, 'devolucion', `Quitó ${l.cantidad} × ${l.ref} ${l.color} del pedido #${p.id}; vuelve a disponible`, {
					pedido_id: p.id,
					ref: l.ref,
					color: l.color,
					delta: l.cantidad
				});
				return p.id;
			})
			.immediate();
		emitir({ tipo: 'pedidos', inventario: true, por: u.nombre, aviso: `${u.nombre} quitó un producto del pedido #${id}`, pedido_id: id });
		return { id };
	},

	'pedido.editar'(u, d) {
		const id = db
			.transaction(() => {
				const p = q.pedido.get(entero(d.id));
				if (!p) throw new Fallo('El pedido no existe.', 404);
				const cambios = {};
				if (d.observaciones !== undefined) cambios.observaciones = txt(d.observaciones, 1000);
				if (u.rol !== 'separador') {
					if (d.envio !== undefined) cambios.envio = txt(d.envio, 200);
					if (d.linea !== undefined) cambios.linea = txt(d.linea, 40);
					if (d.medio_conocimiento !== undefined) cambios.medio_conocimiento = txt(d.medio_conocimiento, 60);
					if (d.fecha_limite !== undefined) cambios.fecha_limite = fechaBogota(d.fecha_limite);
					if (d.cedula !== undefined) {
						const c = q.cliente.get(txt(d.cedula, 30));
						if (!c) throw new Fallo('Ese cliente no está registrado.', 404);
						cambios.cliente_cedula = c.cedula;
					}
				}
				const claves = Object.keys(cambios);
				if (!claves.length) return p.id;
				db.prepare(
					`UPDATE pedidos SET ${claves.map((k) => `${k} = @${k}`).join(', ')}, actualizado = @ahora WHERE id = @id`
				).run({ ...cambios, ahora: ahora(), id: p.id });
				log(u, 'pedido', `Editó el pedido #${p.id} (${claves.join(', ').replaceAll('_', ' ')})`, { pedido_id: p.id });
				return p.id;
			})
			.immediate();
		emitir({ tipo: 'pedidos', por: u.nombre, pedido_id: id });
		return { id };
	},

	'linea.precio'(u, d) {
		exigir(u, 'admin');
		const precio = Number(d.precio);
		if (!(precio >= 0)) throw new Fallo('Precio inválido.');
		const id = db
			.transaction(() => {
				const l = q.linea.get(entero(d.linea_id));
				if (!l) throw new Fallo('Ese producto ya no está en el pedido.', 404);
				db.prepare('UPDATE detalle_pedido SET precio_unitario = ?, subtotal = ? WHERE id = ?').run(
					precio,
					precio * l.cantidad,
					l.id
				);
				q.recalcular.run({ id: l.pedido_id, ahora: ahora() });
				return l.pedido_id;
			})
			.immediate();
		emitir({ tipo: 'pedidos', por: u.nombre, pedido_id: id });
		return { id };
	},

	'pedido.cerrar'(u, d) {
		exigir(u, 'admin', 'separador');
		const p = db
			.transaction(() => {
				const p = pedidoAbierto(d.id);
				db.prepare("UPDATE pedidos SET estado = 'cerrado', actualizado = ? WHERE id = ?").run(ahora(), p.id);
				log(u, 'pedido', `Cerró el pedido #${p.id} (entregado / facturado)`, { pedido_id: p.id });
				return p;
			})
			.immediate();
		emitir({ tipo: 'pedidos', por: u.nombre, aviso: `${u.nombre} cerró el pedido #${p.id}`, pedido_id: p.id });
		return { id: p.id };
	},

	'pedido.reabrir'(u, d) {
		exigir(u, 'admin');
		const p = q.pedido.get(entero(d.id));
		if (!p) throw new Fallo('El pedido no existe.', 404);
		if (p.estado !== 'cerrado') throw new Fallo('Solo se pueden reabrir pedidos cerrados.', 409);
		db.prepare("UPDATE pedidos SET estado = 'abierto', actualizado = ? WHERE id = ?").run(ahora(), p.id);
		log(u, 'pedido', `Reabrió el pedido #${p.id}`, { pedido_id: p.id });
		emitir({ tipo: 'pedidos', por: u.nombre, aviso: `${u.nombre} reabrió el pedido #${p.id}`, pedido_id: p.id });
		return { id: p.id };
	},

	'pedido.eliminar'(u, d) {
		exigir(u, 'admin');
		const r = db
			.transaction(() => {
				const p = pedidoAbierto(d.id);
				const lineas = q.lineas.all(p.id);
				let unidades = 0;
				let armadas = 0;
				for (const l of lineas) {
					devolverStock(l.ref, l.color, l.cantidad, l.tipo_prenda);
					unidades += l.cantidad;
					if (l.separado) armadas += l.cantidad;
					log(u, 'devolucion', `Devuelve ${l.cantidad} × ${l.ref} ${l.color} por eliminación del pedido #${p.id}`, {
						pedido_id: p.id,
						ref: l.ref,
						color: l.color,
						delta: l.cantidad
					});
				}
				// Las líneas se conservan para que el separador sepa qué desarmar.
				db.prepare("UPDATE pedidos SET estado = 'eliminado', desarmado = ?, actualizado = ? WHERE id = ?").run(
					armadas > 0 ? 0 : 1,
					ahora(),
					p.id
				);
				log(u, 'pedido', `Eliminó el pedido #${p.id}; ${unidades} unidades vuelven a disponible`, { pedido_id: p.id });
				return { id: p.id, unidades, armadas };
			})
			.immediate();
		emitir({
			tipo: 'pedidos',
			inventario: true,
			por: u.nombre,
			aviso: `${u.nombre} eliminó el pedido #${r.id}${r.armadas ? ' — hay que desarmarlo' : ''}`,
			sonido: 'alerta',
			pedido_id: r.id
		});
		return r;
	},

	'pedido.desarmado'(u, d) {
		exigir(u, 'admin', 'separador');
		const p = q.pedido.get(entero(d.id));
		if (!p || p.estado !== 'eliminado') throw new Fallo('Ese pedido no está pendiente por desarmar.', 409);
		db.prepare('UPDATE pedidos SET desarmado = 1, actualizado = ? WHERE id = ?').run(ahora(), p.id);
		log(u, 'separado', `Desarmó el pedido eliminado #${p.id}`, { pedido_id: p.id });
		emitir({ tipo: 'pedidos', por: u.nombre, pedido_id: p.id });
		return { id: p.id };
	},

	// ---------------- separador ----------------
	'linea.separar'(u, d) {
		exigir(u, 'admin', 'separador');
		const valor = d.valor ? 1 : 0;
		const r = db
			.transaction(() => {
				const l = q.linea.get(entero(d.linea_id));
				if (!l) throw new Fallo('Ese producto ya no está en el pedido (alguien lo quitó).', 404);
				const p = pedidoAbierto(l.pedido_id);
				db.prepare('UPDATE detalle_pedido SET separado = ?, separado_por = ? WHERE id = ?').run(
					valor,
					valor ? u.nombre : '',
					l.id
				);
				const pend = db
					.prepare('SELECT COUNT(*) n FROM detalle_pedido WHERE pedido_id = ? AND separado = 0')
					.get(p.id).n;
				db.prepare('UPDATE pedidos SET separado_check = ?, actualizado = ? WHERE id = ?').run(pend === 0 ? 1 : 0, ahora(), p.id);
				if (valor)
					log(u, 'separado', `Separó ${l.cantidad} × ${l.ref} ${l.color} del pedido #${p.id}`, {
						pedido_id: p.id,
						ref: l.ref,
						color: l.color
					});
				return { id: p.id, completo: pend === 0 && valor === 1 };
			})
			.immediate();
		emitir({
			tipo: 'pedidos',
			por: u.nombre,
			aviso: r.completo ? `Pedido #${r.id} completamente separado` : undefined,
			pedido_id: r.id
		});
		return r;
	},

	'pedido.separarTodo'(u, d) {
		exigir(u, 'admin', 'separador');
		const p = db
			.transaction(() => {
				const p = pedidoAbierto(d.id);
				db.prepare('UPDATE detalle_pedido SET separado = 1, separado_por = ? WHERE pedido_id = ? AND separado = 0').run(u.nombre, p.id);
				db.prepare('UPDATE pedidos SET separado_check = 1, actualizado = ? WHERE id = ?').run(ahora(), p.id);
				log(u, 'separado', `Marcó como separado todo el pedido #${p.id}`, { pedido_id: p.id });
				return p;
			})
			.immediate();
		emitir({ tipo: 'pedidos', por: u.nombre, aviso: `Pedido #${p.id} completamente separado`, pedido_id: p.id });
		return { id: p.id };
	},

	// ---------------- inventario ----------------
	'inventario.agregar'(u, d) {
		exigir(u, 'admin', 'separador');
		const ref = REF(d.ref);
		const color = txt(d.color, 80).toUpperCase();
		const tipo = txt(d.tipo_prenda, 60).toUpperCase();
		const cantidad = entero(d.cantidad);
		if (!ref || !color) throw new Fallo('Referencia y color son obligatorios.');
		if (!(cantidad > 0) || cantidad > 100000) throw new Fallo('La cantidad debe ser mayor que cero.');
		const r = db
			.transaction(() => {
				const fila = q.inv.get(ref, color);
				if (fila) {
					q.devolver.run(cantidad, ref, color);
				} else {
					const hermana = db.prepare('SELECT * FROM inventario WHERE ref = ? LIMIT 1').get(ref);
					const detal = d.precio_detal !== '' && d.precio_detal != null ? Number(d.precio_detal) : (hermana?.precio_detal ?? 0);
					const mayor = d.precio_mayor !== '' && d.precio_mayor != null ? Number(d.precio_mayor) : (hermana?.precio_mayor ?? 0);
					if (!(detal >= 0) || !(mayor >= 0)) throw new Fallo('Los precios no son válidos.');
					if (!hermana && !tipo) throw new Fallo('Indica el tipo de prenda para una referencia nueva.');
					q.crearInv.run(ref, tipo || hermana?.tipo_prenda || '', color, cantidad, detal, mayor);
					q.catalogo.run(ref, tipo || hermana?.tipo_prenda || '');
				}
				log(u, 'entrada', `Ingresó ${cantidad} × ${ref} ${color} al inventario${fila ? '' : ' (nuevo)'}`, {
					ref,
					color,
					delta: cantidad
				});
				return q.inv.get(ref, color);
			})
			.immediate();
		emitir({ tipo: 'inventario', inventario: true, por: u.nombre, aviso: `${u.nombre} ingresó ${cantidad} × ${ref} ${color}` });
		return { item: r };
	},

	'inventario.editar'(u, d) {
		exigir(u, 'admin');
		const r = db
			.transaction(() => {
				const fila = db.prepare('SELECT * FROM inventario WHERE id = ?').get(entero(d.id));
				if (!fila) throw new Fallo('Esa fila de inventario no existe.', 404);
				const cantidad = d.cantidad === undefined ? fila.cantidad : entero(d.cantidad);
				const detal = d.precio_detal === undefined ? fila.precio_detal : Number(d.precio_detal);
				const mayor = d.precio_mayor === undefined ? fila.precio_mayor : Number(d.precio_mayor);
				const tipo = d.tipo_prenda === undefined ? fila.tipo_prenda : txt(d.tipo_prenda, 60).toUpperCase();
				if (!(cantidad >= 0)) throw new Fallo('La cantidad no puede ser negativa.');
				if (!(detal >= 0) || !(mayor >= 0)) throw new Fallo('Los precios no son válidos.');
				db.prepare('UPDATE inventario SET cantidad = ?, precio_detal = ?, precio_mayor = ?, tipo_prenda = ? WHERE id = ?').run(
					cantidad,
					detal,
					mayor,
					tipo,
					fila.id
				);
				if (d.aplicar_a_ref)
					db.prepare('UPDATE inventario SET precio_detal = ?, precio_mayor = ?, tipo_prenda = ? WHERE ref = ?').run(detal, mayor, tipo, fila.ref);
				const delta = cantidad - fila.cantidad;
				log(
					u,
					'ajuste',
					`Ajustó ${fila.ref} ${fila.color}: cantidad ${fila.cantidad} → ${cantidad}, mayor ${mayor}, detal ${detal}`,
					{ ref: fila.ref, color: fila.color, delta }
				);
				return { id: fila.id };
			})
			.immediate();
		emitir({ tipo: 'inventario', inventario: true, por: u.nombre });
		return r;
	},

	// ---------------- usuarios ----------------
	'usuario.guardar'(u, d) {
		exigir(u, 'admin');
		const usuario = txt(d.usuario, 40).toLowerCase().replace(/\s+/g, '');
		const nombre = txt(d.nombre, 80);
		const rol = ['admin', 'asesor', 'separador'].includes(d.rol) ? d.rol : null;
		if (!usuario || !nombre || !rol) throw new Fallo('Usuario, nombre y rol son obligatorios.');
		const clave = d.clave ? String(d.clave) : '';
		if (clave && clave.length < 6) throw new Fallo('La contraseña debe tener al menos 6 caracteres.');
		try {
			if (d.id) {
				const id = entero(d.id);
				const activo = d.activo === false || d.activo === 0 ? 0 : 1;
				if (id === u.id && (!activo || rol !== 'admin'))
					throw new Fallo('No puedes quitarte a ti mismo el acceso de administrador.');
				db.prepare('UPDATE usuarios SET usuario = ?, nombre = ?, rol = ?, activo = ? WHERE id = ?').run(usuario, nombre, rol, activo, id);
				if (clave) db.prepare('UPDATE usuarios SET pass_hash = ? WHERE id = ?').run(hashPassword(clave), id);
				if (!activo || clave) db.prepare('DELETE FROM sesiones WHERE usuario_id = ? AND usuario_id != ?').run(id, u.id);
			} else {
				if (!clave) throw new Fallo('Define una contraseña para el usuario nuevo.');
				db.prepare('INSERT INTO usuarios (usuario, nombre, rol, pass_hash) VALUES (?, ?, ?, ?)').run(usuario, nombre, rol, hashPassword(clave));
			}
		} catch (e) {
			if (String(e.message).includes('UNIQUE')) throw new Fallo(`El usuario "${usuario}" ya existe.`, 409);
			throw e;
		}
		log(u, 'usuario', `${d.id ? 'Actualizó' : 'Creó'} el usuario ${usuario} (${rol})`);
		emitir({ tipo: 'usuarios', por: u.nombre });
		return { ok: true };
	},

	'usuario.miClave'(u, d) {
		const clave = String(d.clave ?? '');
		if (clave.length < 6) throw new Fallo('La contraseña debe tener al menos 6 caracteres.');
		db.prepare('UPDATE usuarios SET pass_hash = ? WHERE id = ?').run(hashPassword(clave), u.id);
		return { ok: true };
	},

	async 'respaldo.crear'(u) {
		exigir(u, 'admin');
		const ruta = await respaldar('manual');
		log(u, 'sistema', 'Generó un respaldo manual de la base de datos');
		return { archivo: ruta.split(/[\\/]/).pop() };
	}
};
