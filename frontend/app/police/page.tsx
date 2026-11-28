import { redirect } from "next/navigation";

// The police app lives at /control (the control room).
export default function PoliceAlias() {
  redirect("/control");
}
