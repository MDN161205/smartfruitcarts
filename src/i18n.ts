import {FruitKey, Language} from './types';

export const LANGUAGE_LABELS: Record<Language, string> = {
  te: 'తెలుగు',
  en: 'English',
  hi: 'हिन्दी',
};

export const FRUIT_NAMES: Record<FruitKey, Record<Language, string>> = {
  banana: {
    en: 'Yelakki Banana',
    te: 'ఏలక్కి అరటిపళ్ళు',
    hi: 'येलाक्की केला',
  },
  mango: {
    en: 'Banganapalli Mango',
    te: 'బంగినపల్లి మామిడి',
    hi: 'बंगनपल्ली आम',
  },
  apple: {
    en: 'Shimla Apple',
    te: 'సిమ్లా ఆపిల్',
    hi: 'शिमला सेब',
  },
  orange: {
    en: 'Nagpur Orange',
    te: 'నాగ్‌పూర్ నారింజ',
    hi: 'नागपुर संतरा',
  },
  pomegranate: {
    en: 'Ruby Pomegranate',
    te: 'దానిమ్మ పండు',
    hi: 'अनार',
  },
  grapes: {
    en: 'Thompson Grapes',
    te: 'ద్రాక్ష పళ్ళు',
    hi: 'अंगूर',
  },
};

export const FRUIT_SHORT_NAMES: Record<FruitKey, Record<Language, string>> = {
  banana: {en: 'Banana', te: 'అరటిపళ్ళు', hi: 'केला'},
  mango: {en: 'Mango', te: 'మామిడి', hi: 'आम'},
  apple: {en: 'Apple', te: 'ఆపిల్', hi: 'सेब'},
  orange: {en: 'Orange', te: 'నారింజ', hi: 'संतरा'},
  pomegranate: {en: 'Pomegranate', te: 'దానిమ్మ', hi: 'अनार'},
  grapes: {en: 'Grapes', te: 'ద్రాక్ష', hi: 'अंगूर'},
};

interface TranslationDict {
  brandTagline: string;
  howWillYouUse: string;
  forShoppers: string;
  buyerTitle: string;
  buyerDesc: string;
  forVendors: string;
  vendorTitle: string;
  vendorDesc: string;
  enterMobile: string;
  quickOtpLogin: string;
  getOtpContinue: string;
  verifyAndEnter: string;
  otpSentHint: string;
  searchPlaceholder: string;
  allCarts: string;
  eveningFlashDeals: string;
  under1Km: string;
  pushcartsNearby: string;
  liveStock: string;
  openNow: string;
  flashDeal: string;
  viewCart: string;
  flashClearanceActive: string;
  left: string;
  remaining: string;
  selectedFruit: string;
  reserveAt: string;
  makeQuickOffer: string;
  offerLabel: string;
  holdConfirmed: string;
  reserved: string;
  leftToPickup: string;
  showOtpAtCart: string;
  agreed: string;
  total: string;
  inspectAndPay: string;
  openWalkingDirections: string;
  cancelHold: string;
  cartOpen: string;
  cartClosed: string;
  eveningFlashMode: string;
  on: string;
  off: string;
  tapSpeakStock: string;
  voiceExample: string;
  todaysCartStock: string;
  items: string;
  floor: string;
  drop: string;
  newOffer: string;
  away: string;
  buyerOffers: string;
  listed: string;
  totalPayoutAtCart: string;
  offerExpiresIn: string;
  reject: string;
  accept: string;
  kmAway: string;
  minWalk: string;
}

