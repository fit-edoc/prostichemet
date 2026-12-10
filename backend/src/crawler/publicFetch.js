const dns = require('node:dns');
const https = require('node:https');
const http = require('node:http');
const { parse } = require('ipaddr.js');
const { extractRootDomain } = require('./domainUtils');

function publicLookup(hostname, options, callback) {
  dns.lookup(hostname, { all: true }, (error, addresses) => {
    if (error) return callback(error);
    const publicAddresses = addresses.filter(({ address }) => {
      const ip = parse(address);
      return ip.range() === 'unicast' &&
        (ip.kind() === 'ipv4' || ip.match(parse('2000::'), 3));
    });
    if (!publicAddresses.length) return callback(new Error('No public address'));
    if (options.all) return callback(null, publicAddresses);
    const { address, family } = publicAddresses[0];
    callback(null, address, family);
  });
}

async function fetchPublicPage(rawUrl, { rootDomain, userAgent, signal, maxBytes = 1_000_000 }) {
  const url = new URL(rawUrl);
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password ||
      url.port || !rootDomain || extractRootDomain(url.href) !== rootDomain) {
    throw new Error('Invalid public crawl URL');
  }

  const transport = url.protocol === 'https:' ? https : http;
  // Each connection uses the filtered DNS answer directly. Redirects are handled by the caller.
  return new Promise((resolve, reject) => {
    const request = transport.get(url, {
      agent: false,
      lookup: publicLookup,
      signal,
      headers: { 'User-Agent': userAgent },
    }, (response) => {
      const chunks = [];
      let size = 0;
      response.on('error', reject);
      response.on('data', (chunk) => {
        size += chunk.length;
        if (size > maxBytes) {
          request.destroy(new Error('Crawl response too large'));
          return;
        }
        chunks.push(chunk);
      });
      response.on('end', () => resolve({
        status: response.statusCode,
        headers: response.headers,
        text: Buffer.concat(chunks).toString('utf8'),
      }));
    });
    request.on('error', reject);
  });
}

module.exports = { fetchPublicPage };
