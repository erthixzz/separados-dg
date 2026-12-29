import { redirect } from '@sveltejs/kit';

export function load({ locals, url }) {
	if (locals.usuario.rol === 'separador') throw redirect(303, '/separar');
	return { cedula: url.searchParams.get('cedula') ?? '' };
}
