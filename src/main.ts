import { pathToFileURL } from 'node:url';
import { runActorBatch, type SubstackBillingEvent } from './adapters/apify-actor.js';
import { createConfiguredMcpServer, createSubstackMcpHttpServer } from './adapters/mcp-server.js';
import { SubstackHttpClient } from './adapters/substack-http-client.js';
import { runDualModeActor } from './shared/actor-runner.js';
import { createApifyBillingMeter } from './shared/billing-meter.js';

export async function main(): Promise<void> {
  const source = new SubstackHttpClient();
  const billing = createApifyBillingMeter<SubstackBillingEvent>();

  await runDualModeActor({
    runBatch: () => runActorBatch(source, billing),
    createMcpServer: () => createSubstackMcpHttpServer({ source, billing }),
    createStdioMcpServer: () => createConfiguredMcpServer({ source, billing }),
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  void main();
}
