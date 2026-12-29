<script>
	import Icono from '$lib/components/Icono.svelte';
	import { exito, fallo } from '$lib/vivo.svelte.js';
	import { accion, cop, num } from '$lib/util.js';

	let { data } = $props();
	const rol = $derived(data.usuario.rol);
	let vista = $state('disponible');
	$effect(() => { vista = data.vista; });
	let q = $state('');
	let soloConStock = $state(true);
	let tope = $state(200);

	const t = $derived(q.trim().toUpperCase());
	const coincide = (r) => !t || r.ref.toUpperCase().includes(t) || (r.color ?? '').toUpperCase().includes(t) || (r.tipo_prenda ?? '').toUpperCase().includes(t) || String(r.pedido_id ?? '').includes(t) || (r.cliente ?? '').toUpperCase().includes(t);
	const disp = $derived(data.disponible.filter((r) => coincide(r) && (!soloConStock || r.cantidad > 0)));
	const sep = $derived(data.separados.filter(coincide));
	const uni = $derived(data.unificado.filter((r) => coincide(r) && (!soloConStock || r.total > 0)));
	const tot = $derived({
		disp: data.disponible.reduce((s, r) => s + r.cantidad, 0),
		sep: data.separados.reduce((s, r) => s + r.cantidad, 0)
	});
	$effect(() => { vista; q; tope = 200; });

	// --- ingreso de mercancía ---
	let dlg = $state();
	let f = $state({});
	let guardando = $state(false);
	let error = $state('');
	function abrirIngreso(base = {}) {
		f = { ref: base.ref ?? '', tipo_prenda: base.tipo_prenda ?? '', color: base.color ?? '', cantidad: '', precio_detal: base.precio_detal ?? '', precio_mayor: base.precio_mayor ?? '' };
		error = ''; dlg.showModal();
	}
	async function ingresar(e) {
		e.preventDefault();
		if (guardando) return;
		guardando = true; error = '';
		try { await accion('inventario.agregar', f); exito(`Ingresadas ${f.cantidad} × ${f.ref.toUpperCase()} ${f.color.toUpperCase()}`); dlg.close(); }
		catch (err) { error = err.message; }
		finally { guardando = false; }
	}
	// --- ajuste (admin) ---
	let dlgA = $state();
	let a = $state(null);
	function abrirAjuste(r) { a = { ...r, aplicar_a_ref: true }; error = ''; dlgA.showModal(); }
	async function ajustar(e) {
		e.preventDefault();
		if (guardando) return;
		guardando = true; error = '';
		try {
			await accion('inventario.editar', { id: a.id, cantidad: a.cantidad, precio_detal: a.precio_detal, precio_mayor: a.precio_mayor, tipo_prenda: a.tipo_prenda, aplicar_a_ref: a.aplicar_a_ref });
			exito('Inventario ajustado'); dlgA.close();
		} catch (err) { error = err.message; }
		finally { guardando = false; }
	}
</script>

<svelte:head><title>Inventario · Dulce Guadalupe</title></svelte:head>

