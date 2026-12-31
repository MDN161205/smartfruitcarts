import type {Language} from './types';

export const LANGUAGE_LABELS: Record<Language, string> = {
  te: 'తెలుగు',
  en: 'English',
  hi: 'हिन्दी',
};

export const ONBOARDING_COPY: Record<
  Language,
  {
    brandTagline: string;
    welcomeHeading: string;
    welcomeSubheading: string;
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
    editLabel: string;
    invalidPhoneError: string;
    voiceTestLink: string;
  }
> = {
  en: {
    brandTagline: 'Fresh fruits from nearby carts',
    welcomeHeading: 'Welcome to SmartCart',
    welcomeSubheading: 'Choose your language and role to get started.',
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
    otpSentHint: '4-digit OTP sent via SMS (dev demo: 4829)',
    editLabel: 'Edit',
    invalidPhoneError: 'Please enter a valid 10-digit Indian mobile number.',
    voiceTestLink: 'Test Android Voice Capture (te-IN / en-IN)',
  },
  te: {
    brandTagline: 'సమీప బండ్ల నుండి తాజా పండ్లు',
    welcomeHeading: 'SmartCart కు స్వాగతం',
    welcomeSubheading: 'ప్రారంభించడానికి మీ భాష మరియు పాత్రను ఎంచుకోండి.',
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
    editLabel: 'మార్చండి',
    invalidPhoneError: 'దయచేసి సరైన 10 అంకెల మొబైల్ నంబర్ నమోదు చేయండి.',
    voiceTestLink: 'వాయిస్ మైక్ పరీక్ష (te-IN / en-IN)',
  },
  hi: {
    brandTagline: 'पास के ठेलों से ताजे फल',
    welcomeHeading: 'SmartCart में आपका स्वागत है',
    welcomeSubheading: 'शुरू करने के लिए अपनी भाषा और भूमिका चुनें।',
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
    editLabel: 'बदलें',
    invalidPhoneError: 'कृपया सही 10 अंकों का मोबाइल नंबर दर्ज करें।',
    voiceTestLink: 'वॉयस माइक टेस्ट (te-IN / en-IN)',
  },
};
