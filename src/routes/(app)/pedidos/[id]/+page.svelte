<script>
	import Icono from '$lib/components/Icono.svelte';
	import SelectorProducto from '$lib/components/SelectorProducto.svelte';
	import { vivo, exito, fallo } from '$lib/vivo.svelte.js';
	import { accion, obtener, cop, fecha, hace, restante, paraInput, LINEAS } from '$lib/util.js';

	let { data } = $props();
	const p = $derived(data.pedido);
	const rol = $derived(data.usuario.rol);
	const abierto = $derived(p.estado === 'abierto');
	const v = $derived(restante(p.fecha_limite, vivo.ahora));
	const unidades = $derived(p.lineas.reduce((s, l) => s + l.cantidad, 0));
	const pendientes = $derived(p.lineas.filter((l) => !l.separado).reduce((s, l) => s + l.cantidad, 0));

	let ocupado = $state('');
	let agregando = $state(false);
	let nuevos = $state([]);
	let tipoPrecio = $state('mayor');
	let confirmar = $state(null); // { titulo, texto, boton, hacer }
	let dlg = $state();
	let editar = $state(false);
	let f = $state({});
	let dlgEditar = $state();
	let cedulaNueva = $state('');

	async function hacer(nombre, datos, ok) {
		if (ocupado) return;
		ocupado = nombre;
		try { await accion(nombre, datos); if (ok) exito(ok); return true; }
		catch (e) { fallo(e.message); return false; }
		finally { ocupado = ''; }
	}
	function pedir(c) { confirmar = c; dlg.showModal(); }
	async function aceptar() { const c = confirmar; dlg.close(); await c.hacer(); }

	const enLista = (ref, color) => nuevos.filter((c) => c.ref === ref && c.color === color).reduce((s, c) => s + c.cantidad, 0);
	function sumar(item) {
		const igual = nuevos.find((c) => c.ref === item.ref && c.color === item.color && c.tipo_precio === item.tipo_precio);
		if (igual) igual.cantidad += item.cantidad; else nuevos.push(item);
	}
	async function guardarNuevos() {
		const ok = await hacer('pedido.agregarLineas', { id: p.id, items: nuevos.map(({ ref, color, cantidad, tipo_precio }) => ({ ref, color, cantidad, tipo_precio })) }, 'Productos agregados');
		if (ok) { nuevos = []; agregando = false; }
	}
	function abrirEditar() {
		f = { observaciones: p.observaciones ?? '', envio: p.envio ?? '', linea: p.linea ?? '', fecha_limite: p.fecha_limite ? paraInput(p.fecha_limite) : '' };
		cedulaNueva = p.cliente_cedula ?? '';
		editar = true; dlgEditar.showModal();
	}
	async function guardarEditar(e) {
		e.preventDefault();
		const datos = { id: p.id, observaciones: f.observaciones };
		if (rol !== 'separador') {
			Object.assign(datos, { envio: f.envio, linea: f.linea });
			if (f.fecha_limite) datos.fecha_limite = f.fecha_limite;
			if (cedulaNueva.trim() && cedulaNueva.trim() !== (p.cliente_cedula ?? '')) datos.cedula = cedulaNueva.trim();
		}
		if (await hacer('pedido.editar', datos, 'Pedido actualizado')) dlgEditar.close();
	}
	let dlgPrecio = $state();
	let lp = $state(null);
	function precio(l) { lp = { id: l.id, nombre: `${l.ref} ${l.color}`, valor: l.precio_unitario || '' }; dlgPrecio.showModal(); }
	async function guardarPrecio(e) {
		e.preventDefault();
		if (await hacer('linea.precio', { linea_id: lp.id, precio: Number(lp.valor) }, 'Precio actualizado')) dlgPrecio.close();
	}
</script>

<svelte:head><title>Pedido #{p.id} · Dulce Guadalupe</title></svelte:head>

