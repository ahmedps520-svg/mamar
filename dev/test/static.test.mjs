// The installable apps' files: what their service workers keep, and what their pages allow to run.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import vm from 'node:vm';

const ROOT = new URL('../../', import.meta.url);
const read = (path) => fs.readFileSync(new URL(path.replace(/^\//, ''), ROOT), 'utf8').replace(/\r\n/g, '\n');

for (const app of ['admin', 'manage']) {
  describe(`/${app}/`, () => {
    test('the service worker keeps every file the app loads, and only files that exist', () => {
      const self = {};
      vm.runInNewContext(read(`${app}/sw.js`), { self, importScripts() {} });
      const shell = new Set(self.MAMAR.shell);
      for (const u of shell) assert.ok(u.endsWith('/') || fs.existsSync(new URL(u.slice(1), ROOT)), `${u} doesn't exist`);
      const seen = new Set();
      const walk = (u) => {
        if (seen.has(u)) return;
        seen.add(u);
        assert.ok(shell.has(u), `${u} is loaded by the app but missing from ${app}/sw.js`);
        for (const m of read(u).matchAll(/(?:^|\n)\s*(?:import|export)\s[^;]*?from\s+'(\.[^']+)'|import\('(\.[^']+)'\)|(?:^|\n)import\s+'(\.[^']+)'/g)) {
          walk(new URL(m[1] || m[2] || m[3], `https://x${u}`).pathname);
        }
      };
      walk(`/${app}/app.js`);
    });
    test('the page allows its own inline script', () => {
      const html = read(`${app}/index.html`);
      const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
      assert.equal(inline.length, 1);
      const hash = `'sha256-${crypto.createHash('sha256').update(inline[0]).digest('base64')}'`;
      assert.ok(html.includes(hash), `put ${hash} in the Content-Security-Policy of ${app}/index.html`);
    });
  });
}
