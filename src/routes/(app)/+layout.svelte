<script>
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import Icono from '$lib/components/Icono.svelte';
	import { vivo, conectar } from '$lib/vivo.svelte.js';
	import { ROLES, iniciales } from '$lib/util.js';

	let { data, children } = $props();
	let tema = $state('oscuro');
	const u = $derived(data.usuario);
	const r = $derived(data.resumen);

	const menu = $derived(
		[
			{ href: '/', icono: 'inicio', texto: 'Inicio', roles: ['admin', 'asesor', 'separador'] },
			{ href: '/pedidos/nuevo', icono: 'mas', texto: 'Nuevo pedido', roles: ['admin', 'asesor'] },
			{ href: '/pedidos', icono: 'pedidos', texto: 'Pedidos', roles: ['admin', 'asesor', 'separador'], n: r.abiertos },
			{ href: '/separar', icono: 'check', texto: 'Separar', roles: ['admin', 'separador'], n: r.porSeparar.pedidos + r.porDesarmar, alerta: true },
			{ href: '/inventario', icono: 'caja', texto: 'Inventario', roles: ['admin', 'asesor', 'separador'] },
			{ href: '/clientes', icono: 'clientes', texto: 'Clientes', roles: ['admin', 'asesor'] },
			{ href: '/ajustes', icono: 'ajustes', texto: 'Ajustes', roles: ['admin', 'asesor', 'separador'] }
		].filter((m) => m.roles.includes(u.rol))
	);
	const activo = (href) =>
		href === '/' ? page.url.pathname === '/' : href === '/pedidos' ? page.url.pathname.startsWith('/pedidos') && page.url.pathname !== '/pedidos/nuevo' : page.url.pathname.startsWith(href);

	onMount(() => {
		tema = document.documentElement.dataset.tema || 'oscuro';
		return conectar(u);
	});

	function cambiarTema() {
		tema = tema === 'oscuro' ? 'claro' : 'oscuro';
		document.documentElement.dataset.tema = tema;
		try { localStorage.setItem('dg-tema', tema); } catch {}
	}
	async function salir() {
		await fetch('/api/logout', { method: 'POST' });
		location.href = '/login';
	}
</script>

