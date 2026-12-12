import type { Metadata } from 'next';
import { Space_Grotesk } from 'next/font/google';
import './globals.css';
import { ProfileProvider } from '../components/profile/ProfileContext';
import { CollectionProvider } from '../components/profile/CollectionContext';
import { ProgressionProvider } from '../components/profile/ProgressionContext';
import UpdateLog from '../components/UpdateLog';
import NotificationPopup from '../components/NotificationPopup';
import NotifyAsk from '../components/push/NotifyAsk';
import LoadingScreen from '../components/loading/LoadingScreen';
import ChallengeWatcher from '../components/pvp/ChallengeWatcher';

const font = Space_Grotesk({ subsets: ['latin'], weight: ['300', '400', '500', '600', '700'] });

export const metadata: Metadata = {
  title: { default: 'Time Crystal', template: '%s · Time Crystal' },
  description: 'Time Crystal: a pixel-art adventure across shattered timelines. Collect heroes, climb the world rankings and build your own levels.'
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={font.className}>
      <body>
        <LoadingScreen />
        <ProfileProvider>
          <CollectionProvider>
            <ProgressionProvider>
              {children}
              <UpdateLog />
              <NotificationPopup />
              <NotifyAsk />
              <ChallengeWatcher />
            </ProgressionProvider>
          </CollectionProvider>
        </ProfileProvider>
      </body>
    </html>
  );
}
