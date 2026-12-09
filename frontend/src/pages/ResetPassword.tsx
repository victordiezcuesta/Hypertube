import { useState, type SubmitEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, type ApiError } from '../api';

export default function ResetPassword()
{
	const [searchParams] = useSearchParams();
	const token = searchParams.get('token') ?? ''; // lo que va después de ?token= en la URL
	const [password, setPassword] = useState('');
	const [errors, setErrors] = useState<Record<string, string>>({});
	const [success, setSuccess] = useState(false);

	// Si alguien entra a /reset-password sin token, no hay nada que hacer
	if (!token)
	{
		return (
			<>
				<h1>Reset password</h1>
				<p className="error" role="alert">Invalid reset link.</p>
				<p><Link to="/forgot-password">Request a new one</Link></p>
			</>
		);
	}

	if (success)
	{
		return (
			<>
				<h1>Reset password</h1>
				<p className="success">Password updated. <Link to="/login">Log in</Link></p>
			</>
		);
	}

	async function onSubmit(e: SubmitEvent<HTMLFormElement>)
	{
		e.preventDefault();
		setErrors({});

		try
		{
			await api('/auth/reset-password', {
				method: 'POST',
				body: JSON.stringify({ token, password }),
			});
			setSuccess(true);
		}
		catch (err)
		{
			const apiErr = err as ApiError;
			setErrors(apiErr.errors ?? { form: apiErr.error ?? 'Something went wrong' });
		}
	}

	return (
		<form onSubmit={onSubmit}>
			<h1>Reset password</h1>

			<label>
				New password
				<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
				{errors.password && <p className="error" role="alert">{errors.password}</p>}
			</label>

			{errors.form && <p className="error" role="alert">{errors.form}</p>}

			<button type="submit">Change password</button>
		</form>
	);
}