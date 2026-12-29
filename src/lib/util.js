export const LINEAS = ['3104238002', '3147363095', '3155081961', 'JHON_VENTA', '318'];
export const MEDIOS = [
	'Pauta Publicitaria',
	'Redes Sociales',
	'Cliente Frecuente',
	'Punto Físico',
	'Boca a Boca',
	'Email Marketing',
	'Eventos o Ferias',
	'Promociones en Línea',
	'TikTok',
	'Otros'
];
export const ROLES = { admin: 'Administrador', asesor: 'Asesor', separador: 'Separador' };

const moneda = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 });
const numero = new Intl.NumberFormat('es-CO');
export const cop = (v) => moneda.format(Number(v) || 0);
export const num = (v) => numero.format(Number(v) || 0);

/** Acepta ISO o "YYYY-MM-DD HH:MM:SS" (UTC) y devuelve Date. */
export function aFecha(s) {
	if (!s) return null;
	let t = String(s);
	if (/^\d{4}-\d\d-\d\d \d\d:\d\d/.test(t)) t = t.replace(' ', 'T').slice(0, 19) + 'Z';
	const d = new Date(t);
	return isNaN(d.getTime()) ? null : d;
}
const fFecha = new Intl.DateTimeFormat('es-CO', { timeZone: 'America/Bogota', day: '2-digit', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true });
const fDia = new Intl.DateTimeFormat('es-CO', { timeZone: 'America/Bogota', day: '2-digit', month: 'short', year: 'numeric' });
const fHora = new Intl.DateTimeFormat('es-CO', { timeZone: 'America/Bogota', hour: 'numeric', minute: '2-digit', hour12: true });
export const fecha = (s) => { const d = aFecha(s); return d ? fFecha.format(d) : '—'; };
export const dia = (s) => { const d = aFecha(s); return d ? fDia.format(d) : '—'; };
export const hora = (s) => { const d = aFecha(s); return d ? fHora.format(d) : '—'; };

/** Valor para <input type="datetime-local"> en hora de Colombia. */
export function paraInput(s) {
	const d = s ? aFecha(s) : new Date();
	if (!d) return '';
	return new Date(d.getTime() - 5 * 3600 * 1000).toISOString().slice(0, 16);
}

/** Tiempo restante hasta la fecha límite. */
export function restante(s, ahora = Date.now()) {
	const d = aFecha(s);
	if (!d) return { texto: 'Sin fecha límite', tono: 'gris', vencido: false };
	const ms = d.getTime() - ahora;
	const abs = Math.abs(ms);
	const dd = Math.floor(abs / 86400000);
	const hh = Math.floor((abs % 86400000) / 3600000);
	const mm = Math.floor((abs % 3600000) / 60000);
	const cuerpo = dd > 0 ? `${dd} d ${hh} h` : hh > 0 ? `${hh} h ${mm} min` : `${mm} min`;
	if (ms <= 0) return { texto: `Vencido hace ${cuerpo}`, tono: 'rojo', vencido: true };
	return { texto: `Vence en ${cuerpo}`, tono: ms < 48 * 3600000 ? 'ambar' : 'verde', vencido: false };
}

export function hace(s, ahora = Date.now()) {
	const d = aFecha(s);
	if (!d) return '';
	const seg = Math.max(0, Math.floor((ahora - d.getTime()) / 1000));
	if (seg < 45) return 'ahora';
	if (seg < 3600) return `hace ${Math.floor(seg / 60)} min`;
	if (seg < 86400) return `hace ${Math.floor(seg / 3600)} h`;
	return `hace ${Math.floor(seg / 86400)} d`;
}

export class ErrorApi extends Error {
	constructor(mensaje, datos = {}, status = 0) {
		super(mensaje);
		this.datos = datos;
		this.status = status;
	}
}

/** Ejecuta una acción en el servidor. Lanza ErrorApi con un mensaje legible si falla. */
export async function accion(nombre, datos = {}) {
	let res;
	try {
		res = await fetch('/api/accion', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ accion: nombre, datos })
		});
	} catch {
		throw new ErrorApi('Sin conexión con el servidor. Revisa tu internet e intenta de nuevo.');
	}
	const cuerpo = await res.json().catch(() => ({}));
	if (res.status === 401) {
		location.href = '/login';
		throw new ErrorApi('Tu sesión terminó.', cuerpo, 401);
	}
	if (!res.ok) throw new ErrorApi(cuerpo.error || 'No se pudo completar la acción.', cuerpo, res.status);
	return cuerpo;
}

export async function obtener(url) {
	const res = await fetch(url);
	const cuerpo = await res.json().catch(() => ({}));
	if (!res.ok) throw new ErrorApi(cuerpo.error || 'No se pudo consultar.', cuerpo, res.status);
	return cuerpo;
}

export const iniciales = (n) =>
	String(n ?? '')
		.split(/\s+/)
		.filter(Boolean)
		.slice(0, 2)
		.map((p) => p[0])
		.join('')
		.toUpperCase();

export function claveUnica() {
	return (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`);
}
