import { KeyRound } from 'lucide-react-native';

import { PlaceholderScreen } from '@/shared/components/feedback/PlaceholderScreen';
import { moduleAccents } from '@/theme';

export default function VerifyEmailScreen() {
  return (
    <PlaceholderScreen title="Verify email" icon={KeyRound} accent={moduleAccents.ai} phase="Phase 1" />
  );
}