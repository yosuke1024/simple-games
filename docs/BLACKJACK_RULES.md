# Blackjack

Withheld from the iOS app from 1.8.5 — no public iOS release has offered it (Android app and Web version only) —
[PRODUCT_PRINCIPLES](PRODUCT_PRINCIPLES.md)「iOS で出さないタイトル」 (App Review 2.3.6; iOS 1.8.4 rejected 2026-11-10).
The code stays in the bundle and the `bj.*` keys stay registered on every platform.

Adopted 2026-11-05; implemented for CPU and native Nearby play (offered on Android only). Four player seats around an
automatic dealer. Each player plays against the dealer, not against the others.
One round is one game. Six standard decks, shuffled anew for each game.
No reaction timer, betting currency, cash stakes, purchases or ad-gated refills.

- Fixed stake of 10 round points per initial hand. Deal two cards per player
  and two to dealer, with one dealer card hidden. Ace counts as 1 or 11;
  court cards as 10. Natural blackjack pays +15 (3:2), ties dealer natural push.
- Dealer peeks under an ace/ten-valued upcard. Dealer natural ends the round
  immediately; no splitting/doubling against a known dealer natural.
- Hit or stand; double on any first two cards, including after a split, for
  exactly one further card and a doubled stake. Split identical ranks into
  two hands, up to four hands per seat; re-splitting non-aces is allowed.
  Split aces receive one card each and stand; no re-splitting aces. A 21 after
  splitting is ordinary 21, not a natural. No insurance or surrender.
- Finish all hands for one seat before advancing clockwise. Bust loses even
  if dealer later busts. Dealer draws below 17 and stands on all 17s, including
  soft 17. Dealer draws only if an undecided ordinary player hand remains.
- Resolve each hand separately: win +stake, loss −stake, push 0. Show net
  points and each hand's outcome. Multiple players may win; do not fabricate
  a single table winner. Rematch starts an independent equal-stake round.
  A single hand shows its net once beside the cards. Split hands retain
  their separate payouts and the combined seat total.
  During play, split hands appear side by side in hand order, each with its
  own total and stake. Low windows show a column per hand. One set of actions
  applies to the highlighted hand.
- CPU basic decisions use only own cards and dealer upcard. Hidden dealer
  card, shoe and other private hands never enter its decision input.
- CPU saves: `bj.*`. Nearby presents the same round with four people/
  CPU seats. Player hands are private until settlement; dealer hole card is
  hidden until settlement. Group results preserve per-seat scores and no
  invented exclusive winner. CPU and Nearby records remain separate.
- Home/tutorial/resume/stats/results use collection contracts; both orientations
  and original artwork follow [CARD_DESIGN](CARD_DESIGN.md).
- Simulated-gambling content must be reflected in store metadata. Free points
  do not remove that classification; this is not a store-publication approval.

Reference: [Bicycle](https://bicyclecards.com/how-to-play/blackjack/).

## Club House

**登録しない**(registry の `challenge` を持たない。2026-11-15、
[architecture/club.md](architecture/club.md) §14 判断 57)。結果画面の数は 1 ラウンドの差引得点(1 ハンド 10 点の
固定の賭けの勝ち負けの合計)で、表にすると疑似ギャンブルの題で賭けの勝ち額を並べることになる(iOS では
この題を出していない — App Review 2.3.6)。「同じ盤面で再挑戦」は同じ seed で同じ山札を配り直すので、札を
見たあとに打ち方を選び直せる。差引得点は負にもなり、Club の事実の整数(0 以上。club.md §6-1)に収まらない。
共有も数字を持たない(`details` が空)。入るには、賭けの勝ち額ではない成績の数字を結果画面が出し、同じ山札の
再挑戦を表から外す必要がある。
