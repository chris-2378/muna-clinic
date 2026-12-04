import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { StyleguideView } from './StyleguideView';

export const metadata: Metadata = {
  title: 'Muna styleguide (development only)',
  robots: { index: false, follow: false },
};

/**
 * /styleguide: every colour, font, component state and character on one page,
 * for the team and testers to review. Development only: it returns 404 in
 * production builds, and it is not in any menu.
 */
export default function StyleguidePage() {
  if (process.env.NODE_ENV === 'production') notFound();
  return <StyleguideView />;
}
