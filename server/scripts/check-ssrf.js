// SSRF 回归断言：node scripts/check-ssrf.js
//
// 友链抓图的出站请求必须把校验过的地址钉在连接上，不能让连接层再解析一次域名。
// 这条不变量靠三件事守住：
//   ① 地址段判定：回环 / 私网 / 链路本地 / CGNAT / IPv4 映射 / NAT64 / 6to4 / Teredo /
//      IPv4 兼容 / 废弃 site-local 必须拒绝
//   ② 连接器：给的地址必须被钉死，Host 仍用域名，连接时不得再解析 DNS
//   ③ 源码：抓图模块必须出现 lookup，且不得再调用裸 fetch
// 特性：零依赖、不连库；只起一个 127.0.0.1:0 的本地 HTTP 服务，跑完自动关闭。
require('module-alias/register');

const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const dns = require('node:dns');

const { isBlockedAddress, requestPinned } = require('../services/ogImage');

let passed = 0;

function assert(condition, message) {
  if (!condition) throw new Error(message);
  passed += 1;
  console.log(`✓ ${message}`);
}

function testBlockedAddresses() {
  const blocked = [
    ['127.0.0.1', '回环'],
    ['0.0.0.0', '未指定地址'],
    ['10.0.0.1', '私有地址'],
    ['172.16.0.1', '私有地址'],
    ['192.168.1.1', '私有地址'],
    ['169.254.169.254', '链路本地 / 云元数据'],
    ['100.64.0.1', 'CGNAT'],
    ['255.255.255.255', '广播'],
    ['224.0.0.1', '组播'],
    ['::1', 'IPv6 回环'],
    ['fe80::1', 'IPv6 链路本地'],
    ['fc00::1', 'IPv6 唯一本地'],
    ['::ffff:127.0.0.1', 'IPv4 映射的回环'],
    ['::7f00:1', 'IPv4 兼容（::/96）'],
    ['64:ff9b::7f00:1', 'NAT64'],
    ['64:ff9b:1::1', '本地 NAT64'],
    ['2002:7f00:1::', '6to4'],
    ['2001:0:4136:e378:8000:63bf:3fff:fdd2', 'Teredo'],
    ['fec0::1', '废弃的 site-local']
  ];
  for (const [ip, why] of blocked) {
    assert(isBlockedAddress(ip), `${why} ${ip} 应被判定为危险`);
  }

  const allowed = ['8.8.8.8', '1.1.1.1', '93.184.216.34', '2606:4700:4700::1111'];
  for (const ip of allowed) {
    assert(!isBlockedAddress(ip), `公网地址 ${ip} 应被放行`);
  }
}

async function testPinnedConnector() {
  let seenHost = null;
  const server = http.createServer((req, res) => {
    seenHost = req.headers.host;
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end('<html><head><title>pinned</title></head></html>');
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;

  const originalLookup = dns.lookup;
  const originalPromiseLookup = dns.promises.lookup;
  let dnsCalls = 0;
  const forbidDns = () => {
    dnsCalls += 1;
    throw new Error('连接器不应再解析 DNS');
  };
  dns.lookup = forbidDns;
  dns.promises.lookup = forbidDns;

  try {
    const response = await requestPinned(new URL(`http://pinned.test:${port}/`), {
      address: '127.0.0.1',
      family: 4
    });
    await new Promise((resolve, reject) => {
      response.resume();
      response.on('end', resolve);
      response.on('error', reject);
    });
  } finally {
    dns.lookup = originalLookup;
    dns.promises.lookup = originalPromiseLookup;
    await new Promise((resolve) => server.close(resolve));
  }

  assert(dnsCalls === 0, '钉住地址后连接器不应再调用 DNS');
  assert(seenHost === `pinned.test:${port}`, `Host 头应保留域名（实际 ${seenHost}）`);
}

function testSourceUsesPinnedLookup() {
  const file = path.resolve(__dirname, '../services/ogImage.js');
  const source = fs.readFileSync(file, 'utf8');
  // 去掉注释再断言，避免注释里提到 fetch 造成误报；`[^:]` 保留 http:// 这类 URL
  const code = source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/[^\n]*/g, '$1');

  assert(/lookup\s*:/.test(code), '抓图连接必须用 lookup 钉住地址');
  assert(!/\bawait\s+fetch\s*\(/.test(code), '抓图模块不得再调用裸 fetch');
}

async function main() {
  console.log('SSRF 回归断言\n');
  testBlockedAddresses();
  await testPinnedConnector();
  testSourceUsesPinnedLookup();
  console.log(`\n全部 ${passed} 条断言通过`);
}

main().catch((err) => {
  console.error(`\n✗ ${err.message}`);
  process.exitCode = 1;
});
