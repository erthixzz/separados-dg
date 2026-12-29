import fs from 'node:fs';
import { usuarios } from '$lib/server/consultas.js';
import { BACKUP_DIR } from '$lib/server/db.js';

export function load({ locals }) {
	if (locals.usuario.rol !== 'admin') return { usuarios: [], respaldos: [] };
	let respaldos = [];
	try {
		respaldos = fs.readdirSync(BACKUP_DIR).filter((f) => f.endsWith('.db')).sort().reverse().slice(0, 6);
	} catch {}
	return { usuarios: usuarios(), respaldos };
}
