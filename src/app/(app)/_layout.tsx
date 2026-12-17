import { Stack } from 'expo-router';

import { useAuth } from '@/lib/auth';
import { usePushes } from '@/lib/push';

/**
 * The signed-in part of the app. The feed is the main screen; meetups, the profile and meetup
 * creation open over it and lead back to it, the requests to a meetup open from meetups,
 * settings open from the profile, someone else's profile opens from their name or photo, and
 * notifications open from the feed's bell or a push. The root layout only opens this group once
 * onboarding is done.
 */
export default function AppLayout() {
  const { session } = useAuth();
  usePushes(session?.user.id ?? '');
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="meetups" />
      <Stack.Screen name="meetups/[id]" />
      <Stack.Screen name="meetups/[id]/requests" />
      <Stack.Screen name="meetups/[id]/chat" />
      <Stack.Screen name="profile" />
      <Stack.Screen name="settings" />
      <Stack.Screen name="people/[id]" />
      <Stack.Screen name="notifications" />
      <Stack.Screen name="create" options={{ presentation: 'modal' }} />
    </Stack>
  );
}
