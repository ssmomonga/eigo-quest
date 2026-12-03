/**
 * Eigo Quest — 教科書データ（試験用サンプル：中1英語 Unit 1〜6）
 *
 * ※ 現在はアプリ動作確認・試験用の問題データを収録しています。
 * 後日、教科書の画像を入手したら、このファイルの EIGO_QUEST_CHAPTERS 配列を
 * 教科書の内容に入れ替えてください。
 *
 * 各アイテムの `id` は学習履歴（過去10回分の正誤）およびフラグのキーとして使用されます。
 */
window.EIGO_QUEST_CHAPTERS = [
  {
    id: 'unit1',
    code: 'Unit 1',
    title: 'New Friends — はじめまして',
    description: 'be動詞（am / are / is）と自己紹介の基本表現',
    isSample: true,
    sentences: [
      {
        id: 'u1_s1',
        en: 'I am Ken.',
        ja: '私はケンです。',
        alts: {
          en: ["I'm Ken."],
          ja: ['わたしはケンです。', '僕はケンです。'],
        },
        note: "I am は I'm と短縮できます。",
      },
      {
        id: 'u1_s2',
        en: 'Nice to meet you.',
        ja: 'はじめまして。',
        alts: {
          ja: ['お会いできてうれしいです。', 'よろしく。'],
        },
        note: '初めて会ったときの定番のあいさつです。',
      },
      {
        id: 'u1_s3',
        en: 'I am from Japan.',
        ja: '私は日本出身です。',
        alts: {
          en: ["I'm from Japan."],
          ja: ['わたしは日本出身です。', '私は日本の出身です。'],
        },
        note: 'be from 〜 で「〜出身です」を表します。',
      },
      {
        id: 'u1_s4',
        en: 'Are you a student?',
        ja: 'あなたは生徒ですか。',
        alts: {
          ja: ['あなたは学生ですか。', '君は生徒ですか。'],
        },
        note: 'be動詞の疑問文は Are you 〜? の語順にします。',
      },
      {
        id: 'u1_s5',
        en: 'This is my friend, Emma.',
        ja: 'こちらは私の友達のエマです。',
        alts: {
          ja: ['これは私の友達のエマです。', 'こちらはわたしの友達のエマです。'],
        },
        note: '人を紹介するときは This is 〜. を使います。',
      },
      {
        id: 'u1_s6',
        en: 'She is not from Canada.',
        ja: '彼女はカナダ出身ではありません。',
        alts: {
          en: ["She isn't from Canada.", "She's not from Canada."],
          ja: ['彼女はカナダの出身ではありません。'],
        },
        note: 'be動詞の否定文は be動詞の後ろに not を置きます。',
      },
      {
        id: 'u1_s7',
        en: 'He is our English teacher.',
        ja: '彼は私たちの英語の先生です。',
        alts: {
          en: ["He's our English teacher."],
          ja: ['彼はわたしたちの英語の先生です。'],
        },
        note: 'our は「私たちの」を表します。',
      },
      {
        id: 'u1_s8',
        en: 'Is that your bag?',
        ja: 'あれはあなたのカバンですか。',
        alts: {
          ja: ['あれはあなたのかばんですか。', 'それはあなたのカバンですか。'],
        },
        note: '遠くのものを指すときは that を使います。',
      },
    ],
    words: [
      { id: 'u1_w1', en: 'friend', ja: '友達', pos: '名詞', alts: { ja: ['ともだち', '友人'] } },
      { id: 'u1_w2', en: 'student', ja: '生徒', pos: '名詞', alts: { ja: ['学生', 'せいと'] } },
      { id: 'u1_w3', en: 'teacher', ja: '先生', pos: '名詞', alts: { ja: ['教師', 'せんせい'] } },
      { id: 'u1_w4', en: 'Japan', ja: '日本', pos: '名詞', alts: { ja: ['にほん', 'にっぽん'] } },
      { id: 'u1_w5', en: 'from', ja: '〜出身で', pos: '前置詞', alts: { ja: ['〜から', '出身'] } },
      { id: 'u1_w6', en: 'name', ja: '名前', pos: '名詞', alts: { ja: ['なまえ'] } },
      { id: 'u1_w7', en: 'morning', ja: '朝', pos: '名詞', alts: { ja: ['あさ', '午前'] } },
      { id: 'u1_w8', en: 'meet', ja: '会う', pos: '動詞', alts: { ja: ['あう', '出会う'] } },
      { id: 'u1_w9', en: 'classmate', ja: 'クラスメート', pos: '名詞', alts: { ja: ['同級生', 'くらすめーと'] } },
      { id: 'u1_w10', en: 'country', ja: '国', pos: '名詞', alts: { ja: ['くに'] } },
    ],
  },
  {
    id: 'unit2',
    code: 'Unit 2',
    title: 'My Favorite Things — 好きなこと',
    description: '一般動詞（like / play / have）と疑問文・否定文',
    isSample: true,
    sentences: [
      {
        id: 'u2_s1',
        en: 'I like soccer.',
        ja: '私はサッカーが好きです。',
        alts: {
          ja: ['わたしはサッカーが好きです。'],
        },
        note: 'like は「〜が好き」を表す一般動詞です。',
      },
      {
        id: 'u2_s2',
        en: 'I play tennis after school.',
        ja: '私は放課後にテニスをします。',
        alts: {
          ja: ['わたしは放課後にテニスをします。'],
        },
        note: 'スポーツをするには play を使います。',
      },
      {
        id: 'u2_s3',
        en: 'Do you like music?',
        ja: 'あなたは音楽が好きですか。',
        alts: {
          ja: ['音楽は好きですか。'],
        },
        note: '一般動詞の疑問文は文頭に Do を置きます。',
      },
      {
        id: 'u2_s4',
        en: 'I do not have a dog.',
        ja: '私は犬を飼っていません。',
        alts: {
          en: ["I don't have a dog."],
          ja: ['私は犬を持っていません。', 'わたしは犬を飼っていません。'],
        },
        note: "do not は don't と短縮できます。",
      },
      {
        id: 'u2_s5',
        en: 'We study English every day.',
        ja: '私たちは毎日英語を勉強します。',
        alts: {
          ja: ['わたしたちは毎日英語を勉強します。'],
        },
        note: 'every day で「毎日」を表します。',
      },
      {
        id: 'u2_s6',
        en: 'What sport do you like?',
        ja: 'あなたは何のスポーツが好きですか。',
        alts: {
          ja: ['何のスポーツが好きですか。', 'どんなスポーツが好きですか。'],
        },
        note: 'What + 名詞 で「何の〜」と尋ねることができます。',
      },
      {
        id: 'u2_s7',
        en: 'I want a new bike.',
        ja: '私は新しい自転車が欲しいです。',
        alts: {
          ja: ['わたしは新しい自転車がほしいです。', '新しい自転車が欲しいです。'],
        },
        note: 'want は「〜が欲しい」を表す一般動詞です。',
      },
      {
        id: 'u2_s8',
        en: 'They eat lunch at school.',
        ja: '彼らは学校で昼食を食べます。',
        alts: {
          ja: ['彼らは学校でお昼ご飯を食べます。'],
        },
        note: 'at school で「学校で」を表します。',
      },
    ],
    words: [
      { id: 'u2_w1', en: 'like', ja: '〜が好きである', pos: '動詞', alts: { ja: ['好き', '好きだ', '〜を好む'] } },
      { id: 'u2_w2', en: 'play', ja: '（スポーツを）する', pos: '動詞', alts: { ja: ['する', '演奏する', '遊ぶ'] } },
      { id: 'u2_w3', en: 'study', ja: '勉強する', pos: '動詞', alts: { ja: ['べんきょうする', '学ぶ'] } },
      { id: 'u2_w4', en: 'music', ja: '音楽', pos: '名詞', alts: { ja: ['おんがく'] } },
      { id: 'u2_w5', en: 'soccer', ja: 'サッカー', pos: '名詞', alts: { ja: ['さっかー'] } },
      { id: 'u2_w6', en: 'school', ja: '学校', pos: '名詞', alts: { ja: ['がっこう'] } },
      { id: 'u2_w7', en: 'every day', ja: '毎日', pos: '表現', alts: { ja: ['まいにち'] } },
      { id: 'u2_w8', en: 'favorite', ja: 'お気に入りの', pos: '形容詞', alts: { ja: ['大好きな', '一番好きな'] } },
      { id: 'u2_w9', en: 'lunch', ja: '昼食', pos: '名詞', alts: { ja: ['お昼ご飯', 'ちゅうしょく', 'ランチ'] } },
      { id: 'u2_w10', en: 'after school', ja: '放課後に', pos: '表現', alts: { ja: ['放課後', 'ほうかご'] } },
    ],
  },
  {
    id: 'unit3',
    code: 'Unit 3',
    title: 'What Can You Do? — できること',
    description: '助動詞 can（肯定・否定・疑問）と日常の動作',
    isSample: true,
    sentences: [
      {
        id: 'u3_s1',
        en: 'I can swim well.',
        ja: '私は上手に泳ぐことができます。',
        alts: {
          ja: ['私は泳ぐのが上手です。', 'わたしは上手に泳ぐことができます。', '私は上手に泳げます。'],
        },
        note: 'can + 動詞の原形 で「〜できる」を表します。',
      },
      {
        id: 'u3_s2',
        en: 'She can play the piano.',
        ja: '彼女はピアノを弾くことができます。',
        alts: {
          ja: ['彼女はピアノを弾けます。', '彼女はピアノが弾けます。'],
        },
        note: '楽器を演奏するときは play the + 楽器名 にします。',
      },
      {
        id: 'u3_s3',
        en: 'Can you speak Japanese?',
        ja: 'あなたは日本語を話すことができますか。',
        alts: {
          ja: ['あなたは日本語を話せますか。', '日本語を話せますか。'],
        },
        note: 'can の疑問文は Can を主語の前に出します。',
      },
      {
        id: 'u3_s4',
        en: 'He cannot cook curry.',
        ja: '彼はカレーを作ることができません。',
        alts: {
          en: ["He can't cook curry.", 'He can not cook curry.'],
          ja: ['彼はカレーを料理できません。', '彼はカレーを作れません。'],
        },
        note: "cannot は can't と短縮できます。",
      },
      {
        id: 'u3_s5',
        en: 'You can use my pen.',
        ja: 'あなたは私のペンを使ってもよいです。',
        alts: {
          ja: ['私のペンを使っていいですよ。', 'あなたは私のペンを使うことができます。'],
        },
        note: 'can には「〜してもよい（許可）」の意味もあります。',
      },
      {
        id: 'u3_s6',
        en: 'What can we do for them?',
        ja: '私たちは彼らに何ができますか。',
        alts: {
          ja: ['私たちは彼らのために何ができますか。'],
        },
        note: 'What can + 主語 + do? で「何ができますか」と尋ねます。',
      },
      {
        id: 'u3_s7',
        en: 'Can I open the window?',
        ja: '窓を開けてもよいですか。',
        alts: {
          ja: ['窓を開けてもいいですか。', '私は窓を開けてもよいですか。'],
        },
        note: 'Can I 〜? で「〜してもよいですか」と許可を求められます。',
      },
      {
        id: 'u3_s8',
        en: 'My brother can run fast.',
        ja: '私の兄は速く走ることができます。',
        alts: {
          ja: ['私の弟は速く走ることができます。', '兄は速く走れます。'],
        },
        note: 'fast は「速く」を表す副詞です。',
      },
    ],
    words: [
      { id: 'u3_w1', en: 'swim', ja: '泳ぐ', pos: '動詞', alts: { ja: ['およぐ'] } },
      { id: 'u3_w2', en: 'speak', ja: '話す', pos: '動詞', alts: { ja: ['はなす', 'しゃべる'] } },
      { id: 'u3_w3', en: 'cook', ja: '料理する', pos: '動詞', alts: { ja: ['りょうりする', '作る'] } },
      { id: 'u3_w4', en: 'well', ja: '上手に', pos: '副詞', alts: { ja: ['じょうずに', 'よく'] } },
      { id: 'u3_w5', en: 'piano', ja: 'ピアノ', pos: '名詞', alts: { ja: ['ぴあの'] } },
      { id: 'u3_w6', en: 'use', ja: '使う', pos: '動詞', alts: { ja: ['つかう'] } },
      { id: 'u3_w7', en: 'Japanese', ja: '日本語', pos: '名詞', alts: { ja: ['にほんご', '日本人'] } },
      { id: 'u3_w8', en: 'run', ja: '走る', pos: '動詞', alts: { ja: ['はしる'] } },
      { id: 'u3_w9', en: 'window', ja: '窓', pos: '名詞', alts: { ja: ['まど'] } },
      { id: 'u3_w10', en: 'fast', ja: '速く', pos: '副詞', alts: { ja: ['はやく', '速い'] } },
    ],
  },
  {
    id: 'unit4',
    code: 'Unit 4',
    title: 'Daily Life — 毎日のくらし',
    description: '三人称単数現在形（-s / -es）と does / doesn\'t',
    isSample: true,
    sentences: [
      {
        id: 'u4_s1',
        en: 'He gets up at six.',
        ja: '彼は6時に起きます。',
        alts: {
          ja: ['彼は六時に起きます。'],
        },
        note: '主語が三人称単数（he / she など）のとき、動詞に s をつけます。',
      },
      {
        id: 'u4_s2',
        en: 'She walks to school every morning.',
        ja: '彼女は毎朝歩いて学校へ行きます。',
        alts: {
          ja: ['彼女は毎朝学校へ歩いて行きます。'],
        },
        note: 'walk to 〜 で「〜へ歩いて行く」を表します。',
      },
      {
        id: 'u4_s3',
        en: 'Does Ken play basketball?',
        ja: 'ケンはバスケットボールをしますか。',
        alts: {
          ja: ['ケンはバスケをしますか。'],
        },
        note: '三人称単数の疑問文は Does を先頭に置き、動詞は原形にします。',
      },
      {
        id: 'u4_s4',
        en: 'She does not watch TV at night.',
        ja: '彼女は夜にテレビを見ません。',
        alts: {
          en: ["She doesn't watch TV at night."],
          ja: ['彼女は夜テレビを見ません。'],
        },
        note: "does not は doesn't と短縮でき、後ろの動詞は原形になります。",
      },
      {
        id: 'u4_s5',
        en: 'My father has a red car.',
        ja: '私の父は赤い車を持っています。',
        alts: {
          ja: ['父は赤い車を持っています。'],
        },
        note: 'have の三人称単数現在形は has になります。',
      },
      {
        id: 'u4_s6',
        en: 'What time does the class start?',
        ja: '授業は何時に始まりますか。',
        alts: {
          ja: ['その授業は何時に始まりますか。'],
        },
        note: 'What time 〜? で「何時に〜？」と尋ねます。',
      },
      {
        id: 'u4_s7',
        en: 'Yumi studies math after dinner.',
        ja: 'ユミは夕食のあとに数学を勉強します。',
        alts: {
          ja: ['ユミは夕食後に数学を勉強します。'],
        },
        note: '子音字 + y で終わる動詞は y を i に変えて es をつけます（studies）。',
      },
      {
        id: 'u4_s8',
        en: 'He always reads books in the library.',
        ja: '彼はいつも図書館で本を読みます。',
        alts: {
          ja: ['彼はいつも図書館で読書します。'],
        },
        note: 'always（いつも）は一般動詞の前に置きます。',
      },
    ],
    words: [
      { id: 'u4_w1', en: 'get up', ja: '起きる', pos: '表現', alts: { ja: ['おきる', '起床する'] } },
      { id: 'u4_w2', en: 'walk', ja: '歩く', pos: '動詞', alts: { ja: ['あるく'] } },
      { id: 'u4_w3', en: 'watch', ja: '見る', pos: '動詞', alts: { ja: ['みる', '観る'] } },
      { id: 'u4_w4', en: 'dinner', ja: '夕食', pos: '名詞', alts: { ja: ['晩ご飯', 'ゆうしょく', 'ディナー'] } },
      { id: 'u4_w5', en: 'math', ja: '数学', pos: '名詞', alts: { ja: ['すうがく', '算数'] } },
      { id: 'u4_w6', en: 'library', ja: '図書館', pos: '名詞', alts: { ja: ['としょかん'] } },
      { id: 'u4_w7', en: 'always', ja: 'いつも', pos: '副詞', alts: { ja: ['常に'] } },
      { id: 'u4_w8', en: 'start', ja: '始まる', pos: '動詞', alts: { ja: ['はじまる', '始める'] } },
      { id: 'u4_w9', en: 'read', ja: '読む', pos: '動詞', alts: { ja: ['よむ'] } },
      { id: 'u4_w10', en: 'night', ja: '夜', pos: '名詞', alts: { ja: ['よる'] } },
    ],
  },
  {
    id: 'unit5',
    code: 'Unit 5',
    title: 'What Are You Doing? — いま何してる？',
    description: '現在進行形（be動詞 + -ing）と疑問詞（Where / Who / When）',
    isSample: true,
    sentences: [
      {
        id: 'u5_s1',
        en: 'I am listening to music now.',
        ja: '私は今音楽を聴いています。',
        alts: {
          en: ["I'm listening to music now."],
          ja: ['私はいま音楽を聞いています。'],
        },
        note: 'be動詞 + 動詞のing形 で「〜しているところです」を表します。',
      },
      {
        id: 'u5_s2',
        en: 'What are you doing?',
        ja: 'あなたは何をしていますか。',
        alts: {
          ja: ['何をしているのですか。', 'いま何してるの。'],
        },
        note: '現在進行形の疑問文は be動詞を主語の前に出します。',
      },
      {
        id: 'u5_s3',
        en: 'She is making breakfast in the kitchen.',
        ja: '彼女は台所で朝食を作っています。',
        alts: {
          en: ["She's making breakfast in the kitchen."],
          ja: ['彼女はキッチンで朝ご飯を作っています。'],
        },
        note: 'make のように e で終わる動詞は e を取って ing をつけます（making）。',
      },
      {
        id: 'u5_s4',
        en: 'They are not playing games now.',
        ja: '彼らは今ゲームをしていません。',
        alts: {
          en: ["They aren't playing games now.", "They're not playing games now."],
          ja: ['彼らは今ゲームで遊んでいません。'],
        },
        note: '現在進行形の否定文は be動詞の後ろに not を置きます。',
      },
      {
        id: 'u5_s5',
        en: 'Where is your sister?',
        ja: 'あなたの姉はどこにいますか。',
        alts: {
          ja: ['あなたの妹はどこにいますか。', 'お姉さんはどこですか。'],
        },
        note: 'Where 〜? で場所を尋ねます。',
      },
      {
        id: 'u5_s6',
        en: 'Who is that boy?',
        ja: 'あの少年は誰ですか。',
        alts: {
          ja: ['あの男の子はだれですか。'],
        },
        note: 'Who 〜? で「誰」を尋ねます。',
      },
      {
        id: 'u5_s7',
        en: 'When is your birthday?',
        ja: 'あなたの誕生日はいつですか。',
        alts: {
          ja: ['誕生日はいつですか。'],
        },
        note: 'When 〜? で「いつ」を尋ねます。',
      },
      {
        id: 'u5_s8',
        en: 'He is taking pictures in the park.',
        ja: '彼は公園で写真を撮っています。',
        alts: {
          en: ["He's taking pictures in the park."],
          ja: ['彼は公園で写真を撮影しています。'],
        },
        note: 'take pictures で「写真を撮る」という表現になります。',
      },
    ],
    words: [
      { id: 'u5_w1', en: 'listen', ja: '聴く', pos: '動詞', alts: { ja: ['聞く', 'きく'] } },
      { id: 'u5_w2', en: 'breakfast', ja: '朝食', pos: '名詞', alts: { ja: ['朝ご飯', 'ちょうしょく'] } },
      { id: 'u5_w3', en: 'kitchen', ja: '台所', pos: '名詞', alts: { ja: ['キッチン', 'だいどころ'] } },
      { id: 'u5_w4', en: 'park', ja: '公園', pos: '名詞', alts: { ja: ['こうえん'] } },
      { id: 'u5_w5', en: 'picture', ja: '写真', pos: '名詞', alts: { ja: ['絵', 'しゃしん'] } },
      { id: 'u5_w6', en: 'birthday', ja: '誕生日', pos: '名詞', alts: { ja: ['たんじょうび'] } },
      { id: 'u5_w7', en: 'where', ja: 'どこに', pos: '疑問詞', alts: { ja: ['どこ', 'どこで'] } },
      { id: 'u5_w8', en: 'when', ja: 'いつ', pos: '疑問詞', alts: { ja: ['いつの'] } },
      { id: 'u5_w9', en: 'who', ja: '誰', pos: '疑問詞', alts: { ja: ['だれ', '誰が'] } },
      { id: 'u5_w10', en: 'now', ja: '今', pos: '副詞', alts: { ja: ['いま', '現在'] } },
    ],
  },
  {
    id: 'unit6',
    code: 'Unit 6',
    title: 'Last Weekend — 先週末のできごと',
    description: '一般動詞の過去形（規則・不規則）と be動詞の過去形',
    isSample: true,
    sentences: [
      {
        id: 'u6_s1',
        en: 'I visited Kyoto last Sunday.',
        ja: '私は先週の日曜日に京都を訪れました。',
        alts: {
          ja: ['先週の日曜日に京都へ行きました。', '私はこの前の日曜日に京都を訪れました。'],
        },
        note: '規則動詞は語尾に ed をつけて過去形にします（visited）。',
      },
      {
        id: 'u6_s2',
        en: 'We enjoyed the school festival.',
        ja: '私たちは文化祭を楽しみました。',
        alts: {
          ja: ['私たちは学園祭を楽しみました。'],
        },
        note: 'enjoy は過去形になると enjoyed になります。',
      },
      {
        id: 'u6_s3',
        en: 'Did you watch the soccer game yesterday?',
        ja: 'あなたは昨日サッカーの試合を見ましたか。',
        alts: {
          ja: ['昨日サッカーの試合を観ましたか。'],
        },
        note: '過去形の疑問文は Did を文頭に置き、動詞は原形に戻します。',
      },
      {
        id: 'u6_s4',
        en: 'I did not go to the museum.',
        ja: '私は博物館に行きませんでした。',
        alts: {
          en: ["I didn't go to the museum."],
          ja: ['私は美術館に行きませんでした。'],
        },
        note: "did not は didn't と短縮でき、動詞は原形（go）にします。",
      },
      {
        id: 'u6_s5',
        en: 'She went to the sea with her family.',
        ja: '彼女は家族と海へ行きました。',
        alts: {
          ja: ['彼女は家族と一緒に海へ行きました。'],
        },
        note: 'went は go の不規則な過去形です。',
      },
      {
        id: 'u6_s6',
        en: 'He ate ramen for lunch.',
        ja: '彼は昼食にラーメンを食べました。',
        alts: {
          ja: ['彼はお昼ご飯にラーメンを食べました。'],
        },
        note: 'ate は eat の過去形です。',
      },
      {
        id: 'u6_s7',
        en: 'It was sunny yesterday.',
        ja: '昨日は晴れでした。',
        alts: {
          ja: ['昨日は晴れていました。'],
        },
        note: 'is の過去形は was です。天気を表す主語には It を使います。',
      },
      {
        id: 'u6_s8',
        en: 'We were very happy.',
        ja: '私たちはとても幸せでした。',
        alts: {
          ja: ['私たちはとてもうれしかったです。'],
        },
        note: 'are の過去形は were です。',
      },
    ],
    words: [
      { id: 'u6_w1', en: 'yesterday', ja: '昨日', pos: '副詞', alts: { ja: ['きのう'] } },
      { id: 'u6_w2', en: 'weekend', ja: '週末', pos: '名詞', alts: { ja: ['しゅうまつ'] } },
      { id: 'u6_w3', en: 'visit', ja: '訪れる', pos: '動詞', alts: { ja: ['訪問する', 'おとずれる'] } },
      { id: 'u6_w4', en: 'enjoy', ja: '楽しむ', pos: '動詞', alts: { ja: ['たのしむ'] } },
      { id: 'u6_w5', en: 'museum', ja: '博物館', pos: '名詞', alts: { ja: ['美術館', 'はくぶつかん'] } },
      { id: 'u6_w6', en: 'family', ja: '家族', pos: '名詞', alts: { ja: ['かぞく'] } },
      { id: 'u6_w7', en: 'sea', ja: '海', pos: '名詞', alts: { ja: ['うみ'] } },
      { id: 'u6_w8', en: 'sunny', ja: '晴れの', pos: '形容詞', alts: { ja: ['晴れた', 'はれ'] } },
      { id: 'u6_w9', en: 'festival', ja: '祭り', pos: '名詞', alts: { ja: ['お祭り', 'フェスティバル', 'まつり'] } },
      { id: 'u6_w10', en: 'happy', ja: '幸せな', pos: '形容詞', alts: { ja: ['うれしい', '楽しい', 'ハッピー'] } },
    ],
  },
];
