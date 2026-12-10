import { useState, type ChangeEvent, type SubmitEvent } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { api, type ApiError } from '../api';
import { useAuth, type User } from '../context/AuthContext';

const OAUTH_ERRORS: Record<string, string> = {
	email_taken: 'An account with that email already exists. Log in with your password.',
	no_email: 'That account has no verified email address.',
	oauth_state: 'The login session expired. Please try again.',
	oauth_failed: 'Login with that provider failed. Please try again.',
};

export default function Login()
{
	const { user, setUser } = useAuth();
	const navigate = useNavigate();

	const [form, setForm] = useState({ username: '', password: '' });
	const [error, setError] = useState('');

	const [searchParams] = useSearchParams();
	const oauthError = OAUTH_ERRORS[searchParams.get('error') ?? ''];

	// Si ya estás logueado, no tiene sentido ver el login
	if (user)
		return <Navigate to="/" replace />;

	function onChange(e: ChangeEvent<HTMLInputElement>)
	{
		setForm({ ...form, [e.target.name]: e.target.value });
	}

	async function onSubmit(e: SubmitEvent<HTMLFormElement>)
	{
		e.preventDefault();
		setError('');

		try
		{
			const data = await api<{ user: User }>('/auth/login', {
				method: 'POST',
				body: JSON.stringify(form),
			});
			setUser(data.user);
			navigate('/');
		}
		catch (err)
		{
			setError((err as ApiError).error ?? 'Something went wrong');
		}
	}

	return (
		<form onSubmit={onSubmit}>
			<h1>Login</h1>

			<label>
				Username
				<input name="username" type="text" value={form.username} onChange={onChange} required />
			</label>

			<label>
				Password
				<input name="password" type="password" value={form.password} onChange={onChange} required />
			</label>

			{(error || oauthError) && <p className="error" role="alert">{error || oauthError}</p>}

			<button type="submit">Log in</button>
			<p><Link to="/forgot-password">Forgot your password?</Link></p>
			<p>No account? <Link to="/register">Register</Link></p>

			<div className="oauth-buttons">
				<a href="/api/auth/github">Log in with GitHub</a>
				<a href="/api/auth/42">Log in with 42</a>
			</div>
		</form>
	);
}