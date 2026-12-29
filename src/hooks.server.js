import { redirect } from '@sveltejs/kit';
import { db } from '$lib/server/db.js';

const buscar = db.prepare(
	`SELECT u.id, u.usuario, u.nombre, u.rol FROM sesiones s JOIN usuarios u ON u.id = s.usuario_id
	 WHERE s.token = ? AND u.activo = 1`
);

export async function handle({ event, resolve }) {
	const token = event.cookies.get('dg_sesion');
	event.locals.usuario = token ? (buscar.get(token) ?? null) : null;

	const ruta = event.url.pathname;
	const publica = ruta === '/login' || ruta === '/api/login' || ruta === '/salud';
	if (!event.locals.usuario && !publica) {
		if (ruta.startsWith('/api/')) {
			return new Response(JSON.stringify({ error: 'Tu sesión terminó. Vuelve a ingresar.' }), {
				status: 401,
				headers: { 'content-type': 'application/json' }
			});
		}
		throw redirect(303, '/login');
	}
	return resolve(event);
}

export function handleError({ error }) {
	console.error(error);
	return { message: 'Ocurrió un error inesperado.' };
}
