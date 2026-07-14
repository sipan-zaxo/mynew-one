import { Users } from 'lucide-react-native';

import { PlaceholderScreen } from '@/shared/components/feedback/PlaceholderScreen';
import { moduleAccents } from '@/theme';

export default function CommunityTab() {
  return (
    <PlaceholderScreen
      title="Community"
      icon={Users}
      accent={moduleAccents.community}
      phase="Phase 4"
    />
  );
}
