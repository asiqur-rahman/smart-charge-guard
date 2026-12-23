// Reads a plug's device key from the user's eWeLink account using eWeLink's
// OAuth sign-in. The user signs in on eWeLink's own page; this code never sees
// the password and does not keep the login token.
const crypto = require('crypto');

const HOSTS = { cn: 'cn-apia.coolkit.cn', as: 'as-apia.coolkit.cc', us: 'us-apia.coolkit.cc', eu: 'eu-apia.coolkit.cc' };

const hmac = (text, secret) => crypto.createHmac('sha256', secret).update(text).digest('base64');

function explain(code) {
  const known = {
    400: 'a parameter is missing',
    405: 'the sign-in code expired (it lasts 30 seconds), please try again',
    406: 'bad signature, check the App Secret',
    407: 'this App ID is not allowed to do this, check the redirect URL registered on dev.ewelink.cc',
    412: 'the App ID quota is used up',
  };
  return known[code] ? `error ${code}: ${known[code]}` : `error ${code}`;
}

function buildAuthUrl({ appId, appSecret, redirect, state, seq = String(Date.now()) }) {
  return (
    'https://c2ccdn.coolkit.cc/oauth/index.html?' +
    new URLSearchParams({
      clientId: appId,
      seq,
      authorization: hmac(`${appId}_${seq}`, appSecret),
      redirectUrl: redirect,
      grantType: 'authorization_code',
      state,
      nonce: crypto.randomBytes(4).toString('hex'),
    })
  );
}

async function fetchDeviceKey({ appId, appSecret, code, region, redirect, deviceId }) {
  const host = HOSTS[region];
  if (!host) throw new Error(`Unknown eWeLink region "${region}"`);

  const body = JSON.stringify({ code, redirectUrl: redirect, grantType: 'authorization_code' });
  const token = await fetch(`https://${host}/v2/user/oauth/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-CK-Appid': appId, Authorization: 'Sign ' + hmac(body, appSecret) },
    body,
  }).then((r) => r.json());
  if (token.error !== 0) throw new Error(`Could not finish sign-in, ${explain(token.error)}`);

  const things = await fetch(`https://${host}/v2/device/thing?num=0`, {
    headers: { 'X-CK-Appid': appId, Authorization: 'Bearer ' + token.data.accessToken },
  }).then((r) => r.json());
  if (things.error !== 0) throw new Error(`Could not list devices, ${explain(things.error)}`);

  const devices = (things.data.thingList || []).map((t) => t.itemData).filter((d) => d && d.deviceid);
  const mine = devices.find((d) => d.deviceid === deviceId);
  if (!mine) {
    const names = devices.map((d) => `${d.deviceid} (${d.name})`).join(', ') || 'none';
    throw new Error(`Plug ${deviceId} is not in this eWeLink account. Devices found: ${names}`);
  }
  if (!mine.devicekey) throw new Error('eWeLink did not return a key for this plug');
  return { key: mine.devicekey, name: mine.name };
}

module.exports = { buildAuthUrl, fetchDeviceKey, hmac };
