import { watchKey } from '../bridge/watch-key.mjs';

const key = watchKey();
try {
  switch (process.argv[2]) {
    case 'new':
      console.log(await key.replace());
      break;
    case 'revoke':
      await key.revoke();
      console.log('Watch key revoked');
      break;
    case 'status':
      console.log(await key.status() ? 'Watch key configured' : 'No watch key configured');
      break;
    default:
      console.error('Usage: npm run watch:key -- new | revoke | status');
      process.exitCode = 1;
  }
} catch {
  console.error('Could not access the watch key file');
  process.exitCode = 1;
}
