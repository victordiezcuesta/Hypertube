import { useEffect, useState } from 'react';

export default function App() {
  const [status, setStatus] = useState('loading...');

  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then((d) => setStatus(`${d.status} / db ${d.db}`))
      .catch(() => setStatus('error'));
  }, []);

  return <h1>Hypertube — API: {status}</h1>;
}