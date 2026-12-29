import { error } from '@sveltejs/kit';
import { inventarioDisponible, inventarioSeparados, inventarioUnificado } from '$lib/server/consultas.js';

const celda = (v) => {
	const s = String(v ?? '');
	return /[",\n;]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
};

export function GET({ params, locals }) {
	if (locals.usuario.rol === 'asesor' && params.tipo !== 'disponible') throw error(403, 'Sin permiso');
	let encabezado;
	let filas;
	if (params.tipo === 'disponible') {
		encabezado = ['Referencia', 'Tipo de Prenda', 'Color', 'Cantidad', 'Precio al Detal', 'Precio por Mayor', 'Fecha de Creación'];
		filas = inventarioDisponible()
			.filter((r) => r.cantidad > 0)
			.map((r) => [r.ref, r.tipo_prenda, r.color, r.cantidad, r.precio_detal.toFixed(2), r.precio_mayor.toFixed(2), r.creado]);
	} else if (params.tipo === 'separados') {
		encabezado = ['ID Pedido', 'Referencia', 'Color', 'Cantidad Total', 'Cliente'];
		filas = inventarioSeparados().map((r) => [r.pedido_id, r.ref, r.color, r.cantidad, r.cliente ?? '']);
	} else if (params.tipo === 'unificado') {
		encabezado = ['Referencia', 'Tipo de Prenda', 'Cantidad Total', 'Separado', 'Disponible + Separado'];
		filas = inventarioUnificado().map((r) => [r.ref, r.tipo_prenda, r.disponible, r.separado, r.total]);
	} else throw error(404, 'Exporte desconocido');

	const csv = '\uFEFF' + [encabezado, ...filas].map((f) => f.map(celda).join(',')).join('\r\n');
	const fecha = new Date(Date.now() - 5 * 3600 * 1000).toISOString().slice(0, 16).replace(/[:T]/g, '-');
	return new Response(csv, {
		headers: {
			'content-type': 'text/csv; charset=utf-8',
			'content-disposition': `attachment; filename="inventario_${params.tipo}_${fecha}.csv"`
		}
	});
}
