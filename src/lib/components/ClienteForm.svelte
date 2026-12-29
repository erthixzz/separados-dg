<script>
	import { accion } from '$lib/util.js';
	import { exito } from '$lib/vivo.svelte.js';

	let { abierto = $bindable(false), cliente = null, cedulaInicial = '', alGuardar = () => {} } = $props();
	let dlg = $state();
	let f = $state({});
	let error = $state('');
	let guardando = $state(false);

	$effect(() => {
		if (abierto && dlg && !dlg.open) {
			f = cliente
				? { ...cliente, edad: cliente.edad ?? '' }
				: { cedula: cedulaInicial, nombre: '', telefono: '', email: '', pais: 'Colombia', departamento: '', ciudad: '', direccion: '', sexo: '', edad: '' };
			error = '';
			dlg.showModal();
		} else if (!abierto && dlg?.open) dlg.close();
	});

	async function guardar(e) {
		e.preventDefault();
		if (guardando) return;
		guardando = true;
		error = '';
		try {
			const r = await accion('cliente.guardar', { ...f, nuevo: !cliente });
			exito(cliente ? 'Cliente actualizado' : 'Cliente registrado');
			abierto = false;
			alGuardar(r.cliente);
		} catch (err) {
			error = err.message;
		} finally {
			guardando = false;
		}
	}
</script>

<dialog bind:this={dlg} onclose={() => (abierto = false)}>
	<form onsubmit={guardar}>
		<h2>{cliente ? 'Editar cliente' : 'Registrar cliente'}</h2>
		<div class="rejilla cols-2">
			<label class="campo">Cédula *<input bind:value={f.cedula} required readonly={!!cliente} inputmode="numeric" /></label>
			<label class="campo">Nombre completo *<input bind:value={f.nombre} required /></label>
			<label class="campo">Teléfono<input bind:value={f.telefono} inputmode="tel" /></label>
			<label class="campo">Correo<input type="email" bind:value={f.email} /></label>
			<label class="campo">Departamento<input bind:value={f.departamento} /></label>
			<label class="campo">Ciudad<input bind:value={f.ciudad} /></label>
			<label class="campo" style="grid-column: 1 / -1">Dirección<input bind:value={f.direccion} /></label>
			<label class="campo">Sexo
				<select bind:value={f.sexo}><option value="">Sin indicar</option><option>Femenino</option><option>Masculino</option><option>Otro</option></select>
			</label>
			<label class="campo">Edad<input type="number" min="0" max="120" bind:value={f.edad} /></label>
		</div>
		{#if error}<div class="aviso rojo" style="margin-top:14px" role="alert">{error}</div>{/if}
		<div class="acciones">
			<button type="button" class="btn fantasma" onclick={() => (abierto = false)}>Cancelar</button>
			<button class="btn primario" disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar cliente'}</button>
		</div>
	</form>
</dialog>
