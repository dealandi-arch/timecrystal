import type { MetadataRoute } from 'next';

// Lets phones add Time Crystal to the Home Screen (needed for notifications on iPhone and iPad).
export default function manifest(): MetadataRoute.Manifest {
  return { name: 'Time Crystal', short_name: 'Time Crystal', start_url: '/', display: 'standalone', background_color: '#0b1020', theme_color: '#0b1020' };
}
