/** @type {import('next').NextConfig} */
const nextConfig = {
    reactStrictMode: true,
    poweredByHeader: false,
    // Identifie le déploiement : sert à proposer la mise à jour (UpdateModal).
    env: {
        NEXT_PUBLIC_APP_VERSION: process.env.VERCEL_GIT_COMMIT_SHA || 'dev',
    },
    images: {
        remotePatterns: [
            {
                protocol: 'https',
                hostname: 'lh3.googleusercontent.com',
                pathname: '/**',
            },
        ],
    },
    // Chargés tels quels par Node, sans passer par le bundler.
    serverExternalPackages: ['firebase-admin', 'imapflow', 'mailparser', 'nodemailer', 'web-push'],
    async headers() {
        return [
            {
                source: "/:path*",
                headers: [
                    { key: "X-Content-Type-Options", value: "nosniff" },
                    // Pas d'affichage dans l'iframe d'un autre site (détournement de clic).
                    { key: "X-Frame-Options", value: "DENY" },
                    { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'" },
                    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
                    { key: "Strict-Transport-Security", value: "max-age=31536000" },
                    // Micro : pour la dictée des messages.
                    { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=()" },
                ],
            },
        ];
    },
}

module.exports = nextConfig
