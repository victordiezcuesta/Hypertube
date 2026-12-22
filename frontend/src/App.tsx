import { Route, Routes } from 'react-router-dom';

import Layout from './components/Layout';
import ProtectedRoute from './components/ProtectedRoute';

import Home from './pages/Home';
import Login from './pages/Login';
import Register from './pages/Register';
import ForgotPassword from './pages/ForgotPassword';
import ResetPassword from './pages/ResetPassword';
import EditProfile from './pages/EditProfile';
import Users from './pages/Users';
import UserProfile from './pages/UserProfile';
import MovieDetail from './pages/MovieDetail';

export default function App()
{
	return (
		<Routes>
			<Route element={<Layout />}>
				<Route path="/login" element={<Login />} />
				<Route path="/register" element={<Register />} />
				<Route path="/forgot-password" element={<ForgotPassword />} />
				<Route path="/reset-password" element={<ResetPassword />} />

				<Route element={<ProtectedRoute />}>
					<Route path="/" element={<Home />} />
					<Route path="/profile" element={<EditProfile />} />
					<Route path="/users" element={<Users />} />
					<Route path="/users/:id" element={<UserProfile />} />
					<Route path="/movies/:id" element={<MovieDetail />} />
				</Route>
			</Route>
		</Routes>
	);
}