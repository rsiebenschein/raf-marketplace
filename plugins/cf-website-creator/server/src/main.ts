import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { createServer } from './server.js';
import { SERVER_NAME, SERVER_VERSION } from './serverIdentity.js';

function closeOnTerminationSignals(close: () => Promise<void>): void {
  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.once(signal, () => void close());
  }
}

const handle = serveStdio(() => createServer());
closeOnTerminationSignals(() => handle.close());
console.error(`${SERVER_NAME} ${SERVER_VERSION} is listening on stdio`);
