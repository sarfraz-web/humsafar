import { ticketMatrix } from "@/lib/boarding";
export function Ticket({ code }: { code: string }) {
  const path = ticketMatrix(code)
    .flatMap((row, y) =>
      row.map((bit, x) => (bit ? "M" + x + " " + y + "h1v1h-1z" : "")),
    )
    .join("");
  return (
    <svg
      role="img"
      aria-label="Boarding code QR"
      viewBox="-4 -4 29 29"
      shapeRendering="crispEdges"
      className="my-2 size-44 rounded-xl bg-white"
      style={{ backgroundColor: "#fff" }}
    >
      <path d={path} fill="#000" />
    </svg>
  );
}
