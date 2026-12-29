import { json } from '@sveltejs/kit';
import { cliente } from '$lib/server/consultas.js';

export function GET({ url }) {
	const c = cliente(url.searchParams.get('cedula'));
	if (!c) return json({ error: 'Cliente no encontrado.' }, { status: 404 });
	return json(c);
}
