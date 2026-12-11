import type { Metadata } from "next";
import { connection } from "next/server";
import { Dashboard } from "@/components/dashboard";

export const metadata: Metadata = { title: "Driver dashboard" };

export default async function DriverDashboard() {
  await connection();
  return <Dashboard role="driver" />;
}
