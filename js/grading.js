/**
 * Eigo Quest — 出題生成・採点・選択肢生成・ヒント・発音ヘルパー
 */
(function (global) {
  'use strict';

  const PATTERNS = {
    en_to_ja_sentence: {
      id: 'en_to_ja_sentence',
      label: '英文の和訳',
      shortLabel: '英文→和訳',
      kind: 'sentence',
      promptLang: 'en',
      answerLang: 'ja',
      allowedInputModes: ['choice'],
      description: '英語の文章の意味を答えます（選択式のみ）',
    },
    ja_to_en_sentence: {
      id: 'ja_to_en_sentence',
      label: '日本語の文章の英訳',
      shortLabel: '和文→英訳',
      kind: 'sentence',
      promptLang: 'ja',
      answerLang: 'en',
      allowedInputModes: ['choice', 'typing'],
      description: '日本語の文章を英語で答えます（選択式・文字入力式）',
    },
    en_to_ja_word: {
      id: 'en_to_ja_word',
      label: '単語の和訳',
      shortLabel: '英単語→和訳',
      kind: 'word',
      promptLang: 'en',
      answerLang: 'ja',
      allowedInputModes: ['choice'],
      description: '英単語の意味を答えます（選択式のみ）',
    },
    ja_to_en_word: {
      id: 'ja_to_en_word',
      label: '日本語の単語の英訳',
      shortLabel: '日本語→英単語',
      kind: 'word',
      promptLang: 'ja',
      answerLang: 'en',
      allowedInputModes: ['choice', 'typing'],
      description: '日本語にあたる英単語を答えます（選択式・文字入力式）',
    },
    en_to_ja_idiom: {
      id: 'en_to_ja_idiom',
      label: '熟語の和訳',
      shortLabel: '熟語→和訳',
      kind: 'idiom',
      promptLang: 'en',
      answerLang: 'ja',
      allowedInputModes: ['choice'],
      description: '英語の熟語の意味を答えます（選択式のみ）',
    },
    ja_to_en_idiom: {
      id: 'ja_to_en_idiom',
      label: '日本語の熟語の英訳',
      shortLabel: '日本語→熟語',
      kind: 'idiom',
      promptLang: 'ja',
      answerLang: 'en',
      allowedInputModes: ['choice', 'typing'],
      description: '日本語にあたる英語の熟語を答えます（選択式・文字入力式）',
    },
  };

  const PATTERN_ORDER = [
    'en_to_ja_sentence',
    'ja_to_en_sentence',
    'en_to_ja_word',
    'ja_to_en_word',
    'en_to_ja_idiom',
    'ja_to_en_idiom',
  ];

  const FALLBACK_JSON_ID_REGEX = /^j[1-3]-(GR|P(0[1-9]|1[0-9])|WM)-0[1-9]-[0-9]{3}$/;

  function isJsonQuestionId(id) {
    const bank = global.EigoQuestionBank;
    if (bank && typeof bank.isJsonQuestionId === 'function') {
      return bank.isJsonQuestionId(id);
    }
    return typeof id === 'string' && FALLBACK_JSON_ID_REGEX.test(id);
  }

  function isValidFixedChoiceList(choices, answer) {
    const bank = global.EigoQuestionBank;
    if (bank && typeof bank.isValidFixedChoices === 'function') {
      return bank.isValidFixedChoices(choices, answer);
    }
    if (!Array.isArray(choices) || choices.length !== 4) return false;
    if (typeof answer !== 'string' || !answer) return false;
    const seen = new Set();
    for (const c of choices) {
      if (typeof c !== 'string' || !c || seen.has(c)) return false;
      seen.add(c);
    }
    return seen.has(answer);
  }

  function normalizeDifficulty(val) {
    const bank = global.EigoQuestionBank;
    if (bank && typeof bank.normalizeDifficulty === 'function') {
      return bank.normalizeDifficulty(val);
    }
    return typeof val === 'number' && Number.isInteger(val) && val >= 1 && val <= 3 ? val : 2;
  }

  // 英語の短縮形を標準形に正規化して、短縮形・非短縮形のどちらも正解扱いにする
  const CONTRACTION_REPLACEMENTS = [
    [/\bi'm\b/g, 'i am'],
    [/\byou're\b/g, 'you are'],
    [/\bhe's\b/g, 'he is'],
    [/\bshe's\b/g, 'she is'],
    [/\bit's\b/g, 'it is'],
    [/\bwe're\b/g, 'we are'],
    [/\bthey're\b/g, 'they are'],
    [/\bthat's\b/g, 'that is'],
    [/\bwhat's\b/g, 'what is'],
    [/\bwho's\b/g, 'who is'],
    [/\bwhere's\b/g, 'where is'],
    [/\bthere's\b/g, 'there is'],
    [/\bisn't\b/g, 'is not'],
    [/\baren't\b/g, 'are not'],
    [/\bwasn't\b/g, 'was not'],
    [/\bweren't\b/g, 'were not'],
    [/\bdon't\b/g, 'do not'],
    [/\bdoesn't\b/g, 'does not'],
    [/\bdidn't\b/g, 'did not'],
    [/\bcan't\b/g, 'cannot'],
    [/\bcan not\b/g, 'cannot'],
    [/\bwon't\b/g, 'will not'],
    [/\blet's\b/g, 'let us'],
  ];

  function normalizeEnglish(str) {
    if (!str) return '';
    let s = String(str)
      .replace(/[’‘`]/g, "'")
      .replace(/[“”]/g, '"')
      .replace(/　/g, ' ')
      .trim()
      .toLowerCase();

    for (const [regex, replacement] of CONTRACTION_REPLACEMENTS) {
      s = s.replace(regex, replacement);
    }

    // 句読点・記号・熟語プレースホルダ（~ / ～ / 〜）を柔軟に吸収（単語間のスペースは1つに統一）
    s = s
      .replace(/[~～〜]/g, ' ')
      .replace(/[.,!?;:]+$/g, '')
      .replace(/,/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    return s;
  }

  function normalizeJapanese(str) {
    if (!str) return '';
    return String(str)
      .replace(/[\s　]+/g, '')
      .replace(/[。、.,!?！？・〜～「」『』（）()]/g, '')
      .trim()
      .toLowerCase();
  }

  function buildQuestion(chapter, item, patternId) {
    const pattern = PATTERNS[patternId];
    const prompt =
      item.source === 'bundle' && typeof item.prompt === 'string'
        ? item.prompt
        : pattern.promptLang === 'en'
          ? item.en
          : item.ja;
    const answer =
      item.source === 'bundle' && typeof item.answer === 'string'
        ? item.answer
        : pattern.answerLang === 'en'
          ? item.en
          : item.ja;
    const altAnswers = (item.alts && item.alts[pattern.answerLang]) || [];
    const key = isJsonQuestionId(item.id)
      ? item.id
      : global.EigoStorage.makeQuestionKey(item.id, patternId);

    const fixedChoices = isValidFixedChoiceList(item.fixedChoices, answer)
      ? item.fixedChoices.slice()
      : isValidFixedChoiceList(item.choices, answer)
        ? item.choices.slice()
        : null;
    const pairChoices = isValidFixedChoiceList(item.pairChoices, answer)
      ? item.pairChoices.slice()
      : null;
    const lockedInputMode =
      item.inputMode === 'choice' || item.inputMode === 'typing' ? item.inputMode : null;

    return {
      key,
      itemId: item.id,
      chapterId: chapter.id,
      chapterCode: chapter.code,
      chapterTitle: chapter.title,
      patternId,
      pattern,
      kind: pattern.kind,
      prompt,
      answer,
      altAnswers,
      en: item.en,
      ja: item.ja,
      pos: item.pos || null,
      note: item.note || null,
      enabled: item.enabled !== false,
      difficulty: normalizeDifficulty(item.difficulty),
      fixedChoices,
      pairChoices,
      lockedInputMode,
    };
  }

  function getChapterItemsByKind(chapter, kind) {
    if (!chapter || typeof chapter !== 'object') return [];
    if (kind === 'sentence') return Array.isArray(chapter.sentences) ? chapter.sentences : [];
    if (kind === 'idiom') return Array.isArray(chapter.idioms) ? chapter.idioms : [];
    return Array.isArray(chapter.words) ? chapter.words : [];
  }

  function buildQuestionPool(chapters, selectedChapterIds, selectedPatternIds, options) {
    const chapterSet = new Set(selectedChapterIds);
    const inputModeFilter =
      options && options.inputModes
        ? options.inputModes instanceof Set
          ? options.inputModes
          : new Set(Array.isArray(options.inputModes) ? options.inputModes : [])
        : null;
    const pool = [];

    for (const chapter of chapters) {
      if (!chapterSet.has(chapter.id)) continue;

      for (const patternId of selectedPatternIds) {
        const pattern = PATTERNS[patternId];
        if (!pattern) continue;
        const sourceList = getChapterItemsByKind(chapter, pattern.kind);
        for (const item of sourceList) {
          if (!item || item.enabled === false) continue;
          if (item.patternId && item.patternId !== patternId) continue;
          if (inputModeFilter && item.inputMode && !inputModeFilter.has(item.inputMode)) continue;
          pool.push(buildQuestion(chapter, item, patternId));
        }
      }
    }

    return pool;
  }

  // 日本語の表記揺れ（語順・助詞・敬体/常体・ひらがな/漢字）を吸収する採点ロジック
  const JA_SYNONYM_REPLACEMENTS = [
    [/わたしたち|ぼくたち|僕たち/g, '私たち'],
    [/わたし|ぼく|僕|おれ|俺/g, '私'],
    [/きみ|君/g, 'あなた'],
    [/ともだち|友人/g, '友達'],
    [/せいと|学生/g, '生徒'],
    [/せんせい|教師/g, '先生'],
    [/まいにち/g, '毎日'],
    [/まいあさ/g, '毎朝'],
    [/きのう/g, '昨日'],
    [/いま/g, '今'],
    [/だれ/g, '誰'],
    [/六時/g, '6時'],
    [/かばん|鞄/g, 'カバン'],
    [/朝ご飯|朝ごはん|あさごはん/g, '朝食'],
    [/お昼ご飯|昼ご飯|お昼ごはん|ランチ/g, '昼食'],
    [/晩ご飯|晩ごはん|夕飯|ディナー/g, '夕食'],
    [/キッチン|だいどころ/g, '台所'],
    [/バスケ(?!ット)/g, 'バスケットボール'],
    [/学園祭/g, '文化祭'],
    [/美術館/g, '博物館'],
    [/お姉さん|妹/g, '姉'],
    [/お兄さん|弟/g, '兄'],
    [/ほしい/g, '欲しい'],
    [/うれしい|嬉しい/g, '幸せ'],
    [/すごく|たいへん/g, 'とても'],
    [/一緒に/g, 'と'],
    [/のあとに|のあと|の後で|の後に/g, '後'],
    [/観(?=る|ます|まし|ませ|ない|た|て)/g, '見'],
    [/聞(?=く|き|け|い)/g, '聴'],
    [/いく(?=$|。|？|\?)/g, '行く'],
    [/みる(?=$|。|？|\?)/g, '見る'],
    [/きく(?=$|。|？|\?)/g, '聴く'],
    [/料理(?=する|します|でき|し)/g, '作'],
    [/読書(?=する|します|し)/g, '本を読'],
    [/撮影(?=する|します|し)/g, '撮'],
    [/飼っ/g, '持っ'],
  ];

  function detectJaFeatures(rawStr) {
    const s = String(rawStr || '').trim();
    let clean = normalizeJapanese(s);
    for (const [re, rep] of JA_SYNONYM_REPLACEMENTS) {
      clean = clean.replace(re, rep);
    }

    const isQuestion = /[?？]$/.test(s) || /(ですか|ますか|ましたか|でしたか|ませんか|ないか|かな|のか|の)$/.test(clean);
    const isNegative = /(ありません|ではない|じゃない|ません|ない|なかった|できません|できない|できないか|いない|いません)/.test(clean);
    const isPast = /(ました|でした|だった|なかった|かった|行った|見た|聴いた|食べた|泳いだ|走った|弾いた|話した|作った|起きた|歩いた|読んだ|訪れた|楽しんだ|した|いた)(?:か|の)?$/.test(clean);

    let subject = null;
    if (/私たち/.test(clean)) subject = 'we';
    else if (/彼ら/.test(clean)) subject = 'they';
    else if (/彼女/.test(clean)) subject = 'she';
    else if (/あなた|君|きみ/.test(clean)) subject = 'you';
    else if (/私|わたし|僕|ぼく/.test(clean)) subject = 'i';
    else if (/彼/.test(clean)) subject = 'he';

    return { isQuestion, isNegative, isPast, subject };
  }

  function canonicalizeJaContent(str) {
    let s = normalizeJapanese(str);
    for (const [re, rep] of JA_SYNONYM_REPLACEMENTS) {
      s = s.replace(re, rep);
    }

    // 敬体・常体・可能表現・進行表現の語尾を語幹レベルに統一
    s = s
      .replace(/ことができますか?$|ことができませんか?$|ことができる$|ことができない$/g, '')
      .replace(/てもよいですか?$|てもいいですか?$|ていいですよ$|ていい$/g, '')
      .replace(/ではありませんでした$|ではありません$|ではない$|じゃない$|でした$|だった$|ですか?$|です$|だ$/g, '')
      .replace(/ていません$|ていない$|ていました$|ていた$|ていますか?$|ている$/g, '')
      .replace(/ませんでしたか?$|ませんでした$|ません$|なかった$|ない$/g, '')
      .replace(/ましたか?$|ました$|ますか?$|ます$/g, '')
      // よく使う動詞の活用語尾を語幹へ正規化（行く/行きます/行った → 行 等）
      .replace(/泳[ぐぎげい](?:だ)?/g, '泳')
      .replace(/弾[くきけい](?:た)?/g, '弾')
      .replace(/話[すしせ](?:た)?/g, '話')
      .replace(/作[るりれっ](?:た)?/g, '作')
      .replace(/使[ういえっ](?:た)?/g, '使')
      .replace(/走[るりれっ](?:た)?/g, '走')
      .replace(/行[くきけっ](?:た)?/g, '行')
      .replace(/起[きるき](?:た)?/g, '起')
      .replace(/歩[くきい](?:て|た)?/g, '歩')
      .replace(/見[るた]?/g, '見')
      .replace(/聴[くきい](?:て|た)?/g, '聴')
      .replace(/読[むみん](?:だ)?/g, '読')
      .replace(/食[べるべ](?:た)?/g, '食')
      .replace(/開[けるけ](?:て|た)?/g, '開')
      .replace(/訪[れるれ](?:た)?/g, '訪')
      .replace(/楽[しむしみしん](?:だ)?/g, '楽')
      .replace(/始[まるまりまっ](?:た)?/g, '始')
      .replace(/持[つちっ](?:て|た)?/g, '持')
      .replace(/撮[るりっ](?:て|た)?/g, '撮')
      .replace(/勉強(?:する|し|した)?/g, '勉強')
      .replace(/(?:する|した|して|し)$/g, '');

    // 助詞の揺れ（へ / に / まで / は / が / を / で / の / と / も / から）を除去して内容語のみにする
    s = s
      .replace(/まで|から/g, '')
      .replace(/[はがをにへでのとも]/g, '');

    return s;
  }

  function charMultisetOverlap(a, b) {
    if (!a || !b) return 0;
    const countA = new Map();
    for (const ch of a) countA.set(ch, (countA.get(ch) || 0) + 1);
    const countB = new Map();
    for (const ch of b) countB.set(ch, (countB.get(ch) || 0) + 1);

    let overlap = 0;
    for (const [ch, cnt] of countA.entries()) {
      if (countB.has(ch)) overlap += Math.min(cnt, countB.get(ch));
    }
    return (2 * overlap) / (a.length + b.length);
  }

  function isJapaneseFlexibleMatch(targetAnswer, userRaw) {
    const fTarget = detectJaFeatures(targetAnswer);
    const fUser = detectJaFeatures(userRaw);

    // 疑問・否定・時制・明示的な主語が違う場合は誤答とする
    if (fTarget.isQuestion !== fUser.isQuestion) return false;
    if (fTarget.isNegative !== fUser.isNegative) return false;
    if (fTarget.isPast !== fUser.isPast) return false;
    if (fTarget.subject && fUser.subject && fTarget.subject !== fUser.subject) return false;

    const cTarget = canonicalizeJaContent(targetAnswer);
    const cUser = canonicalizeJaContent(userRaw);
    if (!cTarget || !cUser) return false;
    if (cTarget === cUser) return true;

    // 語順の違いを許容するため、内容文字のマルチセット一致率で判定
    // 主語省略（私は / あなたは）の場合も考慮して比較
    const variantsTarget = [cTarget];
    if (cTarget.startsWith('私')) variantsTarget.push(cTarget.slice(1));
    if (cTarget.startsWith('あなた')) variantsTarget.push(cTarget.slice(3));

    for (const vt of variantsTarget) {
      if (!vt) continue;
      if (vt === cUser) return true;
      const score = charMultisetOverlap(vt, cUser);
      if (score >= 0.86) return true;
    }

    return false;
  }

  function checkTypedAnswer(question, userInput) {
    const raw = String(userInput || '').trim();
    if (!raw) return false;

    const isEnglish = question.pattern.answerLang === 'en';
    const normalize = isEnglish ? normalizeEnglish : normalizeJapanese;
    const normalizedInput = normalize(raw);
    if (!normalizedInput) return false;

    const accepted = [question.answer, ...(question.altAnswers || [])];
    if (accepted.some((ans) => normalize(ans) === normalizedInput)) {
      return true;
    }

    // 日本語の文章・単語解答では、語順・助詞・敬体/常体などの表記揺れを柔軟に正解扱い
    if (!isEnglish) {
      return accepted.some((ans) => isJapaneseFlexibleMatch(ans, raw));
    }

    return false;
  }

  function shuffleArray(arr) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  // 単語の紛らわしい候補（同じ品詞・似た綴り/意味カテゴリ）
  const WORD_CONFUSABLES_EN = {
    friend: ['family', 'father', 'classmate', 'friday'],
    student: ['teacher', 'study', 'school', 'classmate'],
    teacher: ['student', 'father', 'mother', 'classmate'],
    Japan: ['Japanese', 'Canada', 'America', 'China'],
    from: ['for', 'front', 'with', 'into'],
    name: ['game', 'same', 'time', 'home'],
    morning: ['evening', 'afternoon', 'night', 'Monday'],
    meet: ['mean', 'make', 'eat', 'read'],
    classmate: ['classroom', 'student', 'teacher', 'friend'],
    country: ['city', 'town', 'county', 'world'],
    like: ['live', 'look', 'love', 'lake'],
    play: ['plan', 'stay', 'pay', 'pray'],
    study: ['start', 'stay', 'student', 'stand'],
    music: ['museum', 'movie', 'magic', 'math'],
    soccer: ['tennis', 'baseball', 'sister', 'summer'],
    school: ['class', 'library', 'store', 'sport'],
    'every day': ['every week', 'every night', 'after school', 'yesterday'],
    favorite: ['famous', 'family', 'festival', 'friendly'],
    lunch: ['breakfast', 'dinner', 'library', 'light'],
    'after school': ['at school', 'before school', 'every day', 'every morning'],
    swim: ['sing', 'sleep', 'run', 'swing'],
    speak: ['read', 'write', 'listen', 'sport'],
    cook: ['look', 'book', 'cool', 'eat'],
    well: ['will', 'wall', 'fast', 'very'],
    piano: ['guitar', 'violin', 'picture', 'park'],
    use: ['make', 'take', 'have', 'see'],
    Japanese: ['Japan', 'English', 'Chinese', 'Canada'],
    run: ['walk', 'swim', 'read', 'sun'],
    window: ['winter', 'door', 'wall', 'wind'],
    fast: ['first', 'last', 'past', 'well'],
    'get up': ['stand up', 'wake up', 'sit down', 'go out'],
    walk: ['work', 'watch', 'wash', 'talk'],
    watch: ['wash', 'walk', 'match', 'catch'],
    dinner: ['lunch', 'breakfast', 'winter', 'dish'],
    math: ['music', 'science', 'month', 'mouth'],
    library: ['museum', 'hospital', 'station', 'kitchen'],
    always: ['usually', 'often', 'sometimes', 'already'],
    start: ['study', 'stay', 'stand', 'stop'],
    read: ['write', 'speak', 'listen', 'red'],
    night: ['light', 'right', 'morning', 'evening'],
    listen: ['look', 'watch', 'speak', 'visit'],
    breakfast: ['lunch', 'dinner', 'bread', 'break'],
    kitchen: ['chicken', 'garden', 'bedroom', 'library'],
    park: ['part', 'dark', 'past', 'port'],
    picture: ['piano', 'photo', 'letter', 'poster'],
    birthday: ['holiday', 'Sunday', 'yesterday', 'everyday'],
    where: ['when', 'who', 'what', 'which'],
    when: ['where', 'who', 'what', 'why'],
    who: ['how', 'what', 'where', 'when'],
    now: ['new', 'not', 'how', 'soon'],
    yesterday: ['today', 'tomorrow', 'weekend', 'everyday'],
    weekend: ['weekday', 'yesterday', 'holiday', 'Sunday'],
    visit: ['watch', 'enjoy', 'listen', 'start'],
    enjoy: ['visit', 'study', 'like', 'want'],
    museum: ['music', 'library', 'station', 'market'],
    family: ['friend', 'father', 'famous', 'favorite'],
    sea: ['sky', 'see', 'sun', 'season'],
    sunny: ['rainy', 'cloudy', 'windy', 'Sunday'],
    festival: ['favorite', 'family', 'holiday', 'concert'],
    happy: ['hungry', 'heavy', 'healthy', 'angry'],
  };

  const WORD_CONFUSABLES_JA = {
    友達: ['家族', 'クラスメート', '先生'],
    生徒: ['先生', '友達', 'クラスメート'],
    先生: ['生徒', '友達', 'クラスメート'],
    日本: ['日本語', '国', '世界'],
    '〜出身で': ['〜のために', '〜と一緒に', '〜のそばに'],
    名前: ['年齢', '住所', '番号'],
    朝: ['夜', '夕方', '昼'],
    会う: ['話す', '見る', '訪れる'],
    クラスメート: ['友達', '生徒', '先生'],
    国: ['町', '世界', '学校'],
    '〜が好きである': ['〜が欲しい', '〜を持っている', '〜を楽しむ'],
    '（スポーツを）する': ['勉強する', '走る', '泳ぐ'],
    勉強する: ['練習する', '始める', '読む'],
    音楽: ['数学', '英語', '美術'],
    サッカー: ['テニス', 'バスケットボール', '野球'],
    学校: ['図書館', '公園', '博物館'],
    毎日: ['毎朝', '週末', '昨日'],
    お気に入りの: ['有名な', '新しい', '幸せな'],
    昼食: ['朝食', '夕食', '料理'],
    放課後に: ['毎日', '毎朝', '週末に'],
    泳ぐ: ['走る', '歩く', '話す'],
    話す: ['聴く', '読む', '会う'],
    料理する: ['勉強する', '使う', '楽しむ'],
    上手に: ['速く', 'いつも', 'とても'],
    ピアノ: ['ギター', '音楽', '写真'],
    使う: ['作る', '持つ', '買う'],
    日本語: ['日本', '英語', '国'],
    走る: ['歩く', '泳ぐ', '起きる'],
    窓: ['ドア', '部屋', '机'],
    速く: ['上手に', 'いつも', '今'],
    起きる: ['寝る', '歩く', '始まる'],
    歩く: ['走る', '泳ぐ', '訪れる'],
    見る: ['聴く', '読む', '話す'],
    夕食: ['朝食', '昼食', '料理'],
    数学: ['英語', '音楽', '理科'],
    図書館: ['博物館', '学校', '公園'],
    いつも: ['ときどき', '今', '毎日'],
    始まる: ['終わる', '起きる', '訪れる'],
    読む: ['書く', '話す', '聴く'],
    夜: ['朝', '昼', '夕方'],
    聴く: ['話す', '見る', '読む'],
    朝食: ['昼食', '夕食', '料理'],
    台所: ['部屋', '図書館', '公園'],
    公園: ['学校', '図書館', '博物館'],
    写真: ['手紙', '本', '地図'],
    誕生日: ['休日', '週末', '祭り'],
    どこに: ['いつ', '誰', '何を'],
    いつ: ['どこに', '誰', 'なぜ'],
    誰: ['どこに', 'いつ', '何'],
    今: ['昨日', 'いつも', '毎日'],
    昨日: ['今日', '明日', '週末'],
    週末: ['昨日', '毎日', '祭り'],
    訪れる: ['楽しむ', '見る', '歩く'],
    楽しむ: ['訪れる', '勉強する', '料理する'],
    博物館: ['図書館', '公園', '学校'],
    家族: ['友達', 'クラスメート', '先生'],
    海: ['山', '川', '公園'],
    晴れの: ['雨の', 'くもりの', '寒い'],
    祭り: ['誕生日', '週末', '試合'],
    幸せな: ['楽しい', 'お気に入りの', '晴れの'],
  };

  function getBigrams(str) {
    const s = String(str || '').toLowerCase();
    const set = new Set();
    for (let i = 0; i < s.length - 1; i += 1) {
      set.add(s.slice(i, i + 2));
    }
    return set;
  }

  function jaccardSimilarity(setA, setB) {
    if (setA.size === 0 || setB.size === 0) return 0;
    let intersect = 0;
    for (const v of setA) {
      if (setB.has(v)) intersect += 1;
    }
    return intersect / (setA.size + setB.size - intersect);
  }

  function generateEnglishSentenceDistractors(sentence) {
    const candidates = [];
    const tryReplace = (regex, replacements) => {
      if (!regex.test(sentence)) return;
      for (const rep of replacements) {
        const mutated = sentence.replace(regex, rep);
        if (mutated !== sentence) candidates.push(mutated);
      }
    };

    // be動詞・助動詞・時制・三単現の紛らわしいバリエーション
    tryReplace(/\bI am\b/, ['I is', 'I are', 'I do']);
    tryReplace(/\bShe is not\b/, ['She does not', 'She are not', 'She was not']);
    tryReplace(/\bHe is\b/, ['He are', 'He does', 'He was']);
    tryReplace(/\bShe is\b/, ['She are', 'She does', 'She was']);
    tryReplace(/\bThey are not\b/, ['They do not', 'They is not', 'They were not']);
    tryReplace(/\bAre you\b/, ['Do you', 'Is you', 'Were you']);
    tryReplace(/\bIs that\b/, ['Does that', 'Are that', 'Is this']);
    tryReplace(/\bThis is\b/, ['That is', 'These are', 'This are']);
    tryReplace(/\bDo you\b/, ['Are you', 'Does you', 'Did you']);
    tryReplace(/\bDoes ([A-Z][a-z]+)\b/, ['Do $1', 'Is $1', 'Did $1']);
    tryReplace(/\bDid you\b/, ['Do you', 'Does you', 'Were you']);
    tryReplace(/\bdo not\b/, ['does not', 'did not', 'am not']);
    tryReplace(/\bdoes not\b/, ['do not', 'did not', 'is not']);
    tryReplace(/\bdid not\b/, ['do not', 'does not', 'was not']);
    tryReplace(/\bcannot\b/, ['do not', 'does not', 'can']);
    tryReplace(/\bCan you\b/, ['Do you', 'Are you', 'Did you']);
    tryReplace(/\bCan I\b/, ['Do I', 'Am I', 'Can you']);
    tryReplace(/\bcan\b/, ['do', 'are', 'cannot']);
    tryReplace(/\bwas\b/, ['were', 'is', 'did']);
    tryReplace(/\bwere\b/, ['was', 'are', 'did']);
    tryReplace(/\bWhat are you doing\b/, ['What do you do', 'What is you doing', 'Where are you doing']);
    tryReplace(/\bWhat time does\b/, ['What time do', 'What time is', 'When time does']);
    tryReplace(/\bWhat sport do\b/, ['What sport are', 'What sport does', 'Which sport does']);
    tryReplace(/\bWhat can we\b/, ['What do we', 'What are we', 'Where can we']);
    tryReplace(/\bWhere is\b/, ['When is', 'Who is', 'Where are']);
    tryReplace(/\bWho is\b/, ['Where is', 'When is', 'Who are']);
    tryReplace(/\bWhen is\b/, ['Where is', 'Who is', 'When are']);

    // 動詞の形（三単現・進行形・過去形）のひっかけ
    tryReplace(/\bgets up\b/, ['get up', 'getting up', 'got up']);
    tryReplace(/\bwalks\b/, ['walk', 'walking', 'walked']);
    tryReplace(/\bstudies\b/, ['study', 'studys', 'studied']);
    tryReplace(/\breads\b/, ['read', 'reading', 'is read']);
    tryReplace(/\bhas\b/, ['have', 'having', 'had']);
    tryReplace(/\bvisited\b/, ['visit', 'visiting', 'visits']);
    tryReplace(/\benjoyed\b/, ['enjoy', 'enjoying', 'enjoys']);
    tryReplace(/\bwent\b/, ['go', 'goes', 'going']);
    tryReplace(/\bate\b/, ['eat', 'eats', 'eating']);
    tryReplace(/\blistening to\b/, ['listen to', 'listening', 'listened to']);
    tryReplace(/\bmaking\b/, ['make', 'makes', 'makeing']);
    tryReplace(/\btaking\b/, ['take', 'takes', 'takeing']);
    tryReplace(/\bplaying\b/, ['play', 'plays', 'played']);

    // 前置詞・冠詞・代名詞のひっかけ
    tryReplace(/\bplay the piano\b/, ['play piano', 'play a piano', 'plays the piano']);
    tryReplace(/\bfrom Japan\b/, ['in Japan', 'to Japan', 'at Japan']);
    tryReplace(/\bfrom Canada\b/, ['in Canada', 'to Canada', 'at Canada']);
    tryReplace(/\bat school\b/, ['in school', 'to school', 'on school']);
    tryReplace(/\bat six\b/, ['in six', 'on six', 'to six']);
    tryReplace(/\bat night\b/, ['in night', 'on night', 'to night']);
    tryReplace(/\bin the park\b/, ['at the park', 'on the park', 'to the park']);
    tryReplace(/\bin the library\b/, ['at the library', 'on the library', 'to the library']);
    tryReplace(/\bin the kitchen\b/, ['at the kitchen', 'on the kitchen', 'to the kitchen']);
    tryReplace(/\bfor lunch\b/, ['at lunch', 'in lunch', 'to lunch']);
    tryReplace(/\bNice to meet you\./, ['Nice to see you.', 'Nice meet you.', 'Nice meeting to you.']);

    return shuffleArray(candidates);
  }

  function generateJapaneseSentenceDistractors(sentence) {
    const candidates = [];
    const tryReplace = (regex, replacements) => {
      if (!regex.test(sentence)) return;
      for (const rep of replacements) {
        const mutated = sentence.replace(regex, rep);
        if (mutated !== sentence) candidates.push(mutated);
      }
    };

    // 肯定/否定・時制・疑問・主語・助動詞ニュアンスの紛らわしい変換
    tryReplace(/ではありません。$/, ['です。', 'でした。', 'ですか。']);
    tryReplace(/できません。$/, ['できます。', 'できました。', 'できませんか。']);
    tryReplace(/ていません。$/, ['ています。', 'ていました。', 'ませんでした。']);
    tryReplace(/ませんでした。$/, ['ました。', 'ません。', 'ましたか。']);
    tryReplace(/ません。$/, ['ます。', 'ました。', 'ませんでした。']);
    tryReplace(/ことができますか。$/, ['ことができます。', 'ていますか。', 'ましたか。']);
    tryReplace(/ことができます。$/, ['ことができません。', 'ています。', 'ました。']);
    tryReplace(/てもよいです。$/, ['てはいけません。', 'ています。', 'ました。']);
    tryReplace(/てもよいですか。$/, ['ことができますか。', 'ていますか。', 'ましたか。']);
    tryReplace(/ています。$/, ['ていません。', 'ていました。', 'ます。']);
    tryReplace(/ていますか。$/, ['ていましたか。', 'ますか。', 'ています。']);
    tryReplace(/ましたか。$/, ['ますか。', 'ました。', 'ませんでしたか。']);
    tryReplace(/ました。$/, ['ます。', 'ませんでした。', 'ています。']);
    tryReplace(/でした。$/, ['です。', 'ではありませんでした。', 'ですか。']);
    tryReplace(/ますか。$/, ['ましたか。', 'ます。', 'ませんか。']);
    tryReplace(/ます。$/, ['ません。', 'ました。', 'ています。']);
    tryReplace(/ですか。$/, ['です。', 'でしたか。', 'ではありませんか。']);
    tryReplace(/です。$/, ['ではありません。', 'でした。', 'ですか。']);

    // 主語・指示語の入れ替え
    tryReplace(/^私は/, ['あなたは', '彼は']);
    tryReplace(/^あなたは/, ['私は', '彼は']);
    tryReplace(/^彼は/, ['彼女は', '私は']);
    tryReplace(/^彼女は/, ['彼は', 'あなたは']);
    tryReplace(/^私たちは/, ['彼らは', 'あなたたちは']);
    tryReplace(/^彼らは/, ['私たちは', '彼女は']);
    tryReplace(/^こちらは/, ['あちらは', 'それは']);
    tryReplace(/^あれは/, ['これは', 'それは']);
    tryReplace(/どこに/, ['いつ', 'なぜ']);
    tryReplace(/いつ/, ['どこに', '誰']);
    tryReplace(/誰/, ['どこ', 'いつ']);

    return shuffleArray(candidates);
  }

  function scoreSentenceSimilarity(target, cand, sameChapter) {
    let score = sameChapter ? 12 : 0;
    const targetQ = /[?？か。]$/.test(target);
    const candQ = /[?？か。]$/.test(cand);
    if (targetQ === candQ) score += 16;

    const targetNeg = /\b(not|cannot|don't|doesn't|didn't)\b|ません|ではない/.test(target);
    const candNeg = /\b(not|cannot|don't|doesn't|didn't)\b|ません|ではない/.test(cand);
    if (targetNeg === candNeg) score += 10;

    const lenDiff = Math.abs(target.length - cand.length);
    score += Math.max(0, 14 - lenDiff);
    score += jaccardSimilarity(getBigrams(target), getBigrams(cand)) * 25;
    return score;
  }

  function scoreWordSimilarity(question, candItem, targetField, sameChapter) {
    let score = sameChapter ? 6 : 0;
    if (question.pos && candItem.pos && question.pos === candItem.pos) {
      score += 40;
    }
    const a = question.answer;
    const b = candItem[targetField];
    if (a[0] && b[0] && a[0].toLowerCase() === b[0].toLowerCase()) {
      score += 14;
    }
    const lenDiff = Math.abs(a.length - b.length);
    score += Math.max(0, 10 - lenDiff * 2);
    score += jaccardSimilarity(getBigrams(a), getBigrams(b)) * 18;
    if (targetField === 'ja' && a.slice(-1) === b.slice(-1)) {
      score += 8;
    }
    return score;
  }

  function getPreferredChoices(question) {
    if (!question || typeof question !== 'object') return null;
    if (isValidFixedChoiceList(question.fixedChoices, question.answer)) {
      return shuffleArray(question.fixedChoices);
    }
    if (isValidFixedChoiceList(question.pairChoices, question.answer)) {
      return shuffleArray(question.pairChoices);
    }
    return null;
  }

  function generateChoices(question, allChapters, selectedChapterIds) {
    const preferred = getPreferredChoices(question);
    if (preferred) {
      return preferred;
    }

    const targetField = question.pattern.answerLang;
    const correctAnswer = question.answer;
    const normalize = targetField === 'en' ? normalizeEnglish : normalizeJapanese;

    // 正解および別解と重複しないように管理
    const forbiddenNorms = new Set([correctAnswer, ...(question.altAnswers || [])].map(normalize));
    const uniqueDistractors = [];

    const tryAdd = (cand) => {
      if (!cand || uniqueDistractors.length >= 3) return;
      const n = normalize(cand);
      if (!n || forbiddenNorms.has(n)) return;
      forbiddenNorms.add(n);
      uniqueDistractors.push(cand);
    };

    if (question.kind === 'sentence') {
      // 1. まずは文構造・時制・否定・前置詞などを微調整した紛らわしい選択肢を生成
      const nearMisses =
        targetField === 'en'
          ? generateEnglishSentenceDistractors(correctAnswer)
          : generateJapaneseSentenceDistractors(correctAnswer);
      for (const cand of nearMisses) {
        tryAdd(cand);
      }

      // 2. 不足分は教科書内の似ている文章（疑問文/否定文一致・文字数・語彙類似度）から補充
      if (uniqueDistractors.length < 3) {
        const ranked = [];
        for (const ch of allChapters) {
          for (const item of getChapterItemsByKind(ch, 'sentence')) {
            if (!item || item.enabled === false) continue;
            const val = item[targetField];
            if (!val) continue;
            const sim = scoreSentenceSimilarity(correctAnswer, val, ch.id === question.chapterId);
            ranked.push({ val, score: sim + Math.random() * 6 });
          }
        }
        ranked.sort((a, b) => b.score - a.score);
        for (const r of ranked) tryAdd(r.val);
      }
    } else {
      // 単語・熟語問題：紛らわしい候補＋同品詞・似た長さ/綴りの教科書項目を優先
      const confusableMap = targetField === 'en' ? WORD_CONFUSABLES_EN : WORD_CONFUSABLES_JA;
      const curated = confusableMap[correctAnswer] || [];
      for (const cand of shuffleArray(curated)) {
        tryAdd(cand);
      }

      if (uniqueDistractors.length < 3) {
        const selectedSet = new Set(selectedChapterIds);
        const ranked = [];
        const sourceKind = question.kind === 'idiom' ? 'idiom' : 'word';
        for (const ch of allChapters) {
          const primaryList = getChapterItemsByKind(ch, sourceKind);
          const list = primaryList.length > 0 ? primaryList : getChapterItemsByKind(ch, 'word');
          for (const item of list) {
            if (!item || item.enabled === false) continue;
            const val = item[targetField];
            if (!val) continue;
            const sim = scoreWordSimilarity(question, item, targetField, selectedSet.has(ch.id));
            ranked.push({ val, score: sim + Math.random() * 5 });
          }
        }
        ranked.sort((a, b) => b.score - a.score);
        for (const r of ranked) tryAdd(r.val);
      }
    }

    return shuffleArray([correctAnswer, ...uniqueDistractors]);
  }

  function buildHint(question) {
    const answer = question.answer;
    if (question.pattern.answerLang === 'en') {
      const words = answer.split(/\s+/);
      if (words.length === 1) {
        const w = words[0];
        if (w.length <= 2) return `${w[0]}…（${w.length}文字）`;
        return `${w[0]}${'_'.repeat(w.length - 2)}${w[w.length - 1]}（${w.length}文字）`;
      }
      const masked = words.map((w) => {
        const punctMatch = w.match(/([.,!?]+)$/);
        const punct = punctMatch ? punctMatch[1] : '';
        const core = punct ? w.slice(0, -punct.length) : w;
        if (core.length <= 1) return core + punct;
        return core[0] + '_'.repeat(Math.min(core.length - 1, 5)) + punct;
      });
      return `${masked.join(' ')}（全${words.length}語）`;
    }

    // 日本語のヒント: 先頭文字と文字数（あれば品詞・ポイントも添える）
    const clean = answer.replace(/[。！？]/g, '');
    const prefixLen = Math.min(2, Math.max(1, Math.floor(clean.length / 3)));
    const base = `「${clean.slice(0, prefixLen)}…」で始まります（約${clean.length}文字）`;
    if (question.note) return `${base}／${question.note}`;
    if (question.pos) return `品詞：${question.pos}／${base}`;
    return base;
  }

  function speakEnglish(text) {
    if (!('speechSynthesis' in global) || !text) return;
    try {
      global.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'en-US';
      utterance.rate = 0.92;
      global.speechSynthesis.speak(utterance);
    } catch (_err) {
      // ignore if speech synthesis is unavailable
    }
  }

  function calculateQuestionExp(question, inputMode, wasWeak) {
    const mode = inputMode === 'typing' ? 'typing' : 'choice';
    const baseTable = {
      'en_to_ja_word:choice': 1,
      'en_to_ja_idiom:choice': 1,
      'en_to_ja_sentence:choice': 2,
      'ja_to_en_word:choice': 2,
      'ja_to_en_idiom:choice': 2,
      'ja_to_en_word:typing': 3,
      'ja_to_en_idiom:typing': 3,
      'ja_to_en_sentence:choice': 3,
      'ja_to_en_sentence:typing': 4,
    };
    const base = baseTable[`${question.patternId}:${mode}`] || 1;
    const weakBonus = wasWeak ? 2 : 0;
    return {
      base,
      weakBonus,
      total: base + weakBonus,
    };
  }

  function calculateQuestionDamage(question, inputMode, stats) {
    const exp = calculateQuestionExp(question, inputMode, false);
    const isEasy = exp.base <= 1; // 単語の和訳（選択式）など簡単な問題
    const wasGoodRecord = Boolean(
      stats && stats.attempts >= 2 && stats.accuracy !== null && stats.accuracy >= 0.8
    );

    const roll = Math.random();
    let damage = 1;

    if (isEasy && wasGoodRecord) {
      // 簡単かつ得意だった問題のうっかりミス：基本3ダメージ（たまに2）
      damage = roll < 0.75 ? 3 : 2;
    } else if (isEasy || wasGoodRecord) {
      // 簡単な問題 or 得意だった問題のミス：基本2ダメージ（たまに1か3）
      if (roll < 0.2) damage = 1;
      else if (roll < 0.8) damage = 2;
      else damage = 3;
    } else {
      // 通常のミス：基本1ダメージ（低確率で痛恨の2）
      damage = roll < 0.85 ? 1 : 2;
    }

    return {
      damage,
      isCritical: damage >= 3,
      isEasy,
      wasGoodRecord,
    };
  }

  // =========================================================================
  // 文章問題の4択対称差分ヘルパー（Task #36）
  // =========================================================================

  const CHOICE_DIFF_EN_RE = /([A-Za-z0-9]+(?:['’][A-Za-z0-9]+)*|\s+|[^\sA-Za-z0-9])/gu;
  const CHOICE_DIFF_LCS_CELL_LIMIT = 40000;

  function isComparableChoiceToken(token) {
    return !/^\s+$/.test(token);
  }

  function tokenizeForChoiceDiff(text, lang) {
    const str = String(text === null || text === undefined ? '' : text);
    if (!str) return [];
    if (lang === 'en') {
      CHOICE_DIFF_EN_RE.lastIndex = 0;
      return str.match(CHOICE_DIFF_EN_RE) || [];
    }
    return Array.from(str);
  }

  function lcsTokens(a, b) {
    if (!Array.isArray(a) || !Array.isArray(b)) return [];
    const m = a.length;
    const n = b.length;
    if (m === 0 || n === 0 || m * n > CHOICE_DIFF_LCS_CELL_LIMIT) return [];

    const dp = new Array(m + 1);
    for (let i = 0; i <= m; i += 1) {
      dp[i] = new Array(n + 1).fill(0);
    }
    for (let i = 1; i <= m; i += 1) {
      const ai = a[i - 1];
      for (let j = 1; j <= n; j += 1) {
        if (ai === b[j - 1]) {
          dp[i][j] = dp[i - 1][j - 1] + 1;
        } else {
          dp[i][j] = dp[i - 1][j] >= dp[i][j - 1] ? dp[i - 1][j] : dp[i][j - 1];
        }
      }
    }

    const common = [];
    let i = m;
    let j = n;
    while (i > 0 && j > 0) {
      if (a[i - 1] === b[j - 1]) {
        common.push(a[i - 1]);
        i -= 1;
        j -= 1;
      } else if (dp[i - 1][j] >= dp[i][j - 1]) {
        i -= 1;
      } else {
        j -= 1;
      }
    }
    common.reverse();
    return common;
  }

  function appendChoiceSegment(segments, text, isDiff) {
    if (!text) return;
    const prev = segments[segments.length - 1];
    if (prev && prev.isDiff === isDiff) {
      prev.text += text;
    } else {
      segments.push({ text, isDiff });
    }
  }

  function computeChoiceDiffSegments(choices, lang) {
    if (!Array.isArray(choices) || choices.length < 2) return null;

    const normalizedStrings = choices.map((c) => String(c === null || c === undefined ? '' : c));
    const uniqueSorted = Array.from(new Set(normalizedStrings)).sort();
    if (uniqueSorted.length < 2) return null;

    const seqList = uniqueSorted.map((str) => tokenizeForChoiceDiff(str, lang).filter(isComparableChoiceToken));
    const minLen = Math.min(...seqList.map((seq) => seq.length));

    let prefixLen = 0;
    while (prefixLen < minLen && seqList.every((seq) => seq[prefixLen] === seqList[0][prefixLen])) {
      prefixLen += 1;
    }

    let suffixLen = 0;
    while (
      suffixLen < minLen - prefixLen &&
      seqList.every(
        (seq) => seq[seq.length - 1 - suffixLen] === seqList[0][seqList[0].length - 1 - suffixLen]
      )
    ) {
      suffixLen += 1;
    }

    const middles = seqList.map((seq) => seq.slice(prefixLen, seq.length - suffixLen));
    let commonMiddle = [];
    if (middles.every((mid) => mid.length > 0)) {
      commonMiddle = middles[0].slice();
      for (let i = 1; i < middles.length; i += 1) {
        if (commonMiddle.length * middles[i].length > CHOICE_DIFF_LCS_CELL_LIMIT) {
          commonMiddle = [];
          break;
        }
        commonMiddle = lcsTokens(commonMiddle, middles[i]);
        if (commonMiddle.length === 0) break;
      }
    }

    const commonCount = prefixLen + commonMiddle.length + suffixLen;
    const tokenizedChoices = normalizedStrings.map((str) => tokenizeForChoiceDiff(str, lang));
    const totalComparableLen = tokenizedChoices.reduce(
      (sum, toks) => sum + toks.filter(isComparableChoiceToken).length,
      0
    );
    // 共通率 50% 未満（整数比較で浮動小数点誤差を回避）なら下線なし
    if (totalComparableLen === 0 || commonCount * choices.length * 2 < totalComparableLen) {
      return null;
    }

    let hasAnyDiff = false;
    const result = tokenizedChoices.map((toks) => {
      const compTotal = toks.filter(isComparableChoiceToken).length;
      const midEnd = compTotal - suffixLen;
      const segments = [];
      let compIdx = 0;
      let midCursor = 0;

      for (let k = 0; k < toks.length; k += 1) {
        const tok = toks[k];
        if (!isComparableChoiceToken(tok)) {
          appendChoiceSegment(segments, tok, false);
          continue;
        }
        let isDiff = false;
        if (compIdx >= prefixLen && compIdx < midEnd) {
          if (midCursor < commonMiddle.length && tok === commonMiddle[midCursor]) {
            midCursor += 1;
          } else {
            isDiff = true;
            hasAnyDiff = true;
          }
        }
        appendChoiceSegment(segments, tok, isDiff);
        compIdx += 1;
      }
      return segments;
    });

    return hasAnyDiff ? result : null;
  }

  global.EigoGrading = {
    PATTERNS,
    PATTERN_ORDER,
    normalizeEnglish,
    normalizeJapanese,
    buildQuestion,
    buildQuestionPool,
    checkTypedAnswer,
    shuffleArray,
    getPreferredChoices,
    generateChoices,
    buildHint,
    speakEnglish,
    calculateQuestionExp,
    calculateQuestionDamage,
    tokenizeForChoiceDiff,
    lcsTokens,
    computeChoiceDiffSegments,
  };
})(window);
