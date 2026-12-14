export interface Leader {
  id?: string;
  name: string;
  role: string;
  region: string;
  education: string;
  phone: string;
  email?: string;
  photo?: string;
  isKey?: boolean;
  category?: 'state' | 'division' | 'district' | 'advisory' | 'राज्य कार्यकारिणी' | 'महिला आघाडी राज्य कार्यकारिणी' | 'विभागीय समन्वयक' | 'विभागीय कार्यकारिणी' | 'जिल्हा अध्यक्ष' | 'जिल्हा सरचिटणीस' | 'सल्लागार' | 'राज्य सल्लागार मंडळ' | 'कायदेविषयक सल्लागार' | 'मार्गदर्शक';
}

export interface NewsItem {
  id: string;
  title: string;
  date: string;
  publishDate?: string;
  category: string;
  image?: string;
  imageUrl?: string;
  summary: string;
  content: string;
  featured?: boolean;
  createdAt?: string;
}

export interface MembershipApplication {
  id: string;
  applicationNumber: string;
  salutation: string;
  gender?: 'पुरुष' | 'स्त्री' | '';
  fullName: string;
  phone: string;
  email: string;
  address: string;
  district: string;
  taluka?: string;
  centerName?: string; // कार्यरत केंद्राचे नाव
  familyMembers?: string;
  hobby?: string;
  education: string;
  professionalQualification?: string;
  professional: string;
  status: 'pending' | 'approved' | 'rejected';
  memberNumber?: string;
  createdAt: string;
  approvedAt?: string;
  paymentRef?: string;
  photo?: string; // Passport photo DataURL / Base64 under 200KB or Cloudinary URL
  hasPhoto?: boolean; // Set in lite admin list when legacy Base64 photo is stored on server
  isOfficial?: boolean; // आपण सध्या संघटनेचे पदाधिकारी आहात काय?
  officialPost?: string; // संघटनेतील पद
  officialDistrict?: string;
  officialTaluka?: string;
  paymentConfirmed?: boolean; // ₹226.00 payment verified by Razorpay or admin
  razorpayPaymentId?: string;
  razorpayOrderId?: string;
  approvedBy?: string;
  idCardEmailSent?: boolean;
  welcomeEmailSent?: boolean;
}

// अधिकृत पद / संवर्ग (केवळ २ अधिकृत पर्याय)
export const OFFICIAL_CADRES = [
  "केंद्रप्रमुख",
  "शिक्षण विस्तार अधिकारी"
] as const;

export type OfficialCadre = (typeof OFFICIAL_CADRES)[number];

/**
 * जुन्या नोंदींमधील 'शिक्षण विस्तार अधिकारी जेष्ठ / कनिष्ठ / पंचायत' यांसारख्या उपप्रकारांना
 * अधिकृत २ संवर्गांपैकी 'शिक्षण विस्तार अधिकारी' किंवा 'केंद्रप्रमुख' मध्ये एकसमान रूपांतरित करते.
 */
