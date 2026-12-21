import { redirect } from "next/navigation";
import { BottomNav } from "@/components/BottomNav";
import { isAuthed } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  if (!(await isAuthed())) redirect("/login");
  return (
    <>
      {children}
      <BottomNav />
    </>
  );
}
