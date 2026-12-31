import { app } from './app';
import { config } from './config';

import { startWatcher } from './services/watcher';
import { syncIfEmpty } from './services/publicdomaintorrents';

app.listen(config.port, () => {
	console.log(`API listening on http://localhost:${config.port}`);

	startWatcher();

	// Se lanza sin await: el servidor ya atiende peticiones mientras se sincroniza
	syncIfEmpty().catch((err) => console.error('publicdomaintorrents sync failed:', err));
});