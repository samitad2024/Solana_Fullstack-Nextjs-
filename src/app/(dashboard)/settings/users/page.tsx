import { Suspense } from 'react';
import { RestrictedPanel } from '@/components/layout/restricted-panel';
import { UsersSettingsSkeleton } from '@/components/ui/skeletons';
import { UserManagementView } from '@/components/users/user-management-view';
import { env } from '@/env';
import { createContainer } from '@/infrastructure/container';
import { getSession } from '@/server/auth/get-session';

async function UsersSettingsContent() {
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

export default function UsersSettingsPage() {
  return (
    <Suspense fallback={<UsersSettingsSkeleton />}>
      <UsersSettingsContent />
    </Suspense>
  );
}
