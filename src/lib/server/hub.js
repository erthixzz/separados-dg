// Canal en tiempo real (Server-Sent Events). Un solo proceso atiende a todos los usuarios.
const g = globalThis;
if (!g.__dg_hub) g.__dg_hub = { clientes: new Map(), seq: 0 };
const hub = g.__dg_hub;

const enc = new TextEncoder();

export function presentes() {
	const vistos = new Map();
	for (const c of hub.clientes.values()) {
		if (!vistos.has(c.usuario.id))
			vistos.set(c.usuario.id, { id: c.usuario.id, nombre: c.usuario.nombre, rol: c.usuario.rol });
	}
	return [...vistos.values()];
}

function enviar(cliente, datos) {
	try {
		cliente.controller.enqueue(enc.encode(`data: ${JSON.stringify(datos)}\n\n`));
	} catch {
		hub.clientes.delete(cliente.id);
	}
}

export function emitir(evento) {
	const datos = { ...evento, t: Date.now() };
	for (const c of hub.clientes.values()) enviar(c, datos);
}

function anunciarPresencia() {
	emitir({ tipo: 'presencia', presentes: presentes() });
}

export function suscribir(usuario) {
	const id = ++hub.seq;
	let latido;
	const stream = new ReadableStream({
		start(controller) {
			const cliente = { id, usuario, controller };
			hub.clientes.set(id, cliente);
			controller.enqueue(enc.encode('retry: 2000\n\n'));
			enviar(cliente, { tipo: 'hola', presentes: presentes() });
			anunciarPresencia();
			latido = setInterval(() => {
				try {
					controller.enqueue(enc.encode(': ping\n\n'));
				} catch {
					clearInterval(latido);
					hub.clientes.delete(id);
				}
			}, 20000);
		},
		cancel() {
			clearInterval(latido);
			hub.clientes.delete(id);
			anunciarPresencia();
		}
	});
	return stream;
}
