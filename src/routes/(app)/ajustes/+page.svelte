<script>
	import Icono from '$lib/components/Icono.svelte';
	import { exito, fallo } from '$lib/vivo.svelte.js';
	import { accion, ROLES } from '$lib/util.js';

	let { data } = $props();
	const admin = $derived(data.usuario.rol === 'admin');
	let clave = $state('');
	let clave2 = $state('');
	let dlg = $state();
	let f = $state(null);
	let error = $state('');
	let guardando = $state(false);

	async function miClave(e) {
		e.preventDefault();
		if (clave !== clave2) return fallo('Las contraseñas no coinciden.');
		try { await accion('usuario.miClave', { clave }); exito('Contraseña actualizada'); clave = clave2 = ''; } catch (err) { fallo(err.message); }
	}
	function abrir(u) { f = u ? { ...u, clave: '', activo: !!u.activo } : { usuario: '', nombre: '', rol: 'asesor', clave: '', activo: true }; error = ''; dlg.showModal(); }
	async function guardar(e) {
		e.preventDefault();
		if (guardando) return;
		guardando = true; error = '';
		try { await accion('usuario.guardar', f); exito('Usuario guardado'); dlg.close(); } catch (err) { error = err.message; } finally { guardando = false; }
	}
	async function salir() { await fetch('/api/logout', { method: 'POST' }); location.href = '/login'; }
	function tema() {
		const t = document.documentElement.dataset.tema === 'claro' ? 'oscuro' : 'claro';
		document.documentElement.dataset.tema = t;
		try { localStorage.setItem('dg-tema', t); } catch {}
	}
</script>

<svelte:head><title>Ajustes · Dulce Guadalupe</title></svelte:head>

<div class="encabezado"><div><h1>Ajustes</h1><p>{data.usuario.nombre} · {ROLES[data.usuario.rol]}</p></div>
	<div class="fila"><button class="btn" onclick={tema}><Icono n="sol" t={16} /> Cambiar tema</button><button class="btn" onclick={salir}><Icono n="salir" t={16} /> Cerrar sesión</button></div>
</div>

<div class="rejilla" style="grid-template-columns:repeat(auto-fit,minmax(320px,1fr)); align-items:start">
	<section class="panel">
		<header><h2>Mi contraseña</h2></header>
		<form class="pila" onsubmit={miClave}>
			<label class="campo">Nueva contraseña<input type="password" bind:value={clave} minlength="6" required autocomplete="new-password" /></label>
			<label class="campo">Repítela<input type="password" bind:value={clave2} minlength="6" required autocomplete="new-password" /></label>
			<button class="btn primario">Cambiar contraseña</button>
		</form>
	</section>

	{#if admin}
		<section class="panel">
			<header><h2>Respaldo de la base de datos</h2></header>
			<p class="tenue" style="margin-bottom:12px">El sistema guarda una copia automática cada 6 horas. Descarga una copia a tu computador al final de cada día.</p>
			<a class="btn teal" href="/api/respaldo" download><Icono n="descargar" t={16} /> Descargar respaldo ahora</a>
			<div class="fila" style="margin-top:12px">
				<a class="btn mini" href="/api/exportar/disponible" download>Excel disponible</a>
				<a class="btn mini" href="/api/exportar/separados" download>Excel separados</a>
				<a class="btn mini" href="/api/exportar/unificado" download>Excel unificado</a>
			</div>
			{#if data.respaldos.length}<p class="chico tenue" style="margin-top:12px">Últimas copias en el servidor: {data.respaldos.length} · la más reciente <span class="mono">{data.respaldos[0]}</span></p>{/if}
		</section>
	{/if}
</div>

{#if admin}
	<section class="panel ajustado" style="margin-top:16px">
		<div class="fila entre" style="padding:16px 18px"><h2>Usuarios</h2><button class="btn primario mini" onclick={() => abrir(null)}><Icono n="mas" t={15} /> Nuevo usuario</button></div>
		<div class="tabla-caja">
			<table>
				<thead><tr><th>Usuario</th><th>Nombre</th><th>Rol</th><th>Estado</th><th></th></tr></thead>
				<tbody>
					{#each data.usuarios as u (u.id)}
						<tr>
							<td class="mono">{u.usuario}</td><td>{u.nombre}</td>
							<td><span class="chip {u.rol === 'admin' ? 'rosa' : u.rol === 'separador' ? 'ambar' : 'teal'}">{ROLES[u.rol]}</span></td>
							<td><span class="chip {u.activo ? 'verde' : 'gris'}">{u.activo ? 'Activo' : 'Desactivado'}</span></td>
							<td class="der"><button class="btn mini" onclick={() => abrir(u)}>Editar</button></td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	</section>
{/if}

<dialog bind:this={dlg}>
	{#if f}
		<form onsubmit={guardar}>
			<h2>{f.id ? 'Editar usuario' : 'Nuevo usuario'}</h2>
			<div class="rejilla cols-2">
				<label class="campo">Usuario (para ingresar)<input bind:value={f.usuario} required autocapitalize="none" /></label>
				<label class="campo">Nombre visible<input bind:value={f.nombre} required /></label>
				<label class="campo">Rol<select bind:value={f.rol}><option value="asesor">Asesor</option><option value="admin">Administrador</option><option value="separador">Separador</option></select></label>
				<label class="campo">{f.id ? 'Nueva contraseña (opcional)' : 'Contraseña'}<input type="text" bind:value={f.clave} minlength="6" required={!f.id} autocomplete="off" /></label>
			</div>
			{#if f.id}<label class="fila chico" style="margin-top:12px"><input type="checkbox" bind:checked={f.activo} /> Usuario activo</label>{/if}
			{#if error}<div class="aviso rojo" style="margin-top:12px">{error}</div>{/if}
			<div class="acciones"><button type="button" class="btn fantasma" onclick={() => dlg.close()}>Cancelar</button><button class="btn primario" disabled={guardando}>Guardar</button></div>
		</form>
	{/if}
</dialog>
