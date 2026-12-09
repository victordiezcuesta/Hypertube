import { useState, type ChangeEvent, type SubmitEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { api, type ApiError } from '../api';
import { useAuth, type User } from '../context/AuthContext';

export default function Login()
{
	const { user, setUser } = useAuth();
	const navigate = useNavigate();
	const [form, setForm] = useState({ username: '', password: '' });
	const [error, setError] = useState('');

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

			{error && <p className="error" role="alert">{error}</p>}

			<button type="submit">Log in</button>
			<p><Link to="/forgot-password">Forgot your password?</Link></p>
			<p>No account? <Link to="/register">Register</Link></p>
		</form>
	);
}