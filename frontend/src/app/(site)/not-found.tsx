import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-16 text-center sm:px-8">
      <h1 className="text-4xl font-extrabold">We couldn’t find this page</h1>
      <p className="mt-3 text-muted-foreground">
        Browse the demo to find a current ride.
      </p>
      <Button asChild className="mt-5">
        <Link href="/search">Find a ride</Link>
      </Button>
    </div>
  );
}
