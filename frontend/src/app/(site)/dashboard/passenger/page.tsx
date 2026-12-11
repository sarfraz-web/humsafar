import type { Metadata } from "next";
import { connection } from "next/server";
import { Dashboard } from "@/components/dashboard";

export const metadata: Metadata = { title: "Passenger dashboard" };

export default async function PassengerDashboard() {
  await connection();
  return <Dashboard role="passenger" />;
}
