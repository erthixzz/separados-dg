import { json } from '@sveltejs/kit';
import { referencia } from '$lib/server/consultas.js';

export function GET({ url }) {
	const r = referencia(url.searchParams.get('ref'));
	if (!r) return json({ error: 'Referencia no encontrada.' }, { status: 404 });
	return json(r);
}
