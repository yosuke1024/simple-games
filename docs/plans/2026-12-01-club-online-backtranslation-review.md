# Club Houseオンライン文言の逆翻訳レビュー資料

作成日: 2026-12-01。対象は9つの高リスクキー × 12言語、計108件です。英語原文と日本語表示文は現在のカタログから抽出し、最新の独立逆翻訳と並べています。**作者の承認・母語話者による確認はまだありません。リリース門の通過記録ではありません。**

## 来歴と確認状態

- 方法: `source-blindAI`。訳文を書いた実行者とは別のAI実行者に、英語原文と日本語表示文を見せず、対象言語の訳文から日本語へ戻すよう依頼した結果です。2組の成果物に分かれ、修正後の再逆翻訳を含む最新結果を採用しています。
- 原文と日本語表示文を並べる作業は、逆翻訳の取得後に行いました。同じモデル系統を含み得るため、別モデル監査を行ったとは主張しません。
- `authorApproval: false` / `nativeReview: false`。製品仕様の採用と、各表示文・逆翻訳に対する作者の承認は別です。日本語表示文も今回のレビューで提示する対象です。
- `gateRecord.json` は変更していません。キー・数値・placeholderの機械検査と、意味・自然さの人間による確認も別の事実です。
- 全40キーのうち、この資料が扱うのは9キーです。残る31キーの独立逆翻訳を完了した記録ではありません。

[機械可読の全文・SHA256](2026-12-01-club-online-backtranslations.json) / [対象カタログ](../../apps/simple-games/src/club/online/i18n.ts) / [採用仕様](../architecture/club-online-play.md)

適用するポリシー:

