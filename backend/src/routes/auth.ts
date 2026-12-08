import { Router } from 'express';
import bcrypt from 'bcrypt';
import { pool } from '../db/pool';
import { validateRegister } from '../utils/validation';

export const authRouter = Router();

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