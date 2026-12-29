<script>
	// Buscador de referencia + colores con existencias en vivo. Entrega { ref, color, cantidad, tipo_precio, ... }.
	import Icono from './Icono.svelte';
	import { obtener, cop } from '$lib/util.js';
	import { vivo } from '$lib/vivo.svelte.js';

	let { alAgregar = () => {}, enCarrito = () => 0, tipoPrecio = $bindable('mayor') } = $props();

	let texto = $state('');
	let sugerencias = $state([]);
	let indice = $state(0);
	let abierta = $state(false);
	let prod = $state(null);
	let color = $state('');
	let cantidad = $state(1);
	let cargando = $state(false);
	let error = $state('');
	let entrada = $state();
	let temporizador;
	let turno = 0;

	function alEscribir() {
		clearTimeout(temporizador);
		error = '';
		const q = texto.trim();
		if (!q) { sugerencias = []; abierta = false; return; }
		temporizador = setTimeout(async () => {
			const mio = ++turno;
			try {
				const r = await obtener('/api/referencias?q=' + encodeURIComponent(q));
				if (mio !== turno) return;
				sugerencias = r; indice = 0; abierta = true;
			} catch { /* se reintenta al seguir escribiendo */ }
		}, 140);
	}

	async function elegir(ref) {
		abierta = false; cargando = true; error = '';
		try {
			prod = await obtener('/api/referencia?ref=' + encodeURIComponent(ref));
			texto = prod.ref;
			const primero = prod.colores.find((c) => c.cantidad - enCarrito(prod.ref, c.color) > 0);
			color = primero?.color ?? '';
			cantidad = 1;
		} catch (e) {
			prod = null; error = e.message;
		} finally { cargando = false; }
	}

	// Si alguien más mueve inventario, se refrescan las existencias de la referencia abierta.
	$effect(() => {
		vivo.inventario;
		const ref = prod?.ref;
		if (!ref) return;
		obtener('/api/referencia?ref=' + encodeURIComponent(ref)).then((r) => { if (prod?.ref === ref) prod = r; }).catch(() => {});
	});

	function tecla(e) {
		if (e.key === 'ArrowDown') { e.preventDefault(); indice = Math.min(indice + 1, sugerencias.length - 1); abierta = true; }
		else if (e.key === 'ArrowUp') { e.preventDefault(); indice = Math.max(indice - 1, 0); }
		else if (e.key === 'Enter') {
			e.preventDefault();
			if (abierta && sugerencias[indice]) elegir(sugerencias[indice].ref);
			else if (texto.trim()) elegir(texto.trim());
		} else if (e.key === 'Escape') abierta = false;
	}

	const sel = $derived(prod?.colores.find((c) => c.color === color));
	const libre = $derived(sel ? Math.max(0, sel.cantidad - enCarrito(sel.ref, sel.color)) : 0);
	const precio = $derived(sel ? (tipoPrecio === 'detal' ? sel.precio_detal : sel.precio_mayor) : 0);
	const valida = $derived(!!sel && Number.isInteger(Number(cantidad)) && cantidad >= 1 && cantidad <= libre);

	function agregar() {
		if (!valida) return;
		alAgregar({ ref: sel.ref, color: sel.color, tipo_prenda: sel.tipo_prenda, cantidad: Number(cantidad), tipo_precio: tipoPrecio, precio, disponible: sel.cantidad });
		cantidad = 1;
		const sig = prod.colores.find((c) => c.color !== sel.color && c.cantidad - enCarrito(c.ref, c.color) > 0);
		if (libre - 1 <= 0 && sig) color = sig.color;
		entrada?.focus(); entrada?.select();
	}
</script>

