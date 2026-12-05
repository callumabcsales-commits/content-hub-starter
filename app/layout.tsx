import type { Metadata } from 'next';
import localFont from 'next/font/local';
import { Instrument_Serif } from 'next/font/google';
import './globals.css';
import { Backdrop, SCENE_SCRIPT } from '@/components/shell/Backdrop';
import { TopBar } from '@/components/shell/TopBar';
import { ToastProvider } from '@/components/ui/Toast';
import { readConfig } from '@/lib/config';

// Geist for body, Geist Mono for numbers and labels, Instrument Serif for headings.
const fontGeist = localFont({ src: './fonts/Geist[wght].ttf', weight: '100 900', variable: '--font-sans' });
const fontGeistMono = localFont({ src: './fonts/GeistMono[wght].ttf', weight: '100 900', variable: '--font-mono' });
const fontSerif = Instrument_Serif({ subsets: ['latin'], weight: '400', style: ['normal', 'italic'], variable: '--font-serif' });

export const metadata: Metadata = { title: 'Content Hub', description: 'Your content, from idea to posted.' };
export const dynamic = 'force-dynamic';

function hubName(): string {
  try {
    return readConfig().name;
  } catch {
    return 'Content Hub';
  }
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // Dark glass on a photo. data-scene (beach / mountains) is set before paint by SCENE_SCRIPT.
    <html
      lang="en"
      className={`${fontGeist.variable} ${fontGeistMono.variable} ${fontSerif.variable}`}
      data-ui="glados"
      data-accent="glass"
      data-mode="dark"
      data-theme="hq"
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: SCENE_SCRIPT }} />
      </head>
      <body>
        <ToastProvider>
          <Backdrop />
          <div className="hq-shell">
            <TopBar name={hubName()} />
            <main className="hq-wrap">{children}</main>
          </div>
        </ToastProvider>
      </body>
    </html>
  );
}
