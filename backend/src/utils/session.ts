import type { Response } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config';

export const cookieOptions = {
	httpOnly: true,
	sameSite: 'lax' as const,
	secure: config.isProd,
};

// Crea el JWT y lo guarda en la cookie httpOnly
export function startSession(res: Response, userId: number)
{
	const token = jwt.sign({}, config.jwtSecret, {
		subject: String(userId),
		expiresIn: '7d',
	});

	res.cookie('token', token, { ...cookieOptions, maxAge: 7 * 24 * 3600 * 1000 });
}