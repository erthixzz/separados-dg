import { redirect } from '@sveltejs/kit';
import { listarClientes } from '$lib/server/consultas.js';

export function load({ url, locals }) {
	if (locals.usuario.rol === 'separador') throw redirect(303, '/separar');
	const texto = url.searchParams.get('q') ?? '';
	return { texto, clientes: listarClientes(texto) };
}
