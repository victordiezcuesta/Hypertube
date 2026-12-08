import { useEffect, useState, type ReactNode } from 'react';
import { api } from '../api';
import { AuthContext, type User } from './AuthContext';

export default function AuthProvider({ children }: { children: ReactNode })
{
	const [user, setUser] = useState<User | null>(null);
	const [loading, setLoading] = useState(true);

	// Al cargar la web: ¿hay una sesión activa? (la cookie viaja sola)
	useEffect(() => {
		api<{ user: User | null }>('/auth/me')
			.then((data) => setUser(data.user))
			.catch(() => setUser(null))
			.finally(() => setLoading(false));
	}, []);

	async function logout()
	{
		try
		{
			await api('/auth/logout', { method: 'POST' });
		}
		finally
		{
			setUser(null);
		}
	}

	return (
		<AuthContext.Provider value={{ user, loading, setUser, logout }}>
			{children}
		</AuthContext.Provider>
	);
}