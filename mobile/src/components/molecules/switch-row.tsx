import { Switch, View } from 'react-native';

import { HStack, Icon, Pressable, Text, VStack, type IconName } from '@/components/atoms';
import { useTheme } from '@/theme';

type SwitchRowProps = {
  title: string;
  subtitle?: string;
  icon?: IconName;
  value: boolean;
  onChange: () => void;
  disabled?: boolean;
};

/**
 * A setting that is on or off. The whole row is the control, so the target is the width of the
 * screen and a screen reader hears one switch, not a row with a switch inside it.
 */
export function SwitchRow({
  title,
  subtitle,
  icon,
  value,
  onChange,
  disabled = false,
}: SwitchRowProps) {
  const theme = useTheme();

  return (
    <Pressable
      onPress={onChange}
      disabled={disabled}
      haptic
      accessibilityRole="switch"
      accessibilityState={{ checked: value, disabled }}
      accessibilityLabel={[title, subtitle].filter(Boolean).join(', ')}
      style={{ opacity: disabled ? 0.5 : 1 }}
    >
      <HStack align="center" gap="md" paddingY="md" style={{ minHeight: 52 }}>
        {icon ? <Icon name={icon} size={20} tone="textMuted" /> : null}
        <VStack grow gap="xxs">
          <Text variant="bodyStrong">{title}</Text>
          {subtitle ? (
            <Text variant="caption" color="textMuted">
              {subtitle}
            </Text>
          ) : null}
        </VStack>
        <View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Switch
            value={value}
            trackColor={{ false: theme.colors.border, true: theme.colors.primary }}
            thumbColor={theme.colors.surface}
            ios_backgroundColor={theme.colors.border}
          />
        </View>
      </HStack>
    </Pressable>
  );
}
