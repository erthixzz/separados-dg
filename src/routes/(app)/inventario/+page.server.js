import { inventarioDisponible, inventarioSeparados, inventarioUnificado } from '$lib/server/consultas.js';

export function load({ url, locals }) {
	return {
		vista: url.searchParams.get('vista') ?? 'disponible',
		disponible: inventarioDisponible(),
		separados: inventarioSeparados(),
		unificado: inventarioUnificado()
	};
}
