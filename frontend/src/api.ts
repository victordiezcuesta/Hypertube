// Forma de los errores que devuelve nuestro backend:
// { errors: { campo: 'mensaje' } }  o  { error: 'mensaje' }
export interface ApiError
{
	error?: string;
	errors?: Record<string, string>;
}

export async function api<T>(path: string, options: RequestInit = {}): Promise<T>
{
	const res = await fetch(`/api${path}`, {
		credentials: 'include', // envía y recibe cookies (nuestro JWT)
		headers: { 'Content-Type': 'application/json' },
		...options,
	});

	if (res.status === 204) // sin contenido (logout)
		return undefined as T;

	const data = await res.json().catch(() => ({}));

	if (!res.ok)
		throw data as ApiError; // las páginas lo capturan con try/catch

	return data as T;
}