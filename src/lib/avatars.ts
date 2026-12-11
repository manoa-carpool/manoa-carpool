export const PRESET_AVATARS = [
  { key: 'honu', label: 'Honu' },
  { key: 'hibiscus', label: 'Hibiscus' },
  { key: 'wave', label: 'Wave' },
  { key: 'rainbow', label: 'Rainbow' },
  { key: 'mountains', label: 'Koʻolau' },
  { key: 'canoe', label: 'Canoe' },
  { key: 'ukulele', label: 'ʻUkulele' },
  { key: 'papaya', label: 'Papaya' },
  { key: 'palm', label: 'Palm' },
  { key: 'sunset', label: 'Sunset' },
  { key: 'gecko', label: 'Gecko' },
  { key: 'slipper', label: 'Slipper' },
] as const;

export const findPresetAvatar = (key: unknown) => PRESET_AVATARS.find((preset) => preset.key === key);
