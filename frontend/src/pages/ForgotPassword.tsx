import { useState, type SubmitEvent } from 'react';
import { Link } from 'react-router-dom';
import { api, type ApiError } from '../api';

export default function ForgotPassword()
{
	const [email, setEmail] = useState('');
	const [error, setError] = useState('');
	const [sent, setSent] = useState(false);

	async function onSubmit(e: SubmitEvent<HTMLFormElement>)
	{
		e.preventDefault();
		setError('');
		setSent(false);

		try
		{
			await api('/auth/forgot-password', {
				method: 'POST',
				body: JSON.stringify({ email }),
			});
			setSent(true);
			setEmail('');
		}
		catch (err)
		{
			setError((err as ApiError).error ?? 'Something went wrong');
		}
	}

	return (
		<form onSubmit={onSubmit}>
			<h1>Forgot password</h1>

			<label>
				Email
				<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
			</label>

			{error && <p className="error" role="alert">{error}</p>}
			{sent && <p className="success">If that email exists, a reset link has been sent.</p>}

			<button type="submit">Send reset link</button>
			<p><Link to="/login">Back to login</Link></p>
		</form>
	);
}