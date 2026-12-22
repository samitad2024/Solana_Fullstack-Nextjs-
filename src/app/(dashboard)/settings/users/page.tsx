import { RestrictedPanel } from '@/components/layout/restricted-panel';
import { UserManagementView } from '@/components/users/user-management-view';
import { env } from '@/env';
import { createContainer } from '@/infrastructure/container';
import { getSession } from '@/server/auth/get-session';

export const instant = false;

export default async function UsersSettingsPage() {
  const session = await getSession();
  if (!session) return null;
  if (session.user.role !== 'SUPER_ADMIN') {
    return <RestrictedPanel capability="MANAGE_SUB_ADMINS" />;
  }

  const container = createContainer();
  const subAdmins = await container.getUsers.getSubAdmins();

  return (
    <UserManagementView
      superAdmin={session.user}
      subAdmins={subAdmins}
      maxSubAdmins={env.MAX_SUB_ADMINS}
    />
  );
}

