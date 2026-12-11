import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/inter";
import "@fontsource-variable/manrope";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "ChalSaath • Intercity carpooling",
    template: "%s | ChalSaath",
  },
  description:
    "Discover a better way to travel between Indian cities. Safar bhi, saath bhi.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-IN">
      <body>{children}</body>
    </html>
  );
}
