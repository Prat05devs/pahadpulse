import { HStack, Icon, Pressable, Text, VStack } from '@/components/atoms';
import { useT } from '@/i18n';
import { openExternal } from '@/lib/external-link';

type SourceLink = { label: string; url: string };

/**
 * The publishers behind a block of figures, each a link to its own page. For screens whose
 * figures come as a set; a single figure uses `SourceNote`.
 */
export function SourceLinks({ sources }: { sources: readonly SourceLink[] }) {
  const t = useT();
  const unique = [...new Map(sources.map((source) => [source.url, source])).values()];
  if (unique.length === 0) return null;

  return (
    <VStack gap="xxs">
      <Text variant="footnote" color="textMuted">
        {t('source.links')}
      </Text>
      {unique.map(({ label, url }) => (
        <Pressable
          key={url}
          onPress={() => void openExternal(url)}
          accessibilityRole="link"
          accessibilityLabel={label}
          accessibilityHint={t('credits.official.openHint')}
          style={{ justifyContent: 'center' }}
        >
          <HStack gap="xs" align="center">
            <Text variant="caption" color="primary" style={{ flexShrink: 1 }}>
              {label}
            </Text>
            <Icon name="open-outline" size={13} tone="primary" />
          </HStack>
        </Pressable>
      ))}
    </VStack>
  );
}
