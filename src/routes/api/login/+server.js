import { json } from '@sveltejs/kit';
import crypto from 'node:crypto';
import { db, verifyPassword } from '$lib/server/db.js';

const intentos = new Map();

export async function POST({ request, cookies, getClientAddress, url }) {
	const { usuario, clave } = await request.json().catch(() => ({}));
	// El bloqueo es por equipo + usuario, para que un error de una persona no bloquee a las demás.
	let ip = 'x';
	try {
		ip = getClientAddress();
	} catch {}
	ip = `${ip}|${String(usuario ?? '').trim().toLowerCase()}`;
	const reg = intentos.get(ip) ?? { n: 0, hasta: 0 };
	if (reg.hasta > Date.now())
		return json({ error: 'Demasiados intentos. Espera un minuto e intenta de nuevo.' }, { status: 429 });
	const u = db.prepare('SELECT * FROM usuarios WHERE usuario = ? AND activo = 1').get(String(usuario ?? '').trim());
	if (!u || !verifyPassword(clave ?? '', u.pass_hash)) {
		reg.n += 1;
		if (reg.n >= 8) {
			reg.hasta = Date.now() + 60_000;
			reg.n = 0;
		}
		intentos.set(ip, reg);
		return json({ error: 'Usuario o contraseña incorrectos.' }, { status: 401 });
	}
	intentos.delete(ip);
	const token = crypto.randomBytes(32).toString('hex');
	db.prepare('INSERT INTO sesiones (token, usuario_id) VALUES (?, ?)').run(token, u.id);
	cookies.set('dg_sesion', token, {
		path: '/',
		httpOnly: true,
		sameSite: 'lax',
		secure: url.protocol === 'https:',
		maxAge: 60 * 60 * 24 * 30
	});
	return json({ ok: true, rol: u.rol });
}
