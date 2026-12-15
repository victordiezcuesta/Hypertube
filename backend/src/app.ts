import express from 'express';
import cors from 'cors'; //mecanismo de seguridad de los navegadores que permite controlar qué aplicaciones web pueden realizar peticiones a tu backend
import cookieParser from 'cookie-parser';
import passport from 'passport';

import { oauthRouter } from './routes/oauth';
import { config } from './config';
import { pool } from './db/pool';
import { authRouter } from './routes/auth';
import { usersRouter } from './routes/users';
import { moviesRouter } from './routes/movies';

export const app = express();

app.use(cors({ origin: config.frontendUrl, credentials: true }));
app.use(express.json());
app.use(cookieParser());
app.use(passport.initialize());

app.use('/api/auth', authRouter);
app.use('/api/auth', oauthRouter);
app.use('/api/users', usersRouter);
app.use('/api/avatars', express.static(config.avatarsDir, { //Fotos de perfil
	index: false,
	setHeaders: (res) => {
		res.setHeader('X-Content-Type-Options', 'nosniff'); //nosniff impide que el navegador "adivine" otro tipo de archivo
	},
}));
app.use('/api/movies', moviesRouter);

app.get('/api/health', async (_req, res) => {
	try
	{
		await pool.query('SELECT 1');
		res.json({ status: 'ok', db: 'up' });
	}
	catch
	{
		res.status(500).json({ status: 'error', db: 'down' });
	}
});