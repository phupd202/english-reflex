import { BottomNav } from "@/components/BottomNav";

/** Layout tĩnh: kiểm tra đăng nhập nằm ở proxy.ts (và lặp lại trong các trang đọc DB). */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}
      <BottomNav />
    </>
  );
}
