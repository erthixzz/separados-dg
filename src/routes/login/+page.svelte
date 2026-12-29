<script>
	let usuario = $state('');
	let clave = $state('');
	let error = $state('');
	let cargando = $state(false);

	async function entrar(e) {
		e.preventDefault();
		if (cargando) return;
		cargando = true;
		error = '';
		try {
			const res = await fetch('/api/login', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ usuario, clave })
			});
			const r = await res.json().catch(() => ({}));
			if (!res.ok) throw new Error(r.error || 'No se pudo ingresar.');
			location.href = r.rol === 'separador' ? '/separar' : '/';
		} catch (err) {
			error = err.message === 'Failed to fetch' ? 'Sin conexión con el servidor.' : err.message;
			cargando = false;
		}
	}
</script>

<svelte:head><title>Ingresar · Dulce Guadalupe</title></svelte:head>

<main>
	<div class="orbita" aria-hidden="true"></div>
	<form class="tarjeta" onsubmit={entrar}>
		<img src="/logo.png" alt="Dulce Guadalupe" />
		<div class="centro">
			<h1>Separados e Inventario</h1>
			<p class="tenue">Dulce Guadalupe · sistema en tiempo real</p>
		</div>
		<label class="campo">Usuario
			<input bind:value={usuario} autocomplete="username" autocapitalize="none" required />
		</label>
		<label class="campo">Contraseña
			<input type="password" bind:value={clave} autocomplete="current-password" required />
		</label>
		{#if error}<div class="aviso rojo" role="alert">{error}</div>{/if}
		<button class="btn primario grande bloque" disabled={cargando}>{cargando ? 'Ingresando…' : 'Ingresar'}</button>
	</form>
</main>

<style>
	main { min-height: 100vh; display: grid; place-items: center; padding: 20px; position: relative; overflow: hidden; }
	.orbita {
		position: absolute; width: 620px; height: 620px; border-radius: 50%;
		background: conic-gradient(from 0deg, transparent, rgba(255, 77, 125, 0.5), transparent 35%, rgba(43, 212, 196, 0.4), transparent 70%);
		filter: blur(60px); animation: gira 18s linear infinite; opacity: 0.6;
	}
	@keyframes gira { to { transform: rotate(360deg); } }
	.tarjeta {
		position: relative; width: min(400px, 100%); display: flex; flex-direction: column; gap: 16px;
		padding: 30px; border-radius: 24px; background: var(--panel); border: 1px solid var(--borde-fuerte);
		backdrop-filter: blur(22px); -webkit-backdrop-filter: blur(22px); box-shadow: var(--sombra); animation: entrar 0.5s ease-out;
	}
	img { width: 84px; height: 84px; border-radius: 22px; align-self: center; box-shadow: 0 0 40px -6px rgba(255, 77, 125, 0.8); }
</style>
