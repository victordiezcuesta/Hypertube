import { Router } from 'express';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';

import { pool } from '../db/pool';
import { validateRegister } from '../utils/validation';
import { config } from '../config';
import { getUserId } from '../middleware/auth';

export const authRouter = Router();

const cookieOptions = {
	httpOnly: true,
	sameSite: 'lax' as const,
	secure: config.isProd,
};

authRouter.post('/register', async (req, res) => {
	const { data, errors } = validateRegister(req.body);

	if (Object.keys(errors).length > 0)
	{
		res.status(400).json({ errors });
		return;
	}

	try
	{
		const hash = await bcrypt.hash(data.password, 12);

		const { rows } = await pool.query(
			`INSERT INTO users (email, username, first_name, last_name, password_hash)
			VALUES ($1, $2, $3, $4, $5)
			RETURNING id, username, email, first_name, last_name`,
			[data.email, data.username, data.firstName, data.lastName, hash],
		);

		res.status(201).json({ user: rows[0] });
	}
	catch (err)
	{
		const e = err as { code?: string; constraint?: string };
		if (e.code === '23505')// Postgres lanza el error 23505 y lo convertimos en un 409 (email o username ya existen)
		{
			const field = e.constraint?.includes('email') ? 'email' : 'username';
			res.status(409).json({ errors: { [field]: `This ${field} is already taken` } });
			return;
		}

		console.error(err);
		res.status(500).json({ error: 'Internal error' });
	}
});

authRouter.post('/login', async (req, res) => {
	const { username, password } = (req.body ?? {}) as Record<string, unknown>;

	if (typeof username !== 'string' || typeof password !== 'string')
	{
		res.status(400).json({ error: 'Username and password required' });
		return;
	}

	try
	{
		const { rows } = await pool.query(
			`SELECT id, username, email, first_name, last_name, password_hash
			FROM users WHERE username = $1`,
			[username],
		);
		const user = rows[0];

		// Si el usuario no existe o solo tiene login por 42/GitHub (sin contraseña), falla igual
		const ok = user?.password_hash
			? await bcrypt.compare(password, user.password_hash)
			: false;

		if (!ok)
		{
			res.status(401).json({ error: 'Invalid username or password' });
			return;
		}

		const token = jwt.sign({}, config.jwtSecret, {
			subject: String(user.id),
			expiresIn: '7d',
		});

		res.cookie('token', token, { ...cookieOptions, maxAge: 7 * 24 * 3600 * 1000 });

		res.json({
			user: {
				id: user.id,
				username: user.username,
				email: user.email,
				first_name: user.first_name,
				last_name: user.last_name,
			},
		});
	}
	catch (err)
	{
		console.error(err);
		res.status(500).json({ error: 'Internal error' });
	}
});

authRouter.post('/logout', (_req, res) => {
	res.clearCookie('token', cookieOptions);
	res.status(204).end();
});

authRouter.get('/me', async (req, res) => {
	const userId = getUserId(req);

	// Sin sesión no es un error: devolvemos 200 con user: null
	if (userId === null)
	{
		res.json({ user: null });
		return;
	}

	try
	{
		const { rows } = await pool.query(
			`SELECT id, username, email, first_name, last_name
			FROM users WHERE id = $1`,
			[userId],
		);
		res.json({ user: rows[0] ?? null });
	}
	catch (err)
	{
		console.error(err);
		res.status(500).json({ error: 'Internal error' });
	}
});