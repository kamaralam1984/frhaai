import { AdminLogs } from "@/components/admin/admin-ui";

export default function Page() {
  return (
    <>
      <h1 className="mb-6 text-2xl font-semibold text-fg">Audit log</h1>
      <AdminLogs />
    </>
  );
}
