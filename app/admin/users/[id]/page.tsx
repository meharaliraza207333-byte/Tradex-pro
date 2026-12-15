import { AdminUserDetail } from "@/components/admin/AdminConsole";

export const instant = false;
export default async function AdminUserPage({ params }: PageProps<"/admin/users/[id]">) {
  const { id } = await params;
  return <AdminUserDetail userId={id} />;
}
