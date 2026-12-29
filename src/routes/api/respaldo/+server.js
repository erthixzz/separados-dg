import { error } from '@sveltejs/kit';
import fs from 'node:fs';
import { respaldar } from '$lib/server/db.js';

export async function GET({ locals }) {
	if (locals.usuario.rol !== 'admin') throw error(403, 'Solo administradores');
	const ruta = await respaldar('descarga');
	const datos = fs.readFileSync(ruta);
	return new Response(datos, {
		headers: {
			'content-type': 'application/octet-stream',
			'content-disposition': `attachment; filename="${ruta.split(/[\\/]/).pop()}"`
		}
	});
}
