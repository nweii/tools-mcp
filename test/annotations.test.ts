// ABOUTME: Lists every tool through the kit's app factory and checks that each read-only tool reaches clients marked non-destructive.
import { afterEach, expect, test } from 'bun:test';
import type { Server } from 'node:http';
import { createApp } from 'mcp-server-kit';
import { registerAllTools } from '../src/tools.ts';

const open: Array<Server> = [];

afterEach(() => {
  for (const server of open.splice(0)) server.close();
});

test('every read-only tool is listed with destructiveHint false', async () => {
  const app = createApp({
    name: 'tools-mcp-annotations',
    version: '0.0.0',
    authMiddleware: (_req, _res, next) => next(),
    testMode: true,
    registerTools: registerAllTools,
  });
  const base = await new Promise<string>((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      open.push(server);
      const address = server.address();
      resolve(`http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`);
    });
  });

  const res = await fetch(`${base}/mcp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }),
  });
  // The response may arrive as an SSE frame; its JSON-RPC body is on the data line.
  const text = await res.text();
  const body = JSON.parse(text.split('\n').find((line) => line.startsWith('data: '))?.slice(6) ?? text);
  const tools = body.result.tools as Array<{ name: string; annotations?: Record<string, unknown> }>;
  const readOnly = tools.filter((tool) => tool.annotations?.readOnlyHint === true);

  expect(readOnly.length).toBeGreaterThan(0);
  for (const tool of readOnly) expect({ name: tool.name, destructiveHint: tool.annotations?.destructiveHint }).toEqual({ name: tool.name, destructiveHint: false });
});
