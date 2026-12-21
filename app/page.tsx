import { FirebaseProvider } from '@/components/FirebaseProvider';
import TolitecnoApp from '@/components/TolitecnoApp';

export default function HomePage() {
  return (
    <FirebaseProvider>
      <TolitecnoApp />
    </FirebaseProvider>
  );
}
