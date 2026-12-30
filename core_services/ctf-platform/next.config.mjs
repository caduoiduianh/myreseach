/** @type {import("next").NextConfig} */
const nextConfig = {
  output: "standalone",
  serverExternalPackages: ["mongoose", "bcrypt"],
  outputFileTracingIncludes: { "/api/**": ["./node_modules/bcrypt/prebuilds/**/*.node"] },
  images: { unoptimized: true },
}
export default nextConfig
