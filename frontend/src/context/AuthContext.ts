import { createContext, useContext } from 'react'; //un contexto de React es un almacén global: cualquier componente puede leer "quién es el usuario" sin pasárselo de padre a hijo.

// Misma forma que devuelve el backend (en snake_case)
export interface User
{
	id: number;
	username: string;
	email: string;
	first_name: string;
	last_name: string;
	avatar_url: string | null;
	language: string;
}

export interface AuthState
{
	user: User | null;
	loading: boolean; // true mientras preguntamos /me al cargar la página
	setUser: (user: User | null) => void;
	logout: () => Promise<void>;
}

export const AuthContext = createContext<AuthState | null>(null);

export function useAuth()
{
	const ctx = useContext(AuthContext);
	if (!ctx)
		throw new Error('useAuth must be used inside AuthProvider');
	return ctx;
}