<div class="pila">
	<div class="buscador">
		<span class="lupa"><Icono n="buscar" /></span>
		<input bind:this={entrada} bind:value={texto} oninput={alEscribir} onkeydown={tecla} onfocus={() => sugerencias.length && (abierta = true)}
			onblur={() => setTimeout(() => (abierta = false), 160)} placeholder="Escribe la referencia (ej. TT255)" autocomplete="off" autocapitalize="characters" spellcheck="false" />
		{#if abierta && sugerencias.length}
			<ul class="lista">
				{#each sugerencias as s, i (s.ref)}
					<li>
						<button type="button" class:sobre={i === indice} onmousedown={(e) => { e.preventDefault(); elegir(s.ref); }}>
							<b class="mono">{s.ref}</b><span class="tenue crece">{s.tipo_prenda}</span>
							<span class="chip {s.disponible > 0 ? 'verde' : 'gris'}">{s.disponible} disp.</span>
						</button>
					</li>
				{/each}
			</ul>
		{:else if abierta && texto.trim()}
			<ul class="lista"><li class="vacio">No hay referencias que coincidan.</li></ul>
		{/if}
	</div>

	{#if error}<div class="aviso rojo">{error}</div>{/if}

	{#if prod}
		<div class="fila entre">
			<div><b class="mono" style="font-size:1.15rem">{prod.ref}</b> <span class="tenue">{prod.tipo_prenda}</span></div>
			<div class="pestanas">
				<button type="button" class:activa={tipoPrecio === 'mayor'} onclick={() => (tipoPrecio = 'mayor')}>Por mayor <b>{cop(prod.precio_mayor)}</b></button>
				<button type="button" class:activa={tipoPrecio === 'detal'} onclick={() => (tipoPrecio = 'detal')}>Al detal <b>{cop(prod.precio_detal)}</b></button>
			</div>
		</div>
		{#if prod.colores.length}
			<div class="colores">
				{#each prod.colores as c (c.color)}
					{@const q = Math.max(0, c.cantidad - enCarrito(c.ref, c.color))}
					<button type="button" class="color" class:elegido={c.color === color} class:agotado={q <= 0} disabled={q <= 0} onclick={() => { color = c.color; cantidad = 1; }}>
						<span>{c.color}</span>
						<b class="mono">{q}</b>
					</button>
				{/each}
			</div>
			<div class="fila">
				<div class="contador">
					<button type="button" class="btn" onclick={() => (cantidad = Math.max(1, Number(cantidad) - 1))} aria-label="Menos">−</button>
					<input type="number" min="1" max={libre} bind:value={cantidad} onkeydown={(e) => e.key === 'Enter' && (e.preventDefault(), agregar())} aria-label="Cantidad" />
					<button type="button" class="btn" onclick={() => (cantidad = Math.min(libre, Number(cantidad) + 1))} aria-label="Más">+</button>
				</div>
				<span class="crece tenue chico">
					{#if sel}{libre} disponibles de {sel.color} · subtotal <b class="mono" style="color:var(--texto)">{cop(precio * (Number(cantidad) || 0))}</b>{:else}Elige un color{/if}
				</span>
				<button type="button" class="btn teal" disabled={!valida} onclick={agregar}><Icono n="mas" /> Agregar</button>
			</div>
		{:else}
			<div class="aviso ambar">Esta referencia no tiene unidades disponibles en este momento.</div>
		{/if}
	{:else if cargando}
		<p class="tenue">Buscando…</p>
	{/if}
</div>

<style>
	.buscador { position: relative; }
	.lupa { position: absolute; left: 13px; top: 13px; color: var(--tenue); pointer-events: none; }
	.buscador input { padding-left: 42px; font-size: 1.05rem; font-family: var(--mono); height: 46px; text-transform: uppercase; }
	.lista { position: absolute; z-index: 10; left: 0; right: 0; top: 52px; margin: 0; padding: 6px; list-style: none; border-radius: 14px; background: var(--fondo-2); border: 1px solid var(--borde-fuerte); box-shadow: var(--sombra); max-height: 330px; overflow: auto; }
	.lista button { display: flex; align-items: center; gap: 12px; width: 100%; padding: 9px 11px; border: 0; border-radius: 9px; background: transparent; color: inherit; font: inherit; cursor: pointer; text-align: left; }
	.lista button.sobre, .lista button:hover { background: var(--panel-2); }
	.colores { display: grid; grid-template-columns: repeat(auto-fill, minmax(138px, 1fr)); gap: 8px; }
	.color { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 10px 12px; border-radius: 12px; border: 1px solid var(--borde-fuerte); background: var(--panel); color: inherit; font: inherit; font-size: 0.85rem; cursor: pointer; transition: border-color 0.15s, transform 0.12s; text-align: left; }
	.color:hover:not(:disabled) { border-color: var(--teal); transform: translateY(-1px); }
	.color b { color: var(--teal); font-size: 1rem; }
	.color.elegido { border-color: var(--rosa); box-shadow: var(--brillo); background: color-mix(in srgb, var(--rosa) 12%, transparent); }
	.color.agotado { opacity: 0.4; cursor: not-allowed; text-decoration: line-through; }
	.color.agotado b { color: var(--tenue); }
	.contador { display: flex; gap: 6px; align-items: center; }
	.contador input { width: 76px; text-align: center; font-family: var(--mono); font-size: 1.05rem; }
	.contador .btn { width: 42px; padding: 9px 0; font-size: 1.1rem; }
</style>
