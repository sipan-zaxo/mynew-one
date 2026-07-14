import { User } from 'lucide-react-native';

import { PlaceholderScreen } from '@/shared/components/feedback/PlaceholderScreen';
import { moduleAccents } from '@/theme';

export default function ProfileTab() {
  return (
    <PlaceholderScreen
      title="Profile"
      icon={User}
      accent={moduleAccents.tutoring}
      phase="Phase 1"
    />
  );
}
