import { json } from '@sveltejs/kit';
import { buscarReferencias } from '$lib/server/consultas.js';

export function GET({ url }) {
	return json(buscarReferencias(url.searchParams.get('q')));
}
