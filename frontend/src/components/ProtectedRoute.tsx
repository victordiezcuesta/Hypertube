import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function ProtectedRoute()
{
	const { user, loading } = useAuth();

	if (loading)
		return null; // aún no sabemos si hay sesión

	return user ? <Outlet /> : <Navigate to="/login" replace />;
}