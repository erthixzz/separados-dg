import { listarPedidos } from '$lib/server/consultas.js';

export function load({ url }) {
	const estado = url.searchParams.get('estado') ?? 'abierto';
	const texto = url.searchParams.get('q') ?? '';
	const filtro = url.searchParams.get('filtro') ?? '';
	return { estado, texto, filtro, ...listarPedidos({ estado, texto, filtro, limite: 200 }) };
}
