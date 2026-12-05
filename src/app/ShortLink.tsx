import { Navigate, useParams } from 'react-router-dom';
import type { DeviceRole } from '../lib/types';
import { setPendingCode } from '../lib/shortlinks';

/** /t/:code and /b/:code remember the site code, then open the tablet or TV. */
export default function ShortLink({ role }: { role: DeviceRole }) {
  const { code } = useParams();
  if (code && /^[A-Za-z0-9-]{3,40}$/.test(code)) setPendingCode(role, code);
  return <Navigate to={role === 'kiosk' ? '/kiosk' : '/board'} replace />;
}
