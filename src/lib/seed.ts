import { roleAt } from "./domain/chain";
import type { DecisionAction, InterestRequest, Level } from "./domain/types";
import { applyDecision, createRequest } from "./domain/workflow";

const HOUR = 60 * 60 * 1000;

interface SeedSpec {
  seq: number;
  customer: string;
  account: string;
  balance: number;
  term: number;
  requested: number;
  justification: string;
  submittedHoursAgo: number;
  decisions: { level: Level; action: DecisionAction; hoursAgo: number; comment?: string }[];
}

/**
 * Demo requests covering every state. Times are relative to `now` so the
 * relative timestamps look fresh whenever the server starts.
 */
const SPECS: SeedSpec[] = [
  {
    seq: 131,
    customer: "Алтан Хайрхан Трейд ХХК",
    account: "5108830547",
    balance: 3_000_000_000,
    term: 24,
    requested: 15.2,
    justification:
      "Компанийн чөлөөт хөрөнгө 3 тэрбум ₮-ийг 2 жилээр байршуулна. Зээл, төлбөр тооцооны бүх үйлчилгээгээ манай банкаар авдаг, өрсөлдөгч банк 15%-ийн санал тавьсан.",
    submittedHoursAgo: 216,
    decisions: [
      { level: 2, action: "approve", hoursAgo: 212, comment: "Бүрдүүлбэр бүрэн, гэрээний төсөл хавсаргасан." },
      { level: 3, action: "approve", hoursAgo: 199, comment: "Урт хугацааны эх үүсвэрийн төлөвлөгөөнд нийцнэ." },
      { level: 4, action: "approve", hoursAgo: 190, comment: "Зөвшөөрөв." },
    ],
  },
  {
    seq: 132,
    customer: "С.Тэмүүлэн",
    account: "5004417760",
    balance: 250_000_000,
    term: 6,
    requested: 12.6,
    justification: "6 сарын дараа орон сууцны урьдчилгаа төлөх зорилгоор хадгаламж нээнэ. Өрсөлдөгч банкны санал 12.5%.",
    submittedHoursAgo: 170,
    decisions: [
      { level: 2, action: "approve", hoursAgo: 166 },
      { level: 3, action: "approve", hoursAgo: 152, comment: "Зөрүү бага, зөвшөөрнө." },
      { level: 4, action: "approve", hoursAgo: 141 },
    ],
  },
  {
    seq: 133,
    customer: "Н.Энхжаргал",
    account: "5002239981",
    balance: 120_000_000,
    term: 3,
    requested: 12.5,
    justification:
      "Харилцагч богино хугацаанд өндөр хүү хүсэж байна. Хүсэлтийг хангахгүй бол хөрөнгөө өөр банкинд шилжүүлэх магадлалтай.",
    submittedHoursAgo: 146,
    decisions: [
      { level: 2, action: "approve", hoursAgo: 140, comment: "Харилцагчийн эрсдэлийн үнэлгээ хэвийн." },
      {
        level: 3,
        action: "reject",
        hoursAgo: 121,
        comment:
          "Богино хугацаатай хадгаламжид зөрүү хэт өндөр байна. 6 сараас дээш хугацаагаар дахин хүсэлт гаргахыг санал болгож байна.",
      },
    ],
  },
  {
    seq: 134,
    customer: "Л.Оюунчимэг",
    account: "5007752013",
    balance: 600_000_000,
    term: 18,
    requested: 14.5,
    justification:
      "Тэтгэврийн хуримтлалаа 18 сараар байршуулна. 12 жилийн харилцагч, карт болон даатгалын бүтээгдэхүүн ашигладаг.",
    submittedHoursAgo: 122,
    decisions: [
      { level: 2, action: "approve", hoursAgo: 118 },
      { level: 3, action: "approve", hoursAgo: 101, comment: "Харилцааны түүх сайн." },
      { level: 4, action: "approve", hoursAgo: 96, comment: "Зөвшөөрөв. Гэрээг 2 хоногт багтаан байгуулна уу." },
    ],
  },
  {
    seq: 135,
    customer: "Ц.Ганбаатар",
    account: "5006614428",
    balance: 450_000_000,
    term: 12,
    requested: 14.0,
    justification:
      "Харилцагч өөр банкны 14%-ийн саналыг дурдсан. Хадгаламжаа тус банкинд үргэлжлүүлэн байршуулах сонирхолтой.",
    submittedHoursAgo: 98,
    decisions: [
      {
        level: 2,
        action: "return",
        hoursAgo: 75,
        comment: "Харилцагчийн авсан өрсөлдөгч банкны саналыг хавсаргана уу.",
      },
    ],
  },
  {
    seq: 136,
    customer: "Э.Хулан",
    account: "5001198862",
    balance: 1_100_000_000,
    term: 12,
    requested: 15.0,
    justification:
      "Хувийн бизнесээ худалдсан орлогоо байршуулна. Хөрөнгө оруулалтын зөвлөгөө, VIP үйлчилгээний багцад хамрагдах хүсэлтэй.",
    submittedHoursAgo: 86,
    decisions: [
      { level: 2, action: "approve", hoursAgo: 80, comment: "Баримт бичиг бүрэн." },
      { level: 3, action: "approve", hoursAgo: 20, comment: "Зөрүү өндөр ч дүн томоос шалтгаалан дэмжиж байна." },
    ],
  },
  {
    seq: 137,
    customer: "Цэнхэр Тал Логистик ХХК",
    account: "5105512270",
    balance: 1_500_000_000,
    term: 12,
    requested: 14.4,
    justification:
      "Тээврийн гэрээний урьдчилгаа орлогыг 12 сар байршуулна. Байгууллагын бүх төлбөр тооцоо манай банкаар хийгддэг.",
    submittedHoursAgo: 72,
    decisions: [
      { level: 2, action: "approve", hoursAgo: 66 },
      { level: 3, action: "approve", hoursAgo: 9, comment: "Санхүүгийн үзүүлэлт тогтвортой." },
    ],
  },
  {
    seq: 138,
    customer: "Г.Батболд",
    account: "5003341196",
    balance: 320_000_000,
    term: 24,
    requested: 14.6,
    justification: "2 жилийн хадгаламжаа сунгана. 7 жилийн турш зээлээ хугацаанд нь төлсөн, цалингийн данс манайд.",
    submittedHoursAgo: 60,
    decisions: [{ level: 2, action: "approve", hoursAgo: 28, comment: "Үндэслэл хангалттай." }],
  },
  {
    seq: 139,
    customer: "Б.Номин",
    account: "5009923410",
    balance: 700_000_000,
    term: 18,
    requested: 14.3,
    justification:
      "Хадгаламжийн гэрээ дуусч байгаа бөгөөд сунгалтын нөхцөлөөр 14.3% хүссэн. 5 жил тасралтгүй хадгаламж байршуулсан.",
    submittedHoursAgo: 48,
    decisions: [{ level: 2, action: "approve", hoursAgo: 6 }],
  },
  {
    seq: 140,
    customer: "Ногоон Хөндий Агро ХХК",
    account: "5101276634",
    balance: 2_400_000_000,
    term: 6,
    requested: 13.5,
    justification: "Ургац хураалтын орлогыг 6 сар байршуулна. Байгууллагын 240 ажилтны цалин манай банкаар дамждаг.",
    submittedHoursAgo: 30,
    decisions: [],
  },
  {
    seq: 141,
    customer: "Д.Сарангэрэл",
    account: "5003418275",
    balance: 850_000_000,
    term: 12,
    requested: 14.2,
    justification:
      "Харилцагч өрсөлдөгч банкнаас 14.3%-ийн санал авсан. 9 жил манай банкны харилцагч, хадгаламжаа шилжүүлэх эрсдэлтэй.",
    submittedHoursAgo: 3,
    decisions: [],
  },
  {
    seq: 142,
    customer: "М.Билгүүн",
    account: "5010045537",
    balance: 180_000_000,
    term: 12,
    requested: 13.8,
    justification:
      "Цалингийн данс манайд байдаг залуу харилцагч анх удаа хадгаламж нээж байна. Урт хугацааны харилцаа тогтоох зорилготой.",
    submittedHoursAgo: 0.7,
    decisions: [],
  },
];

export function requestId(seq: number, year = 2026): string {
  return `IR-${year}-${String(seq).padStart(4, "0")}`;
}

/** Builds each request by replaying its history through the real workflow transitions. */
export function buildSeed(now: number): InterestRequest[] {
  const at = (hoursAgo: number) => new Date(now - hoursAgo * HOUR).toISOString();
  return SPECS.map((spec) => {
    let request = createRequest(
      requestId(spec.seq),
      {
        customerName: spec.customer,
        accountNumber: spec.account,
        balance: spec.balance,
        termMonths: spec.term,
        requestedRate: spec.requested,
        justification: spec.justification,
      },
      at(spec.submittedHoursAgo),
    );
    for (const decision of spec.decisions) {
      request = applyDecision(request, roleAt(decision.level), decision.action, decision.comment, at(decision.hoursAgo));
    }
    return request;
  });
}

export const NEXT_SEQ = Math.max(...SPECS.map((s) => s.seq)) + 1;
