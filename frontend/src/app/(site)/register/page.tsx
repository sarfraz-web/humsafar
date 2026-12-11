import type { Metadata } from "next";
import { AccountPage } from "@/components/account-page";

export const metadata: Metadata = { title: "Create an account" };

export default function RegisterPage() {
  return <AccountPage mode="register" />;
}
