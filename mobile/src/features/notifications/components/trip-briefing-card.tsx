import { useState } from 'react';

import { Card, HStack, Icon, Text, VStack } from '@/components/atoms';
import { ActionButton, SelectField } from '@/components/molecules';
import { useT } from '@/i18n';
import { formatTime } from '@/lib/format';
import { usePreferencesStore } from '@/stores';

import { departureTimes, isOnDate } from '../departures';
import { showNotificationEnableFailure } from '../feedback';
import { useAlertNotifications } from '../hooks';
import { currentTrips, MAX_TRIPS } from '../payload';

type TripBriefingCardProps = {
  destination: string;
  name: string;
  district: string;
  /** `YYYY-MM-DD` on the Indian calendar. */
  date: string;
};

/** Asks for the district's signals to be sent about an hour before the reader sets out. */
export function TripBriefingCard({ destination, name, district, date }: TripBriefingCardProps) {
  const t = useT();
  const notifications = useAlertNotifications();
  const trips = usePreferencesStore((state) => state.trips);
  const addTrip = usePreferencesStore((state) => state.addTrip);
  const removeTrip = usePreferencesStore((state) => state.removeTrip);
  const [chosen, setChosen] = useState('');
  const [now] = useState(() => new Date());

  const times = departureTimes(date, now);
  const saved = trips.find(
    (trip) => trip.destination === destination && isOnDate(trip.departsAt, date)
  );
  const isFull = currentTrips(trips, now).length >= MAX_TRIPS;

  const save = async () => {
    // Checked again: the screen may have been open for hours.
    if (notifications.busy || !departureTimes(date, new Date()).includes(chosen)) {
      setChosen('');
      return;
    }
    const trip = { destination, name, district, departsAt: chosen };
    addTrip(trip);
    // Already on: the coordinator sends the new trip.
    if (notifications.enabled) return;
    const result = await notifications.enable();
    if (!result.enabled) removeTrip(trip);
    showNotificationEnableFailure(result, t);
  };

  // A briefing already promised is still shown when it is too late to ask for another.
  if (saved === undefined && times.length === 0) return null;

  return (
    <Card padding="md">
      <VStack gap="md">
        <HStack gap="sm" align="flex-start">
          <Icon
            name={saved ? 'notifications' : 'notifications-outline'}
            size={22}
            tone="primary"
          />
          <VStack grow gap="xxs">
            <Text variant="bodyStrong">
              {saved ? t('notify.trip.savedTitle') : t('notify.trip.title')}
            </Text>
            <Text variant="caption" color="textMuted">
              {saved === undefined
                ? t('notify.trip.body', { place: name })
                : notifications.enabled
                  ? t('notify.trip.savedBody', { time: formatTime(saved.departsAt) })
                  : t('notify.trip.savedOff')}
            </Text>
          </VStack>
        </HStack>
        {saved !== undefined ? (
          <ActionButton
            label={t('notify.trip.remove')}
            icon="close-outline"
            onPress={() => removeTrip(saved)}
          />
        ) : isFull ? (
          <Text variant="caption" color="warning">
            {t('notify.trip.full', { count: MAX_TRIPS })}
          </Text>
        ) : (
          <>
            <SelectField
              label={t('notify.trip.time')}
              placeholder={t('notify.trip.timePlaceholder')}
              value={chosen}
              options={times.map((time) => ({ value: time, label: formatTime(time) }))}
              onSelect={setChosen}
            />
            {times.includes(chosen) ? (
              <ActionButton
                label={
                  notifications.busy
                    ? t('settings.notifications.working')
                    : t('notify.trip.save')
                }
                icon="notifications-outline"
                tone="primary"
                onPress={() => void save()}
              />
            ) : null}
          </>
        )}
      </VStack>
    </Card>
  );
}
