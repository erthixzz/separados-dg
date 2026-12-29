// Estado en tiempo real compartido por toda la aplicación.
import { invalidateAll } from '$app/navigation';

export const vivo = $state({
	conectado: false,
	presentes: [],
	avisos: [],
	version: 0, // sube con cada cambio de pedidos
	inventario: 0, // sube con cada cambio de inventario
	ahora: Date.now()
});

let fuente;
let pendiente;
let yo = '';
let idAviso = 0;

export function avisar(texto, tono = 'teal', ms = 4200) {
	const id = ++idAviso;
	vivo.avisos.push({ id, texto, tono });
	setTimeout(() => {
		const i = vivo.avisos.findIndex((a) => a.id === id);
		if (i >= 0) vivo.avisos.splice(i, 1);
	}, ms);
}
export const exito = (t) => avisar(t, 'verde');
export const fallo = (t) => avisar(t, 'rojo', 7000);

function refrescar() {
	clearTimeout(pendiente);
	pendiente = setTimeout(() => invalidateAll(), 120);
}

function tono(tipo) {
	try {
		if (localStorage.getItem('dg-sonido') === 'no') return;
		const ctx = new (window.AudioContext || window.webkitAudioContext)();
		const o = ctx.createOscillator();
		const g = ctx.createGain();
		o.type = 'sine';
		o.frequency.value = tipo === 'alerta' ? 320 : 880;
		g.gain.setValueAtTime(0.0001, ctx.currentTime);
		g.gain.exponentialRampToValueAtTime(0.08, ctx.currentTime + 0.02);
		g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.35);
		o.connect(g).connect(ctx.destination);
		o.start();
		o.stop(ctx.currentTime + 0.36);
		o.onended = () => ctx.close();
	} catch {
		/* sin audio */
	}
}

export function conectar(usuario) {
	yo = usuario.nombre;
	if (fuente) return desconectar;
	let huboCorte = false;
	fuente = new EventSource('/api/eventos');
	fuente.onopen = () => {
		vivo.conectado = true;
		if (huboCorte) refrescar(); // recupera lo ocurrido durante el corte
		huboCorte = false;
	};
	fuente.onerror = () => {
		vivo.conectado = false;
		huboCorte = true;
	};
	fuente.onmessage = (m) => {
		let e;
		try {
			e = JSON.parse(m.data);
		} catch {
			return;
		}
		if (e.presentes) vivo.presentes = e.presentes;
		if (e.tipo === 'hola' || e.tipo === 'presencia') return;
		vivo.version++;
		if (e.inventario) vivo.inventario++;
		refrescar();
		if (e.aviso && e.por !== yo) {
			avisar(e.aviso, e.sonido === 'alerta' ? 'ambar' : 'teal');
			if (e.sonido && usuario.rol !== 'asesor') tono(e.sonido);
		}
	};
	const reloj = setInterval(() => (vivo.ahora = Date.now()), 30000);
	const visible = () => document.visibilityState === 'visible' && refrescar();
	document.addEventListener('visibilitychange', visible);
	function desconectar() {
		clearInterval(reloj);
		document.removeEventListener('visibilitychange', visible);
		fuente?.close();
		fuente = undefined;
		vivo.conectado = false;
	}
	return desconectar;
}
