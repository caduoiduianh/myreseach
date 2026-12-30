// Admin provisioning is restricted to initial database setup.
export function POST() {
  return new Response(null, { status: 410 })
}
