import { Link } from 'react-router-dom';

export default function Home()
{
	return (
		<>
			<h1>Hypertube</h1>
			<p><Link to="/register">Register</Link></p>
		</>
	);
}