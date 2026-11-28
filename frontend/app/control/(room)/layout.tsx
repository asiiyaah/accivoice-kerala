import RequireRole from "@/components/RequireRole";
import Sidebar from "@/components/control/Sidebar";

/** Police control room: desktop-first operations shell, police accounts only. */
export default function ControlRoomLayout({ children }: { children: React.ReactNode }) {
  return (
    <RequireRole role="police" loginPath="/control/login">
      <div className="min-h-dvh lg:flex">
        <Sidebar />
        <div className="min-w-0 flex-1">{children}</div>
      </div>
    </RequireRole>
  );
}
