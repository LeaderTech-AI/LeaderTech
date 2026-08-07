/**
 * Course content.
 *
 * Respellings are written for an Australian English speaker and lean on
 * non-rhotic vowels: "er" is the vowel in "her" with no r-sound at all, which
 * is a very close match for Vietnamese ơ. Where a word's respelling has the
 * same number of space-separated chunks as the Vietnamese, the app pairs them
 * up syllable-by-syllable automatically for the pronunciation drill, so keep
 * the chunk counts matching (use hyphens inside a chunk, never spaces).
 *
 * Pronunciation is Southern (Saigon) by default — that is what the large
 * majority of Vietnamese-Australian communities speak. `northNote` flags the
 * cases where a Northern speaker would sound noticeably different.
 */

export const TONES = {
  ngang: {
    name: 'ngang',
    label: 'level',
    mark: 'no mark',
    colour: '#6b7f99',
    contour: 'M2,12 L34,12',
    hint: 'Flat and steady, sitting mid-range. Like holding one note.',
  },
  huyen: {
    name: 'huyền',
    label: 'falling',
    mark: '̀ grave',
    colour: '#4c86c6',
    contour: 'M2,8 L34,20',
    hint: 'Starts low and sags lower, breathy. Like a disappointed "ohh".',
  },
  sac: {
    name: 'sắc',
    label: 'rising',
    mark: '́ acute',
    colour: '#d1694b',
    contour: 'M2,18 L34,4',
    hint: 'Climbs sharply, tense. Like the end of an English question.',
  },
  hoi: {
    name: 'hỏi',
    label: 'dipping',
    mark: '̉ hook',
    colour: '#c2984a',
    contour: 'M2,9 Q14,20 20,17 Q30,13 34,8',
    hint: 'Dips down then comes back up. Like a doubtful "well…".',
  },
  nga: {
    name: 'ngã',
    label: 'broken',
    mark: '̃ tilde',
    colour: '#8a6cb0',
    contour: 'M2,13 Q10,16 14,12 L18,17 Q26,10 34,3',
    hint: 'Rises with a catch in the middle, like a stifled hiccup.',
  },
  nang: {
    name: 'nặng',
    label: 'heavy',
    mark: '̣ dot below',
    colour: '#4f8a68',
    contour: 'M2,8 L20,19',
    hint: 'Drops fast and stops short, squeezed off in the throat.',
  },
};

/** Combining marks (NFD) that carry tone, as opposed to vowel quality. */
const TONE_MARKS = {
  '̀': 'huyen',
  '́': 'sac',
  '̉': 'hoi',
  '̃': 'nga',
  '̣': 'nang',
};

/** Works out a syllable's tone from its diacritics. */
export function toneOf(syllable) {
  for (const ch of syllable.normalize('NFD')) {
    if (TONE_MARKS[ch]) return TONE_MARKS[ch];
  }
  return 'ngang';
}

/**
 * Splits an item into syllables, pairing each with its slice of the
 * respelling when the chunk counts line up.
 */
export function syllablesOf(item) {
  const words = item.vi.split(/\s+/).filter(Boolean);
  const parts = item.respell.split(/\s+/).filter(Boolean);
  const paired = words.length === parts.length;
  return words.map((text, i) => ({
    text,
    respell: paired ? parts[i] : null,
    tone: toneOf(text),
  }));
}

export const VOWEL_KEY = [
  { sym: 'ah', as: 'the a in "father"' },
  { sym: 'uh', as: 'the u in "cut"' },
  { sym: 'er', as: 'the vowel in "her" — no r-sound' },
  { sym: 'ee', as: 'the ee in "see"' },
  { sym: 'oo', as: 'the oo in "food"' },
  { sym: 'aw', as: 'the aw in "law"' },
  { sym: 'ay', as: 'the ay in "day", held flat' },
  { sym: 'oh', as: 'the o in "go", held flat' },
  { sym: 'ng-', as: 'the ng in "singer" — at the start of a word' },
  { sym: 'ny', as: 'the ny in "canyon"' },
  { sym: 'kh', as: 'the ch in Scottish "loch"' },
];