<div class="encabezado">
	<div><h1>Inventario</h1><p>Disponible, separado y unificado, sincronizados en tiempo real.</p></div>
	<div class="fila">
		{#if rol !== 'asesor' || vista === 'disponible'}<a class="btn" href="/api/exportar/{vista}" download><Icono n="descargar" t={16} /> Exportar a Excel</a>{/if}
		{#if rol !== 'asesor'}<button class="btn primario" onclick={() => abrirIngreso()}><Icono n="mas" t={16} /> Ingresar mercancía</button>{/if}
	</div>
</div>

<div class="fila" style="margin-bottom:14px">
	<div class="pestanas">
		<button class:activa={vista === 'disponible'} onclick={() => (vista = 'disponible')}>Disponible <b>{num(tot.disp)}</b></button>
		<button class:activa={vista === 'separados'} onclick={() => (vista = 'separados')}>Separados <b>{num(tot.sep)}</b></button>
		<button class:activa={vista === 'unificado'} onclick={() => (vista = 'unificado')}>Unificado <b>{num(tot.disp + tot.sep)}</b></button>
	</div>
	<input class="crece" style="min-width:200px" bind:value={q} placeholder="Filtrar por referencia, color, tipo{vista === 'separados' ? ', pedido o cliente' : ''}" />
	{#if vista !== 'separados'}<label class="fila chico"><input type="checkbox" bind:checked={soloConStock} /> Solo con existencias</label>{/if}
</div>

<div class="panel ajustado">
	<div class="tabla-caja">
		{#if vista === 'disponible'}
			<table>
				<thead><tr><th>Referencia</th><th>Tipo</th><th>Color</th><th class="der">Disponible</th><th class="der">Por mayor</th><th class="der">Al detal</th><th></th></tr></thead>
				<tbody>
					{#each disp.slice(0, tope) as r (r.id)}
						<tr>
							<td><b class="mono">{r.ref}</b></td><td class="tenue">{r.tipo_prenda}</td><td>{r.color}</td>
							<td class="der"><span class="mono cant" class:cero={r.cantidad === 0} class:poco={r.cantidad > 0 && r.cantidad <= 2}>{r.cantidad}</span></td>
							<td class="der mono">{cop(r.precio_mayor)}</td><td class="der mono">{cop(r.precio_detal)}</td>
							<td class="der">
								{#if rol !== 'asesor'}<button class="btn fantasma mini" title="Ingresar más unidades" onclick={() => abrirIngreso(r)}><Icono n="mas" t={15} /></button>{/if}
								{#if rol === 'admin'}<button class="btn fantasma mini" title="Ajustar" onclick={() => abrirAjuste(r)}><Icono n="editar" t={15} /></button>{/if}
							</td>
						</tr>
					{:else}<tr><td colspan="7" class="vacio">Nada coincide con el filtro.</td></tr>{/each}
				</tbody>
			</table>
			{#if disp.length > tope}<div class="mas"><button class="btn mini" onclick={() => (tope += 300)}>Mostrar más ({disp.length - tope} restantes)</button></div>{/if}
		{:else if vista === 'separados'}
			<table>
				<thead><tr><th>Pedido</th><th>Cliente</th><th>Referencia</th><th>Color</th><th class="der">Separado</th><th>Estado</th></tr></thead>
				<tbody>
					{#each sep.slice(0, tope) as r (r.pedido_id + r.ref + r.color)}
						<tr>
							<td><a class="mono" href="/pedidos/{r.pedido_id}"><b>#{r.pedido_id}</b></a></td>
							<td>{r.cliente ?? '—'}</td><td><b class="mono">{r.ref}</b></td><td>{r.color}</td>
							<td class="der mono cant">{r.cantidad}</td>
							<td><span class="chip {r.separado ? 'verde' : 'ambar'}">{r.separado ? 'Separado' : 'Pendiente'}</span></td>
						</tr>
					{:else}<tr><td colspan="6" class="vacio">Nada coincide con el filtro.</td></tr>{/each}
				</tbody>
			</table>
			{#if sep.length > tope}<div class="mas"><button class="btn mini" onclick={() => (tope += 300)}>Mostrar más ({sep.length - tope} restantes)</button></div>{/if}
		{:else}
			<table>
				<thead><tr><th>Referencia</th><th>Tipo de prenda</th><th class="der">Disponible</th><th class="der">Separado</th><th class="der">Total</th></tr></thead>
				<tbody>
					{#each uni.slice(0, tope) as r (r.ref)}
						<tr>
							<td><b class="mono">{r.ref}</b></td><td class="tenue">{r.tipo_prenda}</td>
							<td class="der mono">{r.disponible}</td><td class="der mono" style="color:var(--rosa)">{r.separado}</td>
							<td class="der mono cant" class:cero={r.total === 0}>{r.total}</td>
						</tr>
					{:else}<tr><td colspan="5" class="vacio">Nada coincide con el filtro.</td></tr>{/each}
				</tbody>
			</table>
			{#if uni.length > tope}<div class="mas"><button class="btn mini" onclick={() => (tope += 300)}>Mostrar más ({uni.length - tope} restantes)</button></div>{/if}
		{/if}
	</div>
</div>

<dialog bind:this={dlg}>
	<form onsubmit={ingresar}>
		<h2>Ingresar mercancía</h2>
		<p class="tenue chico" style="margin-bottom:12px">Si la referencia y el color ya existen, las unidades se suman. Si son nuevos, se crean.</p>
		<div class="rejilla cols-2">
			<label class="campo">Referencia *<input bind:value={f.ref} required style="text-transform:uppercase" /></label>
			<label class="campo">Color *<input bind:value={f.color} required style="text-transform:uppercase" /></label>
			<label class="campo">Tipo de prenda<input bind:value={f.tipo_prenda} placeholder="BLUSA, BODY, CONJUNTO…" style="text-transform:uppercase" /></label>
			<label class="campo">Cantidad a ingresar *<input type="number" min="1" bind:value={f.cantidad} required /></label>
			<label class="campo">Precio por mayor<input type="number" min="0" step="any" bind:value={f.precio_mayor} placeholder="Solo si es nuevo" /></label>
			<label class="campo">Precio al detal<input type="number" min="0" step="any" bind:value={f.precio_detal} placeholder="Solo si es nuevo" /></label>
		</div>
		{#if error}<div class="aviso rojo" style="margin-top:12px">{error}</div>{/if}
		<div class="acciones"><button type="button" class="btn fantasma" onclick={() => dlg.close()}>Cancelar</button><button class="btn primario" disabled={guardando}>Ingresar</button></div>
	</form>
</dialog>

<dialog bind:this={dlgA}>
	{#if a}
		<form onsubmit={ajustar}>
			<h2>Ajustar <span class="mono">{a.ref}</span> · {a.color}</h2>
			<div class="rejilla cols-2">
				<label class="campo">Cantidad disponible<input type="number" min="0" bind:value={a.cantidad} required /></label>
				<label class="campo">Tipo de prenda<input bind:value={a.tipo_prenda} style="text-transform:uppercase" /></label>
				<label class="campo">Precio por mayor<input type="number" min="0" step="any" bind:value={a.precio_mayor} required /></label>
				<label class="campo">Precio al detal<input type="number" min="0" step="any" bind:value={a.precio_detal} required /></label>
			</div>
			<label class="fila chico" style="margin-top:12px"><input type="checkbox" bind:checked={a.aplicar_a_ref} /> Aplicar precios y tipo a todos los colores de {a.ref}</label>
			{#if error}<div class="aviso rojo" style="margin-top:12px">{error}</div>{/if}
			<div class="acciones"><button type="button" class="btn fantasma" onclick={() => dlgA.close()}>Cancelar</button><button class="btn primario" disabled={guardando}>Guardar ajuste</button></div>
		</form>
	{/if}
</dialog>

<style>
	.cant { font-weight: 600; color: var(--teal); font-size: 1rem; }
	.cant.poco { color: var(--ambar); } .cant.cero { color: var(--tenue); }
	.mas { padding: 12px; text-align: center; border-top: 1px solid var(--borde); }
</style>
