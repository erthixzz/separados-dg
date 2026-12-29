<script>
	import Icono from '$lib/components/Icono.svelte';
	import { vivo } from '$lib/vivo.svelte.js';
	import { cop, num, hace, restante } from '$lib/util.js';

	let { data } = $props();
	const r = $derived(data.resumen);
	const u = $derived(data.usuario);
	const saludo = $derived.by(() => {
		const h = new Date(vivo.ahora - 5 * 3600 * 1000).getUTCHours();
		return h < 12 ? 'Buenos días' : h < 18 ? 'Buenas tardes' : 'Buenas noches';
	});
	const tonoAct = { reserva: 'rosa', pedido: 'teal', devolucion: 'ambar', entrada: 'verde', ajuste: 'ambar', separado: 'verde', cliente: 'gris', usuario: 'gris', sistema: 'gris' };
</script>

<svelte:head><title>Inicio · Dulce Guadalupe</title></svelte:head>

<div class="encabezado">
	<div>
		<h1>{saludo}, {u.nombre.split(' ')[0]}</h1>
		<p>Todo lo que ves se actualiza solo, sin recargar la página.</p>
	</div>
	{#if u.rol !== 'separador'}
		<a class="btn primario grande" href="/pedidos/nuevo"><Icono n="mas" /> Nuevo pedido</a>
	{:else}
		<a class="btn primario grande" href="/separar"><Icono n="check" /> Ir a separar</a>
	{/if}
</div>

<div class="kpis">
	<a class="kpi" href="/inventario">
		<span class="rot">Disponible</span>
		<b class="mono">{num(r.disponibles.n)}</b>
		<small>unidades en {num(r.disponibles.refs)} referencias</small>
	</a>
	<a class="kpi rosa" href="/inventario?vista=separados">
		<span class="rot">Separado</span>
		<b class="mono">{num(r.separadas)}</b>
		<small>unidades en {num(r.abiertos)} pedidos abiertos</small>
	</a>
	<a class="kpi teal" href="/inventario?vista=unificado">
		<span class="rot">Unificado</span>
		<b class="mono">{num(r.disponibles.n + r.separadas)}</b>
		<small>disponible + separado</small>
	</a>
	<a class="kpi" href="/pedidos?filtro=nuevos">
		<span class="rot">Hoy</span>
		<b class="mono">{num(r.hoy.pedidos)}</b>
		<small>pedidos · {num(r.unidadesHoy)} unidades · {cop(r.hoy.valor)}</small>
	</a>
	<a class="kpi ambar" href={u.rol === 'asesor' ? '/pedidos?filtro=porseparar' : '/separar'}>
		<span class="rot">Por separar</span>
		<b class="mono">{num(r.porSeparar.pedidos)}</b>
		<small>pedidos · {num(r.porSeparar.unidades)} unidades{r.porDesarmar ? ` · ${r.porDesarmar} por desarmar` : ''}</small>
	</a>
	<a class="kpi rojo" href="/pedidos?filtro=vencidos">
		<span class="rot">Vencimientos</span>
		<b class="mono">{num(r.vencidos)}</b>
		<small>vencidos · {num(r.porVencer)} vencen en 48 h</small>
	</a>
</div>

<div class="dos">
	<section class="panel">
		<header>
			<h2 class="fila"><Icono n="rayo" /> Actividad en vivo</h2>
			<span class="chip {vivo.conectado ? 'verde' : 'ambar'}">{vivo.conectado ? 'Conectado' : 'Reconectando'}</span>
		</header>
		<ul class="feed">
			{#each data.actividad as a (a.id)}
				<li>
					<span class="marca {tonoAct[a.tipo] ?? 'gris'}"></span>
					<div class="crece">
						<p>{#if a.pedido_id}<a class="enlace" href="/pedidos/{a.pedido_id}">{a.mensaje}</a>{:else}{a.mensaje}{/if}</p>
						<small class="tenue">{a.usuario} · {hace(a.fecha, vivo.ahora)}</small>
					</div>
					{#if a.delta}<span class="mono chip liso {a.delta < 0 ? 'rosa' : 'verde'}">{a.delta > 0 ? '+' : ''}{a.delta}</span>{/if}
				</li>
			{:else}
				<li class="vacio">Aún no hay movimientos.</li>
			{/each}
		</ul>
	</section>

	<div class="pila">
		<section class="panel">
			<header><h2>Ventas de hoy por asesor</h2></header>
			{#each data.asesores as a (a.nombre)}
				{@const max = Math.max(...data.asesores.map((x) => x.valor), 1)}
				<div class="barra">
					<div class="fila entre"><span>{a.nombre}</span><span class="mono chico">{a.pedidos} ped · {a.unidades} und · {cop(a.valor)}</span></div>
					<div class="riel"><i style="width:{Math.max(4, (a.valor / max) * 100)}%"></i></div>
				</div>
			{:else}
				<p class="tenue">Todavía no hay pedidos registrados hoy.</p>
			{/each}
		</section>

		<section class="panel">
			<header><h2>Vencen pronto</h2><a class="btn mini fantasma" href="/pedidos?filtro=porvencer">Ver todos <Icono n="flecha" t={14} /></a></header>
			{#each data.urgentes as p (p.id)}
				{@const t = restante(p.fecha_limite, vivo.ahora)}
				<a class="item" href="/pedidos/{p.id}">
					<span class="mono">#{p.id}</span>
					<span class="crece">{p.cliente ?? 'Cliente por asignar'}</span>
					<span class="chip {t.tono}">{t.texto}</span>
				</a>
			{:else}
				<p class="tenue">Ningún separado vence en las próximas 48 horas.</p>
			{/each}
		</section>

		<section class="panel">
			<header><h2>Últimos pedidos</h2><a class="btn mini fantasma" href="/pedidos">Ver todos <Icono n="flecha" t={14} /></a></header>
			{#each data.ultimos as p (p.id)}
				<a class="item" href="/pedidos/{p.id}">
					<span class="mono">#{p.id}</span>
					<span class="crece">{p.cliente ?? 'Cliente por asignar'}<small class="tenue"> · {p.creado_por_nombre}</small></span>
					<span class="mono chico">{p.unidades} und · {cop(p.total)}</span>
				</a>
			{:else}
				<p class="tenue">Aquí aparecerán los pedidos nuevos en cuanto se creen.</p>
			{/each}
		</section>
	</div>
</div>

<style>
	.kpis { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 14px; margin-bottom: 18px; }
	@media (max-width: 1380px) { .kpis { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
	@media (max-width: 620px) { .kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
	.kpi {
		position: relative; overflow: hidden; display: flex; flex-direction: column; gap: 4px; padding: 16px 18px; border-radius: var(--radio);
		background: var(--panel); border: 1px solid var(--borde); backdrop-filter: blur(14px); transition: transform 0.18s, border-color 0.18s; --c: var(--texto);
	}
	.kpi::after { content: ''; position: absolute; right: -30px; top: -30px; width: 110px; height: 110px; border-radius: 50%; background: var(--c); opacity: 0.13; filter: blur(22px); }
	.kpi:hover { transform: translateY(-3px); border-color: var(--c); }
	.kpi.rosa { --c: var(--rosa); } .kpi.teal { --c: var(--teal); } .kpi.ambar { --c: var(--ambar); } .kpi.rojo { --c: var(--rojo); }
	.rot { font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.12em; color: var(--tenue); }
	.kpi b { font-size: 2rem; font-weight: 600; color: var(--c); line-height: 1.1; }
	.kpi small { color: var(--tenue); font-size: 0.78rem; }
	.dos { display: grid; grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); gap: 14px; align-items: start; }
	@media (max-width: 1100px) { .dos { grid-template-columns: 1fr; } }
	.feed { list-style: none; margin: 0; padding: 0; max-height: 640px; overflow: auto; }
	.feed li { display: flex; align-items: center; gap: 12px; padding: 9px 2px; border-bottom: 1px solid var(--borde); animation: entrar 0.3s ease-out; }
	.feed li:last-child { border-bottom: 0; }
	.marca { width: 8px; height: 8px; border-radius: 50%; background: var(--tenue); flex: none; }
	.marca.rosa { background: var(--rosa); box-shadow: 0 0 8px var(--rosa); } .marca.teal { background: var(--teal); box-shadow: 0 0 8px var(--teal); }
	.marca.ambar { background: var(--ambar); } .marca.verde { background: var(--verde); }
	.enlace:hover { text-decoration: underline; }
	.item { display: flex; align-items: center; gap: 12px; padding: 9px 8px; border-radius: 10px; margin: 0 -8px; }
	.item:hover { background: var(--panel-2); }
	.barra { margin-bottom: 12px; }
	.riel { height: 7px; border-radius: 99px; background: var(--panel-2); margin-top: 5px; overflow: hidden; }
	.riel i { display: block; height: 100%; border-radius: 99px; background: linear-gradient(90deg, var(--vino), var(--rosa)); transition: width 0.5s; }
</style>
