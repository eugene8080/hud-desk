// The supervisor's command-line entry (runSupervisor: signal handlers, exit with its code) around the fake
// server, for tests that need it in its own process: killing it outright, signals, the parent watch.
// argv[2]: JSON options for superviseBridge. Events are printed as 'EVENT <json>' lines.
import { runSupervisor } from '../../../scripts/start.mjs';

const options = JSON.parse(process.argv[2]);
runSupervisor({
  ...options,
  portFree: async () => true,
  onEvent: (event) => console.log(`EVENT ${JSON.stringify(event)}`),
});
