const test = require('node:test');
const assert = require('node:assert');
const dgram = require('dgram');
const net = require('net');
const cozylife = require('../src/cozylife');
const plugs = require('../src/plugs');

// Fake CozyLife switch: answers info and set requests, and pushes an
// unsolicited state report first, as real devices do.
function fakeSwitch({ rejectSet = false } = {}) {
  return new Promise((resolve) => {
    const dev = { state: null, requests: [] };
    dev.server = net.createServer((socket) => {
      socket.write(JSON.stringify({ cmd: 10, pv: 0, sn: '1', msg: { attr: [1], data: { 1: 0 } } }) + '\r\n');
      let buf = '';
      socket.on('data', (chunk) => {
        buf += chunk;
        const lines = buf.split('\r\n');
        buf = lines.pop();
        for (const line of lines) {
          const req = JSON.parse(line);
          dev.requests.push(req);
          let msg = req.msg;
          if (req.cmd === 0) msg = { did: '629168597cb94c4c1d8f', dtp: '00', pid: 'e2s64v' };
          if (req.cmd === 3 && !rejectSet) dev.state = req.msg.data['1'];
          socket.write(JSON.stringify({ cmd: req.cmd, pv: 0, sn: req.sn, msg, res: rejectSet && req.cmd === 3 ? 1 : 0 }) + '\r\n');
        }
      });
      socket.on('error', () => {});
    });
    dev.server.listen(0, '127.0.0.1', () => {
      dev.port = dev.server.address().port;
      resolve(dev);
    });
  });
}

test('switches a CozyLife plug on and off', async () => {
  const dev = await fakeSwitch();
  const cfg = { ip: '127.0.0.1', port: dev.port, mode: 'cozylife' };
  await plugs.setSwitch(cfg, true);
  assert.strictEqual(dev.state, 255);
  await plugs.setSwitch(cfg, false);
  assert.strictEqual(dev.state, 0);
  const sent = dev.requests[0];
  assert.deepStrictEqual({ cmd: sent.cmd, pv: sent.pv, msg: sent.msg }, { cmd: 3, pv: 0, msg: { attr: [1], data: { 1: 255 } } });
  assert.strictEqual(typeof sent.sn, 'string');
  dev.server.close();
});

test('reports a command the plug rejects', async () => {
  const dev = await fakeSwitch({ rejectSet: true });
  await assert.rejects(cozylife.setSwitch({ ip: '127.0.0.1', port: dev.port, mode: 'cozylife' }, true), /rejected/);
  dev.server.close();
});

test('identifies a CozyLife device, and says no when nothing answers', async () => {
  const dev = await fakeSwitch();
  const found = await cozylife.probe('127.0.0.1', dev.port);
  assert.deepStrictEqual({ reachable: found.reachable, deviceId: found.deviceId, mode: found.mode }, { reachable: true, deviceId: '629168597cb94c4c1d8f', mode: 'cozylife' });
  const port = dev.port;
  await new Promise((r) => dev.server.close(r));
  assert.strictEqual((await cozylife.probe('127.0.0.1', port, 500)).reachable, false);
});

test('discovery collects devices that answer the identify request', async () => {
  const device = dgram.createSocket('udp4');
  device.on('message', (data, from) => {
    const req = JSON.parse(String(data));
    device.send(JSON.stringify({ cmd: 0, pv: 0, sn: req.sn, msg: { did: 'abc123', dtp: '00', pid: 'e2s64v' }, res: 0 }), from.port, from.address);
  });
  await new Promise((r) => device.bind(0, '127.0.0.1', r));
  const list = await cozylife.discover(1000, [['127.0.0.1', device.address().port]]);
  device.close();
  assert.deepStrictEqual(list, [{ deviceId: 'abc123', ip: '127.0.0.1', type: 'switch', model: 'e2s64v' }]);
});
