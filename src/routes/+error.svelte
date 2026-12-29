<script>
	import { page } from '$app/state';
</script>

<main style="min-height:100vh;display:grid;place-items:center;padding:20px;text-align:center">
	<div class="panel" style="max-width:420px">
		<h1 class="mono">{page.status}</h1>
		<p class="tenue" style="margin:10px 0 16px">{page.error?.message ?? 'Algo salió mal.'}</p>
		<a class="btn primario" href="/">Volver al inicio</a>
	</div>
</main>
