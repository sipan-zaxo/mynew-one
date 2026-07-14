import { MessagesSquare } from 'lucide-react-native';

import { PlaceholderScreen } from '@/shared/components/feedback/PlaceholderScreen';
import { moduleAccents } from '@/theme';

export default function ChatsTab() {
  return (
    <PlaceholderScreen
      title="Chats & Groups"
      icon={MessagesSquare}
      accent={moduleAccents.groups}
      phase="Phase 4"
    />
  );
}
