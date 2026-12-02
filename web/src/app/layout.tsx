import type { Metadata } from 'next';
import localFont from 'next/font/local';
import { DEFAULT_SOCIAL_IMAGE, SITE_NAME, SITE_URL } from '@/lib/seo';
import './globals.css';

/*
 * Self-hosted, not `next/font/google`. That loader downloads the fonts during `next build`,
 * and Google intermittently answers with extensionless `/l/font?kit=` URLs that crash it
 * ("Cannot read properties of null (reading '1')", vercel/next.js#99114; the fix is not in
 * 15.x). A release must not depend on a third party answering well at build time.
 *
 * Each file is the family's official variable font (google/fonts, SIL OFL 1.1 — licences
 * beside them), cut to Google's own Latin + Latin Extended ranges so `₹` renders in the
 * brand face. See fonts/README.md to regenerate them.
 */
const inter = localFont({
  src: './fonts/inter-latin.woff2',
  weight: '100 900',
  style: 'normal',
  display: 'swap',
  variable: '--font-ui',
});

const jakarta = localFont({
  src: './fonts/plus-jakarta-sans-latin.woff2',
  weight: '200 800',
  style: 'normal',
  display: 'swap',
  variable: '--font-heading',
});

/**
 * The canonical origin, used to make every relative metadata URL absolute.
 *
 * Without `metadataBase` Next resolves Open Graph and canonical URLs against localhost and
 * logs a build warning — so a link shared on WhatsApp, which is how this audience actually
 * passes a page around, would carry an unusable preview URL. The custom domain is the
 * canonical one rather than the vercel.app deployment, so shares and search results point at
 * the address the portal is published under.
 */
export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  applicationName: SITE_NAME,
  title: {
    default: 'Pahad Pulse | Uttarakhand Public Data Intelligence',
    template: '%s | Pahad Pulse',
  },
  description:
    'Pahad Pulse turns Uttarakhand’s trusted public data into useful intelligence for residents, travellers, businesses, researchers, and decision-makers.',
  keywords: [
    'Pahad Pulse',
    'Uttarakhand data platform',
    'Uttarakhand dashboard',
    'public data intelligence',
    'district data Uttarakhand',
    'Uttarakhand weather alerts',
    'Uttarakhand tourism data',
    'Uttarakhand road map',
    'Uttarakhand connectivity',
    'AI-ready public data',
  ],
  authors: [{ name: 'Pahad Pulse', url: SITE_URL }],
  creator: 'Pahad Pulse',
  publisher: 'Pahad Pulse',
  category: 'public data intelligence',
  referrer: 'origin-when-cross-origin',
  openGraph: {
    type: 'website',
    locale: 'en_IN',
    url: '/',
    siteName: SITE_NAME,
    title: 'Pahad Pulse | Uttarakhand Public Data Intelligence',
    description:
      'Uttarakhand’s public data, made useful—live alerts, district intelligence, infrastructure, tourism, connectivity, and decision-ready comparisons in one proud platform.',
    images: [DEFAULT_SOCIAL_IMAGE],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Pahad Pulse | Uttarakhand Public Data Intelligence',
    description:
      'Uttarakhand’s public data, made useful for people, planning, research, and smarter decisions.',
    images: [DEFAULT_SOCIAL_IMAGE.url],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-image-preview': 'large',
      'max-snippet': -1,
      'max-video-preview': -1,
    },
  },
  /*
   * `icon` is deliberately absent: `app/favicon.ico` and `app/icon.png` are picked up by
   * Next's file convention, and naming one here overrode both — which left the browser
   * requesting /favicon.ico, getting a 404, and the tab falling back to a blank page icon.
   * `logo.png` is 1250x1250, far too heavy for a tab icon anyway.
   */
  icons: {
    apple: '/logo.png',
  },
  manifest: '/manifest.webmanifest',
  /*
   * Search Console ownership of https://www.pahadpulse.live/. Google re-checks the tag
   * periodically, so removing it unverifies the property. The token is public by design.
   */
  verification: {
    google: 'cZNg4NUlu4POqnBQ_AyKZlpRF75QZUbS7o_Eu7QlNUk',
  },
};

const structuredData = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Organization',
      '@id': `${SITE_URL}/#organization`,
      name: SITE_NAME,
      url: SITE_URL,
      logo: `${SITE_URL}/logo.png`,
      description:
        'A proudly built public-data initiative making Uttarakhand’s scattered online information easier to understand and use.',
    },
    {
      '@type': 'WebSite',
      '@id': `${SITE_URL}/#website`,
      url: SITE_URL,
      name: SITE_NAME,
      publisher: { '@id': `${SITE_URL}/#organization` },
      inLanguage: ['en', 'hi'],
      description:
        'A unified public-data intelligence platform for Uttarakhand’s districts, alerts, weather, roads, tourism, connectivity, and development indicators.',
    },
    {
      '@type': 'WebApplication',
      '@id': `${SITE_URL}/#application`,
      name: SITE_NAME,
      url: SITE_URL,
      applicationCategory: 'DataVisualizationApplication',
      operatingSystem: 'Any',
      isAccessibleForFree: true,
      featureList: [
        'Live public alerts',
        'District-level data dashboards',
        'Weather and air-quality monitoring',
        'Road and connectivity intelligence',
        'Tourism data',
        'District and business-potential comparisons',
      ],
      publisher: { '@id': `${SITE_URL}/#organization` },
    },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    /*
     * `data-scroll-behavior="smooth"` states what globals.css already sets on <html>.
     * Without it Next warns that it can no longer disable smooth scrolling during route
     * transitions for us, which would make a route change animate the scroll instead of
     * jumping to the top.
     */
    <html
      lang="en"
      className={`${inter.variable} ${jakarta.variable}`}
      data-scroll-behavior="smooth"
    >
      <body>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
        />
        <a
          href="#main-content"
          className="fixed left-4 top-4 z-50 inline-flex min-h-11 -translate-y-20 items-center rounded-md bg-accent px-4 py-2 font-semibold text-accent-foreground transition-transform duration-150 focus:translate-y-0"
        >
          Skip to content
        </a>
        {children}
      </body>
    </html>
  );
}
