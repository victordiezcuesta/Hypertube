import { Router, type Request, type Response, type NextFunction } from 'express';
import passport from 'passport';
import crypto from 'node:crypto';

import { config } from '../config';
import { cookieOptions, startSession } from '../utils/session';
import '../services/passport'; // al importarlo se registran las estrategias

export const oauthRouter = Router();

const STATE_COOKIE = 'oauth_state';
const KNOWN_ERRORS = ['email_taken', 'no_email']; // los únicos motivos que enseñamos tal cual

// Si algo falla, volvemos al login con un código que el frontend traduce a un mensaje
function fail(res: Response, code: string)
{
	res.redirect(`${config.frontendUrl}/login?error=${code}`);
}

// Paso 1: mandamos al usuario al proveedor
function start(provider: string)
{
	return (req: Request, res: Response, next: NextFunction) => {
		const state = crypto.randomBytes(16).toString('hex');
		res.cookie(STATE_COOKIE, state, { ...cookieOptions, maxAge: 10 * 60 * 1000 });
		passport.authenticate(provider, { session: false, state })(req, res, next);
	};
}

// Paso 2: el proveedor nos devuelve al usuario
function finish(provider: string)
{
	return (req: Request, res: Response, next: NextFunction) => {
		const expected = req.cookies?.[STATE_COOKIE];
		res.clearCookie(STATE_COOKIE, cookieOptions);

		// Si el state no coincide con el de nuestra cookie, esta petición no la empezamos nosotros
		if (!expected || req.query.state !== expected)
		{
			fail(res, 'oauth_state');
			return;
		}

		passport.authenticate(
			provider,
			{ session: false },
			(err: unknown, user: { id: number } | false, info?: { message?: string }) => {
				if (err)
				{
					console.error(err);
					fail(res, 'oauth_failed');
					return;
				}

				if (!user)
				{
					const reason = info?.message ?? '';
					fail(res, KNOWN_ERRORS.includes(reason) ? reason : 'oauth_failed');
					return;
				}

				startSession(res, user.id);
				res.redirect(config.frontendUrl);
			},
		)(req, res, next);
	};
}

oauthRouter.get('/github', start('github'));
oauthRouter.get('/github/callback', finish('github'));
oauthRouter.get('/42', start('42'));
oauthRouter.get('/42/callback', finish('42'));