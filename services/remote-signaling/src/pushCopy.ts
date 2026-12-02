/** Matches nearby/i18n matchNotifyBody. No names, scores, or private messages in push. */
export const JOIN_NOTIFICATION_COPY: Record<string, string> = {
  en: 'Someone wants to join your game.',
  ja: '対戦への参加希望が届きました。',
  de: 'Jemand möchte deinem Spiel beitreten.',
  es: 'Alguien quiere unirse a tu partida.',
  fr: 'Quelqu’un souhaite rejoindre votre partie.',
  'pt-br': 'Alguém quer entrar na sua partida.',
  hi: 'कोई आपके खेल में शामिल होना चाहता है।',
  id: 'Seseorang ingin bergabung dalam permainan Anda.',
  ko: '내 게임에 참가하려는 사람이 있습니다.',
  th: 'มีคนต้องการเข้าร่วมเกมของคุณ',
  tr: 'Birisi oyununuza katılmak istiyor.',
  vi: 'Có người muốn tham gia trò chơi của bạn.',
  'zh-hans': '有人想加入你的游戏。',
  'zh-hant': '有人想加入你的遊戲。',
};
export function pushLocale(value?: string): string {
  const locale = value?.toLowerCase() ?? 'en';
  if (Object.hasOwn(JOIN_NOTIFICATION_COPY, locale)) return locale;
  const language = locale.split('-')[0]!;
  if (language === 'pt') return 'pt-br';
  if (language === 'zh') return /-(tw|hk|mo|hant)/.test(locale) ? 'zh-hant' : 'zh-hans';
  return Object.hasOwn(JOIN_NOTIFICATION_COPY, language) ? language : 'en';
}
