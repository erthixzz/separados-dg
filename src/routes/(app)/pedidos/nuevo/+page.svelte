<script>
	import { onMount, untrack } from 'svelte';
	import Icono from '$lib/components/Icono.svelte';
	import ClienteForm from '$lib/components/ClienteForm.svelte';
	import SelectorProducto from '$lib/components/SelectorProducto.svelte';
	import { vivo, exito, fallo } from '$lib/vivo.svelte.js';
	import { accion, obtener, cop, LINEAS, MEDIOS, paraInput, claveUnica, restante } from '$lib/util.js';

	let { data } = $props();

	let cedula = $state('');
	let cliente = $state(null);
	let buscando = $state(false);
	let noExiste = $state(false);
	let registrar = $state(false);

	let carrito = $state([]);
	let stock = $state({}); // existencias en vivo de lo que hay en el carrito
	let tipoPrecio = $state('mayor');
	let linea = $state('');
	let medio = $state('');
	let envio = $state('');
	let limite = $state('');
	let enviando = $state(false);
	let error = $state('');
	let faltantes = $state([]);
	let hecho = $state(null);
	let clave = $state(claveUnica());
	let listo = false;

	const k = (ref, color) => `${ref}|${color}`;
	const enCarrito = (ref, color) => carrito.filter((c) => c.ref === ref && c.color === color).reduce((s, c) => s + c.cantidad, 0);
	const total = $derived(carrito.reduce((s, c) => s + c.precio * c.cantidad, 0));
	const unidades = $derived(carrito.reduce((s, c) => s + c.cantidad, 0));
	const excedidos = $derived(carrito.filter((c) => stock[k(c.ref, c.color)] !== undefined && enCarrito(c.ref, c.color) > stock[k(c.ref, c.color)]));
	const puede = $derived(!!cliente && carrito.length > 0 && !!linea && !!medio && !!limite && excedidos.length === 0 && !enviando);

	onMount(() => {
		try {
			const g = JSON.parse(sessionStorage.getItem('dg-borrador') || 'null');
			if (g) ({ cedula = '', carrito = [], linea = '', medio = '', envio = '', limite = '', tipoPrecio = 'mayor' } = g);
		} catch {}
		if (data.cedula) cedula = data.cedula;
		if (cedula) buscarCliente();
		listo = true;
	});
	$effect(() => {
		const borrador = JSON.stringify({ cedula, carrito, linea, medio, envio, limite, tipoPrecio });
		if (listo) try { sessionStorage.setItem('dg-borrador', borrador); } catch {}
	});

	// Existencias en vivo de las referencias del carrito.
	async function refrescarStock() {
		const refs = [...new Set(carrito.map((c) => c.ref))];
		const nuevo = {};
		await Promise.all(refs.map(async (ref) => {
			try {
				const r = await obtener('/api/referencia?ref=' + encodeURIComponent(ref));
				for (const c of r.colores) nuevo[k(c.ref, c.color)] = c.cantidad;
				for (const c of carrito) if (c.ref === ref && nuevo[k(c.ref, c.color)] === undefined) nuevo[k(c.ref, c.color)] = 0;
			} catch {}
		}));
		stock = nuevo;
	}
	$effect(() => {
		vivo.inventario;
		carrito.length;
		untrack(() => refrescarStock());
	});

	async function buscarCliente() {
		const c = cedula.trim();
		cliente = null; noExiste = false;
		if (!c) return;
		buscando = true;
		try {
			cliente = await obtener('/api/cliente?cedula=' + encodeURIComponent(c));
			if (cliente.abierto?.fecha_limite && !limite) limite = paraInput(cliente.abierto.fecha_limite);
		} catch (e) {
			if (e.status === 404) noExiste = true; else fallo(e.message);
		} finally { buscando = false; }
	}

	function agregar(item) {
		error = ''; faltantes = [];
		const igual = carrito.find((c) => c.ref === item.ref && c.color === item.color && c.tipo_precio === item.tipo_precio);
		if (igual) igual.cantidad += item.cantidad;
		else carrito.push(item);
		stock[k(item.ref, item.color)] = item.disponible;
	}
	const quitar = (i) => carrito.splice(i, 1);
	function dias(n) {
		const d = new Date(Date.now() + n * 86400000);
		limite = paraInput(d.toISOString()).slice(0, 11) + '18:00';
	}

	async function confirmar() {
		if (!puede) return;
		enviando = true; error = ''; faltantes = [];
		try {
			const r = await accion('pedido.crear', {
				cedula: cliente.cedula, linea, medio_conocimiento: medio, envio, fecha_limite: limite, clave,
				items: carrito.map(({ ref, color, cantidad, tipo_precio }) => ({ ref, color, cantidad, tipo_precio }))
			});
			hecho = { ...r, cliente: cliente.nombre, total, unidades };
			exito(r.agregado ? `Productos agregados al pedido #${r.id}` : `Pedido #${r.id} creado`);
			carrito = []; cedula = ''; cliente = null; envio = ''; limite = ''; clave = claveUnica();
			try { sessionStorage.removeItem('dg-borrador'); } catch {}
			window.scrollTo({ top: 0, behavior: 'smooth' });
		} catch (e) {
			error = e.message;
			faltantes = e.datos?.faltantes ?? [];
			if (e.status === 409) await refrescarStock();
		} finally { enviando = false; }
	}
