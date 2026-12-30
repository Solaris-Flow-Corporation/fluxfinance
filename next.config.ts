import type {NextConfig} from 'next';

const stage = process.env.NEXT_PUBLIC_FLUX_ENV
if ((process.env.VERCEL_ENV === "production" && stage !== "production") ||
    (process.env.VERCEL_ENV === "preview" && stage === "production") ||
    (process.env.FIREBASE_APP_HOSTING && !["production", "staging"].includes(stage ?? ""))) {
  throw new Error("Ambiente Firebase incompatível com a hospedagem")
}

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'placehold.co',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'images.unsplash.com',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'picsum.photos',
        port: '',
        pathname: '/**',
      },
    ],
  },
};

export default nextConfig;
