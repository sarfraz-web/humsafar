export function GET() {
  return Response.json(
    { status: "ok", service: "chalsaath-web" },
    { headers: { "Cache-Control": "no-store" } },
  );
}
