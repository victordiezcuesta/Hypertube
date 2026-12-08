import express from 'express';
import cors from 'cors'; //mecanismo de seguridad de los navegadores que permite controlar qué aplicaciones web pueden realizar peticiones a tu backend
import cookieParser from 'cookie-parser';
import { config } from './config';
import { pool } from './db/pool';
import { authRouter } from './routes/auth';

export const app = express();

app.use(cors({ origin: config.frontendUrl, credentials: true }));
app.use(express.json());
app.use(cookieParser());
app.use('/api/auth', authRouter);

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