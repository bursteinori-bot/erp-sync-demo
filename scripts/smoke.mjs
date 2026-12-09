import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const erps = ['a', 'b', 'c'];

/** Reserve an available port number for the smoke-test server. */
async function getFreePort() {
  const server = net.createServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const { port } = server.address();
  await new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  });
  return port;
}

/** Wait for the child server to become healthy or fail with its output. */
async function waitForHealth(child, url, output) {
  const deadline = Date.now() + 15_000;
  let lastError;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`Server exited with code ${child.exitCode}.\n${output()}`);
    }
    try {
      const response = await fetch(`${url}/api/health`, { signal: AbortSignal.timeout(1000) });
      if (response.status === 200) return;
      lastError = new Error(`Health endpoint returned ${response.status}`);
    } catch (error) {
      lastError = error;
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`Server did not become healthy: ${lastError?.message}\n${output()}`);
}

/** Stop a server process, force-killing it if graceful shutdown stalls. */
async function stopServer(child) {
  if (child.exitCode === null) {
    await new Promise((resolve) => {
      const timeout = setTimeout(() => child.kill('SIGKILL'), 3000);
      child.once('exit', () => {
        clearTimeout(timeout);
        resolve();
      });
      child.kill('SIGTERM');
    });
  }
  if (child.exitCode !== 0) {
    throw new Error(`Server did not exit with code 0 after SIGTERM (code ${child.exitCode}).`);
  }
}

/** Check the server's dashboard and API endpoints for one ERP adapter. */
async function smokeErp(erp, dataDir) {
  const port = await getFreePort();
  const child = spawn(process.execPath, ['src/server.js'], {
    cwd: root,
    env: {
      ...process.env,
      DATA_DIR: dataDir,
      ERP: erp,
      PORT: String(port),
      SYNC_MINUTES: '1',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let logs = '';
  child.stdout.setEncoding('utf8').on('data', (chunk) => { logs += chunk; });
  child.stderr.setEncoding('utf8').on('data', (chunk) => { logs += chunk; });
  const url = `http://127.0.0.1:${port}`;

  try {
    await waitForHealth(child, url, () => logs);

    const page = await fetch(url);
    const html = await page.text();
    if (page.status !== 200 || !html.includes('<html')) {
      throw new Error(`ERP ${erp}: dashboard check failed (HTTP ${page.status})`);
    }

    const ordersResponse = await fetch(`${url}/api/orders`);
    const ordersBody = await ordersResponse.json();
    if (ordersResponse.status !== 200 || !Array.isArray(ordersBody.orders) || ordersBody.orders.length === 0) {
      throw new Error(`ERP ${erp}: orders API did not return orders`);
    }
    if (ordersBody.erp !== erp) throw new Error(`ERP ${erp}: response identified ERP ${ordersBody.erp}`);

    const customer = ordersBody.orders[0].customer;
    const filteredUrl = new URL('/api/orders', url);
    filteredUrl.searchParams.set('customer', customer);
    const filteredResponse = await fetch(filteredUrl);
    const filteredBody = await filteredResponse.json();
    if (filteredResponse.status !== 200 || filteredBody.orders.length === 0
      || filteredBody.orders.some((order) => order.customer !== customer)) {
      throw new Error(`ERP ${erp}: customer filter returned unexpected orders`);
    }
    const expectedSummary = filteredBody.orders.reduce((summary, order) => {
      if (order.ready) summary.ready += 1;
      else summary.blocked += 1;
      if (order.overdue) summary.overdue += 1;
      return summary;
    }, { blocked: 0, ready: 0, overdue: 0 });
    if (JSON.stringify(filteredBody.summary) !== JSON.stringify(expectedSummary)) {
      throw new Error(`ERP ${erp}: customer filter returned an incorrect summary`);
    }

    const health = await fetch(`${url}/api/health`);
    if (health.status !== 200) throw new Error(`ERP ${erp}: health endpoint returned ${health.status}`);

    const metricsDeadline = Date.now() + 5000;
    let metricsResponse;
    let metricsBody = '';
    do {
      metricsResponse = await fetch(`${url}/metrics`);
      metricsBody = await metricsResponse.text();
      const runs = Number(metricsBody.match(/^erp_sync_runs_total (\d+)$/m)?.[1] ?? 0);
      const changed = Number(metricsBody.match(/^erp_sync_changed_orders_total (\d+)$/m)?.[1] ?? 0);
      if (metricsResponse.status === 200 && runs >= 1 && changed >= ordersBody.orders.length) break;
      await new Promise((resolve) => setTimeout(resolve, 100));
    } while (Date.now() < metricsDeadline);
    if (metricsResponse.status !== 200
      || !metricsResponse.headers.get('content-type')?.startsWith('text/plain; version=0.0.4')
      || !metricsBody.includes('# TYPE erp_sync_runs_total counter')
      || !/^erp_sync_runs_total [1-9]\d*$/m.test(metricsBody)
      || Number(metricsBody.match(/^erp_sync_changed_orders_total (\d+)$/m)?.[1] ?? 0) < ordersBody.orders.length) {
      throw new Error(`ERP ${erp}: metrics endpoint did not report the completed initial sync`);
    }

    const csv = await fetch(`${url}/api/orders.csv`);
    const csvBody = Buffer.from(await csv.arrayBuffer()).toString('utf8');
    if (csv.status !== 200 || !csvBody.startsWith('\uFEFF')) {
      throw new Error(`ERP ${erp}: CSV endpoint did not return a BOM-prefixed response`);
    }
    console.log(`ERP ${erp}: smoke test passed`);
  } finally {
    await stopServer(child);
  }
}

/** Run each adapter against a temporary store and remove it afterward. */
async function main() {
  const dataDir = await mkdtemp(path.join(os.tmpdir(), 'erp-sync-smoke-'));
  try {
    for (const erp of erps) await smokeErp(erp, dataDir);
  } finally {
    await rm(dataDir, { recursive: true, force: true });
  }
}

await main();
