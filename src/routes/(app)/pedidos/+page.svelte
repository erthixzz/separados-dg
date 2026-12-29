<script>
	import { goto } from '$app/navigation';
	import Icono from '$lib/components/Icono.svelte';
	import { vivo } from '$lib/vivo.svelte.js';
	import { cop, fecha, restante } from '$lib/util.js';

	let { data } = $props();
	let q = $state('');
	$effect(() => { q = data.texto; });
	let t;

	function ir(cambios) {
		const p = new URLSearchParams({ estado: data.estado, q, filtro: data.filtro, ...cambios });
		for (const [k, v] of [...p]) if (!v || (k === 'estado' && v === 'abierto')) p.delete(k);
		goto('/pedidos' + (p.size ? '?' + p : ''), { keepFocus: true, noScroll: true, replaceState: true });
	}
	const escribir = () => { clearTimeout(t); t = setTimeout(() => ir({}), 220); };
	const filtros = [['', 'Todos'], ['nuevos', 'De este sistema'], ['porseparar', 'Por separar'], ['porvencer', 'Vencen en 48 h'], ['vencidos', 'Vencidos'], ['sincliente', 'Sin cliente']];
</script>

<svelte:head><title>Pedidos · Dulce Guadalupe</title></svelte:head>

<div class="encabezado">
	<div><h1>Pedidos</h1><p>{data.total} {data.total === 1 ? 'pedido' : 'pedidos'}{data.total > data.filas.length ? ` · mostrando los ${data.filas.length} más recientes` : ''}</p></div>
	{#if data.usuario.rol !== 'separador'}<a class="btn primario" href="/pedidos/nuevo"><Icono n="mas" /> Nuevo pedido</a>{/if}
</div>

<div class="fila" style="margin-bottom:14px">
	<div class="pestanas">
		{#each [['abierto', 'Abiertos'], ['cerrado', 'Cerrados'], ['eliminado', 'Eliminados']] as [v, n]}
			<button class:activa={data.estado === v} onclick={() => ir({ estado: v, filtro: v === 'abierto' ? data.filtro : '' })}>{n}</button>
		{/each}
	</div>
	<div class="crece" style="position:relative; min-width:220px">
		<input bind:value={q} oninput={escribir} placeholder="Buscar por # de pedido, cliente, cédula, teléfono o referencia" />
	</div>
</div>
{#if data.estado === 'abierto'}
	<div class="fila" style="margin-bottom:14px">
		{#each filtros as [v, n]}
			<button class="btn mini" class:primario={data.filtro === v} onclick={() => ir({ filtro: v })}>{n}</button>
		{/each}
	</div>
{/if}

<div class="panel ajustado">
	<div class="tabla-caja">
		<table>
			<thead><tr><th>Pedido</th><th>Cliente</th><th>Asesor / línea</th><th class="der">Unidades</th><th class="der">Total</th><th>Separación</th><th>Vencimiento</th></tr></thead>
			<tbody>
				{#each data.filas as p (p.id)}
					{@const v = restante(p.fecha_limite, vivo.ahora)}
					<tr onclick={() => goto('/pedidos/' + p.id)} class="clic">
						<td><a class="mono" href="/pedidos/{p.id}"><b>#{p.id}</b></a><br /><small class="tenue">{fecha(p.fecha_pedido)}</small></td>
						<td>{#if p.cliente}{p.cliente}<br /><small class="tenue">{p.cliente_cedula}</small>{:else}<span class="chip gris">Por asignar</span>{/if}</td>
						<td>{p.creado_por_nombre || '—'}<br /><small class="tenue">{p.linea || (p.importado ? 'Importado' : '')}</small></td>
						<td class="der mono">{p.unidades}</td>
						<td class="der mono">{p.total ? cop(p.total) : '—'}</td>
						<td>
							{#if p.estado === 'eliminado'}<span class="chip {p.desarmado ? 'gris' : 'ambar'}">{p.desarmado ? 'Desarmado' : 'Por desarmar'}</span>
							{:else if p.pendientes > 0}<span class="chip ambar">Faltan {p.pendientes}</span>
							{:else}<span class="chip verde">Separado</span>{/if}
						</td>
						<td>{#if p.estado === 'abierto'}<span class="chip {v.tono}">{v.texto}</span>{:else}<span class="chip gris">{p.estado === 'cerrado' ? 'Cerrado' : 'Eliminado'}</span>{/if}</td>
					</tr>
				{:else}
					<tr><td colspan="7" class="vacio">No hay pedidos con estos filtros.</td></tr>
				{/each}
			</tbody>
		</table>
	</div>
</div>

<style>
	.clic { cursor: pointer; }
</style>
