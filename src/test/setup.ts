import 'fake-indexeddb/auto';
import { beforeEach } from 'vitest';
import { bindQueueUser } from '#lib/offline/queue';
import { resetRateLimits } from '#lib/api/rateLimit';

bindQueueUser(() => null);

beforeEach(() => {
	Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
	resetRateLimits();
});
