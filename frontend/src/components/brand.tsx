import Link from "next/link";

export function Brand() {
  return (
    <Link
      href="/"
      aria-label="HumSafar home"
      className="inline-flex items-center text-[1.5rem] font-semibold tracking-[-.055em] text-white"
    >
      HumSafar
    </Link>
  );
}
