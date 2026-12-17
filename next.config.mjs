/** @type {import('next').NextConfig} */
const nextConfig = {
  // Authenticated, per-user dynamic app: every page reads the session, so
  // Cache Components / partial prerendering are intentionally not enabled.
  serverExternalPackages: ['@prisma/client', 'exceljs', 'mammoth', 'unpdf', 'jszip'],
  turbopack: {
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
};

export default nextConfig;
