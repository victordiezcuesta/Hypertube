import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config';

// Lee la cookie y devuelve el id del usuario, o null si no hay sesión válida
export function getUserId(req: Request): number | null
{
	const token = req.cookies?.token;
	if (!token)
		return null;

	try
	{
		const payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
		if (typeof payload === 'string' || !payload.sub)
			return null;
		return Number(payload.sub);
	}
	catch
	{
		return null; // token falso, manipulado o caducado
	}
}

// Para rutas que exigen estar logueado
export function requireAuth(req: Request, res: Response, next: NextFunction)
{
	const userId = getUserId(req);
	if (userId === null)
	{
		res.status(401).json({ error: 'Unauthorized' });
		return;
	}

	res.locals.userId = userId; // la ruta podrá leerlo después
	next();
}