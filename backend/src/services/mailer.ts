import nodemailer from 'nodemailer';
import { config } from '../config';

const transporter = nodemailer.createTransport({
	host: config.smtpHost,
	port: config.smtpPort,
	secure: false,
});

export async function sendPasswordReset(to: string, link: string)
{
	await transporter.sendMail({
		from: config.mailFrom,
		to,
		subject: 'Reset your Hypertube password',
		text: `You asked to reset your password.\n\nOpen this link (valid for 1 hour):\n${link}\n\nIf it wasn't you, ignore this email.`,
	});
}