export const TRANSLATIONS: Record<Language, TranslationDict> = {
  en: {
    brandTagline: 'Fresh fruits from nearby carts',
    howWillYouUse: 'How will you use SmartCart today?',
    forShoppers: 'For Shoppers',
    buyerTitle: 'Find Fresh Fruits Nearby (Buyer)',
    buyerDesc: 'Live pushcart map, evening deals & 1-tap hold',
    forVendors: 'For Pushcart Owners',
    vendorTitle: 'Sell from My Cart (Vendor)',
    vendorDesc: 'Speak stock in your language & clear fruit fast',
    enterMobile: 'Enter Mobile Number',
    quickOtpLogin: 'Quick OTP Login',
    getOtpContinue: 'Get OTP & Continue',
    verifyAndEnter: 'Verify OTP & Enter',
    otpSentHint: '4-digit OTP sent via SMS (demo: 4829)',
    searchPlaceholder: 'Search Mango, Banana, Apple...',
    allCarts: 'All Carts',
    eveningFlashDeals: 'Evening Flash Deals',
    under1Km: 'Under 1 km',
    pushcartsNearby: 'Pushcarts Nearby',
    liveStock: 'Live Stock',
    openNow: 'Open Now',
    flashDeal: 'Flash Deal',
    viewCart: 'View Cart',
    flashClearanceActive: 'Flash Clearance Active',
    left: 'left',
    remaining: 'remaining',
    selectedFruit: 'Selected Fruit',
    reserveAt: 'Reserve',
    makeQuickOffer: 'Make a Quick Offer (1-Tap, No Chat)',
    offerLabel: 'Offer',
    holdConfirmed: 'Cart Hold Confirmed',
    reserved: 'Reserved',
    leftToPickup: 'left to pick up',
    showOtpAtCart: 'Show Pickup OTP at Cart',
    agreed: 'agreed',
    total: 'Total',
    inspectAndPay: 'Inspect fruit & pay via UPI / Cash at the cart.',
    openWalkingDirections: 'Open Walking Directions',
    cancelHold: 'Cancel Hold',
    cartOpen: 'Cart Open',
    cartClosed: 'Cart Closed',
    eveningFlashMode: 'Evening Flash Mode',
    on: 'ON',
    off: 'OFF',
    tapSpeakStock: 'Tap & Speak Stock',
    voiceExample: '(e.g., అరటిపళ్ళు 10 kg, ₹40)',
    todaysCartStock: "Today's Cart Stock",
    items: 'Items',
    floor: 'Floor',
    drop: 'Drop',
    newOffer: 'New Offer',
    away: 'away',
    buyerOffers: 'Buyer offers',
    listed: 'Listed',
    totalPayoutAtCart: 'Total Payout at Cart',
    offerExpiresIn: 'Offer expires in',
    reject: 'REJECT',
    accept: 'ACCEPT',
    kmAway: 'km away',
    minWalk: 'min walk',
  },
  te: {
    brandTagline: 'సమీప బండ్ల నుండి తాజా పండ్లు',
    howWillYouUse: 'ఈరోజు మీరు SmartCart ఎలా ఉపయోగిస్తారు?',
    forShoppers: 'కొనుగోలుదారులకు',
    buyerTitle: 'సమీపంలో తాజా పండ్లు (Buyer)',
    buyerDesc: 'లైవ్ మ్యాప్, సాయంత్రం ఆఫర్లు & 1-ట్యాప్ బుకింగ్',
    forVendors: 'బండి యజమానులకు',
    vendorTitle: 'నా బండి నుండి అమ్మండి (Vendor)',
    vendorDesc: 'మీ భాషలో స్టాక్ చెప్పి త్వరగా అమ్మండి',
    enterMobile: 'మొబైల్ నంబర్ నమోదు చేయండి',
    quickOtpLogin: 'త్వరిత OTP లాగిన్',
    getOtpContinue: 'OTP పొంది కొనసాగండి',
    verifyAndEnter: 'OTP ధృవీకరించండి',
    otpSentHint: 'SMS ద్వారా 4 అంకెల OTP పంపబడింది (డెమో: 4829)',
    searchPlaceholder: 'మామిడి, అరటిపళ్ళు, ఆపిల్ వెతకండి...',
    allCarts: 'అన్ని బండ్లు',
    eveningFlashDeals: 'సాయంత్రం ఫ్లాష్ ఆఫర్లు',
    under1Km: '1 km లోపు',
    pushcartsNearby: 'సమీపంలోని బండ్లు',
    liveStock: 'లైవ్ స్టాక్',
    openNow: 'తెరిచి ఉంది',
    flashDeal: 'ఫ్లాష్ డీల్',
    viewCart: 'బండిని చూడండి',
    flashClearanceActive: 'ఫ్లాష్ క్లియరెన్స్ నడుస్తోంది',
    left: 'మిగిలింది',
    remaining: 'మిగిలి ఉంది',
    selectedFruit: 'ఎంచుకున్న పండు',
    reserveAt: 'రిజర్వ్ చేయండి',
    makeQuickOffer: 'త్వరిత ఆఫర్ ఇవ్వండి (1-ట్యాప్)',
    offerLabel: 'ఆఫర్',
    holdConfirmed: 'బుకింగ్ నిర్ధారించబడింది',
    reserved: 'రిజర్వ్ అయింది',
    leftToPickup: 'తీసుకోవడానికి సమయం',
    showOtpAtCart: 'బండి వద్ద OTP చూపించండి',
    agreed: 'ఒప్పుకున్న ధర',
    total: 'మొత్తం',
    inspectAndPay: 'పండ్లు చూసి బండి వద్ద UPI / నగదు చెల్లించండి.',
    openWalkingDirections: 'నడక మార్గం చూడండి',
    cancelHold: 'బుకింగ్ రద్దు చేయండి',
    cartOpen: 'బండి తెరిచి ఉంది',
    cartClosed: 'బండి మూసి ఉంది',
    eveningFlashMode: 'సాయంత్రం ఫ్లాష్ మోడ్',
    on: 'ఆన్',
    off: 'ఆఫ్',
    tapSpeakStock: 'నొక్కి స్టాక్ చెప్పండి',
    voiceExample: '(ఉదా: అరటిపళ్ళు 10 kg, ₹40)',
    todaysCartStock: 'ఈరోజు బండి స్టాక్',
    items: 'రకాలు',
    floor: 'కనిష్ట ధర',
    drop: 'తగ్గించండి',
    newOffer: 'కొత్త ఆఫర్',
    away: 'దూరం',
    buyerOffers: 'కొనుగోలుదారు ఆఫర్',
    listed: 'ఉన్న ధర',
    totalPayoutAtCart: 'మొత్తం చెల్లింపు',
    offerExpiresIn: 'ఆఫర్ గడువు',
    reject: 'వద్దు',
    accept: 'అంగీకరించు',
    kmAway: 'km దూరం',
    minWalk: 'నిమి నడక',
  },
  hi: {
    brandTagline: 'पास के ठेलों से ताजे फल',
    howWillYouUse: 'आज आप SmartCart कैसे उपयोग करेंगे?',
    forShoppers: 'खरीदारों के लिए',
    buyerTitle: 'पास में ताजे फल खोजें (Buyer)',
    buyerDesc: 'लाइव ठेला मैप, शाम की डील और 1-टैप होल्ड',
    forVendors: 'ठेला मालिकों के लिए',
    vendorTitle: 'मेरे ठेले से बेचें (Vendor)',
    vendorDesc: 'अपनी भाषा में स्टॉक बोलें और जल्दी बेचें',
    enterMobile: 'मोबाइल नंबर दर्ज करें',
    quickOtpLogin: 'त्वरित OTP लॉगिन',
    getOtpContinue: 'OTP पाएं और आगे बढ़ें',
    verifyAndEnter: 'OTP सत्यापित करें',
    otpSentHint: 'SMS से 4 अंकों का OTP भेजा गया (डेमो: 4829)',
    searchPlaceholder: 'आम, केला, सेब खोजें...',
    allCarts: 'सभी ठेले',
    eveningFlashDeals: 'शाम की फ्लैश डील',
    under1Km: '1 km के अंदर',
    pushcartsNearby: 'पास के ठेले',
    liveStock: 'लाइव स्टॉक',
    openNow: 'खुला है',
    flashDeal: 'फ्लैश डील',
    viewCart: 'ठेला देखें',
    flashClearanceActive: 'फ्लैश क्लियरेंस चालू है',
    left: 'बाकी',
    remaining: 'बचा है',
    selectedFruit: 'चुना गया फल',
    reserveAt: 'रिजर्व करें',
    makeQuickOffer: 'तुरंत ऑफर भेजें (1-टैप)',
    offerLabel: 'ऑफर',
    holdConfirmed: 'होल्ड कन्फर्म हो गया',
    reserved: 'रिजर्व्ड',
    leftToPickup: 'पिकअप के लिए समय',
    showOtpAtCart: 'ठेले पर OTP दिखाएं',
    agreed: 'तय कीमत',
    total: 'कुल',
    inspectAndPay: 'फल देखकर ठेले पर UPI / नकद भुगतान करें।',
    openWalkingDirections: 'पैदल रास्ता देखें',
    cancelHold: 'होल्ड रद्द करें',
    cartOpen: 'ठेला खुला है',
    cartClosed: 'ठेला बंद है',
    eveningFlashMode: 'इवनिंग फ्लैश मोड',
    on: 'चालू',
    off: 'बंद',
    tapSpeakStock: 'दबाकर स्टॉक बोलें',
    voiceExample: '(जैसे: केला 10 kg, ₹40)',
    todaysCartStock: 'आज का स्टॉक',
    items: 'फल',
    floor: 'न्यूनतम',
    drop: 'कम करें',
    newOffer: 'नया ऑफर',
    away: 'दूर',
    buyerOffers: 'खरीदार का ऑफर',
    listed: 'मूल्य',
    totalPayoutAtCart: 'ठेले पर कुल भुगतान',
    offerExpiresIn: 'ऑफर समाप्त होगा',
    reject: 'अस्वीकार',
    accept: 'स्वीकार',
    kmAway: 'km दूर',
    minWalk: 'मिनट पैदल',
  },
};
