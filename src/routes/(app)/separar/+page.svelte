<script>
	import Icono from '$lib/components/Icono.svelte';
	import { vivo, exito, fallo } from '$lib/vivo.svelte.js';
	import { accion, fecha, hace, restante } from '$lib/util.js';

	let { data } = $props();
	let ocupadas = $state(new Set());
	let sonido = $state(true);
	$effect(() => { try { sonido = localStorage.getItem('dg-sonido') !== 'no'; } catch {} });

	const totalUnd = $derived(data.pedidos.reduce((s, p) => s + p.lineas.filter((l) => !l.separado).reduce((a, l) => a + l.cantidad, 0), 0));

	async function marcar(l, valor) {
		if (ocupadas.has(l.id)) return;
		ocupadas = new Set(ocupadas).add(l.id);
		try {
			const r = await accion('linea.separar', { linea_id: l.id, valor });
			if (r.completo) exito(`Pedido #${r.id} completo`);
		} catch (e) { fallo(e.message); }
		finally { const s = new Set(ocupadas); s.delete(l.id); ocupadas = s; }
	}
	async function todo(p) {
		try { await accion('pedido.separarTodo', { id: p.id }); exito(`Pedido #${p.id} completo`); } catch (e) { fallo(e.message); }
	}
	async function desarmado(p) {
		try { await accion('pedido.desarmado', { id: p.id }); exito(`Pedido #${p.id} desarmado`); } catch (e) { fallo(e.message); }
	}
	function alternarSonido() {
		sonido = !sonido;
		try { localStorage.setItem('dg-sonido', sonido ? 'si' : 'no'); } catch {}
	}
</script>

<svelte:head><title>Separar ({data.pedidos.length}) · Dulce Guadalupe</title></svelte:head>

<div class="encabezado">
	<div>
		<h1>Separar</h1>
		<p>{data.pedidos.length} {data.pedidos.length === 1 ? 'pedido pendiente' : 'pedidos pendientes'} · {totalUnd} unidades. Los pedidos nuevos aparecen aquí al instante.</p>
	</div>
	<button class="btn" onclick={alternarSonido}>{sonido ? '🔔 Sonido activado' : '🔕 Sonido apagado'}</button>
</div>

{#if data.desarmar.length}
	<h2 class="titulo"><Icono n="alerta" /> Por desarmar</h2>
	<div class="tablero">
		{#each data.desarmar as p (p.id)}
			<article class="panel tarjeta desarmar">
				<header><a class="mono" href="/pedidos/{p.id}"><b>#{p.id}</b></a><span class="chip ambar">Eliminado {hace(p.actualizado, vivo.ahora)}</span></header>
				<p class="tenue chico">{p.cliente ?? 'Cliente por asignar'} · devuelve estas prendas a su lugar</p>
				<ul>{#each p.lineas as l (l.id)}<li class="estatica"><b class="mono cant">{l.cantidad}</b><span class="crece"><b class="mono">{l.ref}</b> {l.color}</span></li>{/each}</ul>
				<button class="btn teal bloque" onclick={() => desarmado(p)}><Icono n="check" t={16} /> Ya lo desarmé</button>
			</article>
		{/each}
	</div>
{/if}

<h2 class="titulo"><Icono n="capas" /> Pendientes</h2>
<div class="tablero">
	{#each data.pedidos as p (p.id)}
		{@const v = restante(p.fecha_limite, vivo.ahora)}
		{@const hechas = p.lineas.filter((l) => l.separado).length}
		<article class="panel tarjeta">
			<header>
				<a class="mono" href="/pedidos/{p.id}"><b>#{p.id}</b></a>
				<span class="chip {v.tono}">{v.texto}</span>
			</header>
			<p><b>{p.cliente ?? 'Cliente por asignar'}</b></p>
			<p class="tenue chico">{p.creado_por_nombre}{p.linea ? ' · línea ' + p.linea : ''} · {fecha(p.fecha_pedido)}</p>
			{#if p.observaciones}<div class="aviso ambar chico">{p.observaciones}</div>{/if}
			<div class="riel"><i style="width:{(hechas / p.lineas.length) * 100}%"></i></div>
			<ul>
				{#each p.lineas as l (l.id)}
					<li>
						<button class="linea" class:hecha={!!l.separado} disabled={ocupadas.has(l.id)} onclick={() => marcar(l, !l.separado)}>
							<span class="caja">{#if l.separado}<Icono n="check" t={15} />{/if}</span>
							<b class="mono cant">{l.cantidad}</b>
							<span class="crece"><b class="mono">{l.ref}</b> {l.color}<br /><small class="tenue">{l.tipo_prenda}</small></span>
						</button>
					</li>
				{/each}
			</ul>
			<button class="btn mini bloque" onclick={() => todo(p)}>Marcar todo como separado</button>
		</article>
	{:else}
		<div class="panel vacio" style="grid-column:1/-1">
			<h2>Todo al día</h2>
			<p>No hay pedidos pendientes por separar. Esta pantalla se actualiza sola.</p>
		</div>
	{/each}
</div>

<style>
	.titulo { display: flex; align-items: center; gap: 8px; margin: 6px 0 12px; color: var(--tenue); }
	.tablero { display: grid; grid-template-columns: repeat(auto-fill, minmax(310px, 1fr)); gap: 14px; margin-bottom: 22px; align-items: start; }
	.tarjeta { display: flex; flex-direction: column; gap: 8px; animation: entrar 0.3s ease-out; }
	.tarjeta > header { margin-bottom: 0; }
	.tarjeta header b { font-size: 1.15rem; }
	.desarmar { border-color: color-mix(in srgb, var(--ambar) 55%, transparent); }
	.riel { height: 6px; border-radius: 99px; background: var(--panel-2); overflow: hidden; }
	.riel i { display: block; height: 100%; background: linear-gradient(90deg, var(--teal-hondo), var(--teal)); transition: width 0.35s; }
	ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
	.linea, .estatica { display: flex; align-items: center; gap: 11px; width: 100%; padding: 10px 12px; border-radius: 12px; border: 1px solid var(--borde-fuerte); background: var(--panel); color: inherit; font: inherit; text-align: left; }
	.linea { cursor: pointer; transition: border-color 0.15s, background 0.15s, opacity 0.15s; min-height: 54px; }
	.linea:hover:not(:disabled) { border-color: var(--teal); }
	.linea:disabled { opacity: 0.6; }
	.caja { width: 24px; height: 24px; border-radius: 8px; border: 2px solid var(--borde-fuerte); display: grid; place-items: center; flex: none; }
	.linea.hecha { opacity: 0.55; }
	.linea.hecha .caja { background: var(--verde); border-color: var(--verde); color: #04210f; }
	.linea.hecha .crece { text-decoration: line-through; }
	.cant { font-size: 1.25rem; color: var(--rosa); min-width: 30px; text-align: center; }
</style>
