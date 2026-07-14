import { KeyRound } from 'lucide-react-native';

import { PlaceholderScreen } from '@/shared/components/feedback/PlaceholderScreen';
import { moduleAccents } from '@/theme';

export default function RegisterScreen() {
  return (
    <PlaceholderScreen title="Create account" icon={KeyRound} accent={moduleAccents.ai} phase="Phase 1" />
  );
}