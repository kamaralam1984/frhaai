import { AdminUsers } from "@/components/admin/admin-ui";

export default function Page() {
  return (
    <>
      <h1 className="mb-2 text-2xl font-semibold text-fg">Subscriptions</h1>
      <p className="mb-6 text-muted">Individuals are always free. Mark organisation accounts here; billing integration is not connected yet.</p>
      <AdminUsers subscriptions />
    </>
  );
}
