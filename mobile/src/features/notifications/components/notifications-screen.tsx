import Constants from 'expo-constants';
import { Stack, router } from 'expo-router';
import { useState } from 'react';
import { Linking, Platform, View } from 'react-native';

import {
  Card,
  Divider,
  HStack,
  Icon,
  Pressable,
  Text,
  VStack,
  type IconName,
} from '@/components/atoms';
import { ActionButton, Chip, ListRow, SectionHeader, SwitchRow } from '@/components/molecules';
import { Screen } from '@/components/templates';
import { useDistricts } from '@/features/areas';
import { useT, type TranslationKey } from '@/i18n';
import { formatDate, formatTime, localise } from '@/lib/format';
import {
  NOTIFICATION_TOPICS,
  useLanguage,
  usePreferencesStore,
  type NotificationTopic,
} from '@/stores';
import { useTheme } from '@/theme';

import { showNotificationEnableFailure } from '../feedback';
import { useAlertNotifications } from '../hooks';
import { currentTrips } from '../payload';
import { useNotificationSyncStatus } from '../sync-status';

const ALWAYS: { icon: IconName; title: TranslationKey; body: TranslationKey }[] = [
  { icon: 'warning', title: 'notify.always.severe', body: 'notify.always.severe.body' },
  { icon: 'pulse', title: 'notify.always.quake', body: 'notify.always.quake.body' },
];

const TOPICS: Record<
  NotificationTopic,
  { icon: IconName; title: TranslationKey; body: TranslationKey }
> = {
  warnings: {
    icon: 'rainy-outline',
    title: 'notify.topic.warnings',
    body: 'notify.topic.warnings.body',
  },
  roads: { icon: 'car-outline', title: 'notify.topic.roads', body: 'notify.topic.roads.body' },
  earthquakes: {
    icon: 'pulse-outline',
    title: 'notify.topic.earthquakes',
    body: 'notify.topic.earthquakes.body',
  },
  fires: {
    icon: 'flame-outline',
    title: 'notify.topic.fires',
    body: 'notify.topic.fires.body',
  },
};

/** Android lists this app's channels on a page of their own; iOS has one page per app. */
async function openSystemSettings(): Promise<void> {
  const androidPackage = Constants.expoConfig?.android?.package;
  if (Platform.OS === 'android' && androidPackage !== undefined) {
    try {
      await Linking.sendIntent('android.settings.APP_NOTIFICATION_SETTINGS', [
        { key: 'android.provider.extra.APP_PACKAGE', value: androidPackage },
      ]);
      return;
    } catch {
      // Not every manufacturer answers it. The app's own settings page always exists.
    }
  }
  await Linking.openSettings();
}

/**
 * What this phone is told about.
 *
 * Severe warnings and strong earthquakes come with the switch and cannot be turned off one by
 * one; everything else is the reader's choice. Choices are kept on the phone and sent with the
 * push token, so there is nothing to sign in to.
 */
