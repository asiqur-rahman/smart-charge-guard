const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const path = require('path');
const config = require('./config');
const { discover } = require('./discover');
const oauth = require('./oauth');
const startup = require('./startup');
const { version } = require('../package.json');

const PAGE = path.join(__dirname, '..', 'public', 'index.html');

function readBody(req) {
  return new Promise((resolve, reject) => {
    let buf = '';
    req.on('data', (c) => {
      buf += c;
      if (buf.length > 10000) req.destroy();
    });
    req.on('end', () => {
      try {
        resolve(buf ? JSON.parse(buf) : {});
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

function publicConfig(cfg) {
  const { deviceKey, ...rest } = cfg;
  return { ...rest, hasDeviceKey: !!deviceKey }; // the key itself never leaves the process
}

function startServer(controller, log, port, { onQuit = () => {} } = {}) {
  const allowedHosts = new Set([`127.0.0.1:${port}`, `localhost:${port}`]);
  const redirect = `http://127.0.0.1:${port}/callback`;
  let pendingSignIn = null; // { state, appId, appSecret, at } kept in memory only

  const server = http.createServer(async (req, res) => {
    const json = (code, obj) => {
      res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
      res.end(JSON.stringify(obj));
    };
    const url = new URL(req.url, `http://127.0.0.1:${port}`);
    const route = `${req.method} ${url.pathname}`;
    try {
      // Only this machine's own browser page may talk to the API.
      if (!allowedHosts.has(req.headers.host)) return json(403, { error: 'Forbidden' });
      if (req.method === 'POST' && !/^application\/json/.test(req.headers['content-type'] || '')) return json(415, { error: 'JSON only' });

      switch (route) {
        case 'GET /': {
          res.writeHead(200, {
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'no-store',
            'X-Content-Type-Options': 'nosniff',
            'Referrer-Policy': 'no-referrer',
            'Content-Security-Policy': "default-src 'none'; img-src data:; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
          });
          return res.end(fs.readFileSync(PAGE));
        }
        case 'GET /api/status':
          return json(200, {
            version,
            config: publicConfig(config.load()),
            redirectUrl: redirect,
            startup: { supported: startup.supported, enabled: startup.isEnabled() },
            ...controller.state,
          });

        case 'GET /api/discover': {
          const list = await discover(6000);
          return json(200, { devices: list.map(({ ip, deviceId, type, encrypted }) => ({ ip, deviceId, type, encrypted })) });
        }

        case 'POST /api/config': {
          const body = await readBody(req);
          const cfg = config.load();
          const ipChanged = typeof body.ip === 'string' && body.ip.trim() !== cfg.ip;
          if (typeof body.ip === 'string') cfg.ip = body.ip.trim();
          for (const k of ['onBelow', 'offAbove']) if (body[k] !== undefined) cfg[k] = Number(body[k]);
          if (ipChanged) Object.assign(cfg, { mode: '', deviceId: '', deviceKey: '' }); // a different plug
          if (typeof body.deviceKey === 'string' && body.deviceKey.trim()) cfg.deviceKey = body.deviceKey.trim();
          config.save(cfg);
          log(`Settings saved: ip=${cfg.ip} on<=${cfg.onBelow}% off>=${cfg.offAbove}%`);
          let warning = null;
          if (cfg.ip && !cfg.mode) await controller.detect().catch((e) => (warning = e.message));
          controller.tick().catch(() => {});
          return json(200, { ok: true, warning, config: publicConfig(config.load()) });
        }

        case 'POST /api/switch': {
          const body = await readBody(req);
          await controller.switchPlug(!!body.on, 'manual');
          return json(200, { ok: true });
        }

        case 'POST /api/quit': {
          await readBody(req);
          json(200, { ok: true });
          return setImmediate(onQuit);
        }

        case 'POST /api/startup': {
          const body = await readBody(req);
          startup.setEnabled(!!body.enabled);
          log(`Start at sign-in ${body.enabled ? 'enabled' : 'disabled'}`);
          return json(200, { ok: true, enabled: startup.isEnabled() });
        }

        // Step 1 of fetching the device key: build the eWeLink sign-in address.
        case 'POST /api/signin': {
          const body = await readBody(req);
          const appId = String(body.appId || '').trim();
          const appSecret = String(body.appSecret || '').trim();
          if (!appId || !appSecret) throw new Error('App ID and App Secret are both required');
          if (!config.load().deviceId) throw new Error('Save the plug IP first so the plug can be identified');
          const state = crypto.randomBytes(12).toString('hex');
          pendingSignIn = { state, appId, appSecret, at: Date.now() };
          return json(200, { url: oauth.buildAuthUrl({ appId, appSecret, redirect, state }) });
        }

        // Step 2: eWeLink sends the browser back here after sign-in.
        case 'GET /callback': {
          const p = pendingSignIn;
          pendingSignIn = null;
          let result;
          try {
            if (!p || url.searchParams.get('state') !== p.state || Date.now() - p.at > 10 * 60 * 1000) throw new Error('Sign-in was not started from this page, or it took too long');
            const code = url.searchParams.get('code');
            if (!code) throw new Error('eWeLink did not return a sign-in code');
            const cfg = config.load();
            const { key, name } = await oauth.fetchDeviceKey({ ...p, code, region: url.searchParams.get('region'), redirect, deviceId: cfg.deviceId });
            cfg.deviceKey = key;
            config.save(cfg);
            log(`Device key saved for "${name}" (${cfg.deviceId})`);
            result = 'keySaved=' + encodeURIComponent(name || cfg.deviceId);
          } catch (e) {
            log(`ERROR fetching device key: ${e.message}`);
            result = 'keyError=' + encodeURIComponent(e.message);
          }
          res.writeHead(302, { Location: '/?' + result });
          return res.end();
        }
      }
      json(404, { error: 'Not found' });
    } catch (e) {
      json(400, { error: e.message });
    }
  });

  server.listen(port, '127.0.0.1');
  return server;
}

module.exports = { startServer };
