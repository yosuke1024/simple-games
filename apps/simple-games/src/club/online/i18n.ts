import type { Locale } from '@/i18n';

// Connection/conduct disclosures below are verbatim from nearby/i18n/* as of
// 1.8.10. Club owns their one-time acceptance; copying avoids loading Nearby
// runtime into the Club layer. Their original translation review status remains.
// Recruitment settings reuse nearby/i18n verbatim except the short Start hosting
// action label; the board label comes
// from games/dots-and-boxes/i18n. No game or Nearby runtime is imported here.

export const en = {
  clubOnlinePurchasePending: 'Could not confirm your purchase benefit. Try again later.',
  clubOnlineSeats: '{count} player slots',
  clubOnlineUseChat: 'Use chat',
  clubOnlineChatHint:
    'This setting applies to everyone in this gathering and cannot change after starting.',
  clubOnlineStart: 'Start hosting',
  clubOnlineBoard: 'Choose a board',
  clubOnlineConnectionDisclosure:
    'Cloudflare helps with recruitment, joining and reconnecting. Game and chat data go directly between players. Your public IP address is shared with connected players and Cloudflare, but is not displayed in the app.',
  clubOnlineConnectionBeta:
    'Beta: some networks may not connect or reconnect. Keep the app open while playing.',
  clubOnlinePublication:
    'Members of this Club House can join. The game, player count and chat setting appear in the club. You can stop recruiting at any time.',
  clubOnlineConduct:
    'Gathering names, display names and messages must not contain harassment, threats, hateful or sexual content, or personal information. You can report, block or leave. When chat is enabled, you can hide incoming messages.',
  clubOnlineTitle: 'Club House',
  clubOnlineLead: 'Compare records, play together, and compete in your Club.',
  clubOnlineBeta: 'Online play · Beta',
  clubOnlineRecords: 'Records',
  clubOnlinePlay: 'Play',
  clubOnlineRankings: 'Match rankings',
  clubOnlineBalance: 'Matches remaining',
  clubOnlineCount: '{n} matches',
  clubOnlineShared: 'Shared across all Clubs',
  clubOnlineDaily:
    'Each new day brings the balance up to {n} if it is below {n}. Extra matches carry over.',
  clubOnlineAdd: 'Watch an ad to add 5 matches',
  clubOnlineAdSupport:
    'Online play has server costs, so it includes free matches and optional ads for extra matches.',
  clubOnlineAdBusy: 'Opening ad…',
  clubOnlineAdUnavailable: 'An ad is not available right now. Try again later.',
  clubOnlineAdCancelled: 'The ad was closed. No matches were added.',
  clubOnlineAdPending:
    'Confirming your reward. You can return later; it will be checked when you open Club House.',
  clubOnlineAdGranted: '5 matches added.',
  clubOnlineReload: 'Refresh',
  clubOnlineError: 'Could not connect. Your existing matches are kept. Try again.',
  clubOnlineStorageError:
    'Could not save the online key on this device. Check the available storage and try again.',
  clubOnlineIdentityError:
    'This membership is linked to a different online key. Use the original device.',
  clubOnlineNoCredits:
    'No matches remaining. Watch an ad to add 5, or return after the next daily refill.',
  clubOnlineDisclosure:
    'Online play uses a saved key to manage your match balance across all your Clubs. Your nickname and Elo rating are visible to members of the selected Club. Peers connect directly, so some networks cannot connect. Offline and nearby play stay unlimited.',
  clubOnlineConsent: 'Enable online play',
  clubOnlineFind: 'Find an opponent',
  clubOnlineRecruit: 'Recruit players',
  clubOnlineAllGames: 'All supported games',
  clubOnlineGame: 'Game',
  clubOnlineMembersOnly: 'Play with members of this Club. Up to 3 available rooms are shown.',
  clubOnlineEmpty: 'No available rooms in this Club right now.',
  clubOnlinePublic: 'Look in PixAppsClub',
  clubOnlineJoin: 'Join · {game}',
  clubOnlineRoom: '{humans}/{capacity} players',
  clubOnlineRating: 'Your rating in this Club: {rating}',
  clubOnlineUnrated: 'CPU matches, Blackjack and Spades do not affect match ratings in this beta.',
  clubOnlineRankHelp:
    'Your Elo rating is separate for each Club and shared across games within it. Only matches with all human players and matching results reported by every participant count.',
  clubOnlineNoRankings: 'No rated matches yet.',
  clubOnlineSwitch: 'Switch Club',
  clubOnlineJoinDisclosure:
    'Your nickname and Club activity are visible to Club members. Online play uses your remaining match balance across all your Clubs, and you can optionally watch an ad to add matches.',
  clubOnlineShareRecords: 'Automatically send the results of finished solo games to this Club',
  clubOnlineDeletionTitle: 'Online data deletion',
  clubOnlineDeletionHelp:
    'Finish any recruitment or match first. This code lets support delete your online match balance, Elo ratings and ledger data across all your Clubs. Club memberships, shared solo records and data on other devices remain. Creating it deletes nothing. It expires in 24 hours; a new code invalidates the old one. Send only the code to {email}, never keys or backups. After deletion, online play starts a new account; the old balance and ratings cannot be restored.',
  clubOnlineDeletionCreate: 'Create a deletion request code',
  clubOnlineDeletionExpiry: 'Code expires: {time}',
  clubOnlineDeletionCopy: 'Copy code',
  clubOnlineDeletionCopied: 'Code copied',
  clubMatchPaused:
    'This Club is not taking new matches right now. Its match rankings and records stay.',
} as const;
export type OnlineMessages = Record<keyof typeof en, string>;
export const ja: OnlineMessages = {
  clubOnlinePurchasePending: '購入特典を確認できませんでした。後でもう一度お試しください。',
  clubOnlineSeats: 'プレイヤーは{count}席',
  clubOnlineUseChat: 'チャットを使う',
  clubOnlineChatHint: 'この設定は集まりの全員に適用されます。開始後は変更できません。',
  clubOnlineStart: '募集を開始',
  clubOnlineBoard: '盤の大きさを選ぶ',
  clubOnlineConnectionDisclosure:
    '募集・参加・再接続にはCloudflareのサービスを使います。対戦・チャットの内容は端末間で直接送ります。公開IPアドレスは接続相手とCloudflareに伝わりますが、アプリの画面には表示しません。',
  clubOnlineConnectionBeta:
    'ベータ機能です。回線によっては接続・再接続できないことがあります。対戦中はアプリを開いたままにしてください。',
  clubOnlinePublication:
    'このClub Houseのメンバーが参加できます。ゲーム・参加人数・チャット設定がクラブ内に出ます。募集はいつでも止められます。',
  clubOnlineConduct:
    '募集名・表示名・メッセージに、嫌がらせ、脅迫、差別、性的な内容、個人情報を含めないでください。通報・ブロック・退出ができます。会話が有効な場合、受信内容を非表示にできます。',
  clubOnlineTitle: 'Club House',
  clubOnlineLead: '記録を競う・対戦する・クラブのレートを競う',
  clubOnlineBeta: 'インターネット対戦・ベータ',
  clubOnlineRecords: '記録',
  clubOnlinePlay: '対戦',
  clubOnlineRankings: '対戦順位',
  clubOnlineBalance: '残り対戦回数',
  clubOnlineCount: '{n}回',
  clubOnlineShared: '全クラブ共通',
  clubOnlineDaily: '日付が変わると、残り{n}回未満の場合は{n}回になります。追加分は持ち越せます。',
  clubOnlineAdd: '広告を見て5回追加',
  clubOnlineAdSupport:
    'インターネット対戦にはサーバー運営費用がかかるため、無料回数と、任意の広告による追加回数を設けています。',
  clubOnlineAdBusy: '広告を準備中…',
  clubOnlineAdUnavailable: '今は広告を表示できません。しばらくしてからお試しください。',
  clubOnlineAdCancelled: '広告を閉じました。回数は追加されていません。',
  clubOnlineAdPending: '報酬を確認中です。後で戻っても、Club Houseを開いた時に再確認します。',
  clubOnlineAdGranted: '5回追加しました。',
  clubOnlineReload: '更新',
  clubOnlineError: '接続できませんでした。残り回数は保持されています。もう一度お試しください。',
  clubOnlineStorageError:
    'この端末に対戦用のキーを保存できません。空き容量を確認してお試しください。',
  clubOnlineIdentityError:
    'この会員情報は別の対戦用キーに紐づいています。元の端末でご利用ください。',
  clubOnlineNoCredits:
    '残り対戦回数がありません。広告で5回追加するか、次の日の補充をお待ちください。',
  clubOnlineDisclosure:
    '端末に保存するキーで、自分の全クラブ共通の対戦回数を管理します。ニックネームとEloレートは選んだクラブの会員に公開されます。端末同士で直接つなぐため、接続できない回線もあります。オフライン・近隣対戦は回数制限なく遊べます。',
  clubOnlineConsent: 'インターネット対戦を利用する',
  clubOnlineFind: '対戦相手を探す',
  clubOnlineRecruit: '募集する',
  clubOnlineAllGames: '対応ゲームすべて',
  clubOnlineGame: 'ゲーム',
  clubOnlineMembersOnly: '対戦相手はこのクラブの会員です。参加できる募集を最大3件表示します。',
  clubOnlineEmpty: 'このクラブには今、参加できる募集がありません。',
  clubOnlinePublic: 'PixAppsClubで探す',
  clubOnlineJoin: '{game}に参加',
  clubOnlineRoom: '{humans}/{capacity}人',
  clubOnlineRating: 'このクラブのレート：{rating}',
  clubOnlineUnrated:
    'ベータ版では、CPUを含む対戦・ブラックジャック・スペードは対戦レートに反映しません。',
  clubOnlineRankHelp:
    'Eloレートはクラブごとに持ち、同じクラブ内のゲームで共通です。全員が人間で、全参加者が報告した結果が一致した対戦のみ反映します。',
  clubOnlineNoRankings: 'まだレート対象の対戦がありません。',
  clubOnlineSwitch: 'クラブを切り替える',
  clubOnlineJoinDisclosure:
    'ニックネームとクラブでの活動は会員に公開されます。インターネット対戦では、自分の全クラブ共通の残り対戦回数を使い、任意の広告視聴で追加できます。',
  clubOnlineShareRecords: 'ソロゲームの終了結果を、このクラブに自動送信する',
  clubOnlineDeletionTitle: 'オンラインデータの削除',
  clubOnlineDeletionHelp:
    '募集や対戦を終えてから作成してください。このコードで、サポートが自分の全クラブのオンライン対戦残高・Eloレート・台帳データを削除できます。クラブの所属、共有したソロ記録、他の端末のデータは残ります。作成するだけでは削除しません。24時間で失効し、再作成すると古いコードは無効になります。{email}へコードだけを送り、秘密キーやバックアップは送らないでください。削除後のオンライン利用は新規アカウントとなり、以前の残高・レートは復元できません。',
  clubOnlineDeletionCreate: '削除依頼コードを作る',
  clubOnlineDeletionExpiry: 'コードの有効期限：{time}',
  clubOnlineDeletionCopy: 'コードをコピー',
  clubOnlineDeletionCopied: 'コードをコピーしました',
  clubMatchPaused: 'このクラブは、今は新しい対戦を受け付けていません。対戦順位と記録は残ります。',
};
const hi: OnlineMessages = {
  clubOnlinePurchasePending: 'आपकी खरीदारी के लाभ की पुष्टि नहीं हो सकी। बाद में फिर कोशिश करें।',
  clubOnlineSeats: 'खिलाड़ियों की {count} सीटें',
  clubOnlineUseChat: 'चैट का उपयोग करें',
  clubOnlineChatHint:
    'यह सेटिंग इस समूह के सभी खिलाड़ियों पर लागू होती है और शुरू होने के बाद बदली नहीं जा सकती।',
  clubOnlineStart: 'मेज़बानी शुरू करें',
  clubOnlineBoard: 'बोर्ड चुनें',
  clubOnlineConnectionDisclosure:
    'Cloudflare खिलाड़ियों को खोजने, शामिल होने और दोबारा कनेक्ट करने में मदद करता है। गेम और चैट का डेटा सीधे खिलाड़ियों के बीच जाता है। आपका सार्वजनिक IP पता जुड़े हुए खिलाड़ियों और Cloudflare के साथ साझा होता है, लेकिन ऐप में दिखाई नहीं देता।',
  clubOnlineConnectionBeta:
    'बीटा: कुछ नेटवर्क पर कनेक्शन या दोबारा कनेक्शन नहीं हो सकता। खेलते समय ऐप खुला रखें।',
  clubOnlinePublication:
    'इस Club House के सदस्य शामिल हो सकते हैं। गेम, खिलाड़ियों की संख्या और चैट सेटिंग क्लब में दिखती हैं। आप किसी भी समय भर्ती रोक सकते हैं।',
  clubOnlineConduct:
    'बैठक के नाम, दिखाई देने वाले नाम और संदेशों में उत्पीड़न, धमकियाँ, घृणा फैलाने वाली या यौन सामग्री, या निजी जानकारी नहीं होनी चाहिए। आप रिपोर्ट कर सकते हैं, ब्लॉक कर सकते हैं या बैठक छोड़ सकते हैं। चैट चालू होने पर आने वाले संदेश छिपा सकते हैं।',
  clubOnlineTitle: 'Club House',
  clubOnlineLead: 'रिकॉर्ड की तुलना करें, साथ खेलें और अपने क्लब में मुकाबला करें।',
  clubOnlineBeta: 'ऑनलाइन खेल · बीटा',
  clubOnlineRecords: 'रिकॉर्ड',
  clubOnlinePlay: 'मुकाबला',
  clubOnlineRankings: 'मुकाबलों की रैंकिंग',
  clubOnlineBalance: 'बचे हुए मुकाबले',
  clubOnlineCount: '{n} मुकाबले',
  clubOnlineShared: 'सभी क्लबों में एक ही शेष गिनती',
  clubOnlineDaily:
    'नया दिन शुरू होने पर, अगर {n} से कम मुकाबले बचे हैं तो गिनती {n} हो जाती है। अतिरिक्त मुकाबले अगले दिन भी रहते हैं।',
  clubOnlineAdd: 'विज्ञापन देखकर 5 मुकाबले जोड़ें',
  clubOnlineAdSupport:
    'ऑनलाइन खेल में सर्वर का खर्च होता है, इसलिए कुछ मुकाबले मुफ़्त हैं और वैकल्पिक विज्ञापन देखकर अतिरिक्त मुकाबले मिलते हैं।',
  clubOnlineAdBusy: 'विज्ञापन तैयार हो रहा है…',
  clubOnlineAdUnavailable: 'अभी विज्ञापन उपलब्ध नहीं है। कुछ देर बाद फिर कोशिश करें।',
  clubOnlineAdCancelled: 'विज्ञापन बंद कर दिया गया। कोई मुकाबला नहीं जोड़ा गया।',
  clubOnlineAdPending:
    'इनाम की पुष्टि हो रही है। आप बाद में लौट सकते हैं; Club House खोलने पर फिर जाँच होगी।',
  clubOnlineAdGranted: '5 मुकाबले जोड़ दिए गए।',
  clubOnlineReload: 'रीफ़्रेश करें',
  clubOnlineError: 'कनेक्ट नहीं हो सका। बचे हुए मुकाबले सुरक्षित हैं। फिर कोशिश करें।',
  clubOnlineStorageError:
    'इस डिवाइस पर ऑनलाइन खेल की कुंजी सेव नहीं हो सकी। खाली स्टोरेज जाँचें और फिर कोशिश करें।',
  clubOnlineIdentityError:
    'यह सदस्यता दूसरी ऑनलाइन कुंजी से जुड़ी है। पहले वाला डिवाइस इस्तेमाल करें।',
  clubOnlineNoCredits:
    'कोई मुकाबला नहीं बचा है। विज्ञापन देखकर 5 जोड़ें या अगले दिन की भरपाई के बाद लौटें।',
  clubOnlineDisclosure:
    'ऑनलाइन खेल आपके सभी क्लबों में आपके बचे हुए मुकाबलों की एक ही गिनती सँभालने के लिए डिवाइस पर सेव की गई कुंजी इस्तेमाल करता है। आपका उपनाम और Elo रेटिंग चुने हुए क्लब के सदस्यों को दिखते हैं। डिवाइस सीधे जुड़ते हैं, इसलिए कुछ नेटवर्क पर कनेक्शन नहीं बन सकता। ऑफ़लाइन और पास के खिलाड़ियों के साथ खेलना असीमित रहता है।',
  clubOnlineConsent: 'ऑनलाइन खेल चालू करें',
  clubOnlineFind: 'प्रतिद्वंद्वी खोजें',
  clubOnlineRecruit: 'खिलाड़ियों को बुलाएँ',
  clubOnlineAllGames: 'सभी समर्थित गेम',
  clubOnlineGame: 'गेम',
  clubOnlineMembersOnly:
    'इस क्लब के सदस्यों के साथ खेलें। उपलब्ध कमरों में से अधिकतम 3 दिखाए जाते हैं।',
  clubOnlineEmpty: 'इस क्लब में अभी कोई उपलब्ध कमरा नहीं है।',
  clubOnlinePublic: 'PixAppsClub में खोजें',
  clubOnlineJoin: 'शामिल हों · {game}',
  clubOnlineRoom: '{humans}/{capacity} खिलाड़ी',
  clubOnlineRating: 'इस क्लब में आपकी रेटिंग: {rating}',
  clubOnlineUnrated:
    'इस बीटा में CPU वाले मुकाबले, Blackjack और Spades मुकाबला रेटिंग को नहीं बदलते।',
  clubOnlineRankHelp:
    'आपकी Elo रेटिंग हर क्लब के लिए अलग है और उसी क्लब के सभी गेम में एक ही रहती है। केवल वे मुकाबले गिने जाते हैं जिनमें सभी खिलाड़ी इंसान हों और हर प्रतिभागी के भेजे गए परिणाम एक-दूसरे से मेल खाते हों।',
  clubOnlineNoRankings: 'अभी कोई रेटिंग वाला मुकाबला नहीं हुआ है।',
  clubOnlineSwitch: 'क्लब बदलें',
  clubOnlineJoinDisclosure:
    'आपका उपनाम और क्लब की गतिविधि सदस्यों को दिखते हैं। ऑनलाइन खेल में आपके बचे हुए मुकाबलों की गिनती आपके सभी क्लबों में एक ही रहती है। आप चाहें तो विज्ञापन देखकर और मुकाबले जोड़ सकते हैं।',
  clubOnlineShareRecords: 'पूरे हो चुके एकल-खिलाड़ी गेम के परिणाम इस क्लब में अपने आप भेजें',
  clubOnlineDeletionTitle: 'ऑनलाइन डेटा हटाना',
  clubOnlineDeletionHelp:
    'पहले खिलाड़ियों को बुलाना या मुकाबला समाप्त करें। इस कोड से सहायता टीम आपके सभी क्लबों के ऑनलाइन मुकाबलों की शेष गिनती, Elo रेटिंग और ऑनलाइन मुकाबलों के रिकॉर्ड हटा सकती है। क्लब सदस्यता, साझा किए गए सोलो रिकॉर्ड और दूसरे डिवाइस का डेटा बना रहेगा। कोड बनाने से कुछ नहीं हटता। यह 24 घंटे में समाप्त होता है; नया कोड पुराने को अमान्य कर देता है। {email} पर केवल कोड भेजें, गुप्त कुंजियाँ या बैकअप कभी न भेजें। हटाने के बाद ऑनलाइन खेलने पर नया खाता बनेगा; पुरानी शेष गिनती और रेटिंग वापस नहीं मिल सकतीं।',
  clubOnlineDeletionCreate: 'डेटा हटाने के अनुरोध का कोड बनाएँ',
  clubOnlineDeletionExpiry: 'कोड की समय-सीमा: {time}',
  clubOnlineDeletionCopy: 'कोड कॉपी करें',
  clubOnlineDeletionCopied: 'कोड कॉपी हो गया',
  clubMatchPaused:
    'यह क्लब अभी नए मुकाबले स्वीकार नहीं कर रहा है। इसके मुकाबलों की रैंकिंग और रिकॉर्ड बने रहते हैं।',
};
const th: OnlineMessages = {
  clubOnlinePurchasePending: 'ยืนยันสิทธิประโยชน์จากการซื้อไม่ได้ โปรดลองอีกครั้งภายหลัง',
  clubOnlineSeats: 'ที่นั่งผู้เล่น {count} ที่',
  clubOnlineUseChat: 'ใช้แชท',
  clubOnlineChatHint: 'การตั้งค่านี้มีผลกับทุกคนในกลุ่ม และเปลี่ยนไม่ได้หลังเริ่ม',
  clubOnlineStart: 'เริ่มเปิดห้อง',
  clubOnlineBoard: 'เลือกกระดาน',
  clubOnlineConnectionDisclosure:
    'Cloudflare ช่วยในการรับผู้เล่น เข้าร่วม และเชื่อมต่อใหม่ ข้อมูลเกมและแชทส่งตรงระหว่างผู้เล่น ที่อยู่ IP สาธารณะของคุณจะถูกส่งให้ผู้เล่นที่เชื่อมต่อและ Cloudflare แต่จะไม่แสดงในแอป',
  clubOnlineConnectionBeta:
    'ฟีเจอร์เบต้า บางเครือข่ายอาจเชื่อมต่อหรือเชื่อมต่อใหม่ไม่ได้ โปรดเปิดแอปไว้ระหว่างเล่น',
  clubOnlinePublication:
    'สมาชิก Club House นี้สามารถเข้าร่วมได้ เกม จำนวนผู้เล่น และการตั้งค่าแชตจะแสดงในคลับ คุณหยุดรับผู้เล่นได้ทุกเมื่อ',
  clubOnlineConduct:
    'ชื่อวงพบปะ ชื่อที่แสดง และข้อความต้องไม่มีการคุกคาม การข่มขู่ เนื้อหาที่แสดงความเกลียดชังหรือเนื้อหาทางเพศ หรือข้อมูลส่วนบุคคล คุณสามารถรายงาน บล็อก หรือออกจากวงพบปะได้ เมื่อเปิดใช้แชต คุณสามารถซ่อนข้อความที่ได้รับได้',
  clubOnlineTitle: 'Club House',
  clubOnlineLead: 'เปรียบเทียบสถิติ เล่นด้วยกัน และแข่งขันในคลับของคุณ',
  clubOnlineBeta: 'เล่นออนไลน์ · เบต้า',
  clubOnlineRecords: 'สถิติ',
  clubOnlinePlay: 'แข่งขัน',
  clubOnlineRankings: 'อันดับการแข่งขัน',
  clubOnlineBalance: 'จำนวนครั้งที่แข่งได้',
  clubOnlineCount: '{n} ครั้ง',
  clubOnlineShared: 'ใช้ยอดคงเหลือร่วมกันทุกคลับ',
  clubOnlineDaily:
    'เมื่อขึ้นวันใหม่ หากเหลือน้อยกว่า {n} ครั้ง จะเติมให้เป็น {n} ครั้ง จำนวนครั้งที่เพิ่มไว้ยกไปวันถัดไปได้',
  clubOnlineAdd: 'ดูโฆษณาเพื่อเพิ่ม 5 ครั้ง',
  clubOnlineAdSupport:
    'การเล่นออนไลน์มีค่าใช้จ่ายเซิร์ฟเวอร์ จึงมีจำนวนครั้งที่เล่นได้ฟรีและตัวเลือกดูโฆษณาเพื่อเพิ่มจำนวนครั้ง',
  clubOnlineAdBusy: 'กำลังเตรียมโฆษณา…',
  clubOnlineAdUnavailable: 'ขณะนี้ไม่มีโฆษณาให้ดู โปรดลองอีกครั้งภายหลัง',
  clubOnlineAdCancelled: 'ปิดโฆษณาแล้ว ยังไม่ได้เพิ่มจำนวนครั้ง',
  clubOnlineAdPending:
    'กำลังยืนยันรางวัล คุณกลับมาภายหลังได้ ระบบจะตรวจสอบอีกครั้งเมื่อเปิด Club House',
  clubOnlineAdGranted: 'เพิ่มแล้ว 5 ครั้ง',
  clubOnlineReload: 'รีเฟรช',
  clubOnlineError: 'เชื่อมต่อไม่ได้ จำนวนครั้งที่เหลือยังคงอยู่ โปรดลองอีกครั้ง',
  clubOnlineStorageError:
    'บันทึกคีย์สำหรับเล่นออนไลน์บนอุปกรณ์นี้ไม่ได้ โปรดตรวจสอบพื้นที่ว่างแล้วลองอีกครั้ง',
  clubOnlineIdentityError: 'สมาชิกนี้ผูกกับคีย์ออนไลน์อื่น โปรดใช้อุปกรณ์เดิม',
  clubOnlineNoCredits:
    'ไม่เหลือจำนวนครั้งสำหรับแข่งขัน ดูโฆษณาเพื่อเพิ่ม 5 ครั้ง หรือกลับมาหลังเติมจำนวนครั้งในวันถัดไป',
  clubOnlineDisclosure:
    'การเล่นออนไลน์ใช้คีย์ที่บันทึกบนอุปกรณ์เพื่อจัดการจำนวนครั้งการแข่งที่คุณเหลืออยู่ ซึ่งใช้ร่วมกันในทุกคลับของคุณ สมาชิกของคลับที่เลือกจะเห็นชื่อเล่นและเรต Elo ของคุณ อุปกรณ์เชื่อมต่อกันโดยตรง จึงอาจเชื่อมต่อไม่ได้ในบางเครือข่าย การเล่นออฟไลน์และกับคนใกล้เคียงยังเล่นได้ไม่จำกัด',
  clubOnlineConsent: 'เปิดใช้การเล่นออนไลน์',
  clubOnlineFind: 'หาคู่แข่ง',
  clubOnlineRecruit: 'เปิดรับผู้เล่น',
  clubOnlineAllGames: 'เกมที่รองรับทั้งหมด',
  clubOnlineGame: 'เกม',
  clubOnlineMembersOnly: 'เล่นกับสมาชิกของคลับนี้ แสดงห้องที่เข้าร่วมได้สูงสุด 3 ห้อง',
  clubOnlineEmpty: 'ขณะนี้ไม่มีห้องที่เข้าร่วมได้ในคลับนี้',
  clubOnlinePublic: 'ค้นหาใน PixAppsClub',
  clubOnlineJoin: 'เข้าร่วม · {game}',
  clubOnlineRoom: '{humans}/{capacity} คน',
  clubOnlineRating: 'เรตของคุณในคลับนี้: {rating}',
  clubOnlineUnrated:
    'ในเบต้านี้ การแข่งที่มี CPU รวมถึง Blackjack และ Spades ไม่ส่งผลต่อเรตการแข่งขัน',
  clubOnlineRankHelp:
    'เรต Elo ของคุณแยกกันในแต่ละคลับ และใช้ร่วมกันทุกเกมภายในคลับเดียวกัน นับเฉพาะการแข่งที่ผู้เล่นทุกคนเป็นมนุษย์ และผลที่ผู้เข้าร่วมทุกคนรายงานตรงกัน',
  clubOnlineNoRankings: 'ยังไม่มีการแข่งขันที่นับเรต',
  clubOnlineSwitch: 'เปลี่ยนคลับ',
  clubOnlineJoinDisclosure:
    'สมาชิกจะเห็นชื่อเล่นและกิจกรรมในคลับของคุณ การเล่นออนไลน์ใช้จำนวนครั้งการแข่งที่คุณเหลืออยู่ร่วมกันในทุกคลับของคุณ และคุณเลือกดูโฆษณาเพื่อเพิ่มจำนวนครั้งได้',
  clubOnlineShareRecords: 'ส่งผลของเกมที่เล่นคนเดียวจนจบแล้วให้คลับนี้โดยอัตโนมัติ',
  clubOnlineDeletionTitle: 'การลบข้อมูลออนไลน์',
  clubOnlineDeletionHelp:
    'ยุติการรับผู้เล่นหรือการแข่งขันก่อน รหัสนี้ช่วยให้ฝ่ายสนับสนุนลบจำนวนครั้งการแข่งออนไลน์ที่เหลือ เรต Elo และข้อมูลบันทึกการแข่งขันออนไลน์ของคุณในทุกคลับได้ สมาชิกภาพคลับ สถิติการเล่นคนเดียวที่แชร์ไว้ และข้อมูลบนอุปกรณ์อื่นจะยังคงอยู่ การสร้างรหัสยังไม่ลบข้อมูล รหัสหมดอายุใน 24 ชั่วโมง และการสร้างรหัสใหม่จะทำให้รหัสเก่าใช้ไม่ได้ ส่งเฉพาะรหัสไปที่ {email} อย่าส่งคีย์ลับหรือไฟล์สำรอง หลังลบข้อมูล การเล่นออนไลน์จะเริ่มด้วยบัญชีใหม่ และกู้คืนจำนวนครั้งกับเรตเดิมไม่ได้',
  clubOnlineDeletionCreate: 'สร้างรหัสคำขอลบข้อมูล',
  clubOnlineDeletionExpiry: 'รหัสหมดอายุ: {time}',
  clubOnlineDeletionCopy: 'คัดลอกรหัส',
  clubOnlineDeletionCopied: 'คัดลอกรหัสแล้ว',
  clubMatchPaused: 'ขณะนี้คลับนี้ไม่รับการแข่งขันใหม่ อันดับการแข่งขันและสถิติยังคงอยู่',
};
const id: OnlineMessages = {
  clubOnlinePurchasePending: 'Manfaat pembelian Anda belum dapat dikonfirmasi. Coba lagi nanti.',
  clubOnlineSeats: '{count} kursi pemain',
  clubOnlineUseChat: 'Gunakan obrolan',
  clubOnlineChatHint:
    'Pengaturan ini berlaku untuk semua orang dalam grup ini dan tidak dapat diubah setelah dimulai.',
  clubOnlineStart: 'Mulai menjadi tuan rumah',
  clubOnlineBoard: 'Pilih papan',
  clubOnlineConnectionDisclosure:
    'Cloudflare membantu pencarian pemain, bergabung, dan menghubungkan ulang. Data permainan dan chat dikirim langsung antar pemain. Alamat IP publik Anda dibagikan dengan pemain yang terhubung dan Cloudflare, tetapi tidak ditampilkan di aplikasi.',
  clubOnlineConnectionBeta:
    'Beta: beberapa jaringan mungkin tidak dapat terhubung atau tersambung kembali. Biarkan aplikasi terbuka saat bermain.',
  clubOnlinePublication:
    'Anggota Club House ini dapat bergabung. Game, jumlah pemain, dan pengaturan chat muncul di klub. Anda dapat berhenti mencari kapan saja.',
  clubOnlineConduct:
    'Nama pertemuan, nama tampilan, dan pesan tidak boleh memuat pelecehan, ancaman, konten kebencian atau seksual, atau informasi pribadi. Anda dapat melaporkan, memblokir, atau keluar. Saat chat diaktifkan, Anda dapat menyembunyikan pesan masuk.',
  clubOnlineTitle: 'Club House',
  clubOnlineLead: 'Bandingkan rekor, main bersama, dan bersaing di Klub Anda.',
  clubOnlineBeta: 'Main online · Beta',
  clubOnlineRecords: 'Rekor',
  clubOnlinePlay: 'Bertanding',
  clubOnlineRankings: 'Peringkat pertandingan',
  clubOnlineBalance: 'Sisa pertandingan',
  clubOnlineCount: '{n} pertandingan',
  clubOnlineShared: 'Satu saldo untuk semua Klub',
  clubOnlineDaily:
    'Saat hari berganti, saldo di bawah {n} diisi hingga {n}. Pertandingan tambahan tetap tersimpan.',
  clubOnlineAdd: 'Tonton iklan untuk menambah 5 pertandingan',
  clubOnlineAdSupport:
    'Main online memerlukan biaya server, jadi tersedia pertandingan gratis dan iklan opsional untuk menambah pertandingan.',
  clubOnlineAdBusy: 'Menyiapkan iklan…',
  clubOnlineAdUnavailable: 'Iklan belum tersedia. Coba lagi nanti.',
  clubOnlineAdCancelled: 'Iklan ditutup. Tidak ada pertandingan yang ditambahkan.',
  clubOnlineAdPending:
    'Mengonfirmasi hadiah. Anda bisa kembali nanti; hadiah akan diperiksa saat Club House dibuka.',
  clubOnlineAdGranted: '5 pertandingan ditambahkan.',
  clubOnlineReload: 'Muat ulang',
  clubOnlineError: 'Tidak dapat terhubung. Sisa pertandingan Anda tetap tersimpan. Coba lagi.',
  clubOnlineStorageError:
    'Kunci online tidak dapat disimpan di perangkat ini. Periksa ruang penyimpanan lalu coba lagi.',
  clubOnlineIdentityError:
    'Keanggotaan ini terhubung ke kunci online lain. Gunakan perangkat semula.',
  clubOnlineNoCredits:
    'Tidak ada sisa pertandingan. Tonton iklan untuk menambah 5, atau kembali setelah pengisian harian berikutnya.',
  clubOnlineDisclosure:
    'Main online menggunakan kunci yang tersimpan di perangkat untuk mengelola sisa pertandingan milik Anda yang berlaku di semua Klub Anda. Nama panggilan dan rating Elo Anda terlihat oleh anggota Klub yang dipilih. Perangkat terhubung langsung, sehingga beberapa jaringan tidak dapat tersambung. Main offline dan dengan pemain terdekat tetap tanpa batas.',
  clubOnlineConsent: 'Aktifkan main online',
  clubOnlineFind: 'Cari lawan',
  clubOnlineRecruit: 'Cari pemain',
  clubOnlineAllGames: 'Semua game yang didukung',
  clubOnlineGame: 'Game',
  clubOnlineMembersOnly:
    'Main dengan anggota Klub ini. Maksimal 3 ruang yang tersedia ditampilkan.',
  clubOnlineEmpty: 'Belum ada ruang yang tersedia di Klub ini.',
  clubOnlinePublic: 'Cari di PixAppsClub',
  clubOnlineJoin: 'Gabung · {game}',
  clubOnlineRoom: '{humans}/{capacity} pemain',
  clubOnlineRating: 'Rating Anda di Klub ini: {rating}',
  clubOnlineUnrated:
    'Dalam versi beta ini, pertandingan dengan CPU, Blackjack, dan Spades tidak memengaruhi rating pertandingan.',
  clubOnlineRankHelp:
    'Rating Elo Anda terpisah untuk setiap Klub dan berlaku untuk semua game di dalam Klub tersebut. Hanya pertandingan yang semua pemainnya manusia dan hasil yang dilaporkan setiap peserta saling cocok yang dihitung.',
  clubOnlineNoRankings: 'Belum ada pertandingan yang dihitung untuk rating.',
  clubOnlineSwitch: 'Ganti Klub',
  clubOnlineJoinDisclosure:
    'Nama panggilan dan aktivitas Klub Anda terlihat oleh anggota. Main online memakai sisa pertandingan milik Anda yang berlaku di semua Klub Anda. Anda dapat memilih menonton iklan untuk menambah pertandingan.',
  clubOnlineShareRecords:
    'Kirim otomatis hasil permainan pemain tunggal yang telah selesai ke Klub ini',
  clubOnlineDeletionTitle: 'Penghapusan data online',
  clubOnlineDeletionHelp:
    'Akhiri perekrutan pemain atau pertandingan terlebih dahulu. Kode ini memungkinkan dukungan menghapus jumlah sisa pertandingan online, rating Elo, dan data catatan pertandingan online Anda di semua Klub Anda. Keanggotaan Klub, hasil solo yang telah dibagikan, dan data di perangkat lain tetap ada. Membuat kode tidak menghapus apa pun. Kode kedaluwarsa dalam 24 jam; kode baru membatalkan kode lama. Kirim hanya kode ke {email}, jangan pernah mengirim kunci rahasia atau cadangan. Setelah penghapusan, main online dimulai dengan akun baru; sisa pertandingan dan rating lama tidak dapat dipulihkan.',
  clubOnlineDeletionCreate: 'Buat kode permintaan penghapusan',
  clubOnlineDeletionExpiry: 'Kode kedaluwarsa: {time}',
  clubOnlineDeletionCopy: 'Salin kode',
  clubOnlineDeletionCopied: 'Kode disalin',
  clubMatchPaused:
    'Klub ini sedang tidak menerima pertandingan baru. Peringkat pertandingan dan rekor Klub ini tetap ada.',
};
const vi: OnlineMessages = {
  clubOnlinePurchasePending: 'Chưa thể xác nhận quyền lợi mua hàng của bạn. Vui lòng thử lại sau.',
  clubOnlineSeats: '{count} vị trí người chơi',
  clubOnlineUseChat: 'Dùng trò chuyện',
  clubOnlineChatHint:
    'Cài đặt này áp dụng cho mọi người trong nhóm và không thể đổi sau khi bắt đầu.',
  clubOnlineStart: 'Bắt đầu tạo phòng',
  clubOnlineBoard: 'Chọn bàn',
  clubOnlineConnectionDisclosure:
    'Cloudflare hỗ trợ tìm người chơi, tham gia và kết nối lại. Dữ liệu trò chơi và chat được gửi trực tiếp giữa người chơi. Địa chỉ IP công khai của bạn được chia sẻ với người chơi đã kết nối và Cloudflare, nhưng không hiển thị trong ứng dụng.',
  clubOnlineConnectionBeta:
    'Tính năng beta: một số mạng có thể không kết nối hoặc kết nối lại được. Hãy giữ ứng dụng mở khi chơi.',
  clubOnlinePublication:
    'Thành viên Club House này có thể tham gia. Trò chơi, số người và cài đặt chat hiển thị trong câu lạc bộ. Bạn có thể ngừng tuyển người bất cứ lúc nào.',
  clubOnlineConduct:
    'Tên buổi gặp, tên hiển thị và tin nhắn không được chứa nội dung quấy rối, đe dọa, thù ghét, tình dục hoặc thông tin cá nhân. Bạn có thể báo cáo, chặn hoặc rời đi. Khi bật trò chuyện, bạn có thể ẩn tin nhắn đến.',
  clubOnlineTitle: 'Club House',
  clubOnlineLead: 'So sánh kỷ lục, chơi cùng nhau và tranh tài trong Câu lạc bộ.',
  clubOnlineBeta: 'Chơi trực tuyến · Beta',
  clubOnlineRecords: 'Kỷ lục',
  clubOnlinePlay: 'Đối kháng',
  clubOnlineRankings: 'Xếp hạng đối kháng',
  clubOnlineBalance: 'Lượt đấu còn lại',
  clubOnlineCount: '{n} lượt đấu',
  clubOnlineShared: 'Dùng chung cho mọi Câu lạc bộ',
  clubOnlineDaily:
    'Sang ngày mới, nếu còn dưới {n} lượt thì số lượt được nâng lên {n}. Lượt bổ sung được giữ lại sang ngày sau.',
  clubOnlineAdd: 'Xem quảng cáo để thêm 5 lượt đấu',
  clubOnlineAdSupport:
    'Chơi trực tuyến có chi phí máy chủ, nên có lượt đấu miễn phí và lựa chọn xem quảng cáo để thêm lượt.',
  clubOnlineAdBusy: 'Đang chuẩn bị quảng cáo…',
  clubOnlineAdUnavailable: 'Hiện chưa có quảng cáo. Vui lòng thử lại sau.',
  clubOnlineAdCancelled: 'Đã đóng quảng cáo. Chưa thêm lượt đấu nào.',
  clubOnlineAdPending:
    'Đang xác nhận phần thưởng. Bạn có thể quay lại sau; hệ thống sẽ kiểm tra khi mở Club House.',
  clubOnlineAdGranted: 'Đã thêm 5 lượt đấu.',
  clubOnlineReload: 'Làm mới',
  clubOnlineError: 'Không thể kết nối. Số lượt còn lại vẫn được giữ nguyên. Vui lòng thử lại.',
  clubOnlineStorageError:
    'Không thể lưu khóa trực tuyến trên thiết bị này. Kiểm tra dung lượng trống rồi thử lại.',
  clubOnlineIdentityError:
    'Tư cách thành viên này đã gắn với một khóa trực tuyến khác. Hãy dùng thiết bị ban đầu.',
  clubOnlineNoCredits:
    'Đã hết lượt đấu. Xem quảng cáo để thêm 5 lượt hoặc quay lại sau lần bổ sung hằng ngày tiếp theo.',
  clubOnlineDisclosure:
    'Chế độ trực tuyến dùng khóa lưu trên thiết bị để quản lý số lượt đấu còn lại của riêng bạn, dùng chung cho tất cả Câu lạc bộ của bạn. Thành viên Câu lạc bộ đã chọn có thể thấy biệt danh và điểm Elo của bạn. Các thiết bị kết nối trực tiếp nên một số mạng có thể không kết nối được. Chơi ngoại tuyến và với người ở gần vẫn không giới hạn.',
  clubOnlineConsent: 'Bật chơi trực tuyến',
  clubOnlineFind: 'Tìm đối thủ',
  clubOnlineRecruit: 'Tìm người chơi',
  clubOnlineAllGames: 'Tất cả trò chơi hỗ trợ',
  clubOnlineGame: 'Trò chơi',
  clubOnlineMembersOnly:
    'Chơi với thành viên Câu lạc bộ này. Hiển thị tối đa 3 phòng có thể tham gia.',
  clubOnlineEmpty: 'Hiện chưa có phòng nào để tham gia trong Câu lạc bộ này.',
  clubOnlinePublic: 'Tìm trong PixAppsClub',
  clubOnlineJoin: 'Tham gia · {game}',
  clubOnlineRoom: '{humans}/{capacity} người chơi',
  clubOnlineRating: 'Điểm xếp hạng trong Câu lạc bộ này: {rating}',
  clubOnlineUnrated:
    'Trong bản beta này, các trận có CPU, Blackjack và Spades không ảnh hưởng đến điểm xếp hạng.',
  clubOnlineRankHelp:
    'Điểm Elo của bạn được tính riêng cho từng Câu lạc bộ và dùng chung cho các trò chơi trong cùng Câu lạc bộ đó. Chỉ tính những trận mà tất cả người chơi đều là con người và kết quả do từng người tham gia báo cáo đều khớp nhau.',
  clubOnlineNoRankings: 'Chưa có trận đấu nào được tính xếp hạng.',
  clubOnlineSwitch: 'Đổi Câu lạc bộ',
  clubOnlineJoinDisclosure:
    'Thành viên có thể thấy biệt danh và hoạt động trong Câu lạc bộ của bạn. Chế độ trực tuyến sử dụng số lượt đấu còn lại của riêng bạn, dùng chung cho tất cả Câu lạc bộ của bạn. Bạn có thể chọn xem quảng cáo để thêm lượt.',
  clubOnlineShareRecords:
    'Tự động gửi kết quả của các ván chơi một người đã hoàn thành đến Câu lạc bộ này',
  clubOnlineDeletionTitle: 'Xóa dữ liệu trực tuyến',
  clubOnlineDeletionHelp:
    'Hãy kết thúc việc tìm người tham gia hoặc trận đấu trước. Mã này cho phép bộ phận hỗ trợ xóa số lượt đấu trực tuyến còn lại, điểm Elo và dữ liệu sổ ghi các trận đấu trực tuyến của bạn trong tất cả Câu lạc bộ của bạn. Tư cách thành viên, kết quả chơi một mình đã chia sẻ và dữ liệu trên thiết bị khác vẫn được giữ lại. Tạo mã không xóa dữ liệu. Mã hết hạn sau 24 giờ; mã mới làm mã cũ mất hiệu lực. Chỉ gửi mã tới {email}, không gửi khóa bí mật hay bản sao lưu. Sau khi xóa, chơi trực tuyến sẽ bắt đầu với tài khoản mới; số lượt còn lại và điểm cũ không thể khôi phục.',
  clubOnlineDeletionCreate: 'Tạo mã yêu cầu xóa dữ liệu',
  clubOnlineDeletionExpiry: 'Mã hết hạn: {time}',
  clubOnlineDeletionCopy: 'Sao chép mã',
  clubOnlineDeletionCopied: 'Đã sao chép mã',
  clubMatchPaused:
    'Câu lạc bộ này hiện không nhận trận đấu mới. Xếp hạng đối kháng và kỷ lục vẫn được giữ lại.',
};
const ko: OnlineMessages = {
  clubOnlinePurchasePending: '구매 혜택을 확인하지 못했습니다. 나중에 다시 시도해 주세요.',
  clubOnlineSeats: '플레이어 자리 {count}개',
  clubOnlineUseChat: '채팅 사용',
  clubOnlineChatHint: '이 설정은 모임의 모든 사람에게 적용되며 시작 후에는 변경할 수 없습니다.',
  clubOnlineStart: '모집 시작',
  clubOnlineBoard: '보드 선택',
  clubOnlineConnectionDisclosure:
    '모집, 참가, 재연결에는 Cloudflare 서비스를 사용합니다. 게임과 채팅 데이터는 플레이어 간에 직접 전송됩니다. 공개 IP 주소는 연결된 플레이어와 Cloudflare에 전달되지만 앱 화면에는 표시되지 않습니다.',
  clubOnlineConnectionBeta:
    '베타 기능입니다. 네트워크에 따라 연결하거나 재연결하지 못할 수 있습니다. 게임 중에는 앱을 열어 두세요.',
  clubOnlinePublication:
    '이 Club House의 회원이 참가할 수 있습니다. 게임, 참가 인원과 채팅 설정이 클럽에 표시됩니다. 모집은 언제든 중지할 수 있습니다.',
  clubOnlineConduct:
    '모임 이름, 표시 이름과 메시지에 괴롭힘, 위협, 혐오 표현, 성적인 내용 또는 개인정보를 포함하지 마세요. 신고하거나 차단하거나 모임을 나갈 수 있습니다. 채팅이 활성화되어 있으면 받은 메시지를 숨길 수 있습니다.',
  clubOnlineTitle: 'Club House',
  clubOnlineLead: '기록을 비교하고, 함께 대전하며 클럽에서 경쟁하세요.',
  clubOnlineBeta: '인터넷 대전 · 베타',
  clubOnlineRecords: '기록',
  clubOnlinePlay: '대전',
  clubOnlineRankings: '대전 순위',
  clubOnlineBalance: '남은 대전 횟수',
  clubOnlineCount: '{n}회',
  clubOnlineShared: '모든 클럽에서 공통 사용',
  clubOnlineDaily:
    '날짜가 바뀌면 남은 횟수가 {n}회 미만일 때 {n}회로 채워집니다. 추가한 횟수는 다음 날에도 유지됩니다.',
  clubOnlineAdd: '광고를 보고 5회 추가',
  clubOnlineAdSupport:
    '인터넷 대전에는 서버 운영비가 들어 무료 횟수와 선택적 광고 시청을 통한 추가 횟수를 제공합니다.',
  clubOnlineAdBusy: '광고 준비 중…',
  clubOnlineAdUnavailable: '지금은 광고를 표시할 수 없습니다. 잠시 후 다시 시도해 주세요.',
  clubOnlineAdCancelled: '광고를 닫았습니다. 횟수가 추가되지 않았습니다.',
  clubOnlineAdPending:
    '보상을 확인하고 있습니다. 나중에 돌아와도 Club House를 열 때 다시 확인합니다.',
  clubOnlineAdGranted: '5회 추가되었습니다.',
  clubOnlineReload: '새로고침',
  clubOnlineError: '연결하지 못했습니다. 남은 횟수는 유지됩니다. 다시 시도해 주세요.',
  clubOnlineStorageError:
    '이 기기에 온라인 키를 저장하지 못했습니다. 저장 공간을 확인하고 다시 시도해 주세요.',
  clubOnlineIdentityError:
    '이 회원 정보는 다른 온라인 키에 연결되어 있습니다. 원래 기기를 이용해 주세요.',
  clubOnlineNoCredits:
    '남은 대전 횟수가 없습니다. 광고를 보고 5회를 추가하거나 다음 날 충전 후 다시 이용해 주세요.',
  clubOnlineDisclosure:
    '온라인 대전은 기기에 저장한 키로 자신의 모든 클럽에서 공통으로 사용하는 남은 대전 횟수를 관리합니다. 닉네임과 Elo 레이팅은 선택한 클럽의 회원에게 공개됩니다. 기기끼리 직접 연결하므로 일부 네트워크에서는 연결할 수 없습니다. 오프라인 및 근처 플레이어와의 대전은 계속 무제한으로 이용할 수 있습니다.',
  clubOnlineConsent: '인터넷 대전 이용하기',
  clubOnlineFind: '대전 상대 찾기',
  clubOnlineRecruit: '플레이어 모집',
  clubOnlineAllGames: '지원하는 모든 게임',
  clubOnlineGame: '게임',
  clubOnlineMembersOnly: '이 클럽의 회원과 대전합니다. 참가 가능한 방을 최대 3개 표시합니다.',
  clubOnlineEmpty: '이 클럽에는 현재 참가 가능한 방이 없습니다.',
  clubOnlinePublic: 'PixAppsClub에서 찾기',
  clubOnlineJoin: '{game} 참가',
  clubOnlineRoom: '{humans}/{capacity}명',
  clubOnlineRating: '이 클럽의 내 레이팅: {rating}',
  clubOnlineUnrated:
    '이 베타에서는 CPU가 포함된 대전, 블랙잭, 스페이드는 대전 레이팅에 반영되지 않습니다.',
  clubOnlineRankHelp:
    'Elo 레이팅은 클럽마다 별도이며 같은 클럽의 모든 게임에서 공유합니다. 모든 플레이어가 사람이고 모든 참가자가 보고한 결과가 서로 일치하는 대전만 반영합니다.',
  clubOnlineNoRankings: '아직 레이팅 대상 대전이 없습니다.',
  clubOnlineSwitch: '클럽 전환',
  clubOnlineJoinDisclosure:
    '닉네임과 클럽 활동은 회원에게 공개됩니다. 인터넷 대전에서는 자신의 모든 클럽에서 공통으로 사용하는 남은 대전 횟수를 쓰며, 원할 때 광고를 보고 횟수를 추가할 수 있습니다.',
  clubOnlineShareRecords: '혼자 플레이한 게임의 종료 결과를 이 클럽에 자동으로 보내기',
  clubOnlineDeletionTitle: '온라인 데이터 삭제',
  clubOnlineDeletionHelp:
    '모집이나 대전을 먼저 끝내 주세요. 이 코드로 지원팀이 사용자 본인의 온라인 대전 잔여 횟수, 모든 클럽의 본인 Elo 레이팅 및 본인이 참여한 대전의 장부 데이터를 삭제할 수 있습니다. 클럽 가입 상태, 공유한 솔로 기록, 다른 기기의 데이터는 남습니다. 코드를 만드는 것만으로는 삭제되지 않습니다. 24시간 후 만료되며 새 코드를 만들면 이전 코드는 무효가 됩니다. {email}로 코드만 보내고 비밀 키나 백업은 보내지 마세요. 삭제 후 온라인 플레이는 새 계정으로 시작하며 이전 잔여 횟수와 레이팅은 복원할 수 없습니다.',
  clubOnlineDeletionCreate: '삭제 요청 코드 만들기',
  clubOnlineDeletionExpiry: '코드 만료: {time}',
  clubOnlineDeletionCopy: '코드 복사',
  clubOnlineDeletionCopied: '코드를 복사했습니다',
  clubMatchPaused: '이 클럽은 지금 새 대전을 받지 않습니다. 대전 순위와 기록은 남아 있습니다.',
};
const zhHans: OnlineMessages = {
  clubOnlinePurchasePending: '无法确认你的购买权益。请稍后重试。',
  clubOnlineSeats: '{count}个玩家席位',
  clubOnlineUseChat: '使用聊天',
  clubOnlineChatHint: '此设置对本次聚会的所有人都生效，开始后无法更改。',
  clubOnlineStart: '开始招募',
  clubOnlineBoard: '选择棋盘',
  clubOnlineConnectionDisclosure:
    '招募、加入和重新连接使用Cloudflare服务。游戏和聊天内容在玩家之间直接传送。您的公网IP地址会提供给已连接的玩家和Cloudflare，但不会显示在应用界面上。',
  clubOnlineConnectionBeta: '测试功能：某些网络可能无法连接或重新连接。对战时请保持应用打开。',
  clubOnlinePublication:
    '此 Club House 的成员可以加入。游戏、玩家人数和聊天设置会显示在俱乐部内。你可以随时停止招募。',
  clubOnlineConduct:
    '聚会名称、显示名称和消息不得包含骚扰、威胁、仇恨或性相关内容，也不得包含个人信息。你可以举报、屏蔽或退出。启用聊天时，你可以隐藏收到的消息。',
  clubOnlineTitle: 'Club House',
  clubOnlineLead: '比拼纪录、一起对战、争夺俱乐部排名。',
  clubOnlineBeta: '在线对战 · 测试版',
  clubOnlineRecords: '纪录',
  clubOnlinePlay: '对战',
  clubOnlineRankings: '对战排名',
  clubOnlineBalance: '剩余对战次数',
  clubOnlineCount: '{n}次',
  clubOnlineShared: '所有俱乐部共用',
  clubOnlineDaily: '日期变更时，剩余不足{n}次则补至{n}次。额外次数不会因日期变更而减少。',
  clubOnlineAdd: '观看广告，增加5次',
  clubOnlineAdSupport:
    '在线对战需要服务器运营费用，因此提供免费次数，并可自行选择观看广告来增加次数。',
  clubOnlineAdBusy: '正在准备广告…',
  clubOnlineAdUnavailable: '暂时无法显示广告，请稍后重试。',
  clubOnlineAdCancelled: '广告已关闭，未增加次数。',
  clubOnlineAdPending: '正在确认奖励。您可以稍后返回，打开Club House时会再次检查。',
  clubOnlineAdGranted: '已增加5次。',
  clubOnlineReload: '刷新',
  clubOnlineError: '无法连接。剩余次数已保留，请重试。',
  clubOnlineStorageError: '无法在此设备保存在线密钥，请检查可用存储空间后重试。',
  clubOnlineIdentityError: '此会员身份已绑定其他在线密钥，请使用原设备。',
  clubOnlineNoCredits: '没有剩余对战次数。可观看广告增加5次，或在次日补充后返回。',
  clubOnlineDisclosure:
    '在线对战使用保存在设备上的密钥，管理您本人在所有俱乐部通用的剩余对战次数。所选俱乐部的会员可以看到您的昵称和Elo等级分。设备之间直接连接，因此某些网络可能无法连接。离线游戏和附近对战仍可无限畅玩。',
  clubOnlineConsent: '启用在线对战',
  clubOnlineFind: '寻找对手',
  clubOnlineRecruit: '招募玩家',
  clubOnlineAllGames: '所有支持的游戏',
  clubOnlineGame: '游戏',
  clubOnlineMembersOnly: '与本俱乐部会员对战，最多显示3个可加入的房间。',
  clubOnlineEmpty: '本俱乐部目前没有可加入的房间。',
  clubOnlinePublic: '在PixAppsClub寻找',
  clubOnlineJoin: '加入{game}',
  clubOnlineRoom: '{humans}/{capacity}人',
  clubOnlineRating: '您在本俱乐部的等级分：{rating}',
  clubOnlineUnrated: '本测试版中，含CPU的对战、二十一点和黑桃不影响对战等级分。',
  clubOnlineRankHelp:
    '您的Elo等级分按俱乐部分别计算，同一俱乐部内的游戏共用。仅计入所有玩家均为真人，且每位参与者报告的结果都一致的对战。',
  clubOnlineNoRankings: '还没有计入等级分的对战。',
  clubOnlineSwitch: '切换俱乐部',
  clubOnlineJoinDisclosure:
    '会员可以看到您的昵称和俱乐部活动。在线对战使用您本人在所有俱乐部通用的剩余对战次数，您可自行选择观看广告来增加次数。',
  clubOnlineShareRecords: '自动向此俱乐部发送已完成的单人游戏的结果',
  clubOnlineDeletionTitle: '删除在线数据',
  clubOnlineDeletionHelp:
    '请先结束招募或对战。此代码可让客服删除您本人在所有俱乐部的剩余在线对战次数、Elo等级分和对战台账数据。俱乐部会员身份、已分享的单人游戏记录及其他设备上的数据会保留。仅创建代码不会删除数据。代码在24小时后失效，创建新代码会使旧代码失效。请仅将代码发送至{email}，不要发送秘密密钥或备份。删除后再次在线游玩会使用新账户，之前的剩余次数和等级分无法恢复。',
  clubOnlineDeletionCreate: '创建删除请求代码',
  clubOnlineDeletionExpiry: '代码有效期至：{time}',
  clubOnlineDeletionCopy: '复制代码',
  clubOnlineDeletionCopied: '已复制代码',
  clubMatchPaused: '此俱乐部目前不接受新的对战。其对战排名和纪录会保留。',
};
const zhHant: OnlineMessages = {
  clubOnlinePurchasePending: '無法確認你的購買權益。請稍後再試。',
  clubOnlineSeats: '{count}個玩家席位',
  clubOnlineUseChat: '使用聊天',
  clubOnlineChatHint: '此設定對本次聚會的所有人都生效，開始後無法變更。',
  clubOnlineStart: '開始招募',
  clubOnlineBoard: '選擇棋盤',
  clubOnlineConnectionDisclosure:
    '招募、加入和重新連線使用Cloudflare服務。遊戲和聊天內容在玩家之間直接傳送。您的公用IP位址會提供給已連線的玩家和Cloudflare，但不會顯示在應用程式畫面上。',
  clubOnlineConnectionBeta: '測試功能：部分網路可能無法連線或重新連線。對戰時請保持應用程式開啟。',
  clubOnlinePublication:
    '此 Club House 的成員可以加入。遊戲、玩家人數和聊天設定會顯示在俱樂部內。你可以隨時停止招募。',
  clubOnlineConduct:
    '聚會名稱、顯示名稱和訊息不得包含騷擾、威脅、仇恨或性相關內容，也不得包含個人資訊。你可以檢舉、封鎖或離開。啟用聊天時，你可以隱藏收到的訊息。',
  clubOnlineTitle: 'Club House',
  clubOnlineLead: '比拚紀錄、一起對戰、爭取俱樂部排名。',
  clubOnlineBeta: '線上對戰 · 測試版',
  clubOnlineRecords: '紀錄',
  clubOnlinePlay: '對戰',
  clubOnlineRankings: '對戰排名',
  clubOnlineBalance: '剩餘對戰次數',
  clubOnlineCount: '{n}次',
  clubOnlineShared: '所有俱樂部共用',
  clubOnlineDaily: '日期變更時，剩餘不足{n}次則補至{n}次。額外次數不會因日期變更而減少。',
  clubOnlineAdd: '觀看廣告，增加5次',
  clubOnlineAdSupport:
    '線上對戰需要伺服器營運費用，因此提供免費次數，也可自行選擇觀看廣告來增加次數。',
  clubOnlineAdBusy: '正在準備廣告…',
  clubOnlineAdUnavailable: '暫時無法顯示廣告，請稍後再試。',
  clubOnlineAdCancelled: '廣告已關閉，未增加次數。',
  clubOnlineAdPending: '正在確認獎勵。您可以稍後返回，開啟Club House時會再次檢查。',
  clubOnlineAdGranted: '已增加5次。',
  clubOnlineReload: '重新整理',
  clubOnlineError: '無法連線。剩餘次數已保留，請再試一次。',
  clubOnlineStorageError: '無法在此裝置儲存線上金鑰，請檢查可用儲存空間後再試。',
  clubOnlineIdentityError: '此會員身分已連結其他線上金鑰，請使用原裝置。',
  clubOnlineNoCredits: '沒有剩餘對戰次數。可觀看廣告增加5次，或在隔日補充後返回。',
  clubOnlineDisclosure:
    '線上對戰使用儲存在裝置上的金鑰，管理您本人在所有俱樂部通用的剩餘對戰次數。所選俱樂部的會員可以看到您的暱稱和Elo評分。裝置之間直接連線，因此某些網路可能無法連線。離線遊戲和附近對戰仍可無限暢玩。',
  clubOnlineConsent: '啟用線上對戰',
  clubOnlineFind: '尋找對手',
  clubOnlineRecruit: '招募玩家',
  clubOnlineAllGames: '所有支援的遊戲',
  clubOnlineGame: '遊戲',
  clubOnlineMembersOnly: '與本俱樂部會員對戰，最多顯示3個可加入的房間。',
  clubOnlineEmpty: '本俱樂部目前沒有可加入的房間。',
  clubOnlinePublic: '在PixAppsClub尋找',
  clubOnlineJoin: '加入{game}',
  clubOnlineRoom: '{humans}/{capacity}人',
  clubOnlineRating: '您在本俱樂部的評分：{rating}',
  clubOnlineUnrated: '本測試版中，含CPU的對戰、二十一點和黑桃不影響對戰評分。',
  clubOnlineRankHelp:
    '您的Elo評分按俱樂部分別計算，同一俱樂部內的遊戲共用。僅計入所有玩家均為真人，且每位參與者回報的結果都一致的對戰。',
  clubOnlineNoRankings: '還沒有計入評分的對戰。',
  clubOnlineSwitch: '切換俱樂部',
  clubOnlineJoinDisclosure:
    '會員可以看到您的暱稱和俱樂部活動。線上對戰使用您本人在所有俱樂部通用的剩餘對戰次數，您可自行選擇觀看廣告來增加次數。',
  clubOnlineShareRecords: '自動向此俱樂部傳送已完成的單人遊戲的結果',
  clubOnlineDeletionTitle: '刪除線上資料',
  clubOnlineDeletionHelp:
    '請先結束招募或對戰。此代碼可讓客服刪除您本人在所有俱樂部的剩餘線上對戰次數、Elo評分和對戰台帳資料。俱樂部會員身分、已分享的單人遊戲紀錄及其他裝置上的資料會保留。僅建立代碼不會刪除資料。代碼在24小時後失效，建立新代碼會使舊代碼失效。請僅將代碼傳送至{email}，不要傳送秘密金鑰或備份。刪除後再次線上遊玩會使用新帳號，之前的剩餘次數和評分無法還原。',
  clubOnlineDeletionCreate: '建立刪除請求代碼',
  clubOnlineDeletionExpiry: '代碼有效期限：{time}',
  clubOnlineDeletionCopy: '複製代碼',
  clubOnlineDeletionCopied: '已複製代碼',
  clubMatchPaused: '這個俱樂部目前不接受新的對戰。俱樂部的對戰排名和紀錄會保留。',
};
const es: OnlineMessages = {
  clubOnlinePurchasePending:
    'No se pudo confirmar el beneficio de tu compra. Inténtalo de nuevo más tarde.',
  clubOnlineSeats: '{count} puestos de jugadores',
  clubOnlineUseChat: 'Usar chat',
  clubOnlineChatHint:
    'Esta opción se aplica a todas las personas de la sala y no se puede cambiar después de empezar.',
  clubOnlineStart: 'Crear partida',
  clubOnlineBoard: 'Elige un tablero',
  clubOnlineConnectionDisclosure:
    'Cloudflare ayuda a buscar jugadores, unirse y reconectar. Los datos del juego y del chat van directamente entre jugadores. Tu dirección IP pública se comparte con los jugadores conectados y Cloudflare, pero no se muestra en la app.',
  clubOnlineConnectionBeta:
    'Beta: algunas redes no permiten conectar o reconectar. Mantén la aplicación abierta mientras juegas.',
  clubOnlinePublication:
    'Pueden unirse los miembros de este Club House. El juego, número de jugadores y ajuste de chat aparecen en el club. Puedes dejar de buscar en cualquier momento.',
  clubOnlineConduct:
    'Los nombres de sala, nombres visibles y mensajes no deben contener acoso, amenazas, odio, contenido sexual ni información personal. Puedes reportar, bloquear o salir. Si el chat está activado, puedes ocultar los mensajes recibidos.',
  clubOnlineTitle: 'Club House',
  clubOnlineLead: 'Compara récords, juega en compañía y compite en tu Club.',
  clubOnlineBeta: 'Juego en línea · Beta',
  clubOnlineRecords: 'Récords',
  clubOnlinePlay: 'Jugar',
  clubOnlineRankings: 'Clasificación de partidas',
  clubOnlineBalance: 'Partidas restantes',
  clubOnlineCount: '{n} partidas',
  clubOnlineShared: 'Un saldo para todos los Clubs',
  clubOnlineDaily:
    'Al cambiar de día, el saldo sube a {n} si está por debajo de {n}. Las partidas adicionales se conservan.',
  clubOnlineAdd: 'Ver un anuncio para añadir 5 partidas',
  clubOnlineAdSupport:
    'El juego en línea tiene costos de servidor, por lo que incluye partidas gratuitas y anuncios opcionales para añadir partidas.',
  clubOnlineAdBusy: 'Preparando el anuncio…',
  clubOnlineAdUnavailable: 'No hay un anuncio disponible ahora. Inténtalo más tarde.',
  clubOnlineAdCancelled: 'Se cerró el anuncio. No se añadieron partidas.',
  clubOnlineAdPending:
    'Confirmando la recompensa. Puedes volver más tarde; se comprobará al abrir Club House.',
  clubOnlineAdGranted: 'Se añadieron 5 partidas.',
  clubOnlineReload: 'Actualizar',
  clubOnlineError: 'No se pudo conectar. Tus partidas restantes se conservan. Inténtalo de nuevo.',
  clubOnlineStorageError:
    'No se pudo guardar la clave en línea en este dispositivo. Revisa el espacio disponible e inténtalo de nuevo.',
  clubOnlineIdentityError:
    'Esta membresía está vinculada a otra clave en línea. Usa el dispositivo original.',
  clubOnlineNoCredits:
    'No quedan partidas. Mira un anuncio para añadir 5 o vuelve tras la próxima recarga diaria.',
  clubOnlineDisclosure:
    'El juego en línea usa una clave guardada en el dispositivo para gestionar tu saldo de partidas restantes, que puedes usar en todos tus Clubs. Los miembros del Club elegido pueden ver tu apodo y tu puntuación Elo. Los dispositivos se conectan directamente, por lo que algunas redes no permiten la conexión. El juego sin conexión y con jugadores cercanos sigue siendo ilimitado.',
  clubOnlineConsent: 'Activar el juego en línea',
  clubOnlineFind: 'Buscar rival',
  clubOnlineRecruit: 'Buscar jugadores',
  clubOnlineAllGames: 'Todos los juegos compatibles',
  clubOnlineGame: 'Juego',
  clubOnlineMembersOnly: 'Juega con miembros de este Club. Se muestran hasta 3 salas disponibles.',
  clubOnlineEmpty: 'Ahora no hay salas disponibles en este Club.',
  clubOnlinePublic: 'Buscar en PixAppsClub',
  clubOnlineJoin: 'Unirse · {game}',
  clubOnlineRoom: '{humans}/{capacity} jugadores',
  clubOnlineRating: 'Tu puntuación en este Club: {rating}',
  clubOnlineUnrated:
    'En esta beta, las partidas con CPU, Blackjack y Spades no afectan a la puntuación de enfrentamientos.',
  clubOnlineRankHelp:
    'Tu puntuación Elo es independiente para cada Club y se comparte entre los juegos de ese mismo Club. Solo cuentan las partidas en las que todos los jugadores son humanos y los resultados comunicados por cada participante coinciden.',
  clubOnlineNoRankings: 'Aún no hay partidas que cuenten para la puntuación.',
  clubOnlineSwitch: 'Cambiar de Club',
  clubOnlineJoinDisclosure:
    'Los miembros pueden ver tu apodo y tu actividad en el Club. El juego en línea utiliza tu saldo de partidas restantes, que puedes usar en todos tus Clubs. Puedes optar por ver un anuncio para añadir más partidas.',
  clubOnlineShareRecords:
    'Enviar automáticamente a este Club los resultados de las partidas en solitario terminadas',
  clubOnlineDeletionTitle: 'Eliminación de datos en línea',
  clubOnlineDeletionHelp:
    'Finaliza primero cualquier búsqueda de jugadores o partida. Este código permite a soporte eliminar tu saldo de partidas en línea, tus puntuaciones Elo y tus datos del registro de partidas en todos tus Clubs. Se conservan tus membresías, los resultados en solitario compartidos y los datos de otros dispositivos. Crear el código no elimina nada. Caduca en 24 horas; uno nuevo invalida el anterior. Envía solo el código a {email}, nunca claves secretas ni copias de seguridad. Tras la eliminación, el juego en línea comienza con una cuenta nueva; el saldo y las puntuaciones anteriores no se pueden recuperar.',
  clubOnlineDeletionCreate: 'Crear un código de solicitud de eliminación',
  clubOnlineDeletionExpiry: 'El código caduca: {time}',
  clubOnlineDeletionCopy: 'Copiar código',
  clubOnlineDeletionCopied: 'Código copiado',
  clubMatchPaused:
    'Este Club no acepta partidas nuevas en este momento. Su clasificación de partidas y sus récords se conservan.',
};
const ptBr: OnlineMessages = {
  clubOnlinePurchasePending:
    'Não foi possível confirmar o benefício da sua compra. Tente novamente mais tarde.',
  clubOnlineSeats: '{count} lugares de jogadores',
  clubOnlineUseChat: 'Usar chat',
  clubOnlineChatHint:
    'Esta opção vale para todas as pessoas da sala e não pode ser alterada após o início.',
  clubOnlineStart: 'Criar partida',
  clubOnlineBoard: 'Escolha um tabuleiro',
  clubOnlineConnectionDisclosure:
    'A Cloudflare auxilia na busca de jogadores, na entrada e na reconexão. Os dados do jogo e do chat passam diretamente entre jogadores. Seu endereço IP público é compartilhado com os jogadores conectados e a Cloudflare, mas não é exibido no app.',
  clubOnlineConnectionBeta:
    'Beta: algumas redes podem não permitir a conexão ou reconexão. Mantenha o aplicativo aberto enquanto joga.',
  clubOnlinePublication:
    'Membros deste Club House podem entrar. O jogo, número de jogadores e configuração de chat aparecem no clube. Você pode parar de buscar a qualquer momento.',
  clubOnlineConduct:
    'Nomes de sala, nomes de exibição e mensagens não devem conter assédio, ameaças, ódio, conteúdo sexual ou informações pessoais. Você pode denunciar, bloquear ou sair. Quando o chat está ativado, você pode ocultar as mensagens recebidas.',
  clubOnlineTitle: 'Club House',
  clubOnlineLead: 'Compare recordes, jogue em companhia e dispute no seu Clube.',
  clubOnlineBeta: 'Jogo online · Beta',
  clubOnlineRecords: 'Recordes',
  clubOnlinePlay: 'Jogar',
  clubOnlineRankings: 'Ranking de partidas',
  clubOnlineBalance: 'Partidas restantes',
  clubOnlineCount: '{n} partidas',
  clubOnlineShared: 'Um saldo para todos os Clubes',
  clubOnlineDaily:
    'Ao mudar o dia, o saldo sobe para {n} se estiver abaixo de {n}. As partidas adicionais são mantidas.',
  clubOnlineAdd: 'Assistir a um anúncio para adicionar 5 partidas',
  clubOnlineAdSupport:
    'O jogo online tem custos de servidor, por isso inclui partidas gratuitas e anúncios opcionais para adicionar partidas.',
  clubOnlineAdBusy: 'Preparando anúncio…',
  clubOnlineAdUnavailable: 'Nenhum anúncio disponível agora. Tente novamente mais tarde.',
  clubOnlineAdCancelled: 'O anúncio foi fechado. Nenhuma partida foi adicionada.',
  clubOnlineAdPending:
    'Confirmando sua recompensa. Você pode voltar depois; ela será verificada ao abrir o Club House.',
  clubOnlineAdGranted: '5 partidas adicionadas.',
  clubOnlineReload: 'Atualizar',
  clubOnlineError:
    'Não foi possível conectar. Suas partidas restantes foram mantidas. Tente novamente.',
  clubOnlineStorageError:
    'Não foi possível salvar a chave online neste dispositivo. Verifique o espaço disponível e tente novamente.',
  clubOnlineIdentityError:
    'Esta associação está vinculada a outra chave online. Use o dispositivo original.',
  clubOnlineNoCredits:
    'Não há partidas restantes. Assista a um anúncio para adicionar 5 ou volte após a próxima reposição diária.',
  clubOnlineDisclosure:
    'O jogo online usa uma chave salva no dispositivo para gerenciar seu saldo de partidas restantes, que você pode usar em todos os seus Clubes. Os membros do Clube selecionado podem ver seu apelido e sua pontuação Elo. Os dispositivos se conectam diretamente, por isso algumas redes podem não permitir a conexão. O jogo offline e com jogadores próximos continua ilimitado.',
  clubOnlineConsent: 'Ativar jogo online',
  clubOnlineFind: 'Buscar adversário',
  clubOnlineRecruit: 'Buscar jogadores',
  clubOnlineAllGames: 'Todos os jogos compatíveis',
  clubOnlineGame: 'Jogo',
  clubOnlineMembersOnly: 'Jogue com membros deste Clube. Até 3 salas disponíveis são exibidas.',
  clubOnlineEmpty: 'Não há salas disponíveis neste Clube agora.',
  clubOnlinePublic: 'Buscar no PixAppsClub',
  clubOnlineJoin: 'Entrar · {game}',
  clubOnlineRoom: '{humans}/{capacity} jogadores',
  clubOnlineRating: 'Sua classificação neste Clube: {rating}',
  clubOnlineUnrated:
    'Nesta versão beta, partidas com CPU, Blackjack e Spades não afetam a classificação em partidas.',
  clubOnlineRankHelp:
    'Sua pontuação Elo é separada para cada Clube e compartilhada entre os jogos do mesmo Clube. Só contam as partidas em que todos os jogadores são humanos e os resultados informados por cada participante coincidem.',
  clubOnlineNoRankings: 'Ainda não há partidas válidas para a classificação.',
  clubOnlineSwitch: 'Trocar de Clube',
  clubOnlineJoinDisclosure:
    'Os membros podem ver seu apelido e sua atividade no Clube. O jogo online usa seu saldo de partidas restantes, que você pode usar em todos os seus Clubes. Você pode optar por assistir a um anúncio para adicionar mais partidas.',
  clubOnlineShareRecords:
    'Enviar automaticamente a este Clube os resultados dos jogos para um jogador concluídos',
  clubOnlineDeletionTitle: 'Exclusão de dados online',
  clubOnlineDeletionHelp:
    'Encerre primeiro qualquer busca por jogadores ou partida. Este código permite ao suporte excluir seu saldo de partidas online, suas pontuações Elo e seus dados do registro de partidas em todos os seus Clubes. Sua participação nos Clubes, os resultados solo compartilhados e os dados em outros dispositivos permanecem. Criar o código não exclui nada. Ele expira em 24 horas; um novo código invalida o anterior. Envie apenas o código para {email}, nunca chaves secretas nem backups. Após a exclusão, o jogo online começa com uma nova conta; o saldo e as pontuações anteriores não podem ser recuperados.',
  clubOnlineDeletionCreate: 'Criar código de solicitação de exclusão',
  clubOnlineDeletionExpiry: 'O código expira em: {time}',
  clubOnlineDeletionCopy: 'Copiar código',
  clubOnlineDeletionCopied: 'Código copiado',
  clubMatchPaused:
    'Este Clube não está aceitando novas partidas no momento. O ranking de partidas e os recordes dele são mantidos.',
};
const fr: OnlineMessages = {
  clubOnlinePurchasePending: 'Impossible de confirmer votre avantage d’achat. Réessayez plus tard.',
  clubOnlineSeats: '{count} places de joueurs',
  clubOnlineUseChat: 'Utiliser le chat',
  clubOnlineChatHint:
    'Ce réglage s’applique à toutes les personnes du groupe et ne peut plus être modifié après le début.',
  clubOnlineStart: 'Ouvrir une partie',
  clubOnlineBoard: 'Choisissez un plateau',
  clubOnlineConnectionDisclosure:
    'Cloudflare aide au recrutement, à la connexion et à la reconnexion. Les données du jeu et du chat passent directement entre les joueurs. Votre adresse IP publique est partagée avec les joueurs connectés et Cloudflare, mais n’est pas affichée dans l’application.',
  clubOnlineConnectionBeta:
    'Bêta : certains réseaux ne permettent pas la connexion ou la reconnexion. Gardez l’application ouverte pendant la partie.',
  clubOnlinePublication:
    'Les membres de ce Club House peuvent rejoindre. Le jeu, le nombre de joueurs et le réglage du chat apparaissent dans le club. Vous pouvez arrêter la recherche à tout moment.',
  clubOnlineConduct:
    'Les noms de salon, noms affichés et messages ne doivent contenir ni harcèlement, menaces, propos haineux, contenu sexuel ni informations personnelles. Vous pouvez signaler, bloquer ou quitter. Si la discussion est activée, vous pouvez masquer les messages reçus.',
  clubOnlineTitle: 'Club House',
  clubOnlineLead: 'Comparez vos records, jouez ensemble et rivalisez dans votre Club.',
  clubOnlineBeta: 'Jeu en ligne · Bêta',
  clubOnlineRecords: 'Records',
  clubOnlinePlay: 'Jouer',
  clubOnlineRankings: 'Classement des matchs',
  clubOnlineBalance: 'Parties restantes',
  clubOnlineCount: '{n} parties',
  clubOnlineShared: 'Un solde commun à tous les Clubs',
  clubOnlineDaily:
    'À chaque nouveau jour, le solde passe à {n} s’il est inférieur à {n}. Les parties supplémentaires sont conservées.',
  clubOnlineAdd: 'Voir une publicité pour ajouter 5 parties',
  clubOnlineAdSupport:
    'Le jeu en ligne a des frais de serveur : il propose donc des parties gratuites et des publicités facultatives pour en ajouter.',
  clubOnlineAdBusy: 'Préparation de la publicité…',
  clubOnlineAdUnavailable: 'Aucune publicité n’est disponible pour le moment. Réessayez plus tard.',
  clubOnlineAdCancelled: 'La publicité a été fermée. Aucune partie n’a été ajoutée.',
  clubOnlineAdPending:
    'Confirmation de la récompense en cours. Vous pouvez revenir plus tard ; elle sera vérifiée à l’ouverture de Club House.',
  clubOnlineAdGranted: '5 parties ajoutées.',
  clubOnlineReload: 'Actualiser',
  clubOnlineError: 'Connexion impossible. Vos parties restantes sont conservées. Réessayez.',
  clubOnlineStorageError:
    'Impossible d’enregistrer la clé en ligne sur cet appareil. Vérifiez l’espace disponible et réessayez.',
  clubOnlineIdentityError:
    'Cette adhésion est liée à une autre clé en ligne. Utilisez l’appareil d’origine.',
  clubOnlineNoCredits:
    'Il ne reste aucune partie. Regardez une publicité pour en ajouter 5 ou revenez après le prochain réapprovisionnement quotidien.',
  clubOnlineDisclosure:
    'Le jeu en ligne utilise une clé enregistrée sur l’appareil pour gérer votre propre solde de parties restantes, utilisable dans tous vos Clubs. Votre pseudo et votre cote Elo sont visibles par les membres du Club choisi. Les appareils se connectent directement : certains réseaux ne permettent donc pas la connexion. Le jeu hors ligne et avec les joueurs à proximité reste illimité.',
  clubOnlineConsent: 'Activer le jeu en ligne',
  clubOnlineFind: 'Trouver un adversaire',
  clubOnlineRecruit: 'Chercher des joueurs',
  clubOnlineAllGames: 'Tous les jeux compatibles',
  clubOnlineGame: 'Jeu',
  clubOnlineMembersOnly:
    'Jouez avec les membres de ce Club. Jusqu’à 3 salles disponibles sont affichées.',
  clubOnlineEmpty: 'Aucune salle disponible dans ce Club pour le moment.',
  clubOnlinePublic: 'Chercher dans PixAppsClub',
  clubOnlineJoin: 'Rejoindre · {game}',
  clubOnlineRoom: '{humans}/{capacity} joueurs',
  clubOnlineRating: 'Votre cote dans ce Club : {rating}',
  clubOnlineUnrated:
    'Dans cette bêta, les parties avec un CPU, le Blackjack et le Spades ne modifient pas la cote de match.',
  clubOnlineRankHelp:
    'Votre cote Elo est distincte pour chaque Club et commune aux jeux de ce même Club. Seules comptent les parties où tous les joueurs sont humains et où les résultats transmis par chaque participant concordent.',
  clubOnlineNoRankings: 'Aucune partie comptant pour la cote pour le moment.',
  clubOnlineSwitch: 'Changer de Club',
  clubOnlineJoinDisclosure:
    'Votre pseudo et votre activité dans le Club sont visibles par ses membres. Le jeu en ligne utilise votre propre solde de parties restantes, utilisable dans tous vos Clubs. Vous pouvez choisir de regarder une publicité pour ajouter des parties.',
  clubOnlineShareRecords:
    'Envoyer automatiquement à ce Club les résultats des parties en solo terminées',
  clubOnlineDeletionTitle: 'Suppression des données en ligne',
  clubOnlineDeletionHelp:
    'Terminez d’abord tout recrutement ou toute partie. Ce code permet à l’assistance de supprimer votre solde de parties en ligne, vos cotes Elo et vos données du registre des parties dans tous vos Clubs. Vos adhésions, les résultats solo partagés et les données sur les autres appareils sont conservés. Créer le code ne supprime rien. Il expire après 24 heures ; un nouveau code invalide l’ancien. Envoyez uniquement le code à {email}, jamais de clés secrètes ni de sauvegardes. Après la suppression, le jeu en ligne reprend avec un nouveau compte ; l’ancien solde et les anciennes cotes ne peuvent pas être restaurés.',
  clubOnlineDeletionCreate: 'Créer un code de demande de suppression',
  clubOnlineDeletionExpiry: 'Expiration du code : {time}',
  clubOnlineDeletionCopy: 'Copier le code',
  clubOnlineDeletionCopied: 'Code copié',
  clubMatchPaused:
    'Ce Club n’accepte pas de nouvelles parties pour le moment. Son classement des matchs et ses records sont conservés.',
};
const de: OnlineMessages = {
  clubOnlinePurchasePending:
    'Dein Kaufvorteil konnte nicht bestätigt werden. Versuche es später erneut.',
  clubOnlineSeats: '{count} Spielerplätze',
  clubOnlineUseChat: 'Chat verwenden',
  clubOnlineChatHint:
    'Diese Einstellung gilt für alle in dieser Runde und kann nach dem Start nicht geändert werden.',
  clubOnlineStart: 'Spiel eröffnen',
  clubOnlineBoard: 'Brett wählen',
  clubOnlineConnectionDisclosure:
    'Cloudflare unterstützt Spielersuche, Beitritt und Wiederverbindung. Spiel- und Chatdaten werden direkt zwischen Spielern übertragen. Deine öffentliche IP-Adresse wird mit verbundenen Spielern und Cloudflare geteilt, aber nicht in der App angezeigt.',
  clubOnlineConnectionBeta:
    'Beta: In manchen Netzwerken ist keine Verbindung oder Wiederverbindung möglich. Lass die App beim Spielen geöffnet.',
  clubOnlinePublication:
    'Mitglieder dieses Club House können beitreten. Spiel, Spielerzahl und Chateinstellung erscheinen im Club. Du kannst die Suche jederzeit beenden.',
  clubOnlineConduct:
    'Rundennamen, Anzeigenamen und Nachrichten dürfen keine Belästigungen, Drohungen, hasserfüllten oder sexuellen Inhalte oder persönlichen Informationen enthalten. Du kannst melden, blockieren oder die Runde verlassen. Bei aktiviertem Chat kannst du eingehende Nachrichten ausblenden.',
  clubOnlineTitle: 'Club House',
  clubOnlineLead: 'Vergleiche Rekorde, spiele zusammen und tritt in deinem Club an.',
  clubOnlineBeta: 'Online spielen · Beta',
  clubOnlineRecords: 'Rekorde',
  clubOnlinePlay: 'Spielen',
  clubOnlineRankings: 'Wettkampfrangliste',
  clubOnlineBalance: 'Verbleibende Partien',
  clubOnlineCount: '{n} Partien',
  clubOnlineShared: 'Ein Guthaben für alle Clubs',
  clubOnlineDaily:
    'An jedem neuen Tag wird ein Guthaben unter {n} auf {n} aufgefüllt. Zusätzliche Partien bleiben erhalten.',
  clubOnlineAdd: 'Werbung ansehen und 5 Partien hinzufügen',
  clubOnlineAdSupport:
    'Online-Spielen verursacht Serverkosten. Deshalb gibt es kostenlose Partien und freiwillige Werbung für zusätzliche Partien.',
  clubOnlineAdBusy: 'Werbung wird vorbereitet…',
  clubOnlineAdUnavailable: 'Derzeit ist keine Werbung verfügbar. Versuche es später erneut.',
  clubOnlineAdCancelled: 'Die Werbung wurde geschlossen. Es wurden keine Partien hinzugefügt.',
  clubOnlineAdPending:
    'Deine Belohnung wird bestätigt. Du kannst später zurückkehren; beim Öffnen von Club House wird erneut geprüft.',
  clubOnlineAdGranted: '5 Partien hinzugefügt.',
  clubOnlineReload: 'Aktualisieren',
  clubOnlineError:
    'Verbindung fehlgeschlagen. Deine verbleibenden Partien bleiben erhalten. Versuche es erneut.',
  clubOnlineStorageError:
    'Der Online-Schlüssel konnte auf diesem Gerät nicht gespeichert werden. Prüfe den freien Speicher und versuche es erneut.',
  clubOnlineIdentityError:
    'Diese Mitgliedschaft ist mit einem anderen Online-Schlüssel verknüpft. Verwende das ursprüngliche Gerät.',
  clubOnlineNoCredits:
    'Keine Partien mehr übrig. Sieh dir Werbung für 5 weitere an oder kehre nach der nächsten täglichen Auffüllung zurück.',
  clubOnlineDisclosure:
    'Online-Spielen nutzt einen auf dem Gerät gespeicherten Schlüssel, um dein persönliches Guthaben an verbleibenden Partien zu verwalten, das du in allen deinen Clubs nutzen kannst. Dein Spitzname und deine Elo-Zahl sind für Mitglieder des gewählten Clubs sichtbar. Die Geräte verbinden sich direkt, daher ist mit manchen Netzwerken keine Verbindung möglich. Offline und mit Personen in der Nähe kannst du weiterhin unbegrenzt spielen.',
  clubOnlineConsent: 'Online-Spielen aktivieren',
  clubOnlineFind: 'Gegner suchen',
  clubOnlineRecruit: 'Mitspieler suchen',
  clubOnlineAllGames: 'Alle unterstützten Spiele',
  clubOnlineGame: 'Spiel',
  clubOnlineMembersOnly:
    'Spiele mit Mitgliedern dieses Clubs. Bis zu 3 verfügbare Räume werden angezeigt.',
  clubOnlineEmpty: 'In diesem Club sind derzeit keine Räume verfügbar.',
  clubOnlinePublic: 'In PixAppsClub suchen',
  clubOnlineJoin: 'Beitreten · {game}',
  clubOnlineRoom: '{humans}/{capacity} Spieler',
  clubOnlineRating: 'Deine Spielstärkezahl in diesem Club: {rating}',
  clubOnlineUnrated:
    'In dieser Beta beeinflussen Partien mit CPU, Blackjack und Spades die Spielstärkezahl nicht.',
  clubOnlineRankHelp:
    'Deine Elo-Zahl wird für jeden Club getrennt geführt und gilt für alle Spiele innerhalb desselben Clubs. Nur Partien, in denen alle Spieler Menschen sind und die von allen Teilnehmern gemeldeten Ergebnisse übereinstimmen, zählen.',
  clubOnlineNoRankings: 'Noch keine gewerteten Partien.',
  clubOnlineSwitch: 'Club wechseln',
  clubOnlineJoinDisclosure:
    'Dein Spitzname und deine Aktivitäten im Club sind für Mitglieder sichtbar. Online-Spielen nutzt dein persönliches Guthaben an verbleibenden Partien, das du in allen deinen Clubs nutzen kannst. Du kannst freiwillig Werbung ansehen, um weitere Partien hinzuzufügen.',
  clubOnlineShareRecords:
    'Ergebnisse abgeschlossener Einzelspielerpartien automatisch an diesen Club senden',
  clubOnlineDeletionTitle: 'Online-Daten löschen',
  clubOnlineDeletionHelp:
    'Beende zuerst jede Spielersuche oder Partie. Mit diesem Code kann der Support dein Online-Partienguthaben, deine Elo-Zahlen und deine Daten im Partienregister für alle deine Clubs löschen. Deine Clubmitgliedschaften, geteilte Soloergebnisse und Daten auf anderen Geräten bleiben erhalten. Das Erstellen des Codes löscht nichts. Er gilt 24 Stunden; ein neuer Code macht den alten ungültig. Sende nur den Code an {email}, niemals geheime Schlüssel oder Backups. Nach dem Löschen beginnt Online-Spielen mit einem neuen Konto; das alte Guthaben und die alten Elo-Zahlen lassen sich nicht wiederherstellen.',
  clubOnlineDeletionCreate: 'Code für eine Löschanfrage erstellen',
  clubOnlineDeletionExpiry: 'Code gültig bis: {time}',
  clubOnlineDeletionCopy: 'Code kopieren',
  clubOnlineDeletionCopied: 'Code kopiert',
  clubMatchPaused:
    'Dieser Club nimmt derzeit keine neuen Partien an. Seine Wettkampfrangliste und seine Rekorde bleiben erhalten.',
};
const tr: OnlineMessages = {
  clubOnlinePurchasePending: 'Satın alma avantajınız doğrulanamadı. Daha sonra tekrar deneyin.',
  clubOnlineSeats: '{count} oyuncu yeri',
  clubOnlineUseChat: 'Sohbeti kullan',
  clubOnlineChatHint:
    'Bu ayar bu gruptaki herkes için geçerlidir ve başladıktan sonra değiştirilemez.',
  clubOnlineStart: 'Oyun kur',
  clubOnlineBoard: 'Tahta seç',
  clubOnlineConnectionDisclosure:
    'Cloudflare oyuncu arama, katılma ve yeniden bağlanmaya yardımcı olur. Oyun ve sohbet verileri doğrudan oyuncular arasında iletilir. Genel IP adresiniz bağlı oyuncularla ve Cloudflare ile paylaşılır ancak uygulamada gösterilmez.',
  clubOnlineConnectionBeta:
    'Beta: Bazı ağlarda bağlantı veya yeniden bağlantı kurulamayabilir. Oynarken uygulamayı açık tutun.',
  clubOnlinePublication:
    'Bu Club House üyeleri katılabilir. Oyun, oyuncu sayısı ve sohbet ayarı kulüpte görünür. İstediğiniz zaman oyuncu aramayı durdurabilirsiniz.',
  clubOnlineConduct:
    'Buluşma adları, görünen adlar ve mesajlar taciz, tehdit, nefret söylemi, cinsel içerik veya kişisel bilgi içermemelidir. Bildirebilir, engelleyebilir veya ayrılabilirsin. Sohbet ayarı etkinse gelen mesajları gizleyebilirsin.',
  clubOnlineTitle: 'Club House',
  clubOnlineLead: 'Rekorları karşılaştırın, birlikte oynayın ve Kulübünüzde yarışın.',
  clubOnlineBeta: 'Çevrimiçi oyun · Beta',
  clubOnlineRecords: 'Rekorlar',
  clubOnlinePlay: 'Oyna',
  clubOnlineRankings: 'Maç sıralaması',
  clubOnlineBalance: 'Kalan maçlar',
  clubOnlineCount: '{n} maç',
  clubOnlineShared: 'Tüm Kulüplerde ortak bakiye',
  clubOnlineDaily:
    'Her yeni günde, {n} maçtan az kalan bakiye {n} maça tamamlanır. Ek maçlar sonraki günlere aktarılır.',
  clubOnlineAdd: 'Reklam izleyerek 5 maç ekle',
  clubOnlineAdSupport:
    'Çevrimiçi oyunun sunucu giderleri olduğundan ücretsiz maçlar ve ek maçlar için isteğe bağlı reklamlar sunulur.',
  clubOnlineAdBusy: 'Reklam hazırlanıyor…',
  clubOnlineAdUnavailable: 'Şu anda reklam yok. Daha sonra tekrar deneyin.',
  clubOnlineAdCancelled: 'Reklam kapatıldı. Maç eklenmedi.',
  clubOnlineAdPending:
    'Ödülünüz doğrulanıyor. Daha sonra dönebilirsiniz; Club House’u açtığınızda yeniden kontrol edilir.',
  clubOnlineAdGranted: '5 maç eklendi.',
  clubOnlineReload: 'Yenile',
  clubOnlineError: 'Bağlanılamadı. Kalan maçlarınız korunuyor. Tekrar deneyin.',
  clubOnlineStorageError:
    'Çevrimiçi anahtar bu cihaza kaydedilemedi. Boş depolama alanını kontrol edip tekrar deneyin.',
  clubOnlineIdentityError:
    'Bu üyelik başka bir çevrimiçi anahtara bağlı. İlk kullandığınız cihazı kullanın.',
  clubOnlineNoCredits:
    'Kalan maçınız yok. Reklam izleyerek 5 maç ekleyin veya sonraki günlük tamamlamadan sonra dönün.',
  clubOnlineDisclosure:
    'Çevrimiçi oyun, size ait kalan maç hakkını tüm Kulüplerinizde ortak kullanabilmeniz için cihazda kayıtlı bir anahtar kullanır. Takma adınız ve Elo puanınız seçilen Kulübün üyelerine görünür. Cihazlar doğrudan bağlandığından bazı ağlarda bağlantı kurulamayabilir. Çevrimdışı ve yakındaki oyuncularla oyun sınırsız kalır.',
  clubOnlineConsent: 'Çevrimiçi oyunu etkinleştir',
  clubOnlineFind: 'Rakip bul',
  clubOnlineRecruit: 'Oyuncu ara',
  clubOnlineAllGames: 'Desteklenen tüm oyunlar',
  clubOnlineGame: 'Oyun',
  clubOnlineMembersOnly: 'Bu Kulübün üyeleriyle oynayın. En fazla 3 uygun oda gösterilir.',
  clubOnlineEmpty: 'Bu Kulüpte şu anda uygun oda yok.',
  clubOnlinePublic: 'PixAppsClub’da ara',
  clubOnlineJoin: 'Katıl · {game}',
  clubOnlineRoom: '{humans}/{capacity} oyuncu',
  clubOnlineRating: 'Bu Kulüpteki dereceniz: {rating}',
  clubOnlineUnrated: 'Bu betada CPU içeren maçlar, Blackjack ve Spades maç derecesini etkilemez.',
  clubOnlineRankHelp:
    'Elo puanınız her Kulüp için ayrıdır ve aynı Kulüpteki tüm oyunlarda ortak kullanılır. Yalnızca tüm oyuncuların insan olduğu ve her katılımcının bildirdiği sonuçların birbiriyle eşleştiği maçlar sayılır.',
  clubOnlineNoRankings: 'Henüz dereceye sayılan maç yok.',
  clubOnlineSwitch: 'Kulüp değiştir',
  clubOnlineJoinDisclosure:
    'Takma adınız ve Kulüp etkinliğiniz üyelere görünür. Çevrimiçi oyunda size ait kalan maç hakkı tüm Kulüplerinizde ortak kullanılır. İsterseniz reklam izleyerek ek maç hakkı kazanabilirsiniz.',
  clubOnlineShareRecords: 'Tamamlanan tek oyunculu oyunların sonuçlarını bu Kulübe otomatik gönder',
  clubOnlineDeletionTitle: 'Çevrimiçi verileri silme',
  clubOnlineDeletionHelp:
    'Önce oyuncu aramayı veya maçı bitirin. Bu kod, desteğin tüm Kulüplerinizdeki size ait kalan çevrimiçi maç haklarını, Elo puanlarını ve maç defteri verilerini silmesini sağlar. Kulüp üyelikleriniz, paylaşılan tek oyunculu oyun sonuçları ve diğer cihazlardaki veriler kalır. Kod oluşturmak hiçbir şeyi silmez. Kod 24 saat sonra geçersiz olur; yeni kod eskisini geçersiz kılar. {email} adresine yalnızca kodu gönderin, gizli anahtarları veya yedekleri asla göndermeyin. Silme işleminden sonra çevrimiçi oyun yeni bir hesapla başlar; eski maç hakları ve Elo puanları geri yüklenemez.',
  clubOnlineDeletionCreate: 'Silme talebi kodu oluştur',
  clubOnlineDeletionExpiry: 'Kodun son geçerlilik zamanı: {time}',
  clubOnlineDeletionCopy: 'Kodu kopyala',
  clubOnlineDeletionCopied: 'Kod kopyalandı',
  clubMatchPaused: 'Bu Kulüp şu anda yeni maç kabul etmiyor. Maç sıralaması ve rekorları kalır.',
};
declare module '@/i18n/registry' {
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type -- feature catalog contribution
  interface GameMessages extends OnlineMessages {}
}
export const catalogs: Record<Locale, OnlineMessages> = {
  en,
  ja,
  hi,
  th,
  id,
  vi,
  ko,
  'zh-hans': zhHans,
  'zh-hant': zhHant,
  es,
  'pt-br': ptBr,
  fr,
  de,
  tr,
};
