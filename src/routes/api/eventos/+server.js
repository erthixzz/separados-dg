import { suscribir } from '$lib/server/hub.js';

export function GET({ locals }) {
	return new Response(suscribir(locals.usuario), {
		headers: {
			'content-type': 'text/event-stream',
			'cache-control': 'no-cache, no-transform',
			connection: 'keep-alive',
			'x-accel-buffering': 'no'
		}
	});
}
