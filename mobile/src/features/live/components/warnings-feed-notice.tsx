import { Card, HStack, Icon, Text, VStack } from '@/components/atoms';
import { ActionButton } from '@/components/molecules';
import { useT } from '@/i18n';
import { openExternal } from '@/lib/external-link';

import { useLive } from '../hooks';

/**
 * Shown only while the national warning feed is silent. Without it an empty list reads as "no
 * danger", when the truth is that nobody has been able to check.
 */
export function WarningsFeedNotice() {
  const t = useT();
  const { data } = useLive();
  if (data?.warningsCurrent !== false) return null;

  return (
    <Card tone="warning" elevation="none" accessibilityRole="alert">
      <HStack gap="sm" align="flex-start">
        <Icon name="cloud-offline-outline" size={20} tone="warning" />
        <VStack grow gap="xs">
          <Text variant="bodyStrong">{t('live.feedSilent.title')}</Text>
          <Text variant="caption">{t('live.feedSilent.body')}</Text>
          <ActionButton
            label="NDMA SACHET"
            icon="open-outline"
            onPress={() => void openExternal('https://sachet.ndma.gov.in/')}
          />
        </VStack>
      </HStack>
    </Card>
  );
}