export function NotificationsScreen() {
  const theme = useTheme();
  const t = useT();
  const language = useLanguage();
  const notifications = useAlertNotifications();
  const districts = useDistricts();
  const syncFailed = useNotificationSyncStatus((state) => state.failed);

  const topics = usePreferencesStore((state) => state.notificationTopics);
  const toggleTopic = usePreferencesStore((state) => state.toggleNotificationTopic);
  const scope = usePreferencesStore((state) => state.notificationScope);
  const setScope = usePreferencesStore((state) => state.setNotificationScope);
  const followed = usePreferencesStore((state) => state.savedDistricts);
  const toggleDistrict = usePreferencesStore((state) => state.toggleSavedDistrict);
  const savedTrips = usePreferencesStore((state) => state.trips);
  const removeTrip = usePreferencesStore((state) => state.removeTrip);
  const [now] = useState(() => new Date());
  const trips = currentTrips(savedTrips, now);

  const dismiss = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  const toggle = () => {
    if (notifications.enabled) void notifications.disable();
    else void notifications.enable().then((result) => showNotificationEnableFailure(result, t));
  };

  return (
    <Screen>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Pressable
              onPress={dismiss}
              accessibilityLabel={t('common.done')}
              style={{ minHeight: 48, justifyContent: 'center', paddingHorizontal: 4 }}
            >
              <Text variant="bodyStrong" color="primary">
                {t('common.done')}
              </Text>
            </Pressable>
          ),
        }}
      />

      <Card padding="md">
        <SwitchRow
          title={t('notify.master')}
          subtitle={
            notifications.busy
              ? t('settings.notifications.working')
              : notifications.permission === 'denied'
                ? t('settings.notifications.blocked')
                : notifications.permission === 'unavailable'
                  ? t('settings.notifications.unavailable')
                  : t('notify.master.body')
          }
          icon={notifications.enabled ? 'notifications' : 'notifications-off-outline'}
          value={notifications.enabled}
          onChange={toggle}
          disabled={notifications.busy}
        />
        {notifications.enabled && syncFailed ? (
          <Text variant="footnote" color="warning">
            {t('notify.syncFailed')}
          </Text>
        ) : null}
      </Card>

      <VStack gap="sm">
        <SectionHeader title={t('notify.always')} subtitle={t('notify.always.subtitle')} />
        <Card padding="md">
          {ALWAYS.map((item, index) => (
            <View key={item.title}>
              {index > 0 ? <Divider /> : null}
              <HStack gap="md" align="center" paddingY="md">
                <Icon name={item.icon} size={20} tone="danger" />
                <VStack grow gap="xxs">
                  <Text variant="bodyStrong">{t(item.title)}</Text>
                  <Text variant="caption" color="textMuted">
                    {t(item.body)}
                  </Text>
                </VStack>
              </HStack>
            </View>
          ))}
        </Card>
      </VStack>

      <VStack gap="sm">
        <SectionHeader title={t('notify.choose')} subtitle={t('notify.choose.subtitle')} />
        <Card padding="md">
          {NOTIFICATION_TOPICS.map((topic, index) => (
            <View key={topic}>
              {index > 0 ? <Divider /> : null}
              <SwitchRow
                title={t(TOPICS[topic].title)}
                subtitle={t(TOPICS[topic].body)}
                icon={TOPICS[topic].icon}
                value={notifications.enabled && topics.includes(topic)}
                onChange={() => toggleTopic(topic)}
                disabled={!notifications.enabled}
              />
            </View>
          ))}
        </Card>
      </VStack>

      <VStack gap="sm">
        <SectionHeader title={t('notify.where')} subtitle={t('notify.where.subtitle')} />
        <Card padding="md">
          <VStack gap="md">
            <HStack gap="xs" wrap>
              <Chip
                label={t('notify.where.state')}
                selected={scope === 'state'}
                onPress={() => setScope('state')}
              />
              <Chip
                label={t('notify.where.followed')}
                selected={scope === 'followed'}
                onPress={() => setScope('followed')}
              />
            </HStack>
            {scope === 'followed' ? (
              <>
                <HStack gap="xs" wrap>
                  {(districts.data ?? []).map((district) => (
                    <Chip
                      key={district.slug}
                      label={localise(district.name, language)}
                      selected={followed.includes(district.slug)}
                      onPress={() => toggleDistrict(district.slug)}
                    />
                  ))}
                </HStack>
                <Text
                  variant="footnote"
                  color={followed.length === 0 ? 'warning' : 'textMuted'}
                >
                  {followed.length === 0
                    ? t('notify.where.noneFollowed')
                    : t('notify.where.sameList')}
                </Text>
              </>
            ) : null}
          </VStack>
        </Card>
      </VStack>

      <VStack gap="sm">
        <SectionHeader title={t('notify.trips')} subtitle={t('notify.trips.subtitle')} />
        <Card padding="md">
          {trips.map((trip) => (
            <View key={`${trip.destination}-${trip.departsAt}`}>
              <HStack gap="md" align="center" paddingY="sm">
                <VStack grow gap="xxs">
                  <Text variant="bodyStrong">{trip.name}</Text>
                  <Text variant="caption" color="textMuted">
                    {t('notify.trips.leaves', {
                      date: formatDate(trip.departsAt),
                      time: formatTime(trip.departsAt),
                    })}
                  </Text>
                </VStack>
                <Pressable
                  onPress={() => removeTrip(trip)}
                  accessibilityLabel={t('notify.trips.removeLabel', { place: trip.name })}
                  style={{ justifyContent: 'center', paddingHorizontal: theme.spacing.sm }}
                >
                  <Icon name="trash-outline" size={20} tone="textMuted" />
                </Pressable>
              </HStack>
              <Divider />
            </View>
          ))}
          <ListRow
            title={t('notify.trips.add')}
            subtitle={t('notify.trips.add.body')}
            icon="calendar-outline"
            onPress={() => router.push('/trip-check')}
          />
        </Card>
      </VStack>

      <Card tone="muted" elevation="none">
        <VStack gap="md">
          <Text variant="caption" color="textMuted">
            {t('settings.notifications.note')}
          </Text>
          <Text variant="caption" color="textMuted">
            {t('notify.privacy')}
          </Text>
          <ActionButton
            label={t('notify.system')}
            icon="settings-outline"
            onPress={() => void openSystemSettings()}
          />
        </VStack>
      </Card>
    </Screen>
  );
}