<div class="app">
	<aside>
		<a class="marca" href="/">
			<img src="/logo.png" alt="" />
			<span><b>Dulce Guadalupe</b><small>Separados e inventario</small></span>
		</a>
		<nav>
			{#each menu as m (m.href)}
				<a href={m.href} class:activo={activo(m.href)} aria-current={activo(m.href) ? 'page' : undefined}>
					<Icono n={m.icono} /><span>{m.texto}</span>
					{#if m.n}<b class:alerta={m.alerta}>{m.n}</b>{/if}
				</a>
			{/each}
		</nav>
		<div class="pie">
			<div class="linea">
				<span class="punto" class:ok={vivo.conectado}></span>
				<span class="chico">{vivo.conectado ? 'En vivo' : 'Reconectando…'}</span>
				<span class="crece"></span>
				<span class="chico tenue">{vivo.presentes.length} en línea</span>
			</div>
			<div class="caras">
				{#each vivo.presentes as p (p.id)}
					<span class="cara {p.rol}" title="{p.nombre} · {ROLES[p.rol]}">{iniciales(p.nombre)}</span>
				{/each}
			</div>
			<div class="yo">
				<span class="cara {u.rol} grande">{iniciales(u.nombre)}</span>
				<span class="crece"><b>{u.nombre}</b><small>{ROLES[u.rol]}</small></span>
				<button class="btn fantasma mini" onclick={cambiarTema} title="Cambiar tema" aria-label="Cambiar tema"><Icono n={tema === 'oscuro' ? 'sol' : 'luna'} t={16} /></button>
				<button class="btn fantasma mini" onclick={salir} title="Cerrar sesión" aria-label="Cerrar sesión"><Icono n="salir" t={16} /></button>
			</div>
		</div>
	</aside>

	<main>
		{#if !vivo.conectado}
			<div class="aviso ambar corte">Sin conexión en vivo. Lo que ves puede estar desactualizado; el sistema se reconecta solo.</div>
		{/if}
		{@render children()}
	</main>
</div>

<div class="avisos" aria-live="polite">
	{#each vivo.avisos as a (a.id)}
		<div class="tostada {a.tono}">{a.texto}</div>
	{/each}
</div>

<style>
	.app { display: grid; grid-template-columns: 252px 1fr; min-height: 100vh; }
	aside {
		position: sticky; top: 0; height: 100vh; display: flex; flex-direction: column; gap: 18px; padding: 18px 14px;
		border-right: 1px solid var(--borde); background: color-mix(in srgb, var(--fondo-2) 72%, transparent); backdrop-filter: blur(18px);
	}
	.marca { display: flex; align-items: center; gap: 11px; padding: 4px 6px; }
	.marca img { width: 42px; height: 42px; border-radius: 13px; box-shadow: 0 0 24px -4px rgba(255, 77, 125, 0.75); }
	.marca span, .yo span.crece { display: flex; flex-direction: column; line-height: 1.2; min-width: 0; }
	.marca small, .yo small { color: var(--tenue); font-size: 0.74rem; }
	nav { display: flex; flex-direction: column; gap: 3px; flex: 1; overflow: auto; }
	nav a {
		display: flex; align-items: center; gap: 11px; padding: 10px 12px; border-radius: 12px; color: var(--tenue);
		border: 1px solid transparent; transition: background 0.18s, color 0.18s;
	}
	nav a:hover { color: var(--texto); background: var(--panel); }
	nav a.activo { color: #fff; background: linear-gradient(135deg, rgba(176, 5, 47, 0.95), rgba(128, 0, 32, 0.75)); box-shadow: var(--brillo); }
	nav a span { flex: 1; }
	nav a b { font-family: var(--mono); font-size: 0.72rem; padding: 2px 7px; border-radius: 999px; background: var(--panel-2); color: var(--texto); }
	nav a b.alerta { background: var(--ambar); color: #2b1700; }
	.pie { display: flex; flex-direction: column; gap: 10px; padding: 12px; border-radius: 14px; background: var(--panel); border: 1px solid var(--borde); }
	.linea { display: flex; align-items: center; gap: 8px; }
	.punto { width: 9px; height: 9px; border-radius: 50%; background: var(--ambar); animation: pulso 1s infinite; }
	.punto.ok { background: var(--verde); box-shadow: 0 0 10px var(--verde); animation: pulso 2.4s infinite; }
	.caras { display: flex; flex-wrap: wrap; gap: 5px; }
	.cara {
		width: 27px; height: 27px; border-radius: 50%; display: grid; place-items: center; font-size: 0.66rem; font-weight: 600;
		color: #fff; background: var(--teal-hondo); border: 1px solid var(--borde-fuerte);
	}
	.cara.admin { background: var(--vino); }
	.cara.separador { background: #8a5a00; }
	.cara.grande { width: 34px; height: 34px; font-size: 0.78rem; }
	.yo { display: flex; align-items: center; gap: 8px; padding-top: 10px; border-top: 1px solid var(--borde); }
	.yo b { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-weight: 500; }
	main { padding: 26px 30px 60px; min-width: 0; max-width: 1500px; width: 100%; animation: entrar 0.35s ease-out; }
	.corte { margin-bottom: 14px; }
	.avisos { position: fixed; right: 18px; bottom: 18px; display: flex; flex-direction: column; gap: 8px; z-index: 50; max-width: min(380px, calc(100vw - 36px)); }
	.tostada {
		padding: 12px 15px; border-radius: 13px; background: var(--fondo-2); border: 1px solid var(--borde-fuerte); border-left: 3px solid var(--teal);
		box-shadow: var(--sombra); animation: entrar 0.25s ease-out; font-size: 0.9rem;
	}
	.tostada.verde { border-left-color: var(--verde); }
	.tostada.rojo { border-left-color: var(--rojo); }
	.tostada.ambar { border-left-color: var(--ambar); }

	@media (max-width: 880px) {
		.app { grid-template-columns: 1fr; }
		aside { position: fixed; inset: auto 0 0 0; height: auto; flex-direction: row; padding: 6px 8px; z-index: 30; border-right: 0; border-top: 1px solid var(--borde); background: var(--fondo-2); }
		.marca, .pie { display: none; }
		nav { flex-direction: row; justify-content: space-around; overflow-x: auto; }
		nav a { flex-direction: column; gap: 3px; padding: 7px 9px; font-size: 0.66rem; position: relative; }
		nav a b { position: absolute; top: 2px; right: 0; }
		main { padding: 16px 14px 96px; }
		.avisos { bottom: 82px; }
	}
</style>
