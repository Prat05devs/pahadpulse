import type { NextConfig } from 'next';

/*
 * Sent on every page. The site embeds no third-party frames and uses no camera, microphone or
 * location, so each is switched off rather than left to the browser default. A full
 * Content-Security-Policy is deliberately not set here: Next's inline bootstrap scripts need
 * nonces, and a policy that breaks hydration would take the site down. `frame-ancestors`
 * is the part of CSP that matters most (clickjacking), and it needs no nonce.
 */
const SECURITY_HEADERS = [
  { key: 'Content-Security-Policy', value: "frame-ancestors 'none'" },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
];

const config: NextConfig = {
  // A self-contained server (`.next/standalone/server.js`) for the droplet's Docker image:
  // only the files it imports are copied, so the image carries no build tooling.
  output: 'standalone',
  // Caddy compresses (`encode zstd gzip` in deploy/site.caddy), on every core and with zstd.
  // Left on, Next gzips each ~260 KB page itself on its one CPU, which a load test showed
  // was the site's ceiling (~45 pages/s), and Caddy then passes gzip through even to clients
  // asking for zstd. Next's own docs advise this behind a compressing proxy.
  compress: false,
  // Put <title>, description and canonical in <head> for every client. By default Next 15
  // streams them into <body> on dynamic pages for anything not on its short bot list, which
  // includes Googlebot's rendering pass and the AI crawlers (GPTBot, ClaudeBot,
  // PerplexityBot): they read the page without its title. Next's docs give `/.*/` as the way
  // to turn streaming metadata off.
  htmlLimitedBots: /.*/,
  reactStrictMode: true,
  poweredByHeader: false,
  async headers() {
    return [{ source: '/:path*', headers: SECURITY_HEADERS }];
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'www.uttarakhandtourism.gov.in',
        pathname: '/assets/media/**',
      },
      {
        protocol: 'https',
        hostname: 'images.unsplash.com',
        pathname: '/photo-*',
      },
    ],
  },
};

export default config;
