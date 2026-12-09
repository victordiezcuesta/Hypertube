import { Router } from 'express';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import crypto from 'node:crypto';

import { pool } from '../db/pool';
import { validateRegister, isValidPassword, PASSWORD_ERROR } from '../utils/validation';
import { config } from '../config';
import { getUserId } from '../middleware/auth';
import { sendPasswordReset } from '../services/mailer';

export const authRouter = Router();

const cookieOptions = {
	httpOnly: true,
	sameSite: 'lax' as const,
	secure: config.isProd,
};

const sha256 = (value: string) => crypto.createHash('sha256').update(value).digest('hex');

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
			`SELECT id, username, email, first_name, last_name, avatar_url, language, password_hash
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
				avatar_url: user.avatar_url,
				language: user.language,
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
			`SELECT id, username, email, first_name, last_name, avatar_url, language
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

authRouter.post('/forgot-password', async (req, res) => {
	const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';

	if (!email)
	{
		res.status(400).json({ error: 'Email required' });
		return;
	}

	try
	{
		const { rows } = await pool.query('SELECT id FROM users WHERE email = $1', [email]);
		const user = rows[0];

		if (user)
		{
			const token = crypto.randomBytes(32).toString('hex');

			// Solo un token activo por usuario
			await pool.query('DELETE FROM password_resets WHERE user_id = $1', [user.id]);
			await pool.query(
				`INSERT INTO password_resets (user_id, token_hash, expires_at)
				VALUES ($1, $2, now() + interval '1 hour')`,
				[user.id, sha256(token)],
			);

			const link = `${config.frontendUrl}/reset-password?token=${token}`;
			await sendPasswordReset(email, link).catch(console.error);
		}

		// Misma respuesta exista o no el email, para no revelar qué emails están registrados
		res.json({ message: 'If that email exists, a reset link has been sent' });
	}
	catch (err)
	{
		console.error(err);
		res.status(500).json({ error: 'Internal error' });
	}
});

authRouter.post('/reset-password', async (req, res) => {
	const { token, password } = (req.body ?? {}) as Record<string, unknown>;

	if (typeof token !== 'string' || typeof password !== 'string')
	{
		res.status(400).json({ error: 'Token and password required' });
		return;
	}

	if (!isValidPassword(password))
	{
		res.status(400).json({ errors: { password: PASSWORD_ERROR } });
		return;
	}

	try
	{
		// DELETE ... RETURNING comprueba y consume el token en un solo paso: solo sirve una vez
		const { rows } = await pool.query(
			`DELETE FROM password_resets
			WHERE token_hash = $1 AND expires_at > now()
			RETURNING user_id`,
			[sha256(token)],
		);

		if (!rows[0])
		{
			res.status(400).json({ error: 'Invalid or expired token' });
			return;
		}

		const hash = await bcrypt.hash(password, 12);
		await pool.query('UPDATE users SET password_hash = $1 WHERE id = $2', [hash, rows[0].user_id]);
		await pool.query('DELETE FROM password_resets WHERE user_id = $1', [rows[0].user_id]);

		res.status(204).end();
	}
	catch (err)
	{
		console.error(err);
		res.status(500).json({ error: 'Internal error' });
	}
});