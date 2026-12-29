<script>
	import { goto } from '$app/navigation';
	import Icono from '$lib/components/Icono.svelte';
	import ClienteForm from '$lib/components/ClienteForm.svelte';
	import { dia } from '$lib/util.js';

	let { data } = $props();
	let q = $state('');
	$effect(() => { q = data.texto; });
	let abierto = $state(false);
	let actual = $state(null);
	let t;
	const buscar = () => { clearTimeout(t); t = setTimeout(() => goto('/clientes' + (q.trim() ? '?q=' + encodeURIComponent(q.trim()) : ''), { keepFocus: true, replaceState: true }), 220); };
</script>

<svelte:head><title>Clientes · Dulce Guadalupe</title></svelte:head>

<div class="encabezado">
	<div><h1>Clientes</h1><p>{data.clientes.length} {data.texto ? 'coincidencias' : 'clientes registrados en este sistema'}</p></div>
	<button class="btn primario" onclick={() => { actual = null; abierto = true; }}><Icono n="mas" t={16} /> Registrar cliente</button>
</div>

<input bind:value={q} oninput={buscar} placeholder="Buscar por nombre, cédula o teléfono" style="margin-bottom:14px" />

<div class="panel ajustado">
	<div class="tabla-caja">
		<table>
			<thead><tr><th>Cliente</th><th>Cédula</th><th>Teléfono</th><th>Ciudad</th><th class="der">Pedidos</th><th>Registrado</th><th></th></tr></thead>
			<tbody>
				{#each data.clientes as c (c.cedula)}
					<tr>
						<td><b>{c.nombre}</b>{#if c.email}<br /><small class="tenue">{c.email}</small>{/if}</td>
						<td class="mono">{c.cedula}</td><td>{c.telefono || '—'}</td><td>{[c.ciudad, c.departamento].filter(Boolean).join(', ') || '—'}</td>
						<td class="der mono">{c.pedidos}{#if c.abiertos} <span class="chip verde">{c.abiertos} abierto</span>{/if}</td>
						<td class="tenue">{dia(c.creado)}</td>
						<td class="der fila" style="justify-content:flex-end">
							<a class="btn mini" href="/pedidos?estado=&q={encodeURIComponent(c.cedula)}">Pedidos</a>
							<a class="btn mini teal" href="/pedidos/nuevo?cedula={encodeURIComponent(c.cedula)}">Nuevo pedido</a>
							<button class="btn fantasma mini" onclick={() => { actual = c; abierto = true; }} aria-label="Editar"><Icono n="editar" t={15} /></button>
						</td>
					</tr>
				{:else}
					<tr><td colspan="7" class="vacio">{data.texto ? 'Ningún cliente coincide.' : 'Aún no hay clientes. Regístralos aquí o al crear un pedido.'}</td></tr>
				{/each}
			</tbody>
		</table>
	</div>
</div>

<ClienteForm bind:abierto cliente={actual} />