</script>

<svelte:head><title>Nuevo pedido · Dulce Guadalupe</title></svelte:head>

<div class="encabezado">
	<div>
		<h1>Nuevo pedido</h1>
		<p>Las existencias se actualizan en vivo. El inventario se descuenta al confirmar, todo o nada.</p>
	</div>
</div>

{#if hecho}
	<div class="panel exito">
		<span class="ok"><Icono n="check" t={26} /></span>
		<div class="crece">
			<h2>{hecho.agregado ? 'Productos agregados al separado abierto' : 'Pedido creado'} · #{hecho.id}</h2>
			<p class="tenue">{hecho.cliente} · {hecho.unidades} unidades · {cop(hecho.total)}. El separador ya lo ve en su pantalla.</p>
		</div>
		<a class="btn" href="/pedidos/{hecho.id}">Ver pedido</a>
		<button class="btn primario" onclick={() => (hecho = null)}>Crear otro</button>
	</div>
{/if}

<div class="lienzo">
	<div class="pila">
		<section class="panel">
			<header><h2><span class="paso">1</span> Cliente</h2></header>
			<form class="fila" onsubmit={(e) => { e.preventDefault(); buscarCliente(); }}>
				<input class="crece" bind:value={cedula} placeholder="Cédula del cliente" inputmode="numeric" oninput={() => { cliente = null; noExiste = false; }} />
				<button class="btn" disabled={buscando || !cedula.trim()}><Icono n="buscar" /> {buscando ? 'Buscando…' : 'Buscar'}</button>
				<button type="button" class="btn fantasma" onclick={() => (registrar = true)}><Icono n="mas" /> Registrar</button>
			</form>
			{#if cliente}
				<div class="cliente">
					<span class="ok chica"><Icono n="usuario" /></span>
					<div class="crece"><b>{cliente.nombre}</b><br /><small class="tenue">{cliente.cedula}{cliente.telefono ? ' · ' + cliente.telefono : ''}{cliente.ciudad ? ' · ' + cliente.ciudad : ''}</small></div>
					{#if cliente.abierto}
						<a class="chip ambar" href="/pedidos/{cliente.abierto.id}" target="_blank" rel="noopener">Tiene el separado #{cliente.abierto.id} abierto</a>
					{:else if cliente.pedidos === 0}
						<span class="chip teal">Cliente nuevo</span>
					{/if}
				</div>
				{#if cliente.abierto}
					<p class="chico tenue" style="margin-top:8px">Lo que agregues se suma a ese separado y se actualiza su fecha límite.</p>
				{/if}
			{:else if noExiste}
				<div class="aviso ambar fila entre" style="margin-top:12px">
					<span>No hay un cliente con la cédula {cedula}.</span>
					<button class="btn mini" onclick={() => (registrar = true)}>Registrarlo ahora</button>
				</div>
			{/if}
		</section>

		<section class="panel" style="position:relative; z-index:2">
			<header><h2><span class="paso">2</span> Productos</h2></header>
			<SelectorProducto alAgregar={agregar} {enCarrito} bind:tipoPrecio />
		</section>

		<section class="panel">
			<header><h2><span class="paso">3</span> Datos del separado</h2></header>
			<div class="rejilla cols-2">
				<label class="campo">Línea *
					<select bind:value={linea}><option value="">Selecciona una línea</option>{#each LINEAS as l}<option>{l}</option>{/each}</select>
				</label>
				<label class="campo">¿Cómo conoció a Dulce Guadalupe? *
					<select bind:value={medio}><option value="">Selecciona un medio</option>{#each MEDIOS as m}<option>{m}</option>{/each}</select>
				</label>
				<label class="campo">Fecha límite *
					<input type="datetime-local" bind:value={limite} min={paraInput()} />
				</label>
				<div class="campo">Atajos
					<div class="fila">{#each [3, 8, 15, 30] as n}<button type="button" class="btn mini" onclick={() => dias(n)}>+{n} días</button>{/each}</div>
				</div>
				<label class="campo" style="grid-column:1/-1">Envío
					<input bind:value={envio} placeholder="Dirección o indicaciones de envío" />
				</label>
			</div>
		</section>
	</div>

	<aside class="panel resumen">
		<header><h2>Pedido</h2><span class="chip rosa">{unidades} unidades</span></header>
		{#if carrito.length}
			<ul>
				{#each carrito as c, i (c.ref + c.color + c.tipo_precio)}
					{@const hay = stock[k(c.ref, c.color)]}
					{@const mal = hay !== undefined && enCarrito(c.ref, c.color) > hay}
					<li class:mal>
						<div class="crece">
							<b class="mono">{c.ref}</b> <span>{c.color}</span><br />
							<small class="tenue">{c.tipo_precio === 'detal' ? 'Detal' : 'Mayor'} · {cop(c.precio)}{#if hay !== undefined} · quedan {hay}{/if}</small>
							{#if mal}<br /><small class="rojo">Ya no alcanza: solo quedan {hay}.</small>{/if}
						</div>
						<input type="number" min="1" bind:value={c.cantidad} onchange={() => { c.cantidad = Math.max(1, Math.floor(Number(c.cantidad) || 1)); }} aria-label="Cantidad de {c.ref} {c.color}" />
						<span class="mono sub">{cop(c.precio * c.cantidad)}</span>
						<button class="btn fantasma mini" onclick={() => quitar(i)} aria-label="Quitar"><Icono n="x" t={15} /></button>
					</li>
				{/each}
			</ul>
		{:else}
			<div class="vacio">Busca una referencia y agrega productos.</div>
		{/if}

		<div class="total"><span>Total</span><b class="mono">{cop(total)}</b></div>
		{#if limite}<p class="chico tenue">{restante(limite + ':00-05:00', vivo.ahora).texto}</p>{/if}

		{#if error}
			<div class="aviso rojo" role="alert">
				{#if faltantes.length}
					<b>No se creó el pedido: otro asesor tomó parte del inventario.</b>
					<ul class="falt">{#each faltantes as f}<li><span class="mono">{f.ref}</span> {f.color}: pediste {f.pedido}, quedan {f.disponible}</li>{/each}</ul>
					Ajusta las cantidades y confirma de nuevo.
				{:else}{error}{/if}
			</div>
		{/if}

		<button class="btn primario grande bloque" disabled={!puede} onclick={confirmar}>
			{enviando ? 'Guardando…' : cliente?.abierto ? `Agregar al separado #${cliente.abierto.id}` : 'Confirmar pedido'}
		</button>
		{#if !puede && !enviando}
			<p class="chico tenue centro">
				{!cliente ? 'Falta el cliente.' : !carrito.length ? 'Falta agregar productos.' : excedidos.length ? 'Hay productos que ya no alcanzan.' : 'Faltan línea, medio o fecha límite.'}
			</p>
		{/if}
	</aside>
</div>

<ClienteForm bind:abierto={registrar} cedulaInicial={cedula} alGuardar={(c) => { cedula = c.cedula; buscarCliente(); }} />

<style>
	.lienzo { display: grid; grid-template-columns: minmax(0, 1fr) 400px; gap: 16px; align-items: start; }
	@media (max-width: 1150px) { .lienzo { grid-template-columns: 1fr; } }
	.paso { display: inline-grid; place-items: center; width: 24px; height: 24px; border-radius: 8px; font-size: 0.78rem; margin-right: 6px; background: linear-gradient(135deg, #b0052f, var(--vino)); color: #fff; }
	.cliente { display: flex; align-items: center; gap: 12px; margin-top: 12px; padding: 12px; border-radius: 13px; background: var(--panel-2); border: 1px solid var(--borde); flex-wrap: wrap; }
	.ok { display: grid; place-items: center; width: 48px; height: 48px; border-radius: 50%; background: color-mix(in srgb, var(--verde) 18%, transparent); color: var(--verde); flex: none; }
	.ok.chica { width: 38px; height: 38px; background: color-mix(in srgb, var(--teal) 18%, transparent); color: var(--teal); }
	.exito { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; margin-bottom: 16px; border-color: color-mix(in srgb, var(--verde) 50%, transparent); animation: entrar 0.3s ease-out; }
	.resumen { position: sticky; top: 20px; display: flex; flex-direction: column; gap: 12px; }
	.resumen > header { margin-bottom: 0; }
	.resumen ul { list-style: none; margin: 0; padding: 0; max-height: 46vh; overflow: auto; }
	.resumen li { display: flex; align-items: center; gap: 8px; padding: 10px 0; border-bottom: 1px solid var(--borde); animation: entrar 0.2s ease-out; }
	.resumen li.mal { background: color-mix(in srgb, var(--rojo) 9%, transparent); margin: 0 -8px; padding: 10px 8px; border-radius: 10px; }
	.resumen li input { width: 62px; text-align: center; padding: 7px 4px; font-family: var(--mono); }
	.sub { min-width: 84px; text-align: right; font-size: 0.86rem; }
	.rojo { color: var(--rojo); }
	.total { display: flex; justify-content: space-between; align-items: baseline; padding-top: 6px; }
	.total b { font-size: 1.7rem; color: var(--rosa); }
	.falt { margin: 6px 0; padding-left: 18px; }
</style>
