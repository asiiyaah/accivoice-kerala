import { redirect } from "next/navigation";

// The incident list lives in the control room.
export default function IncidentsPage() {
  redirect("/control/incidents");
}
