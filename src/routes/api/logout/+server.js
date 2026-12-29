import { json } from '@sveltejs/kit';
import { db } from '$lib/server/db.js';

export async function POST({ cookies }) {
	const token = cookies.get('dg_sesion');
	if (token) db.prepare('DELETE FROM sesiones WHERE token = ?').run(token);
	cookies.delete('dg_sesion', { path: '/' });
	return json({ ok: true });
}
