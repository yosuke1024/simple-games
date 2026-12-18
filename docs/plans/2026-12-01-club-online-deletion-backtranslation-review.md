# 1.8.9 オンラインデータ削除案内の独立逆翻訳レビュー

2026-12-01。build 10890 の内部テスト／TestFlight用。追加6キー×12言語＝72件。高リスク指定はうち4キー×12言語＝48件。従来108件と合わせ、作者未承認は156件。**作者承認なし・母語話者確認なし**。gateRecord.json は変更していない。

## 方法と照合

翻訳を実装した担当とは別の `/root/backtranslate_deletion` に、訳文だけを渡し日本語へ戻してもらった。英語原文・日本語表示文・機能ソースは逆翻訳者へ提供していない（source-blindAI）。最初の72件の後、台帳や本人所有の限定が曖昧だった5言語の説明を修正して5件を再検査し、韓国語の本人所有の限定をさらに明示して1件を再検査した。以下は最終訳文に対応する逆翻訳。

英語原文・日本語表示文・訳文・逆翻訳の UTF-8 SHA256 と、逆翻訳入力／出力ファイルのハッシュは [JSON](2026-12-01-club-online-deletion-backtranslations.json) に保存した。72件すべてで最終ソースとの完全一致、数値、プレースホルダーを機械検証した。独立逆翻訳は作者承認や自然な母語表現の保証ではない。