export const LESSONS = [
  {
    id: 'tones',
    title: 'The six tones',
    subtitle: 'Same letters, six different words',
    icon: '🎵',
    intro:
      'Vietnamese uses pitch to tell words apart, the way English uses consonants. ' +
      '<b>ma</b> and <b>má</b> are as different as "pat" and "bat". This lesson drills the ' +
      'six tones on one syllable so you hear the melody with nothing else changing. ' +
      'Southern speakers merge <b>hỏi</b> and <b>ngã</b> into one dipping tone — if you learn ' +
      'them as the same sound you will be understood everywhere.',
    items: [
      { vi: 'ma', en: 'ghost', respell: 'mah', note: 'The baseline. Flat, no rise or fall — resist the English habit of trailing off.' },
      { vi: 'mà', en: 'but / which', respell: 'mah', note: 'Let your voice sag below your normal speaking pitch and go slightly breathy.' },
      { vi: 'má', en: 'mum (southern) / cheek', respell: 'mah', note: 'Push the pitch up sharply and tighten your throat, as if surprised.' },
      { vi: 'mả', en: 'grave, tomb', respell: 'mah', note: 'Dip down then swing back up. Think of a hesitant "welllll…".' },
      { vi: 'mã', en: 'horse, code', respell: 'mah', note: 'Northern speakers break this with a glottal catch. In the south it sounds like mả.', northNote: 'A sharp creaky break in the middle, then a rise.' },
      { vi: 'mạ', en: 'rice seedling', respell: 'mah', note: 'Short, heavy, cut off. The syllable ends before you expect it to.' },
      { vi: 'bán', en: 'to sell', respell: 'bahn', note: 'Rising. Contrast it directly with bàn below — this pair is everywhere in shops.' },
      { vi: 'bàn', en: 'table', respell: 'bahn', note: 'Falling. "Cái bàn" is a table; "bán" is to sell it.' },
      { vi: 'tôi', en: 'I, me', respell: 'toy', note: 'Level tone. Your everyday word for "I".' },
      { vi: 'tối', en: 'evening, dark', respell: 'toy', note: 'Rising tone. "Chào buổi tối" is good evening.' },
      { vi: 'đường', en: 'road / sugar', respell: 'derng', note: 'Falling. Same word for both meanings — context sorts it out.' },
      { vi: 'nước', en: 'water / country', respell: 'nerk', note: 'Rising and clipped by the final -c. "Nước" is the word you order most.' },
    ],
  },

  {
    id: 'vowels',
    title: 'Vowels that trip up Aussies',
    subtitle: 'ơ, ư, â and the ones English hides',
    icon: '👄',
    intro:
      'Good news first: because Australian English drops its r-sounds, our "her" vowel is ' +
      'almost exactly Vietnamese <b>ơ</b>. That one freebie covers a lot of words. The rest of ' +
      'this lesson separates vowels that English lumps together — <b>o</b>, <b>ô</b> and <b>ơ</b> are ' +
      'three different letters, and so are <b>a</b>, <b>ă</b> and <b>â</b>.',
    items: [
      { vi: 'cơm', en: 'rice (cooked)', respell: 'kerm', note: 'Say "worm" without the w or the r. That is ơ.' },
      { vi: 'con', en: 'child / animal counter', respell: 'kawn', note: 'Open o, closer to "corn" than to "cone".' },
      { vi: 'cô', en: 'aunt / Miss / teacher', respell: 'koh', note: 'A pure "oh" with no glide — do not let it slide into "ow".' },
      { vi: 'cu', en: 'uncle (informal)', respell: 'koo', note: 'Plain "oo", lips rounded and forward.' },
      { vi: 'tư', en: 'fourth', respell: 'ter', note: 'The hard one: an "oo" with your lips spread wide, almost smiling.' },
      { vi: 'từ', en: 'word / from', respell: 'ter', note: 'Same ư vowel, falling tone. Practise ư and ơ back to back.' },
      { vi: 'ăn', en: 'to eat', respell: 'ang', note: 'ă is a short, clipped a. Half the length of the a in "an".' },
      { vi: 'ân', en: 'favour, grace', respell: 'ung', note: 'â is the vowel in "cut", short and central.' },
      { vi: 'an', en: 'peace, safe', respell: 'ahn', note: 'Plain a is long and open, as in "father".' },
      { vi: 'đêm', en: 'night', respell: 'dem', note: 'ê is "ay" held perfectly flat, with no y-glide at the end.' },
      { vi: 'em', en: 'younger person / you', respell: 'em', note: 'Plain e is the vowel in "bet", more open than ê.' },
      { vi: 'mưa', en: 'rain', respell: 'mer-uh', note: 'ưa glides from the spread-lip ư into a light uh.' },
      { vi: 'người', en: 'person', respell: 'nger-ee', note: 'Starts with ng- and runs ươ together. Take it slowly.' },
    ],
  },

  {
    id: 'consonants',
    title: 'Consonants & word endings',
    subtitle: 'đ, kh, ng- and the endings you swallow',
    icon: '🗣️',
    intro:
      'Two habits to build. First, <b>ng-</b> can start a word — English only puts it at the end, ' +
      'so practise "singer" and then chop off the "si". Second, Vietnamese final consonants are ' +
      '<b>unreleased</b>: you shape your mouth for the -t, -c or -p and simply stop, with no ' +
      'puff of air. Releasing them is the single loudest giveaway of an English accent.',
    items: [
      { vi: 'đi', en: 'to go', respell: 'dee', note: 'đ with the crossbar is an English d. Plain d is not — see below.' },
      { vi: 'da', en: 'skin', respell: 'yah', note: 'In the south, d sounds like y. Northern speakers say z.', northNote: 'Sounds like "zah".' },
      { vi: 'không', en: 'no / not', respell: 'khohng', note: 'kh is the rasp in Scottish "loch". Your single most-used word.' },
      { vi: 'ngon', en: 'delicious', respell: 'ngawn', note: 'Start with the ng of "singer". Worth drilling — you will use it at dinner.' },
      { vi: 'nhà', en: 'house, home', respell: 'nyah', note: 'nh is the ny in "canyon".' },
      { vi: 'trà', en: 'tea', respell: 'trah', note: 'Southern tr is a retroflex "tr", tongue curled back.', northNote: 'Merges with ch — sounds like "chah".' },
      { vi: 'xin', en: 'to ask, please', respell: 'sin', note: 'x is a plain s.' },
      { vi: 'sáu', en: 'six', respell: 'sow', note: 'Southern s is a retroflex "sh". Northern s is plain s.', northNote: 'Sounds like "sow" with a flat s.' },
      { vi: 'phở', en: 'pho (noodle soup)', respell: 'fer', note: 'ph is f, and the vowel is ơ. It is "fuh", never "foe".' },
      { vi: 'gia đình', en: 'family', respell: 'yah ding', note: 'gi behaves like southern d — a y-sound.', northNote: '"zah ding".' },
      { vi: 'một', en: 'one', respell: 'moht', note: 'Set your tongue for the t and stop. No release, no "tuh".' },
      { vi: 'các', en: 'plural marker', respell: 'kahk', note: 'Same rule for -c: shape it, stop, done.' },
      { vi: 'đẹp', en: 'beautiful', respell: 'dep', note: 'Lips close on the p and stay closed.' },
      { vi: 'sách', en: 'book', respell: 'sahk', note: 'Final -ch is a light k made far forward in the mouth.' },
    ],
  },

  {
    id: 'greetings',
    title: 'Hello & thank you',
    subtitle: 'The eight phrases that carry you',
    icon: '👋',
    intro:
      'These are the phrases that will get you a smile in a Footscray or Cabramatta shop. ' +
      '<b>Xin chào</b> is textbook-correct but a touch formal — once you have the next lesson ' +
      'on pronouns, "chào" plus the right pronoun sounds far more natural.',
    items: [
      { vi: 'xin chào', en: 'hello', respell: 'sin jow', note: 'Southern ch sounds like the j in "jaw". Safe with anyone, slightly formal.', northNote: '"sin chow" with a hard ch.' },
      { vi: 'chào', en: 'hi / bye', respell: 'jow', note: 'Never used alone — always add a pronoun, as in "chào anh".' },
      { vi: 'cảm ơn', en: 'thank you', respell: 'kahm ern', note: 'ơn is exactly our "urn" with no r. Add a pronoun: "cảm ơn chị".' },
      { vi: 'cảm ơn nhiều', en: 'thanks very much', respell: 'kahm ern nyew', note: 'nhiều means "much". Warmer than cảm ơn on its own.' },
      { vi: 'không có gì', en: "you're welcome", respell: 'khohng kaw yee', note: 'Literally "there is nothing". The standard reply to thanks.' },
      { vi: 'xin lỗi', en: 'sorry / excuse me', respell: 'sin loy', note: 'Also how you get someone\'s attention before asking a question.' },
      { vi: 'tạm biệt', en: 'goodbye', respell: 'tahm byet', note: 'Fairly formal. Day to day, people just say "chào" plus a pronoun.' },
      { vi: 'hẹn gặp lại', en: 'see you again', respell: 'hen gahp lai', note: 'Friendly sign-off, roughly "see you round".' },
      { vi: 'dạ', en: 'yes / polite marker', respell: 'yah', note: 'Southern politeness in one syllable. Put it in front of anything you say to an elder.', northNote: 'Northerners use "vâng" (vung).' },
      { vi: 'không', en: 'no', respell: 'khohng', note: 'Also turns any sentence into a question when placed at the end.' },
      { vi: 'khỏe không', en: 'how are you?', respell: 'kwair khohng', note: 'Literally "well or not". Say "Anh khỏe không?" to an older man.' },
      { vi: 'tôi khỏe', en: "I'm well", respell: 'toy kwair', note: 'The expected answer. Add "cảm ơn" after it.' },
    ],
  },

  {
    id: 'pronouns',
    title: 'Who are you talking to?',
    subtitle: 'Pronouns are about age, not gender alone',
    icon: '👥',
    intro:
      'There is no all-purpose "you" in Vietnamese. You pick a word based on the other ' +
      "person's age relative to yours, and you use that same word where English uses their name. " +
      'Getting this right matters more to native ears than your tones do. When genuinely unsure, ' +
      '<b>anh</b> for a man and <b>chị</b> for a woman near your own age is a safe, slightly ' +
      'flattering default.',
    items: [
      { vi: 'tôi', en: 'I, me (neutral)', respell: 'toy', note: 'Safe with strangers. Among friends it can sound a little distant.' },
      { vi: 'anh', en: 'older brother / you (m)', respell: 'ang', note: 'Any man a bit older than you. Also how a woman addresses her partner.' },
      { vi: 'chị', en: 'older sister / you (f)', respell: 'jee', note: 'Any woman a bit older than you. The workhorse for shop staff.', northNote: '"chee" with a hard ch.' },
      { vi: 'em', en: 'younger person / you', respell: 'em', note: 'Anyone clearly younger. Also how you refer to yourself to an elder.' },
      { vi: 'bạn', en: 'friend / you (peer)', respell: 'bahn', note: 'Neutral and common in textbooks and with same-age strangers.' },
      { vi: 'cô', en: 'aunt / Miss / you (older f)', respell: 'koh', note: 'A woman of your parents\' generation. Also means teacher.' },
      { vi: 'chú', en: 'uncle / you (older m)', respell: 'joo', note: 'A man of your parents\' generation.', northNote: '"choo".' },
      { vi: 'bác', en: 'you (notably older)', respell: 'bahk', note: 'Older than your parents. Respectful and very safe with elders.' },
      { vi: 'ông', en: 'grandfather / sir', respell: 'ohng', note: 'Elderly man, or formal address.' },
      { vi: 'bà', en: 'grandmother / madam', respell: 'bah', note: 'Elderly woman, or formal address.' },
      { vi: 'chúng tôi', en: 'we (not you)', respell: 'joong toy', note: 'Excludes the person you are speaking to.' },
      { vi: 'anh ơi', en: 'excuse me! (to a man)', respell: 'ang er-ee', note: 'ơi calls out to someone. This is how you flag down a waiter.' },
      { vi: 'chị ơi', en: 'excuse me! (to a woman)', respell: 'jee er-ee', note: 'The single most useful phrase in any Vietnamese restaurant.' },
    ],
  },

  {
    id: 'numbers',
    title: 'Numbers',
    subtitle: 'Counting, prices and a couple of traps',
    icon: '🔢',
    intro:
      'Two irregularities to watch. After ten, <b>một</b> (one) becomes <b>mốt</b> and <b>năm</b> ' +
      '(five) becomes <b>lăm</b>: twenty-one is "hai mươi mốt", twenty-five is "hai mươi lăm". ' +
      'And <b>mười</b> (ten) flattens to <b>mươi</b> inside larger numbers.',
    items: [
      { vi: 'một', en: 'one', respell: 'moht', note: 'Unreleased final t.' },
      { vi: 'hai', en: 'two', respell: 'hai', note: 'Rhymes with "high".' },
      { vi: 'ba', en: 'three', respell: 'bah', note: 'Level tone, long open a.' },
      { vi: 'bốn', en: 'four', respell: 'bohn', note: 'Rising tone. Watch the pure ô.' },
      { vi: 'năm', en: 'five', respell: 'nahm', note: 'Also means "year". Becomes lăm after a ten.' },
      { vi: 'sáu', en: 'six', respell: 'sow', note: 'Rhymes with "cow".' },
      { vi: 'bảy', en: 'seven', respell: 'bye', note: 'Dipping tone.' },
      { vi: 'tám', en: 'eight', respell: 'tahm', note: 'Rising tone, unaspirated t.' },
      { vi: 'chín', en: 'nine', respell: 'jeen', note: 'Also means "ripe" or "cooked through".', northNote: '"cheen".' },
      { vi: 'mười', en: 'ten', respell: 'mer-ee', note: 'Falling tone on the ươ glide.' },
      { vi: 'mười lăm', en: 'fifteen', respell: 'mer-ee lahm', note: 'Note năm turning into lăm.' },
      { vi: 'hai mươi', en: 'twenty', respell: 'hai mer-ee', note: 'Ten flattens to mươi here.' },
      { vi: 'hai mươi mốt', en: 'twenty-one', respell: 'hai mer-ee moht', note: 'And một becomes mốt.' },
      { vi: 'một trăm', en: 'one hundred', respell: 'moht trahm', note: 'trăm has the short, clipped ă.' },
      { vi: 'một nghìn', en: 'one thousand', respell: 'moht ngeen', note: 'Southerners usually say "ngàn" instead.' },
    ],
  },

  {
    id: 'cafe',
    title: 'Café & restaurant',
    subtitle: 'Ordering with confidence',
    icon: '🍜',
    intro:
      'Ordering runs on one pattern: <b>Cho tôi</b> ("give me") plus what you want. ' +
      'Open with "Chị ơi!" to get attention, order with "Cho tôi…", and close with ' +
      '"Tính tiền" for the bill. That is a whole meal handled.',
    items: [
      { vi: 'cho tôi', en: 'I would like…', respell: 'jaw toy', note: 'Literally "give me". Put any dish after it.', northNote: '"chaw toy".' },
      { vi: 'phở bò', en: 'beef pho', respell: 'fer baw', note: 'Remember: "fer", not "foe".' },
      { vi: 'phở gà', en: 'chicken pho', respell: 'fer gah', note: 'gà is chicken; the falling tone matters.' },
      { vi: 'bánh mì', en: 'Vietnamese roll', respell: 'bang mee', note: 'bánh has a rising tone; mì falls.' },
      { vi: 'cà phê sữa đá', en: 'iced milk coffee', respell: 'kah fay ser-uh dah', note: 'Literally coffee-milk-ice. The national drink.' },
      { vi: 'cơm tấm', en: 'broken rice', respell: 'kerm tum', note: 'A Saigon staple you will find all over Melbourne and Sydney.' },
      { vi: 'gỏi cuốn', en: 'fresh rice paper rolls', respell: 'goy koon', note: 'The unfried ones. Not to be confused with chả giò.' },
      { vi: 'nước', en: 'water', respell: 'nerk', note: 'Say "cho tôi nước" for a glass of water.' },
      { vi: 'không cay', en: 'not spicy', respell: 'khohng kai', note: 'cay is spicy. Drop the không if you want the heat.' },
      { vi: 'ăn chay', en: 'vegetarian', respell: 'ang jai', note: '"Tôi ăn chay" — I am vegetarian.', northNote: '"ang chai".' },
      { vi: 'ngon quá', en: 'so delicious!', respell: 'ngawn kwah', note: 'quá means "very". Say this and you will make someone\'s day.' },
      { vi: 'no rồi', en: "I'm full", respell: 'naw roy', note: 'Polite way to decline a third helping.' },
      { vi: 'tính tiền', en: 'the bill, please', respell: 'ting tyen', note: 'Literally "calculate the money".' },
      { vi: 'mang về', en: 'takeaway', respell: 'mahng vay', note: 'Literally "carry back". Add it to the end of your order.' },
    ],
  },

  {
    id: 'directions',
    title: 'Out and about',
    subtitle: 'Asking where things are',
    icon: '🧭',
    intro:
      'The pattern is simple and reversed from English: the thing comes first, then ' +
      '<b>ở đâu</b> ("at where"). "Nhà vệ sinh ở đâu?" is literally "toilet at where?". ' +
      'Learn the frame and swap the noun.',
    items: [
      { vi: 'ở đâu', en: 'where?', respell: 'er dow', note: 'Goes at the end of the sentence, not the start.' },
      { vi: 'nhà vệ sinh', en: 'toilet', respell: 'nyah vay sing', note: 'Literally "hygiene house". The polite term.' },
      { vi: 'bên trái', en: 'on the left', respell: 'ben trai', note: 'trái also means "fruit".' },
      { vi: 'bên phải', en: 'on the right', respell: 'ben fai', note: 'ph is f, and phải has the dipping tone.' },
      { vi: 'đi thẳng', en: 'go straight', respell: 'dee thahng', note: 'th is a strongly puffed t, not the th of "the".' },
      { vi: 'gần', en: 'near', respell: 'gun', note: 'â is the vowel in "cut".' },
      { vi: 'xa', en: 'far', respell: 'sah', note: 'Level tone, plain s.' },
      { vi: 'bao xa', en: 'how far?', respell: 'bao sah', note: 'bao starts the "how much/many" questions.' },
      { vi: 'ở đây', en: 'here', respell: 'er day', note: 'Useful when pointing at a map.' },
      { vi: 'chợ', en: 'market', respell: 'jer', note: 'The ơ vowel again.', northNote: '"cher".' },
      { vi: 'nhà ga', en: 'station', respell: 'nyah gah', note: 'For trains. A bus stop is "trạm xe buýt".' },
      { vi: 'bệnh viện', en: 'hospital', respell: 'beng vyen', note: 'Worth knowing even if you never need it.' },
      { vi: 'giúp tôi', en: 'help me', respell: 'yoop toy', note: 'gi is a y-sound in the south.', northNote: '"zoop toy".' },
    ],
  },

  {
    id: 'shopping',
    title: 'Shopping & money',
    subtitle: 'Prices, haggling and paying',
    icon: '🛍️',
    intro:
      'One phrase does most of the work: <b>bao nhiêu tiền</b>, "how much money". ' +
      'In markets a little friendly bargaining is expected; in shops with marked prices it is not.',
    items: [
      { vi: 'bao nhiêu tiền', en: 'how much is it?', respell: 'bao nyew tyen', note: 'The three syllables run together fast in speech.' },
      { vi: 'cái này', en: 'this one', respell: 'kai nai', note: 'Point and say it. Endlessly useful.' },
      { vi: 'cái kia', en: 'that one', respell: 'kai kyah', note: 'For the thing further away.' },
      { vi: 'mắc quá', en: 'too expensive', respell: 'mahk kwah', note: 'The southern word. Say it with a smile in a market.', northNote: 'Northerners say "đắt quá" (daht kwah).' },
      { vi: 'rẻ', en: 'cheap', respell: 'reh', note: 'Southern r is rolled slightly.', northNote: 'Sounds like "zeh".' },
      { vi: 'bớt được không', en: 'can you come down?', respell: 'bert derk khohng', note: 'The polite opening move when haggling.' },
      { vi: 'tôi lấy cái này', en: "I'll take this one", respell: 'toy lay kai nai', note: 'lấy means "to take".' },
      { vi: 'có', en: 'to have / yes', respell: 'kaw', note: 'Answering "có" to a question means yes.' },
      { vi: 'không có', en: "don't have", respell: 'khohng kaw', note: 'What you will hear when something is sold out.' },
      { vi: 'tiền mặt', en: 'cash', respell: 'tyen maht', note: 'Literally "face money".' },
      { vi: 'thẻ', en: 'card', respell: 'teh', note: 'As in a bank card. th is the puffed t.' },
      { vi: 'nghìn', en: 'thousand (đồng)', respell: 'ngeen', note: 'Prices are quoted in thousands — "hai mươi nghìn" is 20,000.' },
    ],
  },

  {
    id: 'smalltalk',
    title: 'Getting to know you',
    subtitle: 'Names, where you are from, small talk',
    icon: '💬',
    intro:
      'Telling someone you are Australian and learning Vietnamese almost always earns ' +
      'goodwill and a slower speaking speed. These phrases buy you both.',
    items: [
      { vi: 'tên bạn là gì', en: "what's your name?", respell: 'ten bahn lah yee', note: 'Swap bạn for anh, chị or em to suit.', northNote: '…lah zee.' },
      { vi: 'tôi tên là', en: 'my name is…', respell: 'toy ten lah', note: 'Put your name straight after.' },
      { vi: 'rất vui được gặp bạn', en: 'pleased to meet you', respell: 'ruht vooy derk gahp bahn', note: 'A mouthful — take it one syllable at a time.' },
      { vi: 'tôi là người Úc', en: "I'm Australian", respell: 'toy lah nger-ee ook', note: 'Úc is Australia. This one always gets a warm reaction.' },
      { vi: 'tôi đến từ Melbourne', en: "I'm from Melbourne", respell: 'toy den ter Melbourne', note: 'đến từ is "come from". Swap in your own city.' },
      { vi: 'tôi đang học tiếng Việt', en: "I'm learning Vietnamese", respell: 'toy dahng hawk tyeng vyet', note: 'đang marks an action in progress.' },
      { vi: 'bạn khỏe không', en: 'how are you?', respell: 'bahn kwair khohng', note: 'The full form of the greeting from lesson four.' },
      { vi: 'bao nhiêu tuổi', en: 'how old are you?', respell: 'bao nyew too-oy', note: 'Not rude here — it tells people which pronoun to use.' },
      { vi: 'gia đình', en: 'family', respell: 'yah ding', note: 'A common and safe topic of conversation.', northNote: '"zah ding".' },
      { vi: 'công việc', en: 'work, job', respell: 'kohng vyek', note: '"Công việc thế nào?" — how is work?' },
      { vi: 'thích', en: 'to like', respell: 'tik', note: '"Tôi thích phở" — I like pho.' },
      { vi: 'người Việt', en: 'Vietnamese person', respell: 'nger-ee vyet', note: 'Practise that initial ng-.' },
    ],
  },

  {
    id: 'stuck',
    title: "When you're stuck",
    subtitle: 'Repair phrases that keep you talking',
    icon: '🆘',
    intro:
      'Learn these early. The moment a conversation runs ahead of you, these phrases keep ' +
      'it alive instead of letting it collapse into English. <b>Nói chậm lại được không?</b> ' +
      'is the single most valuable sentence in this app.',
    items: [
      { vi: 'tôi không hiểu', en: "I don't understand", respell: 'toy khohng hyew', note: 'hiểu has the dipping tone.' },
      { vi: 'tôi hiểu rồi', en: 'I understand now', respell: 'toy hyew roy', note: 'rồi marks something now completed.' },
      { vi: 'nói chậm lại được không', en: 'could you speak slower?', respell: 'noy jum lai derk khohng', note: 'Ends with "được không", the all-purpose "is that ok?".', northNote: '…chum lai…' },
      { vi: 'nói lại được không', en: 'could you say that again?', respell: 'noy lai derk khohng', note: 'Same frame, swapping the verb.' },
      { vi: 'cái này tiếng Việt gọi là gì', en: 'what is this called in Vietnamese?', respell: 'kai nai tyeng vyet goy lah yee', note: 'Point at the thing. The fastest way to learn new words.' },
      { vi: 'bạn nói tiếng Anh không', en: 'do you speak English?', respell: 'bahn noy tyeng ang khohng', note: 'The safety net.' },
      { vi: 'tôi nói tiếng Việt ít', en: 'I speak a little Vietnamese', respell: 'toy noy tyeng vyet eet', note: 'Sets expectations and usually slows people down.' },
      { vi: 'xin lỗi', en: 'sorry / excuse me', respell: 'sin loy', note: 'Works as an apology and as an attention-getter.' },
      { vi: 'không sao', en: 'no worries', respell: 'khohng sao', note: 'The Vietnamese "she\'ll be right". Very common.' },
      { vi: 'từ từ', en: 'slowly, hang on', respell: 'ter ter', note: 'Both syllables use the spread-lip ư.' },
      { vi: 'đợi một chút', en: 'wait a moment', respell: 'der-ee moht joot', note: 'Buys you time to assemble a sentence.', northNote: '…moht choot.' },
      { vi: 'được', en: 'ok / can', respell: 'derk', note: 'Agreement, permission and ability all in one word.' },
    ],
  },
];

export const LESSON_BY_ID = Object.fromEntries(LESSONS.map((l) => [l.id, l]));

/** Stable global id for a card, used as the progress key. */
export function cardId(lessonId, index) {
  return `${lessonId}:${index}`;
}

export const TOTAL_CARDS = LESSONS.reduce((n, l) => n + l.items.length, 0);
