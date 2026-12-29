import { redirect } from '@sveltejs/kit';
import { colaSeparador } from '$lib/server/consultas.js';

export function load({ locals }) {
	if (locals.usuario.rol === 'asesor') throw redirect(303, '/pedidos?filtro=porseparar');
	return colaSeparador();
}
