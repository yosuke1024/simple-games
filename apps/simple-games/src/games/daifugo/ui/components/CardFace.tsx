import '@/ui/cards/four-seats.css';
import { rankOf, suitOf, type Card } from '../../game';
import { PlayingCardFace, PlayingCardBack, PLAYING_CARD_SUITS } from '@/ui/cards/PlayingCardFace';
export const SUITS = ['♠', '♥', '♦', '♣'];
export const rankText = (card: Card) =>
  card === 52
    ? '★'
    : ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'][rankOf(card)]!;
export const cardClass = (card: Card) =>
  `sg-four-card df-card ${card === 52 ? 'sg-four-joker' : suitOf(card) === 1 || suitOf(card) === 2 ? 'sg-four-red' : 'df-black'}`;
export function CardFace({ card }: { card: Card }) {
  return (
    <PlayingCardFace
      compact
      rank={rankOf(card)}
      suit={PLAYING_CARD_SUITS[suitOf(card)]}
      joker={card === 52}
    />
  );
}
export function CardBack() {
  return <PlayingCardBack />;
}
