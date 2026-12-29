import { error } from '@sveltejs/kit';
import { pedido } from '$lib/server/consultas.js';

export function load({ params }) {
	const p = pedido(params.id);
	if (!p) throw error(404, 'Ese pedido no existe.');
	return { pedido: p };
}
