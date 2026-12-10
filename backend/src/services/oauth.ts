import crypto from 'node:crypto';
import { pool } from '../db/pool';
import { NAME_RE } from '../utils/validation';

// Los datos que nos interesan de cualquier proveedor, ya normalizados
export interface OAuthProfile
{
	provider: string;
	providerId: string;
	email: string | null;
	username: string;
	firstName: string;
	lastName: string;
}

export type OAuthResult = { userId: number } | { error: 'no_email' | 'email_taken' };

// Si el nombre del proveedor no cumple nuestras reglas, usamos uno por defecto (editable luego en el perfil)
function cleanName(value: string, fallback: string): string
{
	const name = value.trim();
	return NAME_RE.test(name) ? name : fallback;
}

// Convierte el login del proveedor en un username válido y que no exista ya
async function uniqueUsername(base: string): Promise<string>
{
	const clean = base.replace(/[^a-zA-Z0-9_]/g, '_').slice(0, 14).padEnd(3, '_');

	for (let i = 0; i < 100; i++)
	{
		const candidate = i === 0 ? clean : `${clean}${i}`;
		const { rows } = await pool.query('SELECT 1 FROM users WHERE username = $1', [candidate]);
		if (!rows[0])
			return candidate;
	}

	return `${clean}${crypto.randomInt(100000)}`;
}

export async function findOrCreateOAuthUser(p: OAuthProfile): Promise<OAuthResult>
{
	// Caso 1: ya entró antes con este proveedor
	const existing = await pool.query(
		'SELECT user_id FROM oauth_accounts WHERE provider = $1 AND provider_id = $2',
		[p.provider, p.providerId],
	);
	if (existing.rows[0])
		return { userId: existing.rows[0].user_id };

	if (!p.email)
		return { error: 'no_email' };

	// Caso 3: ese email ya es de otra cuenta
	const email = p.email.toLowerCase();
	const taken = await pool.query('SELECT 1 FROM users WHERE email = $1', [email]);
	if (taken.rows[0])
		return { error: 'email_taken' };

	// Caso 2: usuario nuevo. Crea el usuario y su vínculo con el proveedor en UNA sola sentencia,
	// así nunca queda un usuario sin vincular si algo falla a medias.
	const username = await uniqueUsername(p.username);
	const { rows } = await pool.query(
		`WITH new_user AS (
			INSERT INTO users (email, username, first_name, last_name)
			VALUES ($1, $2, $3, $4)
			RETURNING id
		)
		INSERT INTO oauth_accounts (user_id, provider, provider_id)
		SELECT id, $5, $6 FROM new_user
		RETURNING user_id`,
		[
			email,
			username,
			cleanName(p.firstName, 'New'),
			cleanName(p.lastName, 'User'),
			p.provider,
			p.providerId,
		],
	);

	return { userId: rows[0].user_id };
}