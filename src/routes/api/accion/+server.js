import { json } from '@sveltejs/kit';
import { acciones, Fallo } from '$lib/server/acciones.js';

export async function POST({ request, locals }) {
	const cuerpo = await request.json().catch(() => null);
	const fn = cuerpo && acciones[cuerpo.accion];
	if (!fn) return json({ error: 'Acción desconocida.' }, { status: 400 });
	try {
		const resultado = await fn(locals.usuario, cuerpo.datos ?? {});
		return json({ ok: true, ...resultado });
	} catch (e) {
		if (e instanceof Fallo) return json({ error: e.message, ...e.extra }, { status: e.status });
		if (String(e?.code).startsWith('SQLITE_BUSY'))
			return json({ error: 'El sistema está ocupado un instante. Intenta de nuevo.' }, { status: 503 });
		console.error('Error en acción', cuerpo.accion, e);
		return json({ error: 'No se pudo completar la acción. No se aplicó ningún cambio.' }, { status: 500 });
	}
}
