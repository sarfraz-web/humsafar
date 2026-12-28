export function GET() {
  return Response.json(
    { status: "ok", service: "humsafar-web" },
    { headers: { "Cache-Control": "no-store" } },
  );
}