- [来歴と検証できた事実](../I18N_POLICY.md#翻訳の状態は等級ではなく来歴と検証できた事実で書く)（68行目以降）: AI訳の来歴を、人間が書いたものへ置き換えない。
- [リリース前の門](../I18N_POLICY.md#リリース前の門--高リスクキーは逆翻訳を作者が読む)（345行目以降）: 原文を見せない独立逆翻訳、作者の読み、機械チェックを分けて記録する。
- [コードで強制する門](../I18N_POLICY.md#門は文書ではなくコードで強制する)（389行目以降）: 承認は読んだ英語・訳文の組に対するもので、後の変更では失効する。
- [この門の限界](../I18N_POLICY.md#この門の限界過信しない)（414行目以降）: 逆翻訳による補正や意図の推測が誤りを隠す可能性があり、自然さは保証できない。

## 残っている意味上の注意

独立逆翻訳者の残存注記は、以下の4件です。いずれも日次補充の文が「追加回数を保持する」と述べる一方、保持期間そのものは明記しないという指摘です。英語原文の “Extra matches carry over.” と同じ粒度であり、今回の逆翻訳では翌日失効とは戻っていません。採用仕様は、日付変更時に残高を `max(現在の残高, 3)` とし、3回以上を減らさないことです。この資料から期限その他の約束を補ったり、作者がこの表現を承認したと扱ったりはしません。

| 言語  | キー              | 逆翻訳者の注記（原文どおり）                                       |
| ----- | ----------------- | ------------------------------------------------------------------ |
| es    | `clubOnlineDaily` | 追加回数を保持するとあるが、この文では保持期間は明記されていない。 |
| pt-br | `clubOnlineDaily` | 追加回数を保持するとあるが、この文では保持期間は明記されていない。 |
| fr    | `clubOnlineDaily` | 追加回数を保持するとあるが、この文では保持期間は明記されていない。 |
| de    | `clubOnlineDaily` | 追加回数を保持するとあるが、この文では保持期間は明記されていない。 |

修正した箇所の確認材料も収録しています。ソロの自動送信は最高記録だけではなく終了結果、自分の残り回数は他会員との共同残高ではなく自分の全クラブ共通、対人評価はElo、反映条件は全員が人間かつ全参加者の報告結果の一致、と読めるよう各訳文を明確にしました。簡体字・繁体字の日次文も、追加回数が日付変更によって減らないと明記した後に再逆翻訳されています。これらはAIによる照合結果で、作者による意味の承認を代替しません。

## 出典とハッシュ

JSONには各108件について `source`（英語原文）、`target`（対象言語の表示文）、`japaneseDisplay`（日本語表示文）、`backTranslationJa`（独立逆翻訳）と、それぞれのSHA256を保存しています。文字列のハッシュはTypeScript ASTで復元した値のUTF-8バイトに対するもので、Unicode正規化や空白除去は行いません。カタログ全体と入力成果物はファイルの生バイトを対象にしています。

独立性の来歴は親タスクの実施記録と提供された成果物に基づきます。入力成果物自体に、逆翻訳時に渡した訳文のハッシュやプロンプトは含まれていません。この資料のハッシュは現在の表示文と返された結果の組を固定するもので、実行条件を暗号学的に証明するものではありません。

| 入力                                        | SHA256                                                             |
| ------------------------------------------- | ------------------------------------------------------------------ |
| `apps/simple-games/src/club/online/i18n.ts` | `5d568572d331fd3de7a672f26ed0ef8d3a592591110ea39c97d9f8505dedbe88` |
| `club-online-backtranslation-a.json`        | `6af2a3964a316cb0fd2c26f0a63be930bead3dac0d4374f82824b21276ae9626` |
| `club-online-backtranslation-b.json`        | `6144d968b51b2015d7adc0137a173a8af5692b7c0e80d51d1c62003db28c9d4f` |

## 全108件の確認表

各節の英語原文・日本語表示文と、12言語それぞれの表示文・独立逆翻訳を比較できます。逆翻訳は入力成果物の内容をそのまま収録しています。

### clubOnlineDaily — 日付変更と繰り越し

**英語原文**: Each new day brings the balance up to 3 if it is below 3. Extra matches carry over.

**日本語表示文**: 日付が変わると、残り3回未満の場合は3回になります。追加分は持ち越せます。

| 言語                             | 対象言語の表示文                                                                                                | 独立逆翻訳（日本語）                                                                                               |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| hi · ヒンディー語                | नया दिन शुरू होने पर, अगर 3 से कम मुकाबले बचे हैं तो गिनती 3 हो जाती है। अतिरिक्त मुकाबले अगले दिन भी रहते हैं। | 新しい日が始まった時点で、残りの対戦が3回未満なら回数が3回になります。追加の対戦回数は翌日も残ります。             |
| th · タイ語                      | เมื่อขึ้นวันใหม่ หากเหลือน้อยกว่า 3 ครั้ง จะเติมให้เป็น 3 ครั้ง จำนวนครั้งที่เพิ่มไว้ยกไปวันถัดไปได้            | 新しい日になると、残りが3回未満の場合は3回まで補充されます。追加した回数は翌日へ繰り越せます。                     |
| id · インドネシア語              | Saat hari berganti, saldo di bawah 3 diisi hingga 3. Pertandingan tambahan tetap tersimpan.                     | 日付が変わると、残数が3未満なら3まで補充されます。追加の対戦回数は保持されます。                                   |
| vi · ベトナム語                  | Sang ngày mới, nếu còn dưới 3 lượt thì số lượt được nâng lên 3. Lượt bổ sung được giữ lại sang ngày sau.        | 新しい日になると、残りが3回未満なら回数が3回まで増えます。追加した回数は翌日へ持ち越されます。                     |
| ko · 韓国語                      | 날짜가 바뀌면 남은 횟수가 3회 미만일 때 3회로 채워집니다. 추가한 횟수는 다음 날에도 유지됩니다.                 | 日付が変わると、残り回数が3回未満の場合は3回まで補充されます。追加した回数は翌日も維持されます。                   |
| zh-hans · 中国語（簡体字）       | 日期变更时，剩余不足3次则补至3次。额外次数不会因日期变更而减少。                                                | 日付が変わるときに、残りが3回未満なら3回まで補充されます。追加の回数は、日付が変わっても減りません。               |
| zh-hant · 中国語（繁体字）       | 日期變更時，剩餘不足3次則補至3次。額外次數不會因日期變更而減少。                                                | 日付が変わる際、残りが3回未満なら3回まで補充されます。追加の回数は、日付が変わることによって減ることはありません。 |
| es · スペイン語                  | Al cambiar de día, el saldo sube a 3 si está por debajo de 3. Las partidas adicionales se conservan.            | 日が変わると、残高が3未満の場合は3に増えます。追加の対戦回数は保持されます。                                       |
| pt-br · ポルトガル語（ブラジル） | Ao mudar o dia, o saldo sobe para 3 se estiver abaixo de 3. As partidas adicionais são mantidas.                | 日が変わると、残高が3未満の場合は3に増えます。追加の対戦回数は保持されます。                                       |
| fr · フランス語                  | À chaque nouveau jour, le solde passe à 3 s’il est inférieur à 3. Les parties supplémentaires sont conservées.  | 新しい日になるたびに、残高が3未満なら3になります。追加の対戦回数は保持されます。                                   |
| de · ドイツ語                    | An jedem neuen Tag wird ein Guthaben unter 3 auf 3 aufgefüllt. Zusätzliche Partien bleiben erhalten.            | 新しい日になるたびに、残高が3未満なら3まで補充されます。追加の対戦回数は保持されます。                             |
| tr · トルコ語                    | Gün değiştiğinde bakiye 3’ün altındaysa 3’e tamamlanır. Ek maçlar sonraki güne aktarılır.                       | 日が変わったときに残高が3未満なら、3まで補充されます。追加の対戦回数は翌日に持ち越されます。                       |

### clubOnlineAdd — 任意広告による5回追加

**英語原文**: Watch an ad to add 5 matches

**日本語表示文**: 広告を見て5回追加

| 言語                             | 対象言語の表示文                                | 独立逆翻訳（日本語）            |
| -------------------------------- | ----------------------------------------------- | ------------------------------- |
| hi · ヒンディー語                | विज्ञापन देखकर 5 मुकाबले जोड़ें                 | 広告を見て対戦を5回追加する     |
| th · タイ語                      | ดูโฆษณาเพื่อเพิ่ม 5 ครั้ง                       | 広告を見て5回追加する           |
| id · インドネシア語              | Tonton iklan untuk menambah 5 pertandingan      | 広告を見て対戦を5回追加する     |
| vi · ベトナム語                  | Xem quảng cáo để thêm 5 lượt đấu                | 広告を見て対戦を5回追加する     |
| ko · 韓国語                      | 광고를 보고 5회 추가                            | 広告を見て5回追加               |
| zh-hans · 中国語（簡体字）       | 观看广告，增加5次                               | 広告を見て5回増やす             |
| zh-hant · 中国語（繁体字）       | 觀看廣告，增加5次                               | 広告を見て5回追加する           |
| es · スペイン語                  | Ver un anuncio para añadir 5 partidas           | 広告を見て対戦回数を5回追加する |
| pt-br · ポルトガル語（ブラジル） | Assistir a um anúncio para adicionar 5 partidas | 広告を見て対戦回数を5回追加する |
| fr · フランス語                  | Voir une publicité pour ajouter 5 parties       | 広告を見て対戦回数を5回追加する |
| de · ドイツ語                    | Werbung ansehen und 5 Partien hinzufügen        | 広告を見て対戦回数を5回追加する |
| tr · トルコ語                    | Reklam izleyerek 5 maç ekle                     | 広告を見て対戦回数を5回追加する |

### clubOnlineAdSupport — サーバー費用と任意広告の説明

**英語原文**: Online play has server costs, so it includes free matches and optional ads for extra matches.

**日本語表示文**: インターネット対戦にはサーバー運営費用がかかるため、無料回数と、任意の広告による追加回数を設けています。

| 言語                             | 対象言語の表示文                                                                                                               | 独立逆翻訳（日本語）                                                                                                                         |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| hi · ヒンディー語                | ऑनलाइन खेल में सर्वर का खर्च होता है, इसलिए कुछ मुकाबले मुफ़्त हैं और वैकल्पिक विज्ञापन देखकर अतिरिक्त मुकाबले मिलते हैं।      | オンラインでのプレイにはサーバー費用がかかるため、無料の対戦回数がいくらか用意され、任意で広告を見ると追加の対戦回数が得られます。           |
| th · タイ語                      | การเล่นออนไลน์มีค่าใช้จ่ายเซิร์ฟเวอร์ จึงมีจำนวนครั้งที่เล่นได้ฟรีและตัวเลือกดูโฆษณาเพื่อเพิ่มจำนวนครั้ง                       | オンラインプレイにはサーバー費用がかかるため、無料でプレイできる回数と、広告を見て回数を増やす選択肢が用意されています。                     |
| id · インドネシア語              | Main online memerlukan biaya server, jadi tersedia pertandingan gratis dan iklan opsional untuk menambah pertandingan.         | オンラインでのプレイにはサーバー費用がかかるため、無料の対戦回数と、対戦回数を追加するための任意の広告が用意されています。                   |
| vi · ベトナム語                  | Chơi trực tuyến có chi phí máy chủ, nên có lượt đấu miễn phí và lựa chọn xem quảng cáo để thêm lượt.                           | オンラインプレイにはサーバー費用がかかるため、無料の対戦回数と、広告を見て回数を追加する選択肢があります。                                   |
| ko · 韓国語                      | 인터넷 대전에는 서버 운영비가 들어 무료 횟수와 선택적 광고 시청을 통한 추가 횟수를 제공합니다.                                 | インターネット対戦にはサーバー運営費がかかるため、無料の回数と、任意の広告視聴による追加回数を提供します。                                   |
| zh-hans · 中国語（簡体字）       | 在线对战需要服务器运营费用，因此提供免费次数，并可自行选择观看广告来增加次数。                                                 | オンライン対戦にはサーバー運営費が必要なため、無料の回数を提供し、広告を見ることを自分で選んで回数を増やすこともできます。                   |
| zh-hant · 中国語（繁体字）       | 線上對戰需要伺服器營運費用，因此提供免費次數，也可自行選擇觀看廣告來增加次數。                                                 | オンライン対戦にはサーバーの運営費用がかかるため、無料で遊べる回数を用意しています。また、自分の意思で広告を見て回数を増やすこともできます。 |
| es · スペイン語                  | El juego en línea tiene costos de servidor, por lo que incluye partidas gratuitas y anuncios opcionales para añadir partidas.  | オンラインプレイにはサーバー費用がかかるため、無料の対戦回数と、対戦回数を追加するための任意の広告を用意しています。                         |
| pt-br · ポルトガル語（ブラジル） | O jogo online tem custos de servidor, por isso inclui partidas gratuitas e anúncios opcionais para adicionar partidas.         | オンラインプレイにはサーバー費用がかかるため、無料の対戦回数と、対戦回数を追加するための任意の広告を用意しています。                         |
| fr · フランス語                  | Le jeu en ligne a des frais de serveur : il propose donc des parties gratuites et des publicités facultatives pour en ajouter. | オンラインプレイにはサーバー費用がかかるため、無料の対戦回数と、回数を追加するための任意の広告を用意しています。                             |
| de · ドイツ語                    | Online-Spielen verursacht Serverkosten. Deshalb gibt es kostenlose Partien und freiwillige Werbung für zusätzliche Partien.    | オンラインプレイにはサーバー費用がかかります。そのため、無料の対戦回数と、追加の対戦回数を得るための任意の広告があります。                   |
| tr · トルコ語                    | Çevrimiçi oyunun sunucu giderleri olduğundan ücretsiz maçlar ve ek maçlar için isteğe bağlı reklamlar sunulur.                 | オンラインプレイにはサーバー費用がかかるため、無料の対戦回数と、追加の対戦回数を得るための任意の広告を用意しています。                       |

### clubOnlineAdPending — 報酬の確認待ち

**英語原文**: Confirming your reward. You can return later; it will be checked when you open Club House.

**日本語表示文**: 報酬を確認中です。後で戻っても、Club Houseを開いた時に再確認します。

| 言語                             | 対象言語の表示文                                                                                                        | 独立逆翻訳（日本語）                                                                             |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| hi · ヒンディー語                | इनाम की पुष्टि हो रही है। आप बाद में लौट सकते हैं; Club House खोलने पर फिर जाँच होगी।                                   | 報酬を確認しています。後で戻ってきても構いません。Club Houseを開くと再び確認されます。           |
| th · タイ語                      | กำลังยืนยันรางวัล คุณกลับมาภายหลังได้ ระบบจะตรวจสอบอีกครั้งเมื่อเปิด Club House                                         | 報酬を確認しています。後で戻ってきても構いません。Club Houseを開くと、システムが再度確認します。 |
| id · インドネシア語              | Mengonfirmasi hadiah. Anda bisa kembali nanti; hadiah akan diperiksa saat Club House dibuka.                            | 報酬を確認しています。後で戻ってきても構いません。Club Houseを開いたときに報酬が確認されます。   |
| vi · ベトナム語                  | Đang xác nhận phần thưởng. Bạn có thể quay lại sau; hệ thống sẽ kiểm tra khi mở Club House.                             | 報酬を確認しています。後で戻ってきても構いません。Club Houseを開くとシステムが確認します。       |
| ko · 韓国語                      | 보상을 확인하고 있습니다. 나중에 돌아와도 Club House를 열 때 다시 확인합니다.                                           | 報酬を確認しています。後で戻ってきても、Club Houseを開いたときに再度確認します。                 |
| zh-hans · 中国語（簡体字）       | 正在确认奖励。您可以稍后返回，打开Club House时会再次检查。                                                              | 報酬を確認しています。後で戻ってきても構いません。Club Houseを開くと再び確認します。             |
| zh-hant · 中国語（繁体字）       | 正在確認獎勵。您可以稍後返回，開啟Club House時會再次檢查。                                                              | 報酬を確認しています。後で戻ってもかまいません。Club Houseを開くと再び確認されます。             |
| es · スペイン語                  | Confirmando la recompensa. Puedes volver más tarde; se comprobará al abrir Club House.                                  | 報酬を確認しています。後で戻ってもかまいません。Club Houseを開くと確認されます。                 |
| pt-br · ポルトガル語（ブラジル） | Confirmando sua recompensa. Você pode voltar depois; ela será verificada ao abrir o Club House.                         | あなたの報酬を確認しています。後で戻ってもかまいません。Club Houseを開くと報酬が確認されます。   |
| fr · フランス語                  | Confirmation de la récompense en cours. Vous pouvez revenir plus tard ; elle sera vérifiée à l’ouverture de Club House. | 報酬を確認しています。後で戻ってもかまいません。Club Houseを開くと報酬が確認されます。           |
| de · ドイツ語                    | Deine Belohnung wird bestätigt. Du kannst später zurückkehren; beim Öffnen von Club House wird erneut geprüft.          | あなたの報酬を確認しています。後で戻ってもかまいません。Club Houseを開くと再び確認されます。     |
| tr · トルコ語                    | Ödülünüz doğrulanıyor. Daha sonra dönebilirsiniz; Club House’u açtığınızda yeniden kontrol edilir.                      | あなたの報酬を確認しています。後で戻ってもかまいません。Club Houseを開くと再び確認されます。     |

### clubOnlineNoCredits — 残り回数がない場合

**英語原文**: No matches remaining. Watch an ad to add 5, or return after the next daily refill.

**日本語表示文**: 残り対戦回数がありません。広告で5回追加するか、次の日の補充をお待ちください。

| 言語                             | 対象言語の表示文                                                                                                                | 独立逆翻訳（日本語）                                                                                          |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| hi · ヒンディー語                | कोई मुकाबला नहीं बचा है। विज्ञापन देखकर 5 जोड़ें या अगले दिन की भरपाई के बाद लौटें।                                             | 対戦回数が残っていません。広告を見て5回追加するか、翌日の補充後に戻ってきてください。                         |
| th · タイ語                      | ไม่เหลือจำนวนครั้งสำหรับแข่งขัน ดูโฆษณาเพื่อเพิ่ม 5 ครั้ง หรือกลับมาหลังเติมจำนวนครั้งในวันถัดไป                                | 対戦できる回数が残っていません。広告を見て5回追加するか、翌日の回数補充後に戻ってきてください。               |
| id · インドネシア語              | Tidak ada sisa pertandingan. Tonton iklan untuk menambah 5, atau kembali setelah pengisian harian berikutnya.                   | 残りの対戦回数はありません。広告を見て5回追加するか、次の日次補充後に戻ってきてください。                     |
| vi · ベトナム語                  | Đã hết lượt đấu. Xem quảng cáo để thêm 5 lượt hoặc quay lại sau lần bổ sung hằng ngày tiếp theo.                                | 対戦回数がなくなりました。広告を見て5回追加するか、次の日次補充後に戻ってきてください。                       |
| ko · 韓国語                      | 남은 대전 횟수가 없습니다. 광고를 보고 5회를 추가하거나 다음 날 충전 후 다시 이용해 주세요.                                     | 残りの対戦回数がありません。広告を見て5回追加するか、翌日の補充後に再度ご利用ください。                       |
| zh-hans · 中国語（簡体字）       | 没有剩余对战次数。可观看广告增加5次，或在次日补充后返回。                                                                       | 残りの対戦回数がありません。広告を見て5回増やすか、翌日の補充後に戻ってきてください。                         |
| zh-hant · 中国語（繁体字）       | 沒有剩餘對戰次數。可觀看廣告增加5次，或在隔日補充後返回。                                                                       | 対戦できる残り回数がありません。広告を見て5回追加するか、翌日の補充後に戻ってください。                       |
| es · スペイン語                  | No quedan partidas. Mira un anuncio para añadir 5 o vuelve tras la próxima recarga diaria.                                      | 対戦できる回数が残っていません。広告を見て5回追加するか、次の毎日の補充が済んでから戻ってください。           |
| pt-br · ポルトガル語（ブラジル） | Não há partidas restantes. Assista a um anúncio para adicionar 5 ou volte após a próxima reposição diária.                      | 対戦できる回数が残っていません。広告を見て5回追加するか、次の毎日の補充が済んでから戻ってください。           |
| fr · フランス語                  | Il ne reste aucune partie. Regardez une publicité pour en ajouter 5 ou revenez après le prochain réapprovisionnement quotidien. | 対戦できる回数が残っていません。広告を見て5回追加するか、次の毎日の補充が済んでから戻ってください。           |
| de · ドイツ語                    | Keine Partien mehr übrig. Sieh dir Werbung für 5 weitere an oder kehre nach der nächsten täglichen Auffüllung zurück.           | 対戦できる回数が残っていません。広告を見てさらに5回分を得るか、次の毎日の補充が済んでから戻ってください。     |
| tr · トルコ語                    | Kalan maçınız yok. Reklam izleyerek 5 maç ekleyin veya sonraki günlük tamamlamadan sonra dönün.                                 | 対戦できる回数が残っていません。広告を見て対戦回数を5回追加するか、次の毎日の補充が済んでから戻ってください。 |

### clubOnlineDisclosure — オンライン利用の開示

**英語原文**: Online play uses a saved key to manage your match balance across all your Clubs. Your nickname and Elo rating are visible to members of the selected Club. Peers connect directly, so some networks cannot connect. Offline and nearby play stay unlimited.

**日本語表示文**: 端末に保存するキーで、自分の全クラブ共通の対戦回数を管理します。ニックネームとEloレートは選んだクラブの会員に公開されます。端末同士で直接つなぐため、接続できない回線もあります。オフライン・近隣対戦は回数制限なく遊べます。

| 言語                             | 対象言語の表示文                                                                                                                                                                                                                                                                                                                                                                                                                                 | 独立逆翻訳（日本語）                                                                                                                                                                                                                                                                                                                                                  |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| hi · ヒンディー語                | ऑनलाइन खेल आपके सभी क्लबों में आपके बचे हुए मुकाबलों की एक ही गिनती सँभालने के लिए डिवाइस पर सेव की गई कुंजी इस्तेमाल करता है। आपका उपनाम और Elo रेटिंग चुने हुए क्लब के सदस्यों को दिखते हैं। डिवाइस सीधे जुड़ते हैं, इसलिए कुछ नेटवर्क पर कनेक्शन नहीं बन सकता। ऑफ़लाइन और पास के खिलाड़ियों के साथ खेलना असीमित रहता है।                                                                                                                      | オンラインプレイでは、あなたのすべてのクラブに共通する残り対戦回数を管理するため、端末に保存されたキーを使用します。あなたのニックネームとEloレーティングは、選択したクラブのメンバーに表示されます。端末同士が直接接続するため、一部のネットワークでは接続できないことがあります。オフラインでのプレイと近くのプレイヤーとのプレイは、引き続き回数無制限です。       |
| th · タイ語                      | การเล่นออนไลน์ใช้คีย์ที่บันทึกบนอุปกรณ์เพื่อจัดการจำนวนครั้งการแข่งที่คุณเหลืออยู่ ซึ่งใช้ร่วมกันในทุกคลับของคุณ สมาชิกของคลับที่เลือกจะเห็นชื่อเล่นและเรต Elo ของคุณ อุปกรณ์เชื่อมต่อกันโดยตรง จึงอาจเชื่อมต่อไม่ได้ในบางเครือข่าย การเล่นออฟไลน์และกับคนใกล้เคียงยังเล่นได้ไม่จำกัด                                                                                                                                                            | オンラインプレイでは、あなたのすべてのクラブで共有する残り対戦回数を管理するため、端末に保存されたキーを使用します。選択したクラブのメンバーは、あなたのニックネームとEloレートを見ることができます。端末同士が直接接続するため、一部のネットワークでは接続できないことがあります。オフラインでのプレイと近くの人とのプレイは、引き続き回数無制限です。               |
| id · インドネシア語              | Main online menggunakan kunci yang tersimpan di perangkat untuk mengelola sisa pertandingan milik Anda yang berlaku di semua Klub Anda. Nama panggilan dan rating Elo Anda terlihat oleh anggota Klub yang dipilih. Perangkat terhubung langsung, sehingga beberapa jaringan tidak dapat tersambung. Main offline dan dengan pemain terdekat tetap tanpa batas.                                                                                  | オンラインプレイでは、あなたのすべてのクラブで使える、あなた自身の残り対戦回数を管理するため、端末に保存されたキーを使用します。あなたのニックネームとEloレーティングは、選択したクラブのメンバーに表示されます。端末同士が直接接続するため、一部のネットワークでは接続できません。オフラインでのプレイと近くのプレイヤーとのプレイは、引き続き回数無制限です。       |
| vi · ベトナム語                  | Chế độ trực tuyến dùng khóa lưu trên thiết bị để quản lý số lượt đấu còn lại của riêng bạn, dùng chung cho tất cả Câu lạc bộ của bạn. Thành viên Câu lạc bộ đã chọn có thể thấy biệt danh và điểm Elo của bạn. Các thiết bị kết nối trực tiếp nên một số mạng có thể không kết nối được. Chơi ngoại tuyến và với người ở gần vẫn không giới hạn.                                                                                                 | オンラインモードでは、あなたのすべてのクラブで共有する、あなた個人の残り対戦回数を管理するため、端末に保存されたキーを使用します。選択したクラブのメンバーは、あなたのニックネームとEloの点数を見ることができます。端末同士が直接接続するため、一部のネットワークでは接続できないことがあります。オフラインでのプレイと近くの人とのプレイは、引き続き回数無制限です。 |
| ko · 韓国語                      | 온라인 대전은 기기에 저장한 키로 자신의 모든 클럽에서 공통으로 사용하는 남은 대전 횟수를 관리합니다. 닉네임과 Elo 레이팅은 선택한 클럽의 회원에게 공개됩니다. 기기끼리 직접 연결하므로 일부 네트워크에서는 연결할 수 없습니다. 오프라인 및 근처 플레이어와의 대전은 계속 무제한으로 이용할 수 있습니다.                                                                                                                                          | オンライン対戦では、端末に保存したキーで、自分のすべてのクラブに共通して使用する残り対戦回数を管理します。ニックネームとEloレーティングは、選択したクラブの会員に公開されます。端末同士が直接接続するため、一部のネットワークでは接続できません。オフラインでの対戦および近くのプレイヤーとの対戦は、引き続き回数無制限で利用できます。                               |
| zh-hans · 中国語（簡体字）       | 在线对战使用保存在设备上的密钥，管理您本人在所有俱乐部通用的剩余对战次数。所选俱乐部的会员可以看到您的昵称和Elo等级分。设备之间直接连接，因此某些网络可能无法连接。离线游戏和附近对战仍可无限畅玩。                                                                                                                                                                                                                                              | オンライン対戦では、端末に保存されたキーを使用し、すべてのクラブで共通して使える、あなた本人の残り対戦回数を管理します。選択したクラブの会員は、あなたのニックネームとEloレーティング点数を見ることができます。端末同士が直接接続するため、一部のネットワークでは接続できない可能性があります。オフラインゲームと近くでの対戦は、引き続き回数無制限で楽しめます。     |
| zh-hant · 中国語（繁体字）       | 線上對戰使用儲存在裝置上的金鑰，管理您本人在所有俱樂部通用的剩餘對戰次數。所選俱樂部的會員可以看到您的暱稱和Elo評分。裝置之間直接連線，因此某些網路可能無法連線。離線遊戲和附近對戰仍可無限暢玩。                                                                                                                                                                                                                                                | オンライン対戦では、端末に保存されたキーを使って、あなた本人がすべてのクラブで共通して使える残りの対戦回数を管理します。選んだクラブのメンバーには、あなたのニックネームとElo評価点が見えます。端末同士が直接接続するため、ネットワークによっては接続できないことがあります。オフラインゲームと近くの人との対戦は引き続き無制限に楽しめます。                         |
| es · スペイン語                  | El juego en línea usa una clave guardada en el dispositivo para gestionar tu saldo de partidas restantes, que puedes usar en todos tus Clubs. Los miembros del Club elegido pueden ver tu apodo y tu puntuación Elo. Los dispositivos se conectan directamente, por lo que algunas redes no permiten la conexión. El juego sin conexión y con jugadores cercanos sigue siendo ilimitado.                                                         | オンラインプレイでは、端末に保存されたキーを使って、あなたのすべてのクラブで使える残りの対戦回数を管理します。選んだクラブのメンバーは、あなたのニックネームとEloスコアを見ることができます。端末同士が直接接続するため、ネットワークによっては接続ができません。オフラインや近くのプレイヤーとのプレイは、引き続き無制限です。                                       |
| pt-br · ポルトガル語（ブラジル） | O jogo online usa uma chave salva no dispositivo para gerenciar seu saldo de partidas restantes, que você pode usar em todos os seus Clubes. Os membros do Clube selecionado podem ver seu apelido e sua pontuação Elo. Os dispositivos se conectam diretamente, por isso algumas redes podem não permitir a conexão. O jogo offline e com jogadores próximos continua ilimitado.                                                                | オンラインプレイでは、端末に保存されたキーを使って、あなたのすべてのクラブで使える残りの対戦回数を管理します。選択したクラブのメンバーは、あなたのニックネームとEloスコアを見ることができます。端末同士が直接接続するため、ネットワークによっては接続できない場合があります。オフラインや近くのプレイヤーとのプレイは、引き続き無制限です。                           |
| fr · フランス語                  | Le jeu en ligne utilise une clé enregistrée sur l’appareil pour gérer votre propre solde de parties restantes, utilisable dans tous vos Clubs. Votre pseudo et votre cote Elo sont visibles par les membres du Club choisi. Les appareils se connectent directement : certains réseaux ne permettent donc pas la connexion. Le jeu hors ligne et avec les joueurs à proximité reste illimité.                                                    | オンラインプレイでは、端末に保存されたキーを使って、あなたのすべてのクラブで使える、あなた自身の残りの対戦回数を管理します。選んだクラブのメンバーには、あなたのニックネームとEloレーティングが見えます。端末同士が直接接続するため、ネットワークによっては接続ができません。オフラインや近くのプレイヤーとのプレイは、引き続き無制限です。                           |
| de · ドイツ語                    | Online-Spielen nutzt einen auf dem Gerät gespeicherten Schlüssel, um dein persönliches Guthaben an verbleibenden Partien zu verwalten, das du in allen deinen Clubs nutzen kannst. Dein Spitzname und deine Elo-Zahl sind für Mitglieder des gewählten Clubs sichtbar. Die Geräte verbinden sich direkt, daher ist mit manchen Netzwerken keine Verbindung möglich. Offline und mit Personen in der Nähe kannst du weiterhin unbegrenzt spielen. | オンラインプレイでは、端末に保存されたキーを使って、あなたのすべてのクラブで使える、あなた個人の残りの対戦回数を管理します。選んだクラブのメンバーには、あなたのニックネームとElo値が見えます。端末同士が直接接続するため、ネットワークによっては接続できません。オフラインや近くにいる人とのプレイは、引き続き無制限に楽しめます。                                   |
| tr · トルコ語                    | Çevrimiçi oyun, size ait kalan maç hakkını tüm Kulüplerinizde ortak kullanabilmeniz için cihazda kayıtlı bir anahtar kullanır. Takma adınız ve Elo puanınız seçilen Kulübün üyelerine görünür. Cihazlar doğrudan bağlandığından bazı ağlarda bağlantı kurulamayabilir. Çevrimdışı ve yakındaki oyuncularla oyun sınırsız kalır.                                                                                                                  | オンラインプレイでは、あなたに残っている対戦の権利をあなたのすべてのクラブで共通して使えるようにするため、端末に保存されたキーを使います。選択したクラブのメンバーには、あなたのニックネームとEloポイントが見えます。端末同士が直接接続するため、ネットワークによっては接続できないことがあります。オフラインや近くのプレイヤーとのプレイは、引き続き無制限です。     |

### clubOnlineRankHelp — クラブごとのEloと反映条件

**英語原文**: Your Elo rating is separate for each Club and shared across games within it. Only matches with all human players and matching results reported by every participant count.

**日本語表示文**: Eloレートはクラブごとに持ち、同じクラブ内のゲームで共通です。全員が人間で、全参加者が報告した結果が一致した対戦のみ反映します。

| 言語                             | 対象言語の表示文                                                                                                                                                                                                                       | 独立逆翻訳（日本語）                                                                                                                                                                              |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| hi · ヒンディー語                | आपकी Elo रेटिंग हर क्लब के लिए अलग है और उसी क्लब के सभी गेम में एक ही रहती है। केवल वे मुकाबले गिने जाते हैं जिनमें सभी खिलाड़ी इंसान हों और हर प्रतिभागी के भेजे गए परिणाम एक-दूसरे से मेल खाते हों।                                 | あなたのEloレーティングはクラブごとに別々で、同じクラブ内のすべてのゲームで共通です。全員が人間のプレイヤーであり、各参加者が送信した結果が互いに一致する対戦だけが集計されます。                 |
| th · タイ語                      | เรต Elo ของคุณแยกกันในแต่ละคลับ และใช้ร่วมกันทุกเกมภายในคลับเดียวกัน นับเฉพาะการแข่งที่ผู้เล่นทุกคนเป็นมนุษย์ และผลที่ผู้เข้าร่วมทุกคนรายงานตรงกัน                                                                                     | あなたのEloレートはクラブごとに別々で、同じクラブ内のすべてのゲームで共有します。全員が人間のプレイヤーであり、参加者全員が報告した結果が一致する対戦だけが集計されます。                         |
| id · インドネシア語              | Rating Elo Anda terpisah untuk setiap Klub dan berlaku untuk semua game di dalam Klub tersebut. Hanya pertandingan yang semua pemainnya manusia dan hasil yang dilaporkan setiap peserta saling cocok yang dihitung.                   | あなたのEloレーティングはクラブごとに別々で、そのクラブ内のすべてのゲームに適用されます。プレイヤー全員が人間であり、各参加者が報告した結果が互いに一致する対戦だけが集計されます。               |
| vi · ベトナム語                  | Điểm Elo của bạn được tính riêng cho từng Câu lạc bộ và dùng chung cho các trò chơi trong cùng Câu lạc bộ đó. Chỉ tính những trận mà tất cả người chơi đều là con người và kết quả do từng người tham gia báo cáo đều khớp nhau.       | あなたのEloの点数はクラブごとに別々に計算され、同じクラブ内のゲームで共有されます。プレイヤー全員が人間であり、各参加者が報告した結果がすべて互いに一致する対戦だけが集計されます。               |
| ko · 韓国語                      | Elo 레이팅은 클럽마다 별도이며 같은 클럽의 모든 게임에서 공유합니다. 모든 플레이어가 사람이고 모든 참가자가 보고한 결과가 서로 일치하는 대전만 반영합니다.                                                                             | Eloレーティングはクラブごとに別々で、同じクラブのすべてのゲームで共有します。すべてのプレイヤーが人間であり、すべての参加者が報告した結果が互いに一致する対戦だけを反映します。                   |
| zh-hans · 中国語（簡体字）       | 您的Elo等级分按俱乐部分别计算，同一俱乐部内的游戏共用。仅计入所有玩家均为真人，且每位参与者报告的结果都一致的对战。                                                                                                                    | あなたのEloレーティング点数はクラブごとに別々に計算され、同じクラブ内のゲームで共用されます。すべてのプレイヤーが実際の人間であり、各参加者が報告した結果がすべて一致する対戦だけが集計されます。 |
| zh-hant · 中国語（繁体字）       | 您的Elo評分按俱樂部分別計算，同一俱樂部內的遊戲共用。僅計入所有玩家均為真人，且每位參與者回報的結果都一致的對戰。                                                                                                                      | あなたのElo評価点はクラブごとに別々に計算され、同じクラブ内のゲームで共通して使われます。プレイヤー全員が人間で、参加者それぞれが報告した結果がすべて一致する対戦だけが計上されます。             |
| es · スペイン語                  | Tu puntuación Elo es independiente para cada Club y se comparte entre los juegos de ese mismo Club. Solo cuentan las partidas en las que todos los jugadores son humanos y los resultados comunicados por cada participante coinciden. | あなたのEloスコアはクラブごとに独立しており、同じクラブのゲーム間で共通して使われます。プレイヤー全員が人間で、参加者それぞれから伝えられた結果が一致する対戦だけが計上されます。                 |
| pt-br · ポルトガル語（ブラジル） | Sua pontuação Elo é separada para cada Clube e compartilhada entre os jogos do mesmo Clube. Só contam as partidas em que todos os jogadores são humanos e os resultados informados por cada participante coincidem.                    | あなたのEloスコアはクラブごとに別々で、同じクラブのゲーム間で共通して使われます。プレイヤー全員が人間で、参加者それぞれが報告した結果が一致する対戦だけが計上されます。                           |
| fr · フランス語                  | Votre cote Elo est distincte pour chaque Club et commune aux jeux de ce même Club. Seules comptent les parties où tous les joueurs sont humains et où les résultats transmis par chaque participant concordent.                        | あなたのEloレーティングはクラブごとに別で、同じクラブ内のゲームに共通です。プレイヤー全員が人間で、参加者それぞれが送った結果が一致する対戦だけが計上されます。                                   |
| de · ドイツ語                    | Deine Elo-Zahl wird für jeden Club getrennt geführt und gilt für alle Spiele innerhalb desselben Clubs. Nur Partien, in denen alle Spieler Menschen sind und die von allen Teilnehmern gemeldeten Ergebnisse übereinstimmen, zählen.   | あなたのElo値はクラブごとに別々に管理され、同じクラブ内のすべてのゲームに適用されます。プレイヤー全員が人間で、参加者全員が報告した結果が一致する対戦だけが計上されます。                         |
| tr · トルコ語                    | Elo puanınız her Kulüp için ayrıdır ve aynı Kulüpteki tüm oyunlarda ortak kullanılır. Yalnızca tüm oyuncuların insan olduğu ve her katılımcının bildirdiği sonuçların birbiriyle eşleştiği maçlar sayılır.                             | あなたのEloポイントはクラブごとに別で、同じクラブ内のすべてのゲームで共通して使われます。プレイヤー全員が人間で、参加者それぞれが報告した結果が互いに一致する対戦だけが計上されます。             |

### clubOnlineJoinDisclosure — クラブ参加時の開示

**英語原文**: Your nickname and Club activity are visible to Club members. Online play uses your remaining match balance across all your Clubs, and you can optionally watch an ad to add matches.

**日本語表示文**: ニックネームとクラブでの活動は会員に公開されます。インターネット対戦では、自分の全クラブ共通の残り対戦回数を使い、任意の広告視聴で追加できます。

| 言語                             | 対象言語の表示文                                                                                                                                                                                                                                                        | 独立逆翻訳（日本語）                                                                                                                                                                                                       |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| hi · ヒンディー語                | आपका उपनाम और क्लब की गतिविधि सदस्यों को दिखते हैं। ऑनलाइन खेल में आपके बचे हुए मुकाबलों की गिनती आपके सभी क्लबों में एक ही रहती है। आप चाहें तो विज्ञापन देखकर और मुकाबले जोड़ सकते हैं।                                                                               | あなたのニックネームとクラブでの活動は、メンバーに表示されます。オンラインプレイでの残り対戦回数は、あなたのすべてのクラブで共通です。希望する場合は、広告を見てさらに対戦回数を追加できます。                             |
| th · タイ語                      | สมาชิกจะเห็นชื่อเล่นและกิจกรรมในคลับของคุณ การเล่นออนไลน์ใช้จำนวนครั้งการแข่งที่คุณเหลืออยู่ร่วมกันในทุกคลับของคุณ และคุณเลือกดูโฆษณาเพื่อเพิ่มจำนวนครั้งได้                                                                                                            | メンバーは、あなたのニックネームとクラブでの活動を見ることができます。オンラインプレイでは、あなたのすべてのクラブで残り対戦回数を共有し、広告を見ることを選んで回数を増やせます。                                         |
| id · インドネシア語              | Nama panggilan dan aktivitas Klub Anda terlihat oleh anggota. Main online memakai sisa pertandingan milik Anda yang berlaku di semua Klub Anda. Anda dapat memilih menonton iklan untuk menambah pertandingan.                                                          | あなたのニックネームとクラブでの活動は、メンバーに表示されます。オンラインプレイでは、あなたのすべてのクラブで使える、あなた自身の残り対戦回数を使用します。広告を見ることを選んで対戦回数を追加できます。                 |
| vi · ベトナム語                  | Thành viên có thể thấy biệt danh và hoạt động trong Câu lạc bộ của bạn. Chế độ trực tuyến sử dụng số lượt đấu còn lại của riêng bạn, dùng chung cho tất cả Câu lạc bộ của bạn. Bạn có thể chọn xem quảng cáo để thêm lượt.                                              | メンバーは、あなたのニックネームとクラブでの活動を見ることができます。オンラインモードでは、あなたのすべてのクラブで共有する、あなた個人の残り対戦回数を使用します。広告を見ることを選んで回数を追加できます。             |
| ko · 韓国語                      | 닉네임과 클럽 활동은 회원에게 공개됩니다. 인터넷 대전에서는 자신의 모든 클럽에서 공통으로 사용하는 남은 대전 횟수를 쓰며, 원할 때 광고를 보고 횟수를 추가할 수 있습니다.                                                                                                | ニックネームとクラブでの活動は、会員に公開されます。インターネット対戦では、自分のすべてのクラブに共通して使用する残り対戦回数を使い、希望するときに広告を見て回数を追加できます。                                         |
| zh-hans · 中国語（簡体字）       | 会员可以看到您的昵称和俱乐部活动。在线对战使用您本人在所有俱乐部通用的剩余对战次数，您可自行选择观看广告来增加次数。                                                                                                                                                    | 会員は、あなたのニックネームとクラブでの活動を見ることができます。オンライン対戦では、すべてのクラブで共通して使える、あなた本人の残り対戦回数を使用し、広告を見ることを自分で選んで回数を増やせます。                     |
| zh-hant · 中国語（繁体字）       | 會員可以看到您的暱稱和俱樂部活動。線上對戰使用您本人在所有俱樂部通用的剩餘對戰次數，您可自行選擇觀看廣告來增加次數。                                                                                                                                                    | メンバーには、あなたのニックネームとクラブでの活動が見えます。オンライン対戦では、あなた本人がすべてのクラブで共通して使える残りの対戦回数を使います。自分の意思で広告を見て回数を増やすことができます。                   |
| es · スペイン語                  | Los miembros pueden ver tu apodo y tu actividad en el Club. El juego en línea utiliza tu saldo de partidas restantes, que puedes usar en todos tus Clubs. Puedes optar por ver un anuncio para añadir más partidas.                                                     | メンバーは、あなたのニックネームとクラブでの活動を見ることができます。オンラインプレイでは、あなたのすべてのクラブで使える残りの対戦回数を使います。広告を見て対戦回数を増やすことを選べます。                             |
| pt-br · ポルトガル語（ブラジル） | Os membros podem ver seu apelido e sua atividade no Clube. O jogo online usa seu saldo de partidas restantes, que você pode usar em todos os seus Clubes. Você pode optar por assistir a um anúncio para adicionar mais partidas.                                       | メンバーは、あなたのニックネームとクラブでの活動を見ることができます。オンラインプレイでは、あなたのすべてのクラブで使える残りの対戦回数を使います。広告を見て対戦回数を増やすことを選べます。                             |
| fr · フランス語                  | Votre pseudo et votre activité dans le Club sont visibles par ses membres. Le jeu en ligne utilise votre propre solde de parties restantes, utilisable dans tous vos Clubs. Vous pouvez choisir de regarder une publicité pour ajouter des parties.                     | クラブのメンバーには、あなたのニックネームとそのクラブでの活動が見えます。オンラインプレイでは、あなたのすべてのクラブで使える、あなた自身の残りの対戦回数を使います。広告を見て対戦回数を追加することを選べます。         |
| de · ドイツ語                    | Dein Spitzname und deine Aktivitäten im Club sind für Mitglieder sichtbar. Online-Spielen nutzt dein persönliches Guthaben an verbleibenden Partien, das du in allen deinen Clubs nutzen kannst. Du kannst freiwillig Werbung ansehen, um weitere Partien hinzuzufügen. | メンバーには、あなたのニックネームとクラブでの活動が見えます。オンラインプレイでは、あなたのすべてのクラブで使える、あなた個人の残りの対戦回数を使います。自分の意思で広告を見て、対戦回数をさらに追加することができます。 |
| tr · トルコ語                    | Takma adınız ve Kulüp etkinliğiniz üyelere görünür. Çevrimiçi oyunda size ait kalan maç hakkı tüm Kulüplerinizde ortak kullanılır. İsterseniz reklam izleyerek ek maç hakkı kazanabilirsiniz.                                                                           | メンバーには、あなたのニックネームとクラブでの活動が見えます。オンラインプレイでは、あなたに残っている対戦の権利をあなたのすべてのクラブで共通して使います。希望すれば、広告を見て追加の対戦の権利を得ることができます。   |

### clubOnlineShareRecords — ソロゲーム終了結果の自動送信

**英語原文**: Automatically send the results of finished solo games to this Club

**日本語表示文**: ソロゲームの終了結果を、このクラブに自動送信する

| 言語                             | 対象言語の表示文                                                                          | 独立逆翻訳（日本語）                                               |
| -------------------------------- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| hi · ヒンディー語                | पूरे हो चुके एकल-खिलाड़ी गेम के परिणाम इस क्लब में अपने आप भेजें                          | 完了した一人用ゲームの結果を、このクラブへ自動で送信する           |
| th · タイ語                      | ส่งผลของเกมที่เล่นคนเดียวจนจบแล้วให้คลับนี้โดยอัตโนมัติ                                   | 一人で最後までプレイしたゲームの結果を、このクラブへ自動で送信する |
| id · インドネシア語              | Kirim otomatis hasil permainan pemain tunggal yang telah selesai ke Klub ini              | 完了した一人用ゲームの結果を、このクラブへ自動で送信する           |
| vi · ベトナム語                  | Tự động gửi kết quả của các ván chơi một người đã hoàn thành đến Câu lạc bộ này           | 完了した一人用ゲームの結果を、このクラブへ自動で送信する           |
| ko · 韓国語                      | 혼자 플레이한 게임의 종료 결과를 이 클럽에 자동으로 보내기                                | 一人でプレイしたゲームの終了結果を、このクラブへ自動で送信する     |
| zh-hans · 中国語（簡体字）       | 自动向此俱乐部发送已完成的单人游戏的结果                                                  | 完了した一人用ゲームの結果を、このクラブへ自動で送信する           |
| zh-hant · 中国語（繁体字）       | 自動向此俱樂部傳送已完成的單人遊戲的結果                                                  | 終了した一人用ゲームの結果を、このクラブに自動送信する             |
| es · スペイン語                  | Enviar automáticamente a este Club los resultados de las partidas en solitario terminadas | 終了した一人でのプレイの結果を、このクラブに自動送信する           |
| pt-br · ポルトガル語（ブラジル） | Enviar automaticamente a este Clube os resultados dos jogos para um jogador concluídos    | 終了した一人用ゲームの結果を、このクラブに自動送信する             |
| fr · フランス語                  | Envoyer automatiquement à ce Club les résultats des parties en solo terminées             | 終了したソロプレイの結果を、このクラブに自動送信する               |
| de · ドイツ語                    | Ergebnisse abgeschlossener Einzelspielerpartien automatisch an diesen Club senden         | 終了した一人用のプレイの結果を、このクラブに自動送信する           |
| tr · トルコ語                    | Tamamlanan tek oyunculu oyunların sonuçlarını bu Kulübe otomatik gönder                   | 終了した一人用ゲームの結果を、このクラブに自動送信する             |
