import { actividadReciente, porAsesorHoy, listarPedidos } from '$lib/server/consultas.js';

export function load() {
	return {
		actividad: actividadReciente(30),
		asesores: porAsesorHoy(),
		urgentes: listarPedidos({ estado: 'abierto', filtro: 'porvencer', limite: 6 }).filas,
		ultimos: listarPedidos({ estado: 'abierto', filtro: 'nuevos', limite: 6 }).filas
	};
}
