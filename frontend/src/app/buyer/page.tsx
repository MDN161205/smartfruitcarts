import {BuyerMapClient} from '@/components/BuyerMapClient';
import {RoleGuard} from '@/components/RoleGuard';

export default function BuyerHomePage() {
  return (
    <RoleGuard requiredRole="BUYER">
      <BuyerMapClient />
    </RoleGuard>
  );
}