export function normalizeOfficialCadre(raw?: string | null, fallback = ''): string {
  const cleaned = String(raw || '')
    .replace(/[⭐*★]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return fallback;
  const hasKendra = cleaned.includes('केंद्रप्रमुख');
  const hasVistar = cleaned.includes('शिक्षण विस्तार अधिकारी') || cleaned.includes('विस्तार अधिकारी');
  if (hasVistar && !hasKendra) {
    return 'शिक्षण विस्तार अधिकारी';
  }
  if (hasKendra && !hasVistar) {
    return 'केंद्रप्रमुख';
  }
  return cleaned;
}

/**
 * कार्यक्षेत्रासह एकत्रित मजकुरातील (उदा. "शिक्षण विस्तार अधिकारी जेष्ठ, पंचायत समिती नाशिक")
 * जुने उपप्रकार काढून फक्त 'शिक्षण विस्तार अधिकारी' ठेवते.
 */
export function normalizeCadreInText(raw?: string | null, fallback = ''): string {
  const cleaned = String(raw || '')
    .replace(/[⭐*★]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return fallback;
  return cleaned.replace(
    /शिक्षण\s+विस्तार\s+अधिकारी\s*(?:\(\s*)?(?:जेष्ठ|ज्येष्ठ|कनिष्ठ|पंचायत)(?:\s*\))?/g,
    'शिक्षण विस्तार अधिकारी'
  );
}

// शिक्षक पदाला लागू असणाऱ्या सर्व व्यावसायिक पात्रता (Professional Qualifications)
export const TEACHER_PROFESSIONAL_QUALIFICATIONS = [
  "डी.टी.एड. / डी.एड. (D.T.Ed. / D.Ed.)",
  "बी.एड. (B.Ed.)",
  "बी.एड. (विशेष शिक्षण / Special Education)",
  "एम.एड. (M.Ed.)",
  "डी.एल.एड. (D.El.Ed.)",
  "बी.एल.एड. (B.El.Ed.)",
  "बी.ए. बी.एड. / बी.एस्सी. बी.एड. (B.A. B.Ed. / B.Sc. B.Ed. एकात्मिक)",
  "डी.एस.एम. (D.S.M. - शालेय व्यवस्थापन पदविका)",
  "सी.पी.एड. (C.P.Ed. - शारीरिक शिक्षण पदविका)",
  "बी.पी.एड. (B.P.Ed. - शारीरिक शिक्षण पदवी)",
  "एम.पी.एड. (M.P.Ed. - शारीरिक शिक्षण पदव्युत्तर)",
  "नेट / सेट (NET / SET - शिक्षणशास्त्र / संबंधित विषय)",
  "टीईटी / सीटीईटी (TET / CTET पात्र)",
  "इतर व्यावसायिक शिक्षक पात्रता"
] as const;

export const DISTRICT_4_LETTER_CODES: Record<string, string> = {
  "अहिल्यानगर": "AHIL", "अहमदनगर": "AHIL",
  "अकोला": "AKOL",
  "अमरावती": "AMRA",
  "छत्रपती संभाजीनगर": "SAMB", "औरंगाबाद": "SAMB",
  "भंडारा": "BHAN",
  "बीड": "BEED",
  "बुलढाणा": "BULD",
  "चंद्रपूर": "CHAN",
  "धुळे": "DHUL",
  "गडचिरोली": "GADC",
  "गोंदिया": "GOND",
  "हिंगोली": "HING",
  "जळगाव": "JALG",
  "जालना": "JALN",
  "कोल्हापूर": "KOLH",
  "लातूर": "LATU",
  "नागपूर": "NAGP",
  "नांदेड": "NAND",
  "नंदुरबार": "NDBR",
  "नाशिक": "NASH",
  "धाराशिव": "DHAR", "उस्मानाबाद": "DHAR",
  "पालघर": "PALG",
  "परभणी": "PARB",
  "पुणे": "PUNE",
  "रायगड": "RAIG",
  "रत्नागिरी": "RATN",
  "सांगली": "SANG",
  "सातारा": "SATA",
  "सिंधुदुर्ग": "SIND",
  "सोलापूर": "SOLA",
  "ठाणे": "THAN",
  "वर्धा": "WARD",
  "वाशीम": "WASH",
  "यवतमाळ": "YAVA",
};

export function getDistrict4LetterCode(dist: string): string {
  if (!dist) return "MAHA";
  const trimmed = dist.trim();
  if (DISTRICT_4_LETTER_CODES[trimmed]) return DISTRICT_4_LETTER_CODES[trimmed];
  for (const [k, v] of Object.entries(DISTRICT_4_LETTER_CODES)) {
    if (trimmed.includes(k) || k.includes(trimmed)) return v;
  }
  return "MAHA";
}

export function formatSequentialMemberNumber(district: string, sequentialIndex: number): string {
  const year = new Date().getFullYear();
  const code = getDistrict4LetterCode(district);
  const padded = String(sequentialIndex).padStart(4, '0');
  return `MS/${year}/${code}/${padded}`;
}

export const ORG_DETAILS = {
  name: "महाराष्ट्र राज्य केंद्रप्रमुख व अधिकारी महासंघ",
  shortName: "महासंघ",
  tagline: "संघटन · सन्मान · समर्पण · शैक्षणिक गुणवत्ता",
  subTagline: "शिक्षण विभागातील अधिकाऱ्यांची राज्यस्तरीय संघटना",
  registrationNo: "श्रमिक संघ – महा/एनएसके/एन/2427",
  officeAddress: "131, पाटणे, ता. मालेगाव, जि. नाशिक, महाराष्ट्र — 423203",
  phonePrimary: "9860704098",
  phonePhonePe: "9527254652",
  email: "mahasangh2026@gmail.com",
  officeHours: "सोमवार ते शनिवार: सकाळी 10 ते सायंकाळी 5",
  directContacts: [
    { name: "श्री श्रीकांत माधवराव गौंड", phone: "8007726641", designation: "राज्य पदाधिकारी" },
    { name: "श्री गणेश रघुनाथ राऊत", phone: "9604898527", designation: "राज्य पदाधिकारी" },
    { name: "श्री. ज्ञानेश्वर तुळशीराम नंदनवार", phone: "9423484305", designation: "राज्य प्रतिनिधी" },
  ],
  membershipFee: "₹226.00 (आजीवन सदस्यत्व ₹100 + वार्षिक वर्गणी ₹120 + पेमेंट गेटवे चार्ज ₹6.00)",
  founderPresident: {
    name: "श्री. राजेंद्र शिवाजी खैरनार",
    role: "संस्थापक राज्याध्यक्ष",
    education: "B.Sc., D.Ed., B.Ed., M.Ed., NET, SET, PHD (Appear)",
    phone: "9860704098",
    message: "केंद्रप्रमुख व विस्तार अधिकारी संवर्गाचे न्याय प्रश्न सोडवणे, आत्मसन्मान जपणे आणि सर्व सहकाऱ्यांच्या पाठीशी खंबीरपणे उभे राहणे हीच आमची मुख्य जबाबदारी आहे. गुणवत्तेचे ध्येय बाळगून एकजुटीने काम केले तर संघटनेची पताका निश्चितच अभिमानाने गगनभरारी घेईल, हा आमचा ठाम विश्वास आहे."
  }
};

export const CORE_PRINCIPLES = [
  {
    num: "01",
    title: "संघटन",
    desc: "महाराष्ट्रातील सर्व 34 जिल्हे व 350+ तालुक्यांतील केंद्रप्रमुख आणि शिक्षण विस्तार अधिकाऱ्यांना एका सक्षम, लोकशाही व एकसंध व्यासपीठावर जोडून 5000+ सभासदांची मजबूत सामूहिक शक्ती निर्माण करणे."
  },
  {
    num: "02",
    title: "सन्मान",
    desc: "प्राथमिक शिक्षण व्यवस्थेचा कणा असणाऱ्या अधिकाऱ्यांच्या प्रशासकीय व शैक्षणिक योगदानाला शासन, प्रशासन आणि समाजस्तरावर योग्य प्रतिष्ठा, पदमर्यादा व सेवाहक्कांचा सन्मान मिळवून देणे."
  },
  {
    num: "03",
    title: "समर्पण",
    desc: "सहकाऱ्यांचे प्रलंबित सेवाविषयक प्रश्न सोडवण्यासाठी तसेच शालेय व प्रशासकीय सुधारणांसाठी पूर्ण निष्ठेने, पारदर्शकतेने आणि सातत्यपूर्ण पाठपुराव्याने अविरत कार्य करणे."
  },
  {
    num: "04",
    title: "गुणवत्ता",
    desc: "विद्यार्थी-केंद्रित, तंत्रस्नेही आणि परिणामकारक गुणवत्तापूर्ण शिक्षणाला सर्वदूर चालना देऊन महाराष्ट्रातील प्राथमिक शिक्षण व्यवस्था देशात आदर्शवत बनवण्यासाठी सक्रिय योगदान देणे."
  }
];

export const CORE_DEMANDS = [
  {
    title: '"केंद्रप्रमुख" हे मूळ व सन्मानजनक पदनाम कायम ठेवणे',
    status: "प्रलंबित पाठपुरावा",
    desc: "सध्या प्रचलित असलेले 'केंद्र समन्वयक' हे पदनाम बदलून पूर्वीप्रमाणेच 'केंद्रप्रमुख' हे मूळ पदनाम कायम करण्यात यावे. 'केंद्रप्रमुख' या नावामुळे पदाला एक प्रशासकीय ओळख, अधिकार आणि प्रतिष्ठा प्राप्त होते, जी पर्यवेक्षणीय कामासाठी अत्यंत आवश्यक आहे."
  },
  {
    title: "दरमहा ₹5,000/- प्रवास भत्ता मंजूर करणे",
    status: "प्रलंबित पाठपुरावा",
    desc: "प्रत्येक केंद्रांतर्गत 10 ते 20 शाळांचा समावेश असून, अनेक शाळा दुर्गम व ग्रामीण भागात विखुरलेल्या आहेत. गुणवत्ता तपासणी व प्रशासकीय भेटींसाठी केंद्रप्रमुखांना स्वखर्चाने नियमित प्रवास करावा लागतो. इंधनाचे वाढते दर व महागाई लक्षात घेता, केंद्रप्रमुखांना दरमहा ₹5,000/- निश्चित प्रवास भत्ता मंजूर करण्यात यावा."
  },
  {
    title: "स्वतंत्र लॅपटॉप व तांत्रिक अनुदान उपलब्ध करून देणे",
    status: "प्रलंबित पाठपुरावा",
    desc: "सध्या शिक्षण विभागाचे संपूर्ण कामकाज डिजिटल झाले आहे. UDISE+, सरल प्रणाली, संचमान्यता, महाडीबीटी, तसेच विविध शैक्षणिक मूल्यमापन सर्वेक्षण (PAT/NAS) यांसारख्या कामांचे संकलन आणि अहवाल सादरीकरण केंद्रस्तरावर करावे लागते. स्वतःच्या मोबाईलवर हे काम करणे अशक्य होत असल्याने, सर्व केंद्रप्रमुखांना शासनामार्फत स्वतंत्र लॅपटॉप उपलब्ध करून द्यावा अथवा त्यासाठी केंद्रस्तरावर आवश्यक अनुदान मंजूर करावे."
  },
  {
    title: "पदोन्नती धोरण निश्चिती",
    status: "प्रलंबित पाठपुरावा",
    desc: "केंद्रप्रमुख ते शिक्षण विस्तार अधिकारी तसेच गटशिक्षणाधिकारी व त्यापुढील वरिष्ठ प्रशासकीय पदांसाठी संपूर्ण पारदर्शक, कालबद्ध व सेवाज्येष्ठतेवर आधारित पदोन्नती धोरण निश्चित करून रिक्त पदे तातडीने भरण्याची महासंघाची आग्रही मागणी आहे."
  }
];

export const ACTION_PLAN = [
  {
    step: "1",
    phase: "पहिला टप्पा: संघटन बळकटीकरण",
    desc: "राज्यातील सर्व 34 जिल्ह्यांमध्ये व 350+ तालुक्यांमध्ये सक्षम कार्यकारिणी व महिला आघाडीची स्थापना, वेबसाईटवरील ऑनलाईन प्रणालीद्वारे राज्यव्यापी सदस्य नोंदणी मोहीम, अधिकृत डिजिटल ओळखपत्र वितरण आणि स्वाक्षरीयुक्त नियुक्ती पत्रांद्वारे सुसंघटित नेटवर्क उभारणी.",
    badges: ["34 जिल्हा कार्यकारिणी", "350+ तालुका प्रतिनिधी", "5000+ सभासद उद्दिष्ट"]
  },
  {
    step: "2",
    phase: "दुसरा टप्पा: शासन संवाद व पाठपुरावा",
    desc: "शासनाकडे प्रलंबित सेवाविषयक प्रश्नांसाठी अभ्यासपूर्ण निवेदने सादर करणे, शिक्षण मंत्री, प्रधान सचिव व शिक्षण आयुक्तांशी नियमित संवाद बैठका घेणे, त्यातील घडामोडी व शासन निर्णय वेबसाईटवरील बातम्या व परिपत्रके विभागात प्रसिद्ध करून लोकशाही मार्गाने पाठपुरावा करणे.",
    badges: ["अधिकृत निवेदने", "वरिष्ठ अधिकाऱ्यांशी संवाद", "सनदशीर आवाज"]
  },
  {
    step: "3",
    phase: "तिसरा टप्पा: हक्क प्राप्ती व सन्मान",
    desc: "वेतन विसंगती निवारण, कालबद्ध पदोन्नती धोरण व सुधारित सेवा नियमावली लागू करून घेणे, शैक्षणिक धोरणनिर्मितीत केंद्रप्रमुख व विस्तार अधिकाऱ्यांचा अधिकृत सहभाग निश्चित करणे आणि उल्लेखनीय कार्य करणाऱ्या अधिकाऱ्यांचा राज्यस्तरीय सन्मान करणे.",
    badges: ["सुधारित सेवाशर्ती", "सन्मानजनक वेतन", "कायमस्वरूपी संरक्षण"]
  }
];

export const MEMBER_BENEFITS = [
  {
    icon: "Scale",
    title: "कायदेशीर सहाय्य व सल्लागार मंडळ",
    desc: "सेवाविषयक, प्रशासकीय किंवा अनपेक्षित अडचणींमध्ये महासंघाच्या राज्य सल्लागार मंडळ व कायदेविषयक सल्लागारांकडून वेळेवर अचूक विधी मार्गदर्शन, सल्ला आणि भक्कम संघटनात्मक पाठबळ."
  },
  {
    icon: "GraduationCap",
    title: "डिजिटल सदस्यत्व, ओळखपत्र व प्रशिक्षण",
    desc: "ऑनलाईन सदस्यत्व नोंदणी व अर्जाची स्थिती तपासणी, अधिकृत सभासद यादीत नोंद, मंजुरीनंतर फोटो व सदस्य क्रमांकासह डिजिटल ओळखपत्र (PDF) डाऊनलोड सुविधा तसेच NEP 2020, डिजिटल प्रशासन व कार्यक्षमतेसाठी प्रशिक्षण कार्यशाळा."
  },
  {
    icon: "Users",
    title: "राज्यस्तरीय नेटवर्क व पदाधिकारी निर्देशिका",
    desc: "महाराष्ट्रातील सर्व 34 जिल्हे व 350+ तालुक्यांतील राज्य कार्यकारिणी, महिला आघाडी, विभागीय व जिल्हा पदाधिकारी तसेच हजारो नोंदणीकृत सभासदांशी थेट संपर्क, अनुभव व शैक्षणिक विचारांची देवाणघेवाण."
  },
  {
    icon: "Megaphone",
    title: "अधिकृत प्रतिनिधित्व व नियुक्ती प्रणाली",
    desc: "शासन दरबारी, मंत्रालयात व विभागीय कार्यालयांमध्ये संवर्गाचे खंबीर प्रतिनिधित्व; तसेच जिल्हा व तालुका पदाधिकाऱ्यांसाठी डिजिटल स्वाक्षरीयुक्त A4 नियुक्ती पत्रे, लेटरहेड याद्या व पारदर्शक नोंदवही प्रणाली."
  },
  {
    icon: "FileText",
    title: "शासन निर्णय, परिपत्रके व ताज्या घडामोडी",
    desc: "शिक्षण विभागाचे अद्ययावत शासन निर्णय (GR), परिपत्रके, महासंघाचे अधिकृत निवेदन संग्रह, ताज्या घडामोडी (फोटो/व्हिडिओ बॅनर) आणि राज्यभरातील बातम्या एकाच पोर्टलवर व मोबाईल अ‍ॅप (PWA) स्वरूपात त्वरित उपलब्ध."
  },
  {
    icon: "Award",
    title: "गुणगौरव, सन्मान व थेट संपर्क कक्ष",
    desc: "उल्लेखनीय शैक्षणिक व प्रशासकीय योगदान देणाऱ्या केंद्रप्रमुख व विस्तार अधिकाऱ्यांचा राज्यस्तरीय गुणगौरव व सन्मान; तसेच कोणत्याही अडचणीसाठी राज्य पदाधिकारी व महासंघ कार्यालयाशी थेट फोन व ऑनलाईन संपर्क कक्षाद्वारे तत्काळ संवाद सुविधा."
  }
];

export const STATE_EXECUTIVE: Leader[] = [
  { name: "श्री. अनिल पाटील", role: "राज्याध्यक्ष", region: "पुणे — पुणे विभाग", education: "एम.ए., बी.एड.", phone: "9800000001", isKey: true },
  { name: "श्री. संजय देशमुख", role: "कार्याध्यक्ष", region: "औरंगाबाद — औरंगाबाद विभाग", education: "एम.एस.सी., बी.एड.", phone: "9800000002", isKey: true },
  { name: "श्री. विजय शिंदे", role: "महासचिव", region: "नागपूर — नागपूर विभाग", education: "बी.ए., बी.एड.", phone: "9800000003", isKey: true },
  { name: "श्रीमती. सुनीता जाधव", role: "सहसचिव", region: "नाशिक — नाशिक विभाग", education: "एम.ए., बी.एड.", phone: "9800000004", isKey: true },
  { name: "श्री. रमेश कदम", role: "कोषाध्यक्ष", region: "ठाणे — कोकण विभाग", education: "बी.कॉम., बी.एड.", phone: "9800000005", isKey: true },
  { name: "श्री. प्रकाश सोनवणे", role: "उपाध्यक्ष", region: "अमरावती — अमरावती विभाग", education: "एम.ए., बी.एड.", phone: "9800000006" },
  { name: "श्री. दिलीप मोरे", role: "उपाध्यक्ष", region: "कोल्हापूर — पुणे विभाग", education: "एम.एस.सी., बी.एड.", phone: "9800000007" },
  { name: "श्रीमती. मंगल भोसले", role: "सदस्य", region: "सातारा — पुणे विभाग", education: "बी.ए., बी.एड.", phone: "9800000008" }
];

export const DIVISIONAL_COORDINATORS: Leader[] = [
  { name: "श्री. महेश कुलकर्णी", role: "विभागीय समन्वयक", region: "पुणे विभाग", education: "एम.ए., बी.एड.", phone: "9800000011" },
  { name: "श्री. अशोक वाघमारे", role: "विभागीय समन्वयक", region: "औरंगाबाद विभाग", education: "एम.ए., बी.एड.", phone: "9800000012" },
  { name: "श्री. नितीन मेश्राम", role: "विभागीय समन्वयक", region: "नागपूर विभाग", education: "बी.एस.सी., बी.एड.", phone: "9800000013" },
  { name: "श्री. किरण गायकवाड", role: "विभागीय समन्वयक", region: "नाशिक विभाग", education: "एम.ए., बी.एड.", phone: "9800000014" },
  { name: "श्री. संतोष पवार", role: "विभागीय समन्वयक", region: "कोकण विभाग (ठाणे)", education: "बी.ए., बी.एड.", phone: "9800000015" },
  { name: "श्री. राजू निंबाळकर", role: "विभागीय समन्वयक", region: "अमरावती विभाग", education: "एम.ए., बी.एड.", phone: "9800000016" }
];

export const DISTRICT_PRESIDENTS: Leader[] = [
  { name: "श्री. अजय पाटील", role: "जिल्हा अध्यक्ष", region: "पुणे", education: "एम.ए., बी.एड.", phone: "9800000021" },
  { name: "श्री. बाळासाहेब शिंदे", role: "जिल्हा अध्यक्ष", region: "सातारा", education: "बी.ए., बी.एड.", phone: "9800000022" },
  { name: "श्री. दत्तात्रय जगताप", role: "जिल्हा अध्यक्ष", region: "सांगली", education: "एम.ए., बी.एड.", phone: "9800000023" },
  { name: "श्री. हरिभाऊ कांबळे", role: "जिल्हा अध्यक्ष", region: "कोल्हापूर", education: "बी.एस.सी., बी.एड.", phone: "9800000024" },
  { name: "श्री. मनोज सूर्यवंशी", role: "जिल्हा अध्यक्ष", region: "सोलापूर", education: "एम.ए., बी.एड.", phone: "9800000025" },
  { name: "श्री. संदीप पाटकर", role: "जिल्हा अध्यक्ष", region: "ठाणे", education: "बी.कॉम., बी.एड.", phone: "9800000028" },
  { name: "श्री. अनंत परब", role: "जिल्हा अध्यक्ष", region: "रायगड", education: "बी.ए., बी.एड.", phone: "9800000029" },
  { name: "श्री. दिनेश राणे", role: "जिल्हा अध्यक्ष", region: "रत्नागिरी", education: "एम.ए., बी.एड.", phone: "9800000030" },
  { name: "श्री. केशव नाईक", role: "जिल्हा अध्यक्ष", region: "सिंधुदुर्ग", education: "बी.ए., बी.एड.", phone: "9800000031" },
  { name: "श्री. सुरेश बागुल", role: "जिल्हा अध्यक्ष", region: "नाशिक", education: "एम.ए., बी.एड.", phone: "9800000032" },
  { name: "श्री. भास्कर बोरसे", role: "जिल्हा अध्यक्ष", region: "धुळे", education: "बी.एस.सी., बी.एड.", phone: "9800000033" },
  { name: "श्री. गणेश महाले", role: "जिल्हा अध्यक्ष", region: "नंदुरबार", education: "बी.ए., बी.एड.", phone: "9800000034" },
  { name: "श्री. रवींद्र पगार", role: "जिल्हा अध्यक्ष", region: "जळगाव", education: "एम.ए., बी.एड.", phone: "9800000035" },
  { name: "श्री. अरुण घोडके", role: "जिल्हा अध्यक्ष", region: "अहमदनगर", education: "बी.ए., बी.एड.", phone: "9800000036" },
  { name: "श्री. शिवाजी गायकवाड", role: "जिल्हा अध्यक्ष", region: "औरंगाबाद (छत्रपती संभाजीनगर)", education: "एम.ए., बी.एड.", phone: "9800000037" },
  { name: "श्री. नामदेव वाघ", role: "जिल्हा अध्यक्ष", region: "जालना", education: "एम.ए., बी.एड.", phone: "9800000038" },
  { name: "श्री. तुकाराम शेळके", role: "जिल्हा अध्यक्ष", region: "बीड", education: "एम.ए., बी.एड.", phone: "9800000039" },
  { name: "श्री. मारोती कदम", role: "जिल्हा अध्यक्ष", region: "लातूर", education: "बी.ए., बी.एड.", phone: "9800000040" },
  { name: "श्री. विठ्ठल माने", role: "जिल्हा अध्यक्ष", region: "उस्मानाबाद (धाराशिव)", education: "बी.ए., बी.एड.", phone: "9800000041" },
  { name: "श्री. परशुराम चव्हाण", role: "जिल्हा अध्यक्ष", region: "नांदेड", education: "एम.ए., बी.एड.", phone: "9800000042" },
  { name: "श्री. गोविंद राठोड", role: "जिल्हा अध्यक्ष", region: "परभणी", education: "बी.ए., बी.एड.", phone: "9800000043" },
  { name: "श्री. सुभाष हिंगे", role: "जिल्हा अध्यक्ष", region: "हिंगोली", education: "बी.ए., बी.एड.", phone: "9800000044" },
  { name: "श्री. प्रभाकर मेश्राम", role: "जिल्हा अध्यक्ष", region: "नागपूर", education: "एम.ए., बी.एड.", phone: "9800000045" },
  { name: "श्री. रामदास तेलंग", role: "जिल्हा अध्यक्ष", region: "वर्धा", education: "बी.ए., बी.एड.", phone: "9800000046" },
  { name: "श्री. बळीराम इंगोले", role: "जिल्हा अध्यक्ष", region: "यवतमाळ", education: "एम.ए., बी.एड.", phone: "9800000047" },
  { name: "श्री. दशरथ वानखेडे", role: "जिल्हा अध्यक्ष", region: "अमरावती", education: "बी.ए., बी.एड.", phone: "9800000048" },
  { name: "श्री. हेमंत ठाकरे", role: "जिल्हा अध्यक्ष", region: "अकोला", education: "बी.एस.सी., बी.एड.", phone: "9800000049" },
  { name: "श्री. मधुकर सरोदे", role: "जिल्हा अध्यक्ष", region: "वाशीम", education: "बी.ए., बी.एड.", phone: "9800000050" },
  { name: "श्री. विलास काळे", role: "जिल्हा अध्यक्ष", region: "बुलढाणा", education: "एम.ए., बी.एड.", phone: "9800000051" },
  { name: "श्री. उमेश गावंडे", role: "जिल्हा अध्यक्ष", region: "भंडारा", education: "बी.ए., बी.एड.", phone: "9800000052" },
  { name: "श्री. सुनील झाडे", role: "जिल्हा अध्यक्ष", region: "गोंदिया", education: "बी.ए., बी.एड.", phone: "9800000053" },
  { name: "श्री. चंद्रकांत आत्राम", role: "जिल्हा अध्यक्ष", region: "गडचिरोली", education: "एम.ए., बी.एड.", phone: "9800000054" }
];

export const DEFAULT_MARGDARSHAK_SEED: Leader[] = [
  { id: "mg-1", name: "डॉ. सुरेश पाटील", role: "मुख्य मार्गदर्शक", region: "पुणे विभाग", education: "", phone: "-", category: "मार्गदर्शक" },
  { id: "mg-2", name: "प्रा. मीना देशमुख", role: "वरिष्ठ मार्गदर्शक", region: "नागपूर विभाग", education: "", phone: "-", category: "मार्गदर्शक" },
  { id: "mg-3", name: "श्री. रामचंद्र जोशी", role: "शैक्षणिक मार्गदर्शक", region: "नाशिक विभाग", education: "", phone: "-", category: "मार्गदर्शक" },
  { id: "mg-4", name: "श्रीमती. कल्पना कुलकर्णी", role: "प्रशासकीय मार्गदर्शक", region: "छत्रपती संभाजीनगर विभाग", education: "", phone: "-", category: "मार्गदर्शक" },
  { id: "mg-5", name: "श्री. विश्वासराव कदम", role: "संघटनात्मक मार्गदर्शक", region: "कोल्हापूर विभाग", education: "", phone: "-", category: "मार्गदर्शक" }
];

export const ADVISORY_BOARD: Leader[] = [
  {
    id: "ldr-1794299282004",
    name: "श्री. निशांत काटनेश्वर",
    role: "कायदेविषयक सल्लागार",
    region: "सर्वोच्च न्यायालय, दिल्ली",
    education: "",
    phone: "-",
    photo: "",
    category: "कायदेविषयक सल्लागार"
  },
  {
    id: "ldr-1794299133349",
    name: "श्री. एम. ए. मानव",
    role: "कायदेविषयक सल्लागार",
    region: "सर्वोच्च न्यायालय, दिल्ली",
    education: "",
    phone: "-",
    photo: "",
    category: "कायदेविषयक सल्लागार"
  },
  ...DEFAULT_MARGDARSHAK_SEED
];

const ADVISORY_CATEGORY_SET = new Set([
  'सल्लागार',
  'advisory',
  'राज्य सल्लागार मंडळ',
  'कायदेविषयक सल्लागार',
  'मार्गदर्शक',
]);

export function isValidLeaderRecord(leader?: Leader | null): boolean {
  if (!leader) return false;
  const clean = (leader.name || '').trim();
  return Boolean(clean && clean !== '.' && clean !== '-');
}

export function isAdvisoryBoardLeader(leader?: Leader | null): boolean {
  if (!leader) return false;
  return ADVISORY_CATEGORY_SET.has(leader.category || '');
}

export function isLegalAdvisorLeader(leader?: Leader | null): boolean {
  if (!leader || !isAdvisoryBoardLeader(leader)) return false;
  if (leader.category === 'मार्गदर्शक') return false;
  return leader.category === 'कायदेविषयक सल्लागार' || (leader.role || '').includes('कायदे');
}

export function isMargdarshakLeader(leader?: Leader | null): boolean {
  if (!leader || !isAdvisoryBoardLeader(leader)) return false;
  return !isLegalAdvisorLeader(leader) && isValidLeaderRecord(leader);
}

export interface OrgStatusStatewideCounts {
  stateLeaderCount: number;
  womenLeaderCount: number;
  divLeaderCount: number;
}

export function computeOrgStatusLeadershipCounts(leaders: Leader[]): OrgStatusStatewideCounts {
  const list = Array.isArray(leaders) ? leaders : [];
  let stateLeaderCount = 0;
  let womenLeaderCount = 0;
  let divLeaderCount = 0;

  for (const l of list) {
    if (!isValidLeaderRecord(l)) continue;
    const cat = (l.category || '').trim();
    if (cat === 'महिला आघाडी राज्य कार्यकारिणी') {
      womenLeaderCount++;
    } else if (cat === 'विभागीय समन्वयक' || cat === 'विभागीय कार्यकारिणी' || cat === 'division') {
      divLeaderCount++;
    } else if (cat === 'राज्य कार्यकारिणी' || cat === 'state' || !cat) {
      stateLeaderCount++;
    }
  }

  return { stateLeaderCount, womenLeaderCount, divLeaderCount };
}

import liveLeadersSnapshot from './live_leaders_snapshot.json';

export const DEFAULT_AUTHORITATIVE_LEADERS: Leader[] =
  Array.isArray(liveLeadersSnapshot) && liveLeadersSnapshot.length > 0
    ? (liveLeadersSnapshot as Leader[])
    : [
        ...ADVISORY_BOARD,
        ...STATE_EXECUTIVE.map((l, i) => ({ ...l, id: l.id || `se-${i}`, category: 'राज्य कार्यकारिणी' as const })),
        ...DIVISIONAL_COORDINATORS.map((l, i) => ({ ...l, id: l.id || `dc-${i}`, category: 'विभागीय समन्वयक' as const })),
        ...DISTRICT_PRESIDENTS.map((l, i) => ({ ...l, id: l.id || `dp-${i}`, category: 'जिल्हा अध्यक्ष' as const }))
      ];


export const INITIAL_NEWS: NewsItem[] = [
  {
    id: "letter-pad-official",
    title: "महासंघाचे अधिकृत लेटर पॅड जाहीर",
    date: "01 नोव्हेंबर 2026",
    category: "अधिकृत घोषणा",
    image: "/images/1793460746726.png",
    featured: true,
    summary: "महाराष्ट्र राज्य केंद्रप्रमुख व अधिकारी महासंघाचे अधिकृत लेटर पॅड आज राज्य कार्यकारिणीद्वारे अधिकृतपणे प्रसिद्ध करण्यात आले आहे.",
    content: "महाराष्ट्र राज्य केंद्रप्रमुख व अधिकारी महासंघाचे अधिकृत लेटर पॅड आज जाहीर करण्यात आले आहे. सर्व पत्रव्यवहार, निवेदने आणि अधिकृत घोषणा यापुढे याच अधिकृत लेटर पॅडवरून केल्या जातील. संघटनेचे बोधचिन्ह, नोंदणी क्रमांक व कार्यालयाचा अधिकृत पत्ता यावर नमूद आहे.",
    createdAt: "2026-11-01T10:00:00Z"
  },
  {
    id: "state-meeting-2026",
    title: "महाराष्ट्र राज्य केंद्रप्रमुख व अधिकारी महासंघाची महत्त्वपूर्ण राज्यस्तरीय बैठक",
    date: "01 नोव्हेंबर 2026",
    category: "संघटना घडामोडी",
    featured: true,
    summary: "राज्यभरातील शैक्षणिक गुणवत्ता वाढवणे, प्रशासकीय अडचणी दूर करणे आणि सहकाऱ्यांच्या प्रलंबित प्रश्नांवर सखोल चर्चा संपन्न.",
    content: "राज्यभरातील शैक्षणिक गुणवत्ता वाढवणे, प्रशासकीय अडचणी दूर करणे आणि प्रलंबित मागण्यांबाबत या बैठकीत सखोल चर्चा करण्यात आली. लवकरच संघटनेतर्फे शिक्षण विभागातील वरिष्ठ अधिकाऱ्यांना व शासनाला सविस्तर निवेदन सादर केले जाणार आहे. सर्व 34 जिल्ह्यांतील प्रतिनिधी या बैठकीला उपस्थित होते.",
    createdAt: "2026-11-01T09:00:00Z"
  },
  {
    id: "promotion-gr-update",
    title: "केंद्रप्रमुख पदोन्नती व सेवाविषयक अटींबाबत नवीन शासन निर्णय",
    date: "25 ऑक्टोबर 2026",
    category: "शासन निर्णय",
    summary: "शिक्षण विभागांतर्गत कार्यरत केंद्रप्रमुखांच्या सेवाज्येष्ठता आणि प्रशिक्षणविषयक नवीन मार्गदर्शक सूचना शासनाकडून जाहीर.",
    content: "शिक्षण विभागांतर्गत कार्यरत केंद्रप्रमुखांच्या सेवाज्येष्ठता आणि प्रशिक्षणविषयक नवीन मार्गदर्शक सूचना शासनाकडून जाहीर करण्यात आल्या आहेत. महासंघाने मांडलेल्या भूमिकेनुसार काही सुधारणा करण्यात आल्या असून उर्वरित मागण्यांसाठी पाठपुरावा सुरू आहे.",
    createdAt: "2026-10-25T10:00:00Z"
  },
  {
    id: "gr-cadre-restructure",
    title: "प्राथमिक शिक्षण संवर्ग पुनर्रचना व केंद्रप्रमुख पदे सक्षमीकरण शासन निर्णय",
    date: "18 ऑक्टोबर 2026",
    category: "शासन निर्णय",
    summary: "शासकीय आदेशानुसार राज्यातील केंद्रप्रमुख पदांचे कार्यक्षेत्र व प्रशासकीय अधिकारांचे सुसूत्रीकरण.",
    content: "महाराष्ट्र शासन शालेय शिक्षण व क्रीडा विभागाद्वारे केंद्रप्रमुख संवर्गाच्या सक्षमीकरणासाठी नवीन मार्गदर्शक सूचना निर्गमित करण्यात आल्या आहेत. यानुसार केंद्रांतर्गत शाळांची गुणवत्ता तपासणी व शैक्षणिक संनियंत्रण अधिक प्रभावी होणार आहे.",
    createdAt: "2026-10-18T10:00:00Z"
  },
  {
    id: "paperless-portal-pattern",
    title: "डिजिटल पोर्टल आणि पेपरलेस प्रशासनाचे बारामती व बीड पॅटर्न कौतुकास्पद",
    date: "15 ऑक्टोबर 2026",
    category: "संघटना घडामोडी",
    summary: "शाळांच्या कागदपत्रांचे डिजिटायझेशन करण्यासाठी महासंघातर्फे राबविण्यात येत असलेल्या उपक्रमाचे राज्यभरात स्वागत.",
    content: "शाळांच्या कागदपत्रांचे डिजिटायझेशन करण्यासाठी महासंघातर्फे राबविण्यात येत असलेल्या उपक्रमाचे राज्यभरात स्वागत होत असून शिक्षक वर्गातून समाधान व्यक्त केले जात आहे. सुलभीकरण, पारदर्शकता आणि आधुनिक कामकाजासाठी तंत्रज्ञानाचा योग्य वापर महासंघाचा अजेंडा आहे.",
    createdAt: "2026-10-15T10:00:00Z"
  },
  {
    id: "gr-allowance-facility",
    title: "केंद्रप्रमुख प्रवास भत्ता व साधनसामग्री तरतूद मंजुरी परिपत्रक",
    date: "05 ऑक्टोबर 2026",
    category: "शासन निर्णय",
    summary: "विस्तार अधिकारी व केंद्रप्रमुखांच्या क्षेत्रीय भेटींसाठी प्रवास भत्ता व तांत्रिक सुविधा निधी मंजुरी.",
    content: "शालेय तपासणी व गुणवत्ता आढावा घेण्यासाठी केंद्रप्रमुखांच्या नियमित क्षेत्रीय भेटींसाठी आवश्यक प्रवास भत्ता आणि इंटरनेट/डिजिटल साधनसामग्री तरतुदीबाबतचे अधिकृत परिपत्रक शिक्षण आयुक्तालयाकडून जारी करण्यात आले आहे.",
    createdAt: "2026-10-05T10:00:00Z"
  }
];

export const INITIAL_APPLICATIONS: MembershipApplication[] = [];

export interface GovOrder {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  type: 'शासन निर्णय' | 'न्यायालयीन आदेश' | 'परिपत्रक';
  section?: string; // Custom GR Section heading (सेक्शन)
  fileUrl?: string; // Cloudinary / server upload URL
  driveUrl?: string; // Google Drive link (for PDFs)
  summary?: string;
  createdAt: string;
}

export const INITIAL_GR_SECTIONS: string[] = [
  'पदोन्नती व सेवाशर्ती',
  'भरती व नियमावली',
  'संवर्ग व सक्षमीकरण',
  'भत्ते व वेतनश्रेणी',
];

export const INITIAL_GOV_ORDERS: GovOrder[] = [
  {
    id: "go-1",
    title: "शिक्षण विभाग नवीन भरती प्रक्रिया नियमावली",
    date: "2026-11-05",
    type: "शासन निर्णय",
    section: "भरती व नियमावली",
    summary: "शिक्षण विभागांतर्गत नवीन शिक्षक व केंद्रप्रमुख भरतीबाबतचे शासन निर्णय व मार्गदर्शक तत्त्वे.",
    createdAt: "2026-11-05T10:00:00Z"
  },
  {
    id: "go-2",
    title: "केंद्रप्रमुख पदोन्नती व सेवाविषयक अटींबाबत नवीन शासन निर्णय",
    date: "2026-10-25",
    type: "शासन निर्णय",
    section: "पदोन्नती व सेवाशर्ती",
    summary: "शिक्षण विभागांतर्गत कार्यरत केंद्रप्रमुखांच्या सेवाज्येष्ठता आणि पदोन्नती प्रशिक्षणविषयक नवीन शासन निर्णय.",
    createdAt: "2026-10-25T10:00:00Z"
  },
  {
    id: "go-3",
    title: "प्राथमिक शिक्षण संवर्ग पुनर्रचना व केंद्रप्रमुख पदे सक्षमीकरण शासन निर्णय",
    date: "2026-10-18",
    type: "शासन निर्णय",
    section: "संवर्ग व सक्षमीकरण",
    summary: "शासकीय आदेशानुसार राज्यातील केंद्रप्रमुख पदांचे कार्यक्षेत्र व प्रशासकीय अधिकारांचे सुसूत्रीकरण.",
    createdAt: "2026-10-18T10:00:00Z"
  },
  {
    id: "go-4",
    title: "केंद्रप्रमुख प्रवास भत्ता व साधनसामग्री तरतूद मंजुरी परिपत्रक",
    date: "2026-10-05",
    type: "परिपत्रक",
    section: "भत्ते व वेतनश्रेणी",
    summary: "विस्तार अधिकारी व केंद्रप्रमुखांच्या क्षेत्रीय भेटींसाठी प्रवास भत्ता व तांत्रिक सुविधा निधी मंजुरी परिपत्रक.",
    createdAt: "2026-10-05T10:00:00Z"
  }
];

export const MAHARASHTRA_DISTRICTS = [
  "पुणे", "सातारा", "सांगली", "कोल्हापूर", "सोलापूर",
  "ठाणे", "पालघर", "रायगड", "रत्नागिरी", "सिंधुदुर्ग",
  "नाशिक", "धुळे", "नंदुरबार", "जळगाव", "अहिल्यानगर",
  "छत्रपती संभाजीनगर", "जालना", "बीड", "लातूर", "धाराशिव", "नांदेड", "परभणी", "हिंगोली",
  "नागपूर", "वर्धा", "भंडारा", "गोंदिया", "गडचिरोली", "चंद्रपूर",
  "अमरावती", "अकोला", "वाशीम", "बुलढाणा", "यवतमाळ"
];

export interface LatestBannerItem {
  id: string;
  title: string;
  summary?: string;
  imageUrl: string;
  videoUrl?: string;
  mediaType?: 'image' | 'video';
  date: string;
  createdAt?: string;
}

export const INITIAL_LATEST_BANNERS: LatestBannerItem[] = [];
