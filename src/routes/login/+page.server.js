import { redirect } from '@sveltejs/kit';

export function load({ locals }) {
	if (locals.usuario) throw redirect(303, '/');
	return {};
}