<div class="encabezado">
	<div>
		<a class="chico tenue" href="/pedidos">← Pedidos</a>
		<h1 class="fila">Pedido <span class="mono">#{p.id}</span>
			<span class="chip {p.estado === 'abierto' ? 'verde' : p.estado === 'cerrado' ? 'teal' : 'rojo'}">{p.estado === 'abierto' ? 'Abierto' : p.estado === 'cerrado' ? 'Cerrado' : 'Eliminado'}</span>
			{#if abierto}<span class="chip {v.tono}">{v.texto}</span>{/if}
			{#if p.importado}<span class="chip gris">Importado</span>{/if}
		</h1>
	</div>
	<div class="fila">
		<button class="btn" onclick={abrirEditar}><Icono n="editar" t={16} /> Editar datos</button>
		{#if abierto && rol !== 'separador'}<button class="btn teal" onclick={() => (agregando = !agregando)}><Icono n="mas" t={16} /> Agregar productos</button>{/if}
		{#if abierto && rol !== 'asesor'}
			<button class="btn" disabled={!!ocupado} onclick={() => pedir({ titulo: `Cerrar el pedido #${p.id}`, texto: 'Se marca como entregado / facturado. Las unidades salen definitivamente del inventario.', boton: 'Cerrar pedido', hacer: () => hacer('pedido.cerrar', { id: p.id }, 'Pedido cerrado') })}><Icono n="check" t={16} /> Cerrar</button>
		{/if}
		{#if abierto && rol === 'admin'}
			<button class="btn peligro" disabled={!!ocupado} onclick={() => pedir({ titulo: `Eliminar el pedido #${p.id}`, texto: `Las ${unidades} unidades vuelven al inventario disponible y el separador recibe el aviso para desarmarlo.`, boton: 'Eliminar pedido', peligro: true, hacer: () => hacer('pedido.eliminar', { id: p.id }, 'Pedido eliminado; inventario devuelto') })}><Icono n="basura" t={16} /> Eliminar</button>
		{/if}
		{#if p.estado === 'cerrado' && rol === 'admin'}<button class="btn" disabled={!!ocupado} onclick={() => hacer('pedido.reabrir', { id: p.id }, 'Pedido reabierto')}>Reabrir</button>{/if}
		{#if p.estado === 'eliminado' && !p.desarmado && rol !== 'asesor'}<button class="btn teal" disabled={!!ocupado} onclick={() => hacer('pedido.desarmado', { id: p.id }, 'Marcado como desarmado')}>Marcar desarmado</button>{/if}
	</div>
</div>

{#if p.estado === 'eliminado' && !p.desarmado}<div class="aviso ambar" style="margin-bottom:14px">Este pedido fue eliminado. Falta desarmarlo y devolver las prendas a su lugar.</div>{/if}

<div class="lienzo">
	<div class="pila">
		{#if agregando && abierto}
			<section class="panel" style="position:relative; z-index:2; border-color: color-mix(in srgb, var(--teal) 50%, transparent)">
				<header><h2>Agregar productos al pedido</h2><button class="btn fantasma mini" onclick={() => (agregando = false)} aria-label="Cerrar"><Icono n="x" t={15} /></button></header>
				<SelectorProducto alAgregar={sumar} enCarrito={enLista} bind:tipoPrecio />
				{#if nuevos.length}
					<div class="porAgregar">
						{#each nuevos as n, i (n.ref + n.color + n.tipo_precio)}
							<span class="chip liso">{n.cantidad} × <b class="mono">{n.ref}</b> {n.color} <button class="xmini" onclick={() => nuevos.splice(i, 1)} aria-label="Quitar">×</button></span>
						{/each}
					</div>
					<button class="btn primario" disabled={!!ocupado} onclick={guardarNuevos}>{ocupado ? 'Guardando…' : `Confirmar ${nuevos.reduce((s, n) => s + n.cantidad, 0)} unidades`}</button>
				{/if}
			</section>
		{/if}

		<section class="panel ajustado">
			<div class="tabla-caja">
				<table>
					<thead><tr><th>Referencia</th><th>Color</th><th class="der">Cant.</th><th class="der">Precio</th><th class="der">Subtotal</th><th>Separación</th><th></th></tr></thead>
					<tbody>
						{#each p.lineas as l (l.id)}
							<tr>
								<td><b class="mono">{l.ref}</b><br /><small class="tenue">{l.tipo_prenda}</small></td>
								<td>{l.color}</td>
								<td class="der mono">{l.cantidad}</td>
								<td class="der mono">{l.precio_unitario ? cop(l.precio_unitario) : '—'}{#if rol === 'admin'} <button class="xmini" title="Cambiar precio" onclick={() => precio(l)}>✎</button>{/if}</td>
								<td class="der mono">{l.subtotal ? cop(l.subtotal) : '—'}</td>
								<td>
									{#if abierto && rol !== 'asesor'}
										<label class="fila chico"><input type="checkbox" checked={!!l.separado} disabled={!!ocupado} onchange={(e) => hacer('linea.separar', { linea_id: l.id, valor: e.currentTarget.checked })} /> {l.separado ? 'Separado' : 'Pendiente'}</label>
									{:else}
										<span class="chip {l.separado ? 'verde' : 'ambar'}">{l.separado ? 'Separado' : 'Pendiente'}</span>
									{/if}
								</td>
								<td class="der">
									{#if abierto}
										<button class="btn fantasma mini" disabled={!!ocupado} title="Quitar y devolver al inventario"
											onclick={() => pedir({ titulo: 'Quitar producto', texto: `${l.cantidad} × ${l.ref} ${l.color} vuelven al inventario disponible.`, boton: 'Quitar', peligro: true, hacer: () => hacer('pedido.quitarLinea', { linea_id: l.id }, 'Producto devuelto al inventario') })}>
											<Icono n="basura" t={15} />
										</button>
									{/if}
								</td>
							</tr>
						{:else}
							<tr><td colspan="7" class="vacio">Este pedido no tiene productos.</td></tr>
						{/each}
					</tbody>
				</table>
			</div>
		</section>

		<section class="panel">
			<header><h2>Historial del pedido</h2></header>
			{#each p.historial as h (h.id)}
				<div class="hist"><span class="crece">{h.mensaje}</span><small class="tenue">{h.usuario} · {hace(h.fecha, vivo.ahora)}</small></div>
			{:else}
				<p class="tenue">Sin movimientos registrados en este sistema.</p>
			{/each}
		</section>
	</div>

	<aside class="pila">
		<section class="panel">
			<div class="grande mono">{cop(p.total)}</div>
			<p class="tenue">{unidades} unidades · {p.lineas.length} {p.lineas.length === 1 ? 'producto' : 'productos'}</p>
			{#if abierto}
				<div class="riel"><i style="width:{unidades ? ((unidades - pendientes) / unidades) * 100 : 0}%"></i></div>
				<p class="chico tenue">{pendientes ? `Faltan ${pendientes} unidades por separar` : 'Todo separado'}</p>
				{#if pendientes && rol !== 'asesor'}<button class="btn mini bloque" style="margin-top:10px" disabled={!!ocupado} onclick={() => hacer('pedido.separarTodo', { id: p.id }, 'Pedido separado')}>Marcar todo como separado</button>{/if}
			{/if}
		</section>
		<section class="panel datos">
			<h3>Cliente</h3>
			{#if p.cliente}
				<p><b>{p.cliente}</b></p><p class="tenue">{p.cliente_cedula}{p.telefono ? ' · ' + p.telefono : ''}</p>
				{#if p.ciudad || p.direccion}<p class="tenue">{[p.ciudad, p.direccion].filter(Boolean).join(' · ')}</p>{/if}
			{:else}
				<p class="tenue">Por asignar. Usa «Editar datos» para vincular la cédula.</p>
			{/if}
			<h3>Separado</h3>
			<dl>
				<dt>Creado</dt><dd>{p.importado ? 'Sistema anterior' : fecha(p.fecha_pedido)}</dd>
				<dt>Fecha límite</dt><dd>{fecha(p.fecha_limite)}</dd>
				<dt>Asesor</dt><dd>{p.creado_por_nombre || '—'}</dd>
				<dt>Línea</dt><dd>{p.linea || '—'}</dd>
				<dt>Medio</dt><dd>{p.medio_conocimiento || '—'}</dd>
				<dt>Envío</dt><dd>{p.envio || '—'}</dd>
			</dl>
			<h3>Observaciones</h3>
			<p class={p.observaciones ? '' : 'tenue'}>{p.observaciones || 'Sin observaciones.'}</p>
		</section>
	</aside>
</div>

<dialog bind:this={dlg}>
	{#if confirmar}
		<h2>{confirmar.titulo}</h2>
		<p class="tenue">{confirmar.texto}</p>
		<div class="acciones">
			<button class="btn fantasma" onclick={() => dlg.close()}>Cancelar</button>
			<button class="btn {confirmar.peligro ? 'peligro' : 'primario'}" onclick={aceptar}>{confirmar.boton}</button>
		</div>
	{/if}
</dialog>

<dialog bind:this={dlgPrecio}>
	{#if lp}
		<form onsubmit={guardarPrecio}>
			<h2>Precio unitario · <span class="mono">{lp.nombre}</span></h2>
			<label class="campo">Precio por unidad (COP)<input type="number" min="0" step="any" bind:value={lp.valor} required /></label>
			<div class="acciones">
				<button type="button" class="btn fantasma" onclick={() => dlgPrecio.close()}>Cancelar</button>
				<button class="btn primario" disabled={!!ocupado}>Guardar precio</button>
			</div>
		</form>
	{/if}
</dialog>

<dialog bind:this={dlgEditar} onclose={() => (editar = false)}>
	{#if editar}
		<form onsubmit={guardarEditar}>
			<h2>Editar pedido #{p.id}</h2>
			<div class="pila">
				{#if rol !== 'separador'}
					<label class="campo">Cédula del cliente<input bind:value={cedulaNueva} inputmode="numeric" placeholder="Cédula de un cliente registrado" /></label>
					<div class="rejilla cols-2">
						<label class="campo">Fecha límite<input type="datetime-local" bind:value={f.fecha_limite} /></label>
						<label class="campo">Línea<select bind:value={f.linea}><option value="">Sin línea</option>{#each LINEAS as l}<option>{l}</option>{/each}</select></label>
					</div>
					<label class="campo">Envío<input bind:value={f.envio} /></label>
				{/if}
				<label class="campo">Observaciones<textarea rows="4" bind:value={f.observaciones}></textarea></label>
			</div>
			<div class="acciones">
				<button type="button" class="btn fantasma" onclick={() => dlgEditar.close()}>Cancelar</button>
				<button class="btn primario" disabled={!!ocupado}>Guardar</button>
			</div>
		</form>
	{/if}
</dialog>

<style>
	.lienzo { display: grid; grid-template-columns: minmax(0, 1fr) 340px; gap: 16px; align-items: start; }
	@media (max-width: 1100px) { .lienzo { grid-template-columns: 1fr; } }
	.grande { font-size: 2rem; font-weight: 600; color: var(--rosa); }
	.riel { height: 8px; border-radius: 99px; background: var(--panel-2); margin: 12px 0 6px; overflow: hidden; }
	.riel i { display: block; height: 100%; background: linear-gradient(90deg, var(--teal-hondo), var(--teal)); transition: width 0.4s; }
	.datos h3 { color: var(--tenue); text-transform: uppercase; letter-spacing: 0.1em; font-size: 0.72rem; margin: 14px 0 6px; }
	.datos h3:first-child { margin-top: 0; }
	dl { display: grid; grid-template-columns: auto 1fr; gap: 5px 14px; margin: 0; }
	dt { color: var(--tenue); } dd { margin: 0; text-align: right; overflow-wrap: anywhere; }
	.hist { display: flex; gap: 12px; padding: 8px 0; border-bottom: 1px solid var(--borde); align-items: baseline; }
	.hist:last-child { border-bottom: 0; }
	.porAgregar { display: flex; flex-wrap: wrap; gap: 6px; margin: 14px 0; }
	.xmini { border: 0; background: transparent; color: var(--tenue); cursor: pointer; font-size: 0.95rem; padding: 0 3px; }
	.xmini:hover { color: var(--rosa); }
</style>
