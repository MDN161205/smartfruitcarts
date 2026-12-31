import {RoleGuard} from '@/components/RoleGuard';
import {VendorDashboardClient} from '@/components/VendorDashboardClient';

export default function VendorHomePage() {
  return (
    <RoleGuard requiredRole="VENDOR">
      <VendorDashboardClient />
    </RoleGuard>
  );
}
