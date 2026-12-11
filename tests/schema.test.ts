import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
import { describe, expect, it } from 'vitest';
import zapier from 'zapier-platform-core';
import App from '../src/index';

const require = createRequire(import.meta.url);
const schemaTools = require('zapier-platform-core/src/tools/schema') as {
  compileApp: (app: unknown) => unknown;
  validateApp: (compiled: unknown) => Array<Record<string, unknown>>;
};

function collectFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectFiles(full));
    } else if (entry.isFile()) {
      files.push(full);
    }
  }
  return files;
}

describe('Zapier app schema integrity & hygiene', () => {
  it('passes official zapier-platform-schema validation with zero errors', () => {
    const compiled = schemaTools.compileApp(App);
    const errors = schemaTools.validateApp(compiled);
    expect(errors).toEqual([]);
  });

  it('matches package.json version and installed zapier-platform-core version', () => {
    const pkg = JSON.parse(
      fs.readFileSync(path.resolve(__dirname, '../package.json'), 'utf8'),
    ) as { version: string };
    expect(App.version).toBe(pkg.version);
    expect(App.platformVersion).toBe(zapier.version);
  });

  it('defines valid keys, nouns, labels, samples, and outputFields for every search and create', () => {
    const allActions = [
      ...Object.entries(App.searches ?? {}),
      ...Object.entries(App.creates ?? {}),
    ];
    expect(allActions.map(([key]) => key).sort()).toEqual([
      'check_balance',
      'find_email',
      'get_job',
      'verify_email',
    ]);

    for (const [mapKey, action] of allActions) {
      expect(action.key).toBe(mapKey);
      expect(action.noun.length).toBeGreaterThanOrEqual(2);
      expect(action.display.label.length).toBeGreaterThanOrEqual(2);
      expect(action.display.description.length).toBeGreaterThan(10);

      const sample = action.operation.sample as Record<string, unknown>;
      expect(sample).toBeDefined();
      expect(typeof sample.id).toBe('string');

      const outputFields = action.operation.outputFields as Array<{
        key: string;
        label?: string;
      }>;
      expect(Array.isArray(outputFields)).toBe(true);
      expect(outputFields.length).toBeGreaterThan(5);

      const outputKeys = new Set(outputFields.map((f) => f.key));
      for (const sampleKey of Object.keys(sample)) {
        if (sampleKey === 'result') continue;
        expect(outputKeys.has(sampleKey)).toBe(true);
      }
      for (const field of outputFields) {
        expect(field.label && field.label.length > 0).toBe(true);
      }
    }
  });

  it('exports compiled CommonJS lib/index.js directly for Zapier Platform CLI', () => {
    const builtEntry = path.resolve(__dirname, '../lib/index.js');
    if (!fs.existsSync(builtEntry)) {
      return;
    }
    const builtApp = require(builtEntry) as Record<string, unknown>;
    expect(builtApp.version).toBe(App.version);
    expect(builtApp.platformVersion).toBe(App.platformVersion);
    expect(builtApp.authentication).toBeDefined();
    expect(builtApp.creates).toBeDefined();
    expect(builtApp.searches).toBeDefined();
    const errors = schemaTools.validateApp(schemaTools.compileApp(builtApp));
    expect(errors).toEqual([]);

    // Confirm Zapier's real CommonJS Lambda loader accepts the compiled path.
    const handler = (
      zapier as unknown as {
        createAppHandler: (appPath: string) => (event: Record<string, unknown>) => Promise<{ results: unknown }>;
      }
    ).createAppHandler(builtEntry);
    expect(typeof handler).toBe('function');
  });

  it('contains zero real API keys, secrets, or real PII in src/ files', () => {
    const srcFiles = collectFiles(path.resolve(__dirname, '../src'));
    const secretPatterns = [
      /ak_(?:live|test)_[A-Za-z0-9_-]{20,}/,
      /sk_(?:live|test)_[A-Za-z0-9_-]{16,}/,
      /pk_(?:live|test)_[A-Za-z0-9_-]{16,}/,
      /whsec_[A-Za-z0-9_-]{16,}/,
    ];
    const allowedSampleDomains = new Set([
      'example.com',
      'example.org',
      'example.net',
      'inboxfound.com',
      'newbizbot.ai',
    ]);

    for (const file of srcFiles) {
      const text = fs.readFileSync(file, 'utf8');
      for (const pattern of secretPatterns) {
        expect(text).not.toMatch(pattern);
      }
      const emails = text.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g) ?? [];
      for (const email of emails) {
        const domain = email.split('@')[1]!.toLowerCase();
        expect(allowedSampleDomains.has(domain)).toBe(true);
      }
    }
  });
});
