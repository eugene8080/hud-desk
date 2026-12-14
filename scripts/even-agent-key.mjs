import { EVEN_AGENT_KEY_FILE } from '../bridge/even-agent.mjs';
import { watchKey } from '../bridge/watch-key.mjs';

const key = watchKey(EVEN_AGENT_KEY_FILE);
try {
  switch (process.argv[2]) {
    case 'new':
      console.log(await key.replace());
      break;
    case 'revoke':
      await key.revoke();
      console.log('Even agent key revoked');
      break;
    case 'status':
      console.log(await key.status() ? 'Even agent key configured' : 'No Even agent key configured');
      break;
    default:
      console.error('Usage: npm run even-agent:key -- new | revoke | status');
      process.exitCode = 1;
  }
} catch {
  console.error('Could not access the Even agent key file');
  process.exitCode = 1;
}
