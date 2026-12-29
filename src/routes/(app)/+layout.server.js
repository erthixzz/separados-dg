import { resumen } from '$lib/server/consultas.js';

export function load({ locals }) {
	return { usuario: locals.usuario, resumen: resumen() };
}