根拠: [I18N_POLICY「リリース前の門」](../I18N_POLICY.md#リリース前の門--高リスクキーは逆翻訳を作者が読む)、[「門は文書ではなくコードで強制する」](../I18N_POLICY.md#門は文書ではなくコードで強制する)。今回の内部検証の明示指示は [配布前レビュー](2026-12-01-club-online-internal-release.md) に記録し、一般公開の翻訳ゲート通過と扱わない。

## 残った意味上の注意

- スペイン語・ブラジルポルトガル語・フランス語・ドイツ語の説明では、残高の単位が当該文だけでは「回数」と限定されないという注意がある。英語原文も match balance で、周囲の残り対戦回数UIと組み合わせて読む。作者が明確さを判定する。
- ヒンディー語の募集は、直訳では「プレイヤーを呼び集めること」。募集状態の終了と読めるが、自然な用語かどうかは母語話者未確認。
- 韓国語は本人の残り回数・各クラブの本人Eloを明示した。台帳は「本人が参加した対戦の台帳」で、本人部分だけか対戦の全行かまでは限定しない。実装契約は本人を含む台帳行全体の削除で、相手の確定済み残高・レートは巻き戻さない。
- サポートの実行による削除、生成だけでは削除しない、24時間・再発行で旧コード失効、コードだけを送る、通常Club所属／共有記録／他端末データは残る、旧残高／レートは復元不可という意味を逆翻訳で確認できる。担当AIの照合であり作者承認ではない。

## 英語原文と日本語表示文

### clubOnlineDeletionTitle

英語: Online data deletion

日本語: オンラインデータの削除

### clubOnlineDeletionHelp

英語: Finish any recruitment or match first. This code lets support delete your online match balance, Elo ratings and ledger data across all your Clubs. Club memberships, shared solo records and data on other devices remain. Creating it deletes nothing. It expires in 24 hours; a new code invalidates the old one. Send only the code to {email}, never keys or backups. After deletion, online play starts a new account; the old balance and ratings cannot be restored.

日本語: 募集や対戦を終えてから作成してください。このコードで、サポートが自分の全クラブのオンライン対戦残高・Eloレート・台帳データを削除できます。クラブの所属、共有したソロ記録、他の端末のデータは残ります。作成するだけでは削除しません。24時間で失効し、再作成すると古いコードは無効になります。{email}へコードだけを送り、秘密キーやバックアップは送らないでください。削除後のオンライン利用は新規アカウントとなり、以前の残高・レートは復元できません。

### clubOnlineDeletionCreate

英語: Create a deletion request code

日本語: 削除依頼コードを作る

### clubOnlineDeletionExpiry

英語: Code expires: {time}

日本語: コードの有効期限：{time}

### clubOnlineDeletionCopy

英語: Copy code

日本語: コードをコピー

### clubOnlineDeletionCopied

英語: Code copied

日本語: コードをコピーしました

## 全72件の訳文と独立逆翻訳

### hi

#### clubOnlineDeletionTitle

訳文: ऑनलाइन डेटा हटाना

独立逆翻訳: オンラインデータの削除

逆翻訳者の注意: なし（正確性や自然さの保証ではない）

#### clubOnlineDeletionHelp

訳文: पहले खिलाड़ियों को बुलाना या मुकाबला समाप्त करें। इस कोड से सहायता टीम आपके सभी क्लबों के ऑनलाइन मुकाबलों की शेष गिनती, Elo रेटिंग और ऑनलाइन मुकाबलों के रिकॉर्ड हटा सकती है। क्लब सदस्यता, साझा किए गए सोलो रिकॉर्ड और दूसरे डिवाइस का डेटा बना रहेगा। कोड बनाने से कुछ नहीं हटता। यह 24 घंटे में समाप्त होता है; नया कोड पुराने को अमान्य कर देता है। {email} पर केवल कोड भेजें, गुप्त कुंजियाँ या बैकअप कभी न भेजें। हटाने के बाद ऑनलाइन खेलने पर नया खाता बनेगा; पुरानी शेष गिनती और रेटिंग वापस नहीं मिल सकतीं।

独立逆翻訳: まず、プレイヤーを呼び集めること、または対戦を終了してください。このコードを使うと、サポートチームは、あなたのすべてのクラブのオンライン対戦の残り回数、Eloレーティング、およびオンライン対戦の記録を削除できます。クラブ会員資格、共有済みのソロ記録、別のデバイス上のデータは残ります。コードを作成しても何も削除されません。コードは24時間で期限切れになり、新しいコードは古いコードを無効にします。{email}にはコードだけを送り、秘密鍵やバックアップは絶対に送らないでください。削除後にオンラインでプレイすると、新しいアカウントが作成されます。以前の残り回数とレーティングは取り戻せません。

逆翻訳者の注意: 「खिलाड़ियों को बुलाना」は文字どおりには「プレイヤーを呼ぶこと／呼び集めること」です。

#### clubOnlineDeletionCreate

訳文: डेटा हटाने के अनुरोध का कोड बनाएँ

独立逆翻訳: データ削除リクエストのコードを作成

逆翻訳者の注意: なし（正確性や自然さの保証ではない）

#### clubOnlineDeletionExpiry

訳文: कोड की समय-सीमा: {time}

独立逆翻訳: コードの期限：{time}

逆翻訳者の注意: なし（正確性や自然さの保証ではない）

#### clubOnlineDeletionCopy

訳文: कोड कॉपी करें

独立逆翻訳: コードをコピー

逆翻訳者の注意: なし（正確性や自然さの保証ではない）

#### clubOnlineDeletionCopied

訳文: कोड कॉपी हो गया

独立逆翻訳: コードがコピーされました

逆翻訳者の注意: なし（正確性や自然さの保証ではない）

### th

#### clubOnlineDeletionTitle

訳文: การลบข้อมูลออนไลน์

独立逆翻訳: オンラインデータの削除

逆翻訳者の注意: なし（正確性や自然さの保証ではない）

#### clubOnlineDeletionHelp

訳文: ยุติการรับผู้เล่นหรือการแข่งขันก่อน รหัสนี้ช่วยให้ฝ่ายสนับสนุนลบจำนวนครั้งการแข่งออนไลน์ที่เหลือ เรต Elo และข้อมูลบันทึกการแข่งขันออนไลน์ของคุณในทุกคลับได้ สมาชิกภาพคลับ สถิติการเล่นคนเดียวที่แชร์ไว้ และข้อมูลบนอุปกรณ์อื่นจะยังคงอยู่ การสร้างรหัสยังไม่ลบข้อมูล รหัสหมดอายุใน 24 ชั่วโมง และการสร้างรหัสใหม่จะทำให้รหัสเก่าใช้ไม่ได้ ส่งเฉพาะรหัสไปที่ {email} อย่าส่งคีย์ลับหรือไฟล์สำรอง หลังลบข้อมูล การเล่นออนไลน์จะเริ่มด้วยบัญชีใหม่ และกู้คืนจำนวนครั้งกับเรตเดิมไม่ได้

独立逆翻訳: まず、プレイヤーの受け入れ、または対戦を終了してください。このコードによって、サポートは、あなたのすべてのクラブのオンライン対戦の残り回数、Eloレーティング、およびオンライン対戦の記録データを削除できます。クラブ会員資格、共有済みの一人プレイの成績、ほかのデバイス上のデータは残ります。コードを作成する段階では、まだデータは削除されません。コードは24時間で期限切れになり、新しいコードを作成すると古いコードは使用できなくなります。{email}にコードだけを送ってください。秘密鍵やバックアップファイルは送らないでください。データを削除した後、オンラインプレイは新しいアカウントで始まり、以前の回数とレーティングは復元できません。

逆翻訳者の注意: なし（正確性や自然さの保証ではない）

#### clubOnlineDeletionCreate

訳文: สร้างรหัสคำขอลบข้อมูล

独立逆翻訳: データ削除リクエストのコードを作成

逆翻訳者の注意: なし（正確性や自然さの保証ではない）

#### clubOnlineDeletionExpiry

訳文: รหัสหมดอายุ: {time}

独立逆翻訳: コードの有効期限：{time}

逆翻訳者の注意: なし（正確性や自然さの保証ではない）

#### clubOnlineDeletionCopy

訳文: คัดลอกรหัส

独立逆翻訳: コードをコピー

逆翻訳者の注意: なし（正確性や自然さの保証ではない）

#### clubOnlineDeletionCopied

訳文: คัดลอกรหัสแล้ว

独立逆翻訳: コードをコピーしました

逆翻訳者の注意: なし（正確性や自然さの保証ではない）

### id

#### clubOnlineDeletionTitle

訳文: Penghapusan data online

独立逆翻訳: オンラインデータの削除

逆翻訳者の注意: なし（正確性や自然さの保証ではない）

#### clubOnlineDeletionHelp

訳文: Akhiri perekrutan pemain atau pertandingan terlebih dahulu. Kode ini memungkinkan dukungan menghapus jumlah sisa pertandingan online, rating Elo, dan data catatan pertandingan online Anda di semua Klub Anda. Keanggotaan Klub, hasil solo yang telah dibagikan, dan data di perangkat lain tetap ada. Membuat kode tidak menghapus apa pun. Kode kedaluwarsa dalam 24 jam; kode baru membatalkan kode lama. Kirim hanya kode ke {email}, jangan pernah mengirim kunci rahasia atau cadangan. Setelah penghapusan, main online dimulai dengan akun baru; sisa pertandingan dan rating lama tidak dapat dipulihkan.

独立逆翻訳: まず、プレイヤーの募集、または対戦を終了してください。このコードによって、サポートは、あなたのすべてのクラブにおけるオンライン対戦の残り回数、Eloレーティング、およびあなたのオンライン対戦の記録データを削除できます。クラブ会員資格、共有済みのソロ結果、ほかのデバイス上のデータは残ります。コードを作成しても何も削除されません。コードは24時間で期限切れになり、新しいコードは古いコードを無効にします。{email}にはコードだけを送り、秘密鍵やバックアップは絶対に送らないでください。削除後、オンラインプレイは新しいアカウントで始まります。以前の残り対戦数とレーティングは復元できません。

逆翻訳者の注意: なし（正確性や自然さの保証ではない）

#### clubOnlineDeletionCreate

訳文: Buat kode permintaan penghapusan

独立逆翻訳: 削除リクエストのコードを作成

逆翻訳者の注意: なし（正確性や自然さの保証ではない）

#### clubOnlineDeletionExpiry

訳文: Kode kedaluwarsa: {time}

独立逆翻訳: コードの有効期限：{time}

逆翻訳者の注意: なし（正確性や自然さの保証ではない）

#### clubOnlineDeletionCopy

訳文: Salin kode

独立逆翻訳: コードをコピー

逆翻訳者の注意: なし（正確性や自然さの保証ではない）

#### clubOnlineDeletionCopied

訳文: Kode disalin

独立逆翻訳: コードをコピーしました

逆翻訳者の注意: なし（正確性や自然さの保証ではない）

### vi

#### clubOnlineDeletionTitle

訳文: Xóa dữ liệu trực tuyến

独立逆翻訳: オンラインデータを削除

逆翻訳者の注意: なし（正確性や自然さの保証ではない）

#### clubOnlineDeletionHelp

訳文: Hãy kết thúc việc tìm người tham gia hoặc trận đấu trước. Mã này cho phép bộ phận hỗ trợ xóa số lượt đấu trực tuyến còn lại, điểm Elo và dữ liệu sổ ghi các trận đấu trực tuyến của bạn trong tất cả Câu lạc bộ của bạn. Tư cách thành viên, kết quả chơi một mình đã chia sẻ và dữ liệu trên thiết bị khác vẫn được giữ lại. Tạo mã không xóa dữ liệu. Mã hết hạn sau 24 giờ; mã mới làm mã cũ mất hiệu lực. Chỉ gửi mã tới {email}, không gửi khóa bí mật hay bản sao lưu. Sau khi xóa, chơi trực tuyến sẽ bắt đầu với tài khoản mới; số lượt còn lại và điểm cũ không thể khôi phục.

独立逆翻訳: まず、参加者探し、または対戦を終了してください。このコードによって、サポート部門は、あなたのすべてのクラブにおけるオンライン対戦の残り回数、Eloポイント、およびあなたのオンライン対戦を記した記録簿のデータを削除できます。会員資格、共有済みの一人プレイの結果、ほかのデバイス上のデータは引き続き保持されます。コードを作成してもデータは削除されません。コードは24時間後に期限切れになり、新しいコードは古いコードを無効にします。{email}にはコードだけを送り、秘密鍵やバックアップは送らないでください。削除後、オンラインプレイは新しいアカウントで始まります。以前の残り回数とポイントは復元できません。

逆翻訳者の注意: なし（正確性や自然さの保証ではない）

#### clubOnlineDeletionCreate

訳文: Tạo mã yêu cầu xóa dữ liệu

独立逆翻訳: データ削除リクエストのコードを作成

逆翻訳者の注意: なし（正確性や自然さの保証ではない）

#### clubOnlineDeletionExpiry

訳文: Mã hết hạn: {time}

独立逆翻訳: コードの有効期限：{time}

逆翻訳者の注意: なし（正確性や自然さの保証ではない）

#### clubOnlineDeletionCopy

訳文: Sao chép mã

独立逆翻訳: コードをコピー

逆翻訳者の注意: なし（正確性や自然さの保証ではない）

#### clubOnlineDeletionCopied

訳文: Đã sao chép mã

独立逆翻訳: コードをコピーしました

逆翻訳者の注意: なし（正確性や自然さの保証ではない）

### ko

#### clubOnlineDeletionTitle

訳文: 온라인 데이터 삭제

独立逆翻訳: オンラインデータの削除

逆翻訳者の注意: なし（正確性や自然さの保証ではない）

#### clubOnlineDeletionHelp

訳文: 모집이나 대전을 먼저 끝내 주세요. 이 코드로 지원팀이 사용자 본인의 온라인 대전 잔여 횟수, 모든 클럽의 본인 Elo 레이팅 및 본인이 참여한 대전의 장부 데이터를 삭제할 수 있습니다. 클럽 가입 상태, 공유한 솔로 기록, 다른 기기의 데이터는 남습니다. 코드를 만드는 것만으로는 삭제되지 않습니다. 24시간 후 만료되며 새 코드를 만들면 이전 코드는 무효가 됩니다. {email}로 코드만 보내고 비밀 키나 백업은 보내지 마세요. 삭제 후 온라인 플레이는 새 계정으로 시작하며 이전 잔여 횟수와 레이팅은 복원할 수 없습니다.

独立逆翻訳: 募集や対戦を先に終えてください。このコードによって、サポートチームは、ユーザー本人のオンライン対戦の残り回数、すべてのクラブにおける本人のEloレーティング、および本人が参加した対戦の台帳データを削除できます。クラブへの加入状態、共有したソロ記録、ほかのデバイスのデータは残ります。コードを作るだけでは削除されません。24時間後に期限切れとなり、新しいコードを作ると以前のコードは無効になります。{email}にコードだけを送り、秘密鍵やバックアップは送らないでください。削除後のオンラインプレイは新しいアカウントで始まり、以前の残り回数とレーティングは復元できません。

逆翻訳者の注意: 残り回数とEloレーティングは本人のものと明示されています。台帳データの範囲は「本人が参加した対戦の台帳データ」と表現されており、台帳内の本人分のデータだけを指すか、その対戦の台帳全体を指すかまでは明示されていません。

#### clubOnlineDeletionCreate

訳文: 삭제 요청 코드 만들기

独立逆翻訳: 削除リクエストコードを作成

逆翻訳者の注意: なし（正確性や自然さの保証ではない）

#### clubOnlineDeletionExpiry

訳文: 코드 만료: {time}

独立逆翻訳: コードの有効期限：{time}

逆翻訳者の注意: なし（正確性や自然さの保証ではない）

#### clubOnlineDeletionCopy

訳文: 코드 복사

独立逆翻訳: コードをコピー

逆翻訳者の注意: なし（正確性や自然さの保証ではない）

#### clubOnlineDeletionCopied

訳文: 코드를 복사했습니다

独立逆翻訳: コードをコピーしました

逆翻訳者の注意: なし（正確性や自然さの保証ではない）

### zh-hans

#### clubOnlineDeletionTitle

訳文: 删除在线数据

独立逆翻訳: オンラインデータを削除

逆翻訳者の注意: なし（正確性や自然さの保証ではない）

#### clubOnlineDeletionHelp

訳文: 请先结束招募或对战。此代码可让客服删除您本人在所有俱乐部的剩余在线对战次数、Elo等级分和对战台账数据。俱乐部会员身份、已分享的单人游戏记录及其他设备上的数据会保留。仅创建代码不会删除数据。代码在24小时后失效，创建新代码会使旧代码失效。请仅将代码发送至{email}，不要发送秘密密钥或备份。删除后再次在线游玩会使用新账户，之前的剩余次数和等级分无法恢复。

独立逆翻訳: 先に募集または対戦を終了してください。このコードによって、カスタマーサポートは、すべてのクラブにおけるあなた本人のオンライン対戦の残り回数、Eloレーティング点、および対戦台帳データを削除できます。クラブ会員資格、共有済みの一人用ゲームの記録、ほかのデバイス上のデータは保持されます。コードを作成するだけではデータは削除されません。コードは24時間後に無効になり、新しいコードを作成すると古いコードは無効になります。{email}にはコードだけを送り、秘密鍵やバックアップは送らないでください。削除後に再びオンラインでプレイすると、新しいアカウントを使用し、以前の残り回数とレーティング点は復元できません。

逆翻訳者の注意: なし（正確性や自然さの保証ではない）

#### clubOnlineDeletionCreate

訳文: 创建删除请求代码

独立逆翻訳: 削除リクエストコードを作成

逆翻訳者の注意: なし（正確性や自然さの保証ではない）

#### clubOnlineDeletionExpiry

訳文: 代码有效期至：{time}

独立逆翻訳: コードの有効期限：{time}

逆翻訳者の注意: なし（正確性や自然さの保証ではない）

#### clubOnlineDeletionCopy

訳文: 复制代码

独立逆翻訳: コードをコピー

逆翻訳者の注意: なし（正確性や自然さの保証ではない）

#### clubOnlineDeletionCopied

訳文: 已复制代码

独立逆翻訳: コードをコピーしました

逆翻訳者の注意: なし（正確性や自然さの保証ではない）

### zh-hant

#### clubOnlineDeletionTitle

訳文: 刪除線上資料

独立逆翻訳: オンラインデータを削除

逆翻訳者の注意: なし（正確性や自然さの保証ではない）

#### clubOnlineDeletionHelp

訳文: 請先結束招募或對戰。此代碼可讓客服刪除您本人在所有俱樂部的剩餘線上對戰次數、Elo評分和對戰台帳資料。俱樂部會員身分、已分享的單人遊戲紀錄及其他裝置上的資料會保留。僅建立代碼不會刪除資料。代碼在24小時後失效，建立新代碼會使舊代碼失效。請僅將代碼傳送至{email}，不要傳送秘密金鑰或備份。刪除後再次線上遊玩會使用新帳號，之前的剩餘次數和評分無法還原。

独立逆翻訳: 先に募集または対戦を終了してください。このコードによって、カスタマーサポートは、すべてのクラブにおけるあなた本人のオンライン対戦の残り回数、Elo評価点、および対戦台帳データを削除できます。クラブ会員資格、共有済みの一人用ゲームの記録、ほかのデバイス上のデータは保持されます。コードを作成するだけではデータは削除されません。コードは24時間後に無効になり、新しいコードを作成すると古いコードは無効になります。{email}にはコードだけを送り、秘密鍵やバックアップは送らないでください。削除後に再びオンラインでプレイすると、新しいアカウントを使用し、以前の残り回数と評価点は復元できません。

逆翻訳者の注意: なし（正確性や自然さの保証ではない）

#### clubOnlineDeletionCreate

訳文: 建立刪除請求代碼

独立逆翻訳: 削除リクエストコードを作成

逆翻訳者の注意: なし（正確性や自然さの保証ではない）

#### clubOnlineDeletionExpiry

訳文: 代碼有效期限：{time}

独立逆翻訳: コードの有効期限：{time}

逆翻訳者の注意: なし（正確性や自然さの保証ではない）

#### clubOnlineDeletionCopy

訳文: 複製代碼

独立逆翻訳: コードをコピー

逆翻訳者の注意: なし（正確性や自然さの保証ではない）

#### clubOnlineDeletionCopied

訳文: 已複製代碼

独立逆翻訳: コードをコピーしました

逆翻訳者の注意: なし（正確性や自然さの保証ではない）

### es

#### clubOnlineDeletionTitle

訳文: Eliminación de datos en línea

独立逆翻訳: オンラインデータの削除

逆翻訳者の注意: なし（正確性や自然さの保証ではない）

#### clubOnlineDeletionHelp

訳文: Finaliza primero cualquier búsqueda de jugadores o partida. Este código permite a soporte eliminar tu saldo de partidas en línea, tus puntuaciones Elo y tus datos del registro de partidas en todos tus Clubs. Se conservan tus membresías, los resultados en solitario compartidos y los datos de otros dispositivos. Crear el código no elimina nada. Caduca en 24 horas; uno nuevo invalida el anterior. Envía solo el código a {email}, nunca claves secretas ni copias de seguridad. Tras la eliminación, el juego en línea comienza con una cuenta nueva; el saldo y las puntuaciones anteriores no se pueden recuperar.

独立逆翻訳: まず、進行中のプレイヤー探しや対戦を終了してください。このコードによって、サポートは、あなたのすべてのクラブにおけるオンライン対戦の残高、Eloスコア、および対戦記録簿のデータを削除できます。会員資格、共有済みの一人プレイの結果、ほかのデバイスのデータは保持されます。コードを作成しても何も削除されません。コードは24時間で期限切れになり、新しいコードは前のコードを無効にします。{email}にはコードだけを送り、秘密鍵やバックアップは絶対に送らないでください。削除後、オンラインプレイは新しいアカウントで始まります。以前の残高とスコアは取り戻せません。

逆翻訳者の注意: 「saldo de partidas en línea」はオンライン対戦の残高を指し、本文だけでは残高の単位までは明示されていません。

#### clubOnlineDeletionCreate

訳文: Crear un código de solicitud de eliminación

独立逆翻訳: 削除リクエストのコードを作成

逆翻訳者の注意: なし（正確性や自然さの保証ではない）

#### clubOnlineDeletionExpiry

訳文: El código caduca: {time}

独立逆翻訳: コードの有効期限：{time}

逆翻訳者の注意: なし（正確性や自然さの保証ではない）

#### clubOnlineDeletionCopy

訳文: Copiar código

独立逆翻訳: コードをコピー

逆翻訳者の注意: なし（正確性や自然さの保証ではない）

#### clubOnlineDeletionCopied

訳文: Código copiado

独立逆翻訳: コードをコピーしました

逆翻訳者の注意: なし（正確性や自然さの保証ではない）

### pt-br

#### clubOnlineDeletionTitle

訳文: Exclusão de dados online

独立逆翻訳: オンラインデータの削除

逆翻訳者の注意: なし（正確性や自然さの保証ではない）

#### clubOnlineDeletionHelp

訳文: Encerre primeiro qualquer busca por jogadores ou partida. Este código permite ao suporte excluir seu saldo de partidas online, suas pontuações Elo e seus dados do registro de partidas em todos os seus Clubes. Sua participação nos Clubes, os resultados solo compartilhados e os dados em outros dispositivos permanecem. Criar o código não exclui nada. Ele expira em 24 horas; um novo código invalida o anterior. Envie apenas o código para {email}, nunca chaves secretas nem backups. Após a exclusão, o jogo online começa com uma nova conta; o saldo e as pontuações anteriores não podem ser recuperados.

独立逆翻訳: まず、進行中のプレイヤー探しや対戦を終了してください。このコードによって、サポートは、あなたのすべてのクラブにおけるオンライン対戦の残高、Eloスコア、および対戦記録簿のデータを削除できます。クラブへの参加、共有済みのソロ結果、ほかのデバイス上のデータは残ります。コードを作成しても何も削除されません。コードは24時間で期限切れになり、新しいコードは前のコードを無効にします。{email}にはコードだけを送り、秘密鍵やバックアップは絶対に送らないでください。削除後、オンラインプレイは新しいアカウントで始まります。以前の残高とスコアは復元できません。

逆翻訳者の注意: 「saldo de partidas online」はオンライン対戦の残高を指し、本文だけでは残高の単位までは明示されていません。

#### clubOnlineDeletionCreate

訳文: Criar código de solicitação de exclusão

独立逆翻訳: 削除リクエストのコードを作成

逆翻訳者の注意: なし（正確性や自然さの保証ではない）

#### clubOnlineDeletionExpiry

訳文: O código expira em: {time}

独立逆翻訳: コードの有効期限：{time}

逆翻訳者の注意: なし（正確性や自然さの保証ではない）

#### clubOnlineDeletionCopy

訳文: Copiar código

独立逆翻訳: コードをコピー

逆翻訳者の注意: なし（正確性や自然さの保証ではない）

#### clubOnlineDeletionCopied

訳文: Código copiado

独立逆翻訳: コードをコピーしました

逆翻訳者の注意: なし（正確性や自然さの保証ではない）

### fr

#### clubOnlineDeletionTitle

訳文: Suppression des données en ligne

独立逆翻訳: オンラインデータの削除

逆翻訳者の注意: なし（正確性や自然さの保証ではない）

#### clubOnlineDeletionHelp

訳文: Terminez d’abord tout recrutement ou toute partie. Ce code permet à l’assistance de supprimer votre solde de parties en ligne, vos cotes Elo et vos données du registre des parties dans tous vos Clubs. Vos adhésions, les résultats solo partagés et les données sur les autres appareils sont conservés. Créer le code ne supprime rien. Il expire après 24 heures ; un nouveau code invalide l’ancien. Envoyez uniquement le code à {email}, jamais de clés secrètes ni de sauvegardes. Après la suppression, le jeu en ligne reprend avec un nouveau compte ; l’ancien solde et les anciennes cotes ne peuvent pas être restaurés.

独立逆翻訳: まず、進行中の募集や対戦をすべて終了してください。このコードによって、サポートは、あなたのすべてのクラブにおけるオンライン対戦の残高、Eloレーティング、および対戦記録簿のデータを削除できます。会員資格、共有済みのソロ結果、ほかのデバイス上のデータは保持されます。コードを作成しても何も削除されません。コードは24時間後に期限切れになり、新しいコードは古いコードを無効にします。{email}にはコードだけを送り、秘密鍵やバックアップは絶対に送らないでください。削除後、オンラインプレイは新しいアカウントで再開されます。以前の残高と以前のレーティングは復元できません。

逆翻訳者の注意: 「solde de parties en ligne」はオンライン対戦の残高を指し、本文だけでは残高の単位までは明示されていません。

#### clubOnlineDeletionCreate

訳文: Créer un code de demande de suppression

独立逆翻訳: 削除リクエストのコードを作成

逆翻訳者の注意: なし（正確性や自然さの保証ではない）

#### clubOnlineDeletionExpiry

訳文: Expiration du code : {time}

独立逆翻訳: コードの有効期限：{time}

逆翻訳者の注意: なし（正確性や自然さの保証ではない）

#### clubOnlineDeletionCopy

訳文: Copier le code

独立逆翻訳: コードをコピー

逆翻訳者の注意: なし（正確性や自然さの保証ではない）

#### clubOnlineDeletionCopied

訳文: Code copié

独立逆翻訳: コードをコピーしました

逆翻訳者の注意: なし（正確性や自然さの保証ではない）

### de

#### clubOnlineDeletionTitle

訳文: Online-Daten löschen

独立逆翻訳: オンラインデータを削除

逆翻訳者の注意: なし（正確性や自然さの保証ではない）

#### clubOnlineDeletionHelp

訳文: Beende zuerst jede Spielersuche oder Partie. Mit diesem Code kann der Support dein Online-Partienguthaben, deine Elo-Zahlen und deine Daten im Partienregister für alle deine Clubs löschen. Deine Clubmitgliedschaften, geteilte Soloergebnisse und Daten auf anderen Geräten bleiben erhalten. Das Erstellen des Codes löscht nichts. Er gilt 24 Stunden; ein neuer Code macht den alten ungültig. Sende nur den Code an {email}, niemals geheime Schlüssel oder Backups. Nach dem Löschen beginnt Online-Spielen mit einem neuen Konto; das alte Guthaben und die alten Elo-Zahlen lassen sich nicht wiederherstellen.

独立逆翻訳: まず、進行中のプレイヤー探しや対戦をすべて終了してください。このコードを使うと、サポートは、あなたのすべてのクラブについて、オンライン対戦の利用残高、Elo値、および対戦記録簿内のデータを削除できます。クラブ会員資格、共有済みのソロ結果、ほかのデバイス上のデータは保持されます。コードを作成しても何も削除されません。コードは24時間有効で、新しいコードは古いコードを無効にします。{email}にはコードだけを送り、秘密鍵やバックアップは絶対に送らないでください。削除後、オンラインプレイは新しいアカウントで始まります。以前の利用残高と以前のElo値は復元できません。

逆翻訳者の注意: 「Online-Partienguthaben」はオンライン対戦に使える利用残高を指し、本文だけでは残高の単位までは明示されていません。

#### clubOnlineDeletionCreate

訳文: Code für eine Löschanfrage erstellen

独立逆翻訳: 削除リクエスト用のコードを作成

逆翻訳者の注意: なし（正確性や自然さの保証ではない）

#### clubOnlineDeletionExpiry

訳文: Code gültig bis: {time}

独立逆翻訳: コードは{time}まで有効

逆翻訳者の注意: なし（正確性や自然さの保証ではない）

#### clubOnlineDeletionCopy

訳文: Code kopieren

独立逆翻訳: コードをコピー

逆翻訳者の注意: なし（正確性や自然さの保証ではない）

#### clubOnlineDeletionCopied

訳文: Code kopiert

独立逆翻訳: コードをコピーしました

逆翻訳者の注意: なし（正確性や自然さの保証ではない）

### tr

#### clubOnlineDeletionTitle

訳文: Çevrimiçi verileri silme

独立逆翻訳: オンラインデータの削除

逆翻訳者の注意: なし（正確性や自然さの保証ではない）

#### clubOnlineDeletionHelp

訳文: Önce oyuncu aramayı veya maçı bitirin. Bu kod, desteğin tüm Kulüplerinizdeki size ait kalan çevrimiçi maç haklarını, Elo puanlarını ve maç defteri verilerini silmesini sağlar. Kulüp üyelikleriniz, paylaşılan tek oyunculu oyun sonuçları ve diğer cihazlardaki veriler kalır. Kod oluşturmak hiçbir şeyi silmez. Kod 24 saat sonra geçersiz olur; yeni kod eskisini geçersiz kılar. {email} adresine yalnızca kodu gönderin, gizli anahtarları veya yedekleri asla göndermeyin. Silme işleminden sonra çevrimiçi oyun yeni bir hesapla başlar; eski maç hakları ve Elo puanları geri yüklenemez.

独立逆翻訳: まず、プレイヤー探し、または対戦を終了してください。このコードによって、サポートは、あなたのすべてのクラブにある、あなた自身の残りオンライン対戦権、Eloポイント、および対戦帳簿データを削除できます。クラブ会員資格、共有済みの一人用ゲームの結果、ほかのデバイス上のデータは残ります。コードを作成しても何も削除されません。コードは24時間後に無効になり、新しいコードは古いコードを無効にします。{email}のアドレスにはコードだけを送り、秘密鍵やバックアップは絶対に送らないでください。削除処理後、オンラインプレイは新しいアカウントで始まります。以前の対戦権とEloポイントは復元できません。

逆翻訳者の注意: なし（正確性や自然さの保証ではない）

#### clubOnlineDeletionCreate

訳文: Silme talebi kodu oluştur

独立逆翻訳: 削除申請コードを作成

逆翻訳者の注意: なし（正確性や自然さの保証ではない）

#### clubOnlineDeletionExpiry

訳文: Kodun son geçerlilik zamanı: {time}

独立逆翻訳: コードの最終有効日時：{time}

逆翻訳者の注意: なし（正確性や自然さの保証ではない）

#### clubOnlineDeletionCopy

訳文: Kodu kopyala

独立逆翻訳: コードをコピー

逆翻訳者の注意: なし（正確性や自然さの保証ではない）

#### clubOnlineDeletionCopied

訳文: Kod kopyalandı

独立逆翻訳: コードをコピーしました

逆翻訳者の注意: なし（正確性や自然さの保証ではない）
