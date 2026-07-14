import { Library } from 'lucide-react-native';

import { PlaceholderScreen } from '@/shared/components/feedback/PlaceholderScreen';
import { moduleAccents } from '@/theme';

export default function LibraryTab() {
  return (
    <PlaceholderScreen
      title="Smart Library"
      icon={Library}
      accent={moduleAccents.library}
      phase="Phase 2"
    />
  );
}
