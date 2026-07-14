import { KeyRound } from 'lucide-react-native';

import { PlaceholderScreen } from '@/shared/components/feedback/PlaceholderScreen';
import { moduleAccents } from '@/theme';

export default function ForgotPasswordScreen() {
  return (
    <PlaceholderScreen title="Forgot password" icon={KeyRound} accent={moduleAccents.ai} phase="Phase 1" />
  );